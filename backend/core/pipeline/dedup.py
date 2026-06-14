from __future__ import annotations

import re
from collections.abc import AsyncGenerator, Callable
from contextlib import AbstractAsyncContextManager, asynccontextmanager
from datetime import timedelta
from hashlib import sha256

import structlog
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database.repositories import PostRepository
from backend.database.session import async_session_factory
from shared.config import settings
from shared.models import SocialPost

logger = structlog.get_logger(__name__)

REDIS_DEDUP_PREFIX = "dedup:"
DEDUP_TTL_SECONDS = int(timedelta(days=7).total_seconds())


def normalize_text(text: str) -> str:
    normalized = text.lower().strip()
    normalized = re.sub(r"[^\w\s]", "", normalized)
    normalized = re.sub(r"\s+", " ", normalized)
    return normalized


def compute_content_hash(text: str) -> str:
    normalized = normalize_text(text)
    return sha256(normalized.encode("utf-8")).hexdigest()


def compute_url_hash(url: str) -> str:
    normalized = url.lower().strip()
    return sha256(normalized.encode("utf-8")).hexdigest()


@asynccontextmanager
async def _default_session() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_factory() as session:
        yield session


SessionFactory = Callable[[], AbstractAsyncContextManager[AsyncSession]]


class DedupChecker:
    def __init__(
        self,
        redis_client: Redis | None = None,
        session_factory: SessionFactory | None = None,
    ) -> None:
        self._redis = redis_client
        self._local_cache: set[str] = set()
        self._session_factory = session_factory or _default_session

    async def _get_redis(self) -> Redis:
        if self._redis is None:
            self._redis = Redis.from_url(str(settings.REDIS_URL), decode_responses=True)
        return self._redis

    async def is_duplicate(self, post: SocialPost) -> bool:
        if post.platform_id:
            key = f"{REDIS_DEDUP_PREFIX}platform_id:{post.platform}:{post.platform_id}"
            if await self._check_key(key):
                logger.debug("duplicate_by_platform_id", platform_id=post.platform_id)
                return True
            async with self._session_factory() as session:
                repo = PostRepository(session)
                existing = await repo.get_by_platform_id(post.platform, post.platform_id)
                if existing:
                    await self._mark_key(key)
                    return True

        if post.url:
            url_hash = compute_url_hash(post.url)
            key = f"{REDIS_DEDUP_PREFIX}url_hash:{url_hash}"
            if await self._check_key(key):
                logger.debug("duplicate_by_url_hash", url_hash=url_hash)
                return True
            async with self._session_factory() as session:
                repo = PostRepository(session)
                existing = await repo.get_by_url_hash(url_hash)
                if existing:
                    await self._mark_key(key)
                    return True

        if post.text:
            content_hash = compute_content_hash(post.text)
            key = f"{REDIS_DEDUP_PREFIX}content_hash:{content_hash}"
            if await self._check_key(key):
                logger.debug("duplicate_by_content_hash", content_hash=content_hash)
                return True
            async with self._session_factory() as session:
                repo = PostRepository(session)
                existing = await repo.get_by_content_hash(content_hash)
                if existing:
                    await self._mark_key(key)
                    return True

        return False

    async def mark_as_seen(self, post: SocialPost) -> None:
        keys: list[str] = []

        if post.platform_id:
            keys.append(f"{REDIS_DEDUP_PREFIX}platform_id:{post.platform}:{post.platform_id}")

        if post.url:
            url_hash = compute_url_hash(post.url)
            keys.append(f"{REDIS_DEDUP_PREFIX}url_hash:{url_hash}")

        if post.text:
            content_hash = compute_content_hash(post.text)
            keys.append(f"{REDIS_DEDUP_PREFIX}content_hash:{content_hash}")

        if not keys:
            return

        redis_client = await self._get_redis()
        for key in keys:
            await redis_client.setex(key, DEDUP_TTL_SECONDS, "1")
            self._local_cache.add(key)

        logger.debug("post_marked_as_seen", keys_count=len(keys))

    async def clear_expired(self) -> None:
        redis_client = await self._get_redis()
        keys_to_check = list(self._local_cache)
        for key in keys_to_check:
            exists = await redis_client.exists(key)
            if not exists:
                self._local_cache.discard(key)
        logger.debug("expired_dedup_keys_cleaned", remaining=len(self._local_cache))

    async def _check_key(self, key: str) -> bool:
        if key in self._local_cache:
            return True
        redis_client = await self._get_redis()
        exists = await redis_client.exists(key)
        if exists:
            self._local_cache.add(key)
        return bool(exists)

    async def _mark_key(self, key: str) -> None:
        redis_client = await self._get_redis()
        await redis_client.setex(key, DEDUP_TTL_SECONDS, "1")
        self._local_cache.add(key)
