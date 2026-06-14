"""
LinkedIn Collector

IMPORTANT LEGAL NOTICE:
Scraping LinkedIn may violate LinkedIn's User Agreement and Professional
Community Policies. This collector is provided for EDUCATIONAL AND RESEARCH
PURPOSES ONLY. Users are responsible for ensuring compliance with LinkedIn's
Terms of Service.

Limitations & Risks:
- LinkedIn actively detects and blocks automated scraping activity.
- Aggressive rate limiting is enforced (expect 5-15s delays between actions).
- Accounts engaged in scraping may be restricted or permanently banned.
- LinkedIn's HTML/CSS structure changes frequently, which will break selectors
  and require updates to this collector.
- Content visibility depends on authentication, connection network, and
  LinkedIn's feed algorithm.
- The Playwright-based approach is inherently fragile compared to official APIs.

Recommendations:
- Use LinkedIn's official API (Marketing Developer Program) for production use.
- Obtain proper legal permission before any automated data collection.
- Respect robots.txt, LinkedIn's rate limits, and terms of service.
- Monitor your LinkedIn account for any access restrictions or warnings.
- Consider using LinkedIn's share/engagement APIs instead of scraping.
"""

from __future__ import annotations

import asyncio
import json
import os
import random
from collections.abc import AsyncIterator
from datetime import datetime, timezone
from typing import Any

import structlog
from playwright.async_api import (
    Browser,
    BrowserContext,
    Page,
    Playwright,
    async_playwright,
    TimeoutError as PlaywrightTimeout,
)

from shared.models import KeywordConfig, SocialPost

from ..base import BaseCollector

log = structlog.get_logger()

USER_AGENTS = [
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
]


