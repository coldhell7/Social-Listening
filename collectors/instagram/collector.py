from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from datetime import datetime, timezone
from typing import Any

import instaloader
import structlog

from shared.models import KeywordConfig, SocialPost

from ..base import BaseCollector

log = structlog.get_logger()


class InstagramCollector(BaseCollector):
    def __init__(
        self,
        config: KeywordConfig,
        username: str,
        password: str,
        profiles: list[str],
        hashtags: list[str],
        redis_url: str = "redis://localhost:6379/0",
        poll_interval: int = 180,
    ) -> None:
        super().__init__(config, redis_url=redis_url, poll_interval=poll_interval)
        self.ig_username = username
        self.ig_password = password
        self.profiles = profiles
        self.hashtags = hashtags
        self._loader: instaloader.Instaloader | None = None
        self._seen_shortcodes: set[str] = set()

    @property
    def platform(self) -> str:
        return "instagram"

    async def _get_loader(self) -> instaloader.Instaloader:
        if self._loader is None:
            self._loader = await asyncio.to_thread(self._init_loader)
        return self._loader

    def _init_loader(self) -> instaloader.Instaloader:
        loader = instaloader.Instaloader(
            download_pictures=False,
            download_videos=False,
            download_video_thumbnails=False,
            compress_json=False,
            save_metadata=False,
            max_connection_attempts=3,
            request_timeout=30,
        )
        loader.login(self.ig_username, self.ig_password)
        self._logger.info("instagram_loader_initialized")
        return loader

    async def collect(self) -> AsyncIterator[SocialPost]:
        await self._rate_limiter.acquire()
        try:
            loader = await self._get_loader()

            for profile_name in self.profiles:
                if not self.running:
                    return
                await self._rate_limiter.acquire()

                self._logger.debug("fetching_profile_posts", profile=profile_name)
                try:
                    profile: instaloader.Profile = await asyncio.to_thread(
                        instaloader.Profile.from_username,
                        loader.context,
                        profile_name,
                    )

                    posts: list[instaloader.Post] = []
                    for post in profile.get_posts():
                        if len(posts) >= 20:
                            break
                        posts.append(post)

                    for post in reversed(posts):
                        if not self.running:
                            return
                        if post.shortcode in self._seen_shortcodes:
                            continue
                        self._seen_shortcodes.add(post.shortcode)

                        caption = post.caption or ""
                        matched_keyword = self._keyword_engine.matches(caption)
                        if matched_keyword is None:
                            continue

                        yield self._post_to_social_post(post, profile_name, matched_keyword)

                except instaloader.exceptions.ProfileNotExistsException:
                    self._logger.error("instagram_profile_not_found", profile=profile_name)
                except instaloader.exceptions.LoginRequiredException:
                    self._logger.error("instagram_login_required")
                    self._loader = None
                except instaloader.exceptions.TooManyRequestsException:
                    self._logger.warning("instagram_rate_limited")
                    await asyncio.sleep(60)
                except Exception:
                    self._logger.exception("instagram_profile_error", profile=profile_name)

            for hashtag_name in self.hashtags:
                if not self.running:
                    return
                await self._rate_limiter.acquire()

                self._logger.debug("fetching_hashtag_posts", hashtag=hashtag_name)
                try:
                    hashtag: instaloader.Hashtag = await asyncio.to_thread(
                        instaloader.Hashtag.from_name,
                        loader.context,
                        hashtag_name,
                    )

                    posts = []
                    for post in hashtag.get_posts():
                        if len(posts) >= 20:
                            break
                        posts.append(post)

                    for post in reversed(posts):
                        if not self.running:
                            return
                        if post.shortcode in self._seen_shortcodes:
                            continue
                        self._seen_shortcodes.add(post.shortcode)

                        caption = post.caption or ""
                        matched_keyword = self._keyword_engine.matches(caption)
                        if matched_keyword is None:
                            continue

                        yield self._post_to_social_post(post, f"#{hashtag_name}", matched_keyword)

                except instaloader.exceptions.ProfileNotExistsException:
                    self._logger.debug("hashtag_not_found", hashtag=hashtag_name)
                except Exception:
                    self._logger.exception("instagram_hashtag_error", hashtag=hashtag_name)

        except Exception:
            self._logger.exception("instagram_collect_error")
            self._loader = None

    def _post_to_social_post(
        self,
        post: instaloader.Post,
        source: str,
        matched_keyword: str,
    ) -> SocialPost:
        published_at = post.date.replace(tzinfo=timezone.utc) if post.date else datetime.now(timezone.utc)

        return SocialPost(
            platform="instagram",
            platform_id=post.shortcode,
            author=post.owner_username or source,
            text=post.caption or "",
            url=f"https://instagram.com/p/{post.shortcode}/",
            published_at=published_at,
            likes=post.likes if hasattr(post, "likes") else 0,
            comments=post.comments if hasattr(post, "comments") else 0,
            keyword_matched=matched_keyword,
        )
