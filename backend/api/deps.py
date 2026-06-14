from __future__ import annotations

from collections.abc import AsyncGenerator
from typing import AsyncIterator

import structlog
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.keyword.engine import KeywordEngine
from backend.database.repositories import CollectorRepository, PostRepository
from backend.database.session import async_session_factory
from shared.config import Settings, settings as app_settings

logger = structlog.get_logger(__name__)

_redis: Redis | None = None
_settings: Settings | None = None


async def get_settings() -> Settings:
    global _settings
    if _settings is None:
        _settings = app_settings
    return _settings


async def get_redis() -> AsyncIterator[Redis]:
    global _redis
    if _redis is None:
        _redis = Redis.from_url(str(app_settings.REDIS_URL), decode_responses=True)
    try:
        yield _redis
    except Exception:
        logger.exception("redis_connection_error")
        raise


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    session = async_session_factory()
    try:
        yield session
    except Exception:
        await session.rollback()
        raise
    finally:
        await session.close()


async def get_post_repo(session: AsyncSession = None) -> PostRepository:
    if session is None:
        async with async_session_factory() as sess:
            return PostRepository(sess)
    return PostRepository(session)


async def get_collector_repo(session: AsyncSession = None) -> CollectorRepository:
    if session is None:
        async with async_session_factory() as sess:
            return CollectorRepository(sess)
    return CollectorRepository(session)


async def get_keyword_engine() -> KeywordEngine:
    return KeywordEngine()
