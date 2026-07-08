from __future__ import annotations

import asyncio
import json
import os
import signal
from collections.abc import Callable
from datetime import datetime
from typing import Any, NoReturn

import structlog
from redis.asyncio import Redis

from backend.database.repositories import ProjectRepository
from backend.database.session import async_session_factory
from shared.config import settings
from shared.models import KeywordConfig

from .base import BaseCollector

log = structlog.get_logger()


async def load_project_keywords() -> KeywordConfig:
    """Load keywords from all active projects in the database."""
    keywords = []
    try:
        async with async_session_factory() as session:
            repo = ProjectRepository(session)
            projects = await repo.list_all()
            for p in projects:
                if p.keywords:
                    keywords.extend(p.keywords)
        log.info("loaded_project_keywords", count=len(keywords))
    except Exception:
        log.exception("failed_to_load_project_keywords")
    # Deduplicate while preserving order
    seen = set()
    unique = []
    for kw in keywords:
        if kw not in seen:
            seen.add(kw)
            unique.append(kw)
    return KeywordConfig(keywords=unique, match_type="partial")


async def load_active_proxy(redis: Redis) -> dict:
    try:
        raw = await redis.get("proxy:active")
        if raw:
            data = json.loads(raw)
            log.info("active_proxy_loaded", protocol=data.get("protocol"), addr=f"{data.get('address')}:{data.get('port')}")
            return data
    except Exception:
        log.exception("failed_to_load_proxy")
    return {}


async def shutdown(
    collectors: list[BaseCollector],
    redis: Redis,
    stop_event: asyncio.Event,
) -> None:
    log.info("shutdown_initiated", collector_count=len(collectors))
    stop_event.set()
    for c in collectors:
        await c.stop()
    await redis.close()
    log.info("shutdown_complete")


async def health_check_loop(
    collector_defs: list[dict[str, Any]],
    tasks: dict[str, asyncio.Task],
    redis: Redis,
    stop_event: asyncio.Event,
) -> None:
    while not stop_event.is_set():
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=30)
            break
        except asyncio.TimeoutError:
            pass

        for cd in collector_defs:
            collector = cd["collector"]
            task = tasks.get(collector.platform)
            dead = task is not None and task.done() and not task.cancelled() and task.exception() is not None

            if dead:
                exc = task.exception()
                log.error("collector_died", platform=collector.platform, error=str(exc))
                collector.metrics["errors"] += 1
                await collector.report_health("unhealthy")
                collector.running = False
                try:
                    new_collector = cd["factory"]()
                    cd["collector"] = new_collector
                    new_task = asyncio.create_task(new_collector.start(), name=new_collector.platform)
                    tasks[new_collector.platform] = new_task
                    log.info("collector_restarted", platform=new_collector.platform)
                except Exception:
                    log.exception("collector_restart_failed", platform=collector.platform)
            else:
                status = "healthy" if collector.running else "stopped"
                await collector.report_health(status)


