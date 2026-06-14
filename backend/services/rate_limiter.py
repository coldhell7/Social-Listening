from __future__ import annotations

import asyncio
import time
from typing import Any

import structlog
from redis.asyncio import Redis

from shared.config import settings

logger = structlog.get_logger(__name__)

TOKEN_BUCKET_SCRIPT = """
local key = KEYS[1]
local max_tokens = tonumber(ARGV[1])
local refill_rate = tonumber(ARGV[2])
local tokens_requested = tonumber(ARGV[3])
local now = tonumber(ARGV[4])

local data = redis.call('get', key)
local tokens, last_refill

if data then
    local decoded = cjson.decode(data)
    tokens = decoded.tokens
    last_refill = decoded.last_refill
else
    tokens = max_tokens
    last_refill = now
end

local elapsed = math.max(0, now - last_refill)
local refill = elapsed * refill_rate
tokens = math.min(max_tokens, tokens + refill)

if tokens >= tokens_requested then
    tokens = tokens - tokens_requested
    redis.call('setex', key, 10, cjson.encode({tokens = tokens, last_refill = now}))
    return {1, tokens}
else
    local wait_time = (tokens_requested - tokens) / refill_rate
    redis.call('setex', key, 10, cjson.encode({tokens = tokens, last_refill = now}))
    return {0, wait_time}
end
"""


class TokenBucketRateLimiter:
    def __init__(
        self,
        redis_client: Redis | None = None,
        default_max_tokens: int = 10,
        default_refill_rate: float = 1.0,
    ) -> None:
        self._redis = redis_client
        self._default_max_tokens = default_max_tokens
        self._default_refill_rate = default_refill_rate
        self._in_memory_buckets: dict[str, dict[str, float]] = {}
        self._lock = asyncio.Lock()
        self._lua_script: Any = None

    async def _get_redis(self) -> Redis:
        if self._redis is None:
            self._redis = Redis.from_url(str(settings.REDIS_URL), decode_responses=True)
        return self._redis

    async def _load_script(self) -> Any:
        if self._lua_script is None:
            redis_client = await self._get_redis()
            self._lua_script = redis_client.register_script(TOKEN_BUCKET_SCRIPT)
        return self._lua_script

    def _get_limits(self, platform: str) -> tuple[int, float]:
        limits = {
            "twitter": (15, 0.5),
            "telegram": (30, 2.0),
            "instagram": (10, 0.3),
            "linkedin": (10, 0.3),
        }
        return limits.get(platform, (self._default_max_tokens, self._default_refill_rate))

    async def acquire(self, platform: str, tokens: int = 1) -> None:
        max_tokens, refill_rate = self._get_limits(platform)

        try:
            await self._acquire_redis(platform, max_tokens, refill_rate, tokens)
        except Exception:
            logger.warning("redis_rate_limiter_failed_falling_back_to_in_memory", platform=platform)
            await self._acquire_in_memory(platform, max_tokens, refill_rate, tokens)

    async def _acquire_redis(
        self, platform: str, max_tokens: int, refill_rate: float, tokens: int
    ) -> None:
        script = await self._load_script()
        redis_client = await self._get_redis()
        key = f"ratelimit:{platform}"
        now = time.time()

        result = await script(
            keys=[key],
            args=[max_tokens, refill_rate, tokens, now],
        )
        allowed, wait_time = result[0], result[1]

        if not allowed:
            logger.debug("rate_limit_waiting", platform=platform, wait_seconds=wait_time)
            await asyncio.sleep(wait_time)
            await self._acquire_redis(platform, max_tokens, refill_rate, tokens)

    async def _acquire_in_memory(
        self, platform: str, max_tokens: int, refill_rate: float, tokens: int
    ) -> None:
        async with self._lock:
            now = time.time()
            bucket = self._in_memory_buckets.get(platform, {
                "tokens": float(max_tokens),
                "last_refill": now,
            })

            elapsed = max(0.0, now - bucket["last_refill"])
            refill = elapsed * refill_rate
            bucket["tokens"] = min(float(max_tokens), bucket["tokens"] + refill)
            bucket["last_refill"] = now

            if bucket["tokens"] >= tokens:
                bucket["tokens"] -= tokens
                self._in_memory_buckets[platform] = bucket
            else:
                wait_time = (tokens - bucket["tokens"]) / refill_rate if refill_rate > 0 else 1.0
                self._in_memory_buckets[platform] = bucket
                logger.debug("in_memory_rate_limit_waiting", platform=platform, wait_seconds=wait_time)
                await asyncio.sleep(wait_time)
                await self._acquire_in_memory(platform, max_tokens, refill_rate, tokens)