class LinkedInCollector(BaseCollector):
    def __init__(
        self,
        config: KeywordConfig,
        email: str,
        password: str,
        companies: list[str],
        keywords: list[str],
        redis_url: str = "redis://localhost:6379/0",
        poll_interval: int = 300,
    ) -> None:
        super().__init__(config, redis_url=redis_url, poll_interval=poll_interval)
        self.email = email
        self.password = password
        self.companies = companies
        self.search_keywords = keywords or config.keywords
        self._playwright: Playwright | None = None
        self._browser: Browser | None = None
        self._context: BrowserContext | None = None
        self._cookies_dir = os.path.join(
            os.path.dirname(os.path.abspath(__file__)),
            "sessions",
        )
        os.makedirs(self._cookies_dir, exist_ok=True)
        self._cookies_path = os.path.join(self._cookies_dir, "linkedin_cookies.json")
        self._seen_post_urls: set[str] = set()
        self._logged_in = False

    @property
    def platform(self) -> str:
        return "linkedin"

    async def _ensure_browser(self) -> BrowserContext:
        if self._context is not None:
            return self._context

        self._playwright = await async_playwright().start()
        user_agent = random.choice(USER_AGENTS)

        self._browser = await self._playwright.chromium.launch(
            headless=True,
            args=[
                "--no-sandbox",
                "--disable-blink-features=AutomationControlled",
                "--disable-dev-shm-usage",
            ],
        )

        self._context = await self._browser.new_context(
            user_agent=user_agent,
            viewport={"width": 1920, "height": 1080},
            locale="en-US",
            timezone_id="America/New_York",
            permissions=[],
        )

        await self._context.add_init_script(
            """
            Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
            Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
            Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });
        """
        )

        cookies = await self._load_cookies()
        if cookies:
            await self._context.add_cookies(cookies)
            self._logger.info("linkedin_cookies_loaded")

        self._logger.info("linkedin_browser_initialized")
        return self._context

    async def _ensure_logged_in(self, page: Page) -> None:
        if self._logged_in:
            return

        current_url = page.url
        if "login" in current_url or "/feed" not in current_url:
            await self._login(page)

        self._logged_in = True

    async def _login(self, page: Page) -> None:
        self._logger.info("linkedin_logging_in")
        await page.goto("https://www.linkedin.com/login", wait_until="domcontentloaded")
        await asyncio.sleep(random.uniform(2, 4))

        await page.fill("#username", self.email)
        await asyncio.sleep(random.uniform(0.5, 1.5))
        await page.fill("#password", self.password)
        await asyncio.sleep(random.uniform(0.5, 1.5))

        await page.click("button[type=submit]")
        await asyncio.sleep(random.uniform(3, 5))

        if "checkpoint" in page.url:
            self._logger.warning(
                "linkedin_verification_required",
                hint="Complete verification manually or use fresh cookies",
            )
            await asyncio.sleep(5)

        if "feed" in page.url or "/checkpoint" not in page.url:
            self._logged_in = True
            cookies = await page.context.cookies()
            await self._save_cookies(cookies)
            self._logger.info("linkedin_login_successful")

    async def collect(self) -> AsyncIterator[SocialPost]:
        try:
            context = await self._ensure_browser()
            page = await context.new_page()

            try:
                await page.goto("https://www.linkedin.com/feed", wait_until="domcontentloaded", timeout=30000)
                await self._ensure_logged_in(page)

                if not self._logged_in:
                    self._logger.error("linkedin_not_logged_in")
                    return

                for company in self.companies:
                    if not self.running:
                        return
                    async for post in self._collect_company_posts(page, company):
                        yield post

                for keyword in self.search_keywords:
                    if not self.running:
                        return
                    async for post in self._collect_search_posts(page, keyword):
                        yield post

            finally:
                await page.close()

        except Exception:
            self._logger.exception("linkedin_collect_error")
            await self._cleanup_browser()

    async def _collect_company_posts(
        self,
        page: Page,
        company: str,
    ) -> AsyncIterator[SocialPost]:
        await self._rate_limiter.acquire()
        delay = random.uniform(5, 15)
        self._logger.debug("company_delay", company=company, delay_seconds=round(delay, 1))
        await asyncio.sleep(delay)

        company_url = f"https://www.linkedin.com/company/{company}/posts/"
        self._logger.debug("fetching_company_posts", company=company)

        try:
            await page.goto(company_url, wait_until="domcontentloaded", timeout=30000)
            await asyncio.sleep(random.uniform(3, 6))

            for scroll in range(3):
                if not self.running:
                    return
                await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
                await asyncio.sleep(random.uniform(2, 4))

            posts = await self._extract_posts(page)
            for post_data in posts:
                async for sp in self._post_data_to_social(post_data):
                    yield sp

        except PlaywrightTimeout:
            self._logger.warning("company_page_timeout", company=company)
        except Exception:
            self._logger.exception("company_page_error", company=company)

    async def _collect_search_posts(
        self,
        page: Page,
        keyword: str,
    ) -> AsyncIterator[SocialPost]:
        await self._rate_limiter.acquire()
        delay = random.uniform(5, 15)
        self._logger.debug("search_delay", keyword=keyword, delay_seconds=round(delay, 1))
        await asyncio.sleep(delay)

        search_url = f"https://www.linkedin.com/search/results/content/?keywords={keyword}"
        self._logger.debug("searching_linkedin", keyword=keyword)

        try:
            await page.goto(search_url, wait_until="domcontentloaded", timeout=30000)
            await asyncio.sleep(random.uniform(3, 6))

            for scroll in range(2):
                if not self.running:
                    return
                await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
                await asyncio.sleep(random.uniform(2, 4))

            posts = await self._extract_posts(page)
            for post_data in posts:
                async for sp in self._post_data_to_social(post_data):
                    yield sp

        except PlaywrightTimeout:
            self._logger.warning("search_page_timeout", keyword=keyword)
        except Exception:
            self._logger.exception("search_page_error", keyword=keyword)

    async def _extract_posts(self, page: Page) -> list[dict[str, str]]:
        try:
            posts = await page.evaluate(
                """
                () => {
                    const items = [];
                    const articles = document.querySelectorAll('article');
                    articles.forEach(article => {
                        const textEl = article.querySelector('.break-words');
                        const authorEl = article.querySelector('.feed-shared-actor__name');
                        const dateEl = article.querySelector('.feed-shared-actor__sub-description');
                        const linkEl = article.querySelector('a[href*="/feed/update/"]');
                        const likeEl = article.querySelector('.social-details-social-counts__reactions-count');
                        const commentEl = article.querySelector('.social-details-social-counts__comments');

                        items.push({
                            text: textEl ? textEl.innerText.trim() : '',
                            author: authorEl ? authorEl.innerText.trim() : '',
                            date: dateEl ? dateEl.innerText.trim() : '',
                            url: linkEl ? linkEl.href : '',
                            likes: likeEl ? likeEl.innerText.trim() : '0',
                            comments: commentEl ? commentEl.innerText.trim() : '0',
                        });
                    });
                    return items;
                }
            """
            )
            return posts if isinstance(posts, list) else []
        except Exception:
            self._logger.exception("extract_posts_error")
            return []

    async def _post_data_to_social(
        self,
        post_data: dict[str, str],
    ) -> AsyncIterator[SocialPost]:
        url = post_data.get("url", "")
        text = post_data.get("text", "")

        if not url or not text:
            return
        if url in self._seen_post_urls:
            return
        self._seen_post_urls.add(url)

        matched_keyword = self._keyword_engine.matches(text)
        if matched_keyword is None:
            return

        def parse_count(val: str) -> int:
            val = val.replace(",", "").strip()
            if "K" in val:
                return int(float(val.replace("K", "")) * 1000)
            if "M" in val:
                return int(float(val.replace("M", "")) * 1000000)
            try:
                return int(val)
            except ValueError:
                return 0

        yield SocialPost(
            platform="linkedin",
            platform_id=url.rstrip("/").split("/")[-1] if url else "",
            author=post_data.get("author", ""),
            text=text,
            url=url,
            published_at=datetime.now(timezone.utc),
            likes=parse_count(post_data.get("likes", "0")),
            comments=parse_count(post_data.get("comments", "0")),
            keyword_matched=matched_keyword,
        )

    async def _save_cookies(self, cookies: list[dict[str, Any]]) -> None:
        try:
            with open(self._cookies_path, "w") as f:
                json.dump(cookies, f)
            self._logger.debug("linkedin_cookies_saved")
        except Exception:
            self._logger.exception("failed_to_save_cookies")

    async def _load_cookies(self) -> list[dict[str, Any]]:
        if os.path.exists(self._cookies_path):
            try:
                with open(self._cookies_path) as f:
                    return json.load(f)
            except Exception:
                self._logger.exception("failed_to_load_cookies")
        return []

    async def _cleanup_browser(self) -> None:
        self._logged_in = False
        if self._context is not None:
            try:
                await self._context.close()
            except Exception:
                pass
            self._context = None
        if self._browser is not None:
            try:
                await self._browser.close()
            except Exception:
                pass
            self._browser = None
        if self._playwright is not None:
            try:
                await self._playwright.stop()
            except Exception:
                pass
            self._playwright = None

    async def stop(self) -> None:
        await super().stop()
        await self._cleanup_browser()