async def main() -> None:
    structlog.configure(
        processors=[
            structlog.stdlib.filter_by_level,
            structlog.stdlib.add_log_level,
            structlog.dev.ConsoleRenderer(),
        ],
        wrapper_class=structlog.stdlib.BoundLogger,
        context_class=dict,
        logger_factory=structlog.PrintLoggerFactory(),
        cache_logger_on_first_use=True,
    )

    keyword_config = await load_project_keywords()
    redis = Redis.from_url(settings.REDIS_URL, decode_responses=True)

    active_proxy = await load_active_proxy(redis)
    collector_defs: list[dict[str, Any]] = []

    if settings.TELEGRAM_API_ID and settings.TELEGRAM_API_HASH:
        from .telegram.collector import TelegramCollector

        channels_raw = os.environ.get("TELEGRAM_CHANNELS", "")
        channels = [c.strip() for c in channels_raw.split(",") if c.strip()]

        def make_telegram(kw: KeywordConfig = keyword_config, px: dict = active_proxy) -> TelegramCollector:
            return TelegramCollector(
                config=kw,
                api_id=settings.TELEGRAM_API_ID,  # type: ignore[arg-type]
                api_hash=settings.TELEGRAM_API_HASH,  # type: ignore[arg-type]
                phone=settings.TELEGRAM_PHONE or "",
                bot_token=settings.TELEGRAM_BOT_TOKEN,
                channels=channels,
                redis_url=settings.REDIS_URL,
                proxy=px,
            )

        collector = make_telegram()
        collector_defs.append({"collector": collector, "factory": make_telegram})

    if settings.TWITTER_USERNAME:
        from .twitter.collector import TwitterCollector

        keywords_raw = os.environ.get("TWITTER_KEYWORDS", "")
        twitter_keywords = [k.strip() for k in keywords_raw.split(",") if k.strip()]

        def make_twitter(kw: KeywordConfig = keyword_config, px: dict = active_proxy) -> TwitterCollector:
            return TwitterCollector(
                config=kw,
                keywords=twitter_keywords,
                username=settings.TWITTER_USERNAME or "",
                password=settings.TWITTER_PASSWORD or "",
                email=settings.TWITTER_EMAIL or "",
                redis_url=settings.REDIS_URL,
                proxy=px,
            )

        collector = make_twitter()
        collector_defs.append({"collector": collector, "factory": make_twitter})

    if settings.INSTAGRAM_USERNAME and settings.INSTAGRAM_PASSWORD:
        from .instagram.collector import InstagramCollector

        profiles_raw = os.environ.get("INSTAGRAM_PROFILES", "")
        instagram_profiles = [p.strip() for p in profiles_raw.split(",") if p.strip()]
        hashtags_raw = os.environ.get("INSTAGRAM_HASHTAGS", "")
        instagram_hashtags = [h.strip() for h in hashtags_raw.split(",") if h.strip()]

        def make_instagram(kw: KeywordConfig = keyword_config, px: dict = active_proxy) -> InstagramCollector:
            return InstagramCollector(
                config=kw,
                username=settings.INSTAGRAM_USERNAME or "",
                password=settings.INSTAGRAM_PASSWORD or "",
                profiles=instagram_profiles,
                hashtags=instagram_hashtags,
                redis_url=settings.REDIS_URL,
                proxy=px,
            )

        collector = make_instagram()
        collector_defs.append({"collector": collector, "factory": make_instagram})

    if settings.LINKEDIN_EMAIL or settings.LINKEDIN_COOKIES:
        from .linkedin.collector import LinkedInCollector

        companies_raw = os.environ.get("LINKEDIN_COMPANIES", "")
        linkedin_companies = [c.strip() for c in companies_raw.split(",") if c.strip()]
        linkedin_kw_raw = os.environ.get("LINKEDIN_KEYWORDS", "")
        linkedin_keywords = [k.strip() for k in linkedin_kw_raw.split(",") if k.strip()]

        def make_linkedin(kw: KeywordConfig = keyword_config, px: dict = active_proxy) -> LinkedInCollector:
            return LinkedInCollector(
                config=kw,
                email=settings.LINKEDIN_EMAIL or "",
                password=settings.LINKEDIN_PASSWORD or "",
                cookies_json=settings.LINKEDIN_COOKIES,
                companies=linkedin_companies,
                keywords=linkedin_keywords,
                redis_url=settings.REDIS_URL,
                proxy=px,
            )

        collector = make_linkedin()
        collector_defs.append({"collector": collector, "factory": make_linkedin})

    if not collector_defs:
        log.warning("no_collectors_configured", hint="Set credentials in .env file")
        await redis.close()
        return

    collectors = [cd["collector"] for cd in collector_defs]
    log.info(
        "starting_collectors",
        count=len(collectors),
        platforms=[c.platform for c in collectors],
    )

    stop_event = asyncio.Event()
    loop = asyncio.get_event_loop()

    for sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(
            sig,
            lambda: asyncio.create_task(shutdown(collectors, redis, stop_event)),
        )

    tasks: dict[str, asyncio.Task] = {}
    for collector in collectors:
        task = asyncio.create_task(collector.start(), name=collector.platform)
        tasks[collector.platform] = task

    health_task = asyncio.create_task(
        health_check_loop(collector_defs, tasks, redis, stop_event),
    )

    await asyncio.gather(*tasks.values(), health_task, return_exceptions=True)

    log.info("shutdown_complete")


if __name__ == "__main__":
    asyncio.run(main())
