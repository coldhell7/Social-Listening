from __future__ import annotations

from datetime import datetime
from typing import Any

import redis.asyncio as redis
import structlog
from arq import WorkerSettings as ArqWorkerSettings

from backend.core.keyword.engine import KeywordEngine
from backend.core.pipeline.dedup import DedupChecker
from backend.core.models.post import SocialPost as SocialPostDB
from backend.database.repositories import CollectorRepository, PostRepository
from backend.database.session import async_session_factory
from shared.config import settings
from shared.models import CollectorStatus, SocialPost

logger = structlog.get_logger(__name__)

async def startup(ctx: dict) -> None:
    logger.info("worker_startup")
    ctx["redis"] = redis.from_url(str(settings.REDIS_URL), decode_responses=True)
    ctx["kw_engine"] = KeywordEngine()

    # Start background stream consumer
    import asyncio
    from backend.workers.handlers import stream_consumer

    ctx["stream_task"] = asyncio.create_task(stream_consumer(ctx))
    logger.info("stream_consumer_started")


async def shutdown(ctx: dict) -> None:
    logger.info("worker_shutdown")
    # Cancel stream consumer
    stream_task = ctx.get("stream_task")
    if stream_task:
        stream_task.cancel()
    if "redis" in ctx:
        await ctx["redis"].aclose()


async def process_post(ctx: dict, post_data: dict) -> dict:
    logger.info("processing_post", platform=post_data.get("platform"))
    try:
        post = SocialPost(**post_data)

        is_dup = await dedup_post(ctx, post)
        if is_dup:
            logger.info("duplicate_post_skipped", platform_id=post.platform_id)
            return {"status": "skipped", "reason": "duplicate", "platform_id": post.platform_id}

        matched = await keyword_matching(ctx, post)
        if matched:
            post.keyword_matched = matched[0]

        enriched = await enrich_post(ctx, post)

        async with async_session_factory() as session:
            repo = PostRepository(session)
            db_post = SocialPostDB(
                platform=enriched.platform,
                author=enriched.author,
                text=enriched.text,
                url=enriched.url,
                published_at=enriched.published_at,
                collected_at=enriched.collected_at or datetime.utcnow(),
                likes=enriched.likes,
                shares=enriched.shares,
                comments=enriched.comments,
                keyword_matched=enriched.keyword_matched,
                platform_id=enriched.platform_id,
                content_hash=enriched.content_hash,
                url_hash=enriched.url_hash,
                raw_data=enriched.raw_data if hasattr(enriched, "raw_data") else None,
            )
            stored = await repo.add_post(db_post)
            logger.info("post_stored", post_id=str(stored.id))

        if enriched.keyword_matched:
            await ctx["redis"].xadd(
                "posts:matched",
                {
                    "post_id": str(stored.id),
                    "platform": enriched.platform,
                    "keyword": enriched.keyword_matched,
                },
                maxlen=10000,
            )
            logger.info("post_published_matched_stream", keyword=enriched.keyword_matched)

        async with async_session_factory() as session:
            collector_repo = CollectorRepository(session)
            status = await collector_repo.get_status(enriched.platform)
            if status:
                status.posts_collected += 1
                session.add(status)
                await session.commit()

        return {
            "status": "processed",
            "post_id": str(stored.id),
            "matched_keywords": [enriched.keyword_matched] if enriched.keyword_matched else [],
        }

    except Exception:
        logger.exception("post_processing_failed", platform=post_data.get("platform"))
        return {"status": "error", "platform_id": post_data.get("platform_id"), "error": "processing_failed"}


async def dedup_post(ctx: dict, post: SocialPost) -> bool:
    checker = DedupChecker(redis_client=ctx.get("redis"))
    return await checker.is_duplicate(post)


async def keyword_matching(ctx: dict, post: SocialPost) -> list[str]:
    from shared.models import KeywordConfig

    engine: KeywordEngine = ctx["kw_engine"]
    config = KeywordConfig(keywords=[], match_type="partial")
    matched = engine.match_keywords(post.text, config)
    if matched:
        logger.debug("keywords_matched", keywords=matched, platform=post.platform)
    return matched


async def enrich_post(ctx: dict, post: SocialPost) -> SocialPost:
    import re
    import unicodedata

    text = unicodedata.normalize("NFKC", post.text)
    text = re.sub(r"\s+", " ", text).strip()

    hashtags = re.findall(r"#(\w+)", text)
    mentions = re.findall(r"@(\w+)", text)

    raw_data = post.raw_data if hasattr(post, "raw_data") and post.raw_data else {}
    raw_data["hashtags"] = hashtags
    raw_data["mentions"] = mentions

    lang = "unknown"
    if re.search(r"[а-яА-Я]", text):
        lang = "ru"
    elif re.search(r"[ぁ-んァ-ン]", text):
        lang = "ja"
    elif re.search(r"[一-龥]", text):
        lang = "zh"
    elif re.search(r"[a-zA-Z]", text):
        lang = "en"
    raw_data["detected_language"] = lang

    enriched = post.model_copy(update={"raw_data": raw_data})

    return enriched


async def process_health(ctx: dict, health_data: dict) -> None:
    logger.info("processing_health_report", platform=health_data.get("platform"))
    try:
        status = CollectorStatus(
            platform=health_data["platform"],
            is_running=health_data.get("is_running", True),
            last_run_at=datetime.fromisoformat(health_data["last_run_at"])
            if health_data.get("last_run_at")
            else datetime.utcnow(),
            posts_collected=health_data.get("posts_collected", 0),
            errors=health_data.get("errors", 0),
            health=health_data.get("health", "healthy"),
        )
        async with async_session_factory() as session:
            repo = CollectorRepository(session)
            await repo.upsert_status(status)
            logger.info("collector_status_updated", platform=status.platform, health=status.health)
    except Exception:
        logger.exception("health_processing_failed", platform=health_data.get("platform"))


class WorkerSettings(ArqWorkerSettings):
    functions: list = [process_post, process_health]
    redis_settings: dict[str, Any] = {"redis_url": str(settings.REDIS_URL)}
    on_startup: Any = startup
    on_shutdown: Any = shutdown
    poll_delay: float = 0.5
    max_jobs: int = 10
