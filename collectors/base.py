from __future__ import annotations

import asyncio
import re
import time
from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from datetime import datetime
from typing import Any

import structlog
from redis.asyncio import Redis

from shared.models import KeywordConfig, SocialPost

import backend.core.keyword.engine as kw_engine

log = structlog.get_logger()


class TokenBucket:
    def __init__(self, max_tokens: int = 10, refill_rate: float = 1.0) -> None:
        self.max_tokens = max_tokens
        self.refill_rate = refill_rate
        self.tokens = float(max_tokens)
        self.last_refill = time.monotonic()

    def _refill(self) -> None:
        now = time.monotonic()
        elapsed = now - self.last_refill
        self.tokens = min(self.max_tokens, self.tokens + elapsed * self.refill_rate)
        self.last_refill = now

    async def acquire(self) -> None:
        while True:
            self._refill()
            if self.tokens >= 1.0:
                self.tokens -= 1.0
                return
            wait = (1.0 - self.tokens) / self.refill_rate
            await asyncio.sleep(max(wait, 0.01))


class KeywordEngine:
    """Thin wrapper around backend.core.keyword.engine.KeywordEngine.

    Provides backward-compatible .matches() and .filter() methods.
    """

    def __init__(self, config: KeywordConfig | None = None) -> None:
        self.config = config or KeywordConfig(keywords=[])
        self._engine = kw_engine.KeywordEngine()

    def matches(self, text: str | None) -> str | None:
        if not text:
            return None
        matched = self._engine.match_keywords(text, self.config)
        return matched[0] if matched else None

    def filter(self, items: list[dict[str, Any]], text_field: str = "text") -> list[tuple[Any, str]]:
        results: list[tuple[Any, str]] = []
        for item in items:
            text = item.get(text_field)
            matched = self.matches(text)
            if matched:
                results.append((item, matched))
        return results


class BaseCollector(ABC):
    def __init__(
        self,
        config: KeywordConfig,
        redis_url: str = "redis://localhost:6379/0",
        poll_interval: int = 60,
        max_tokens: int = 10,
        refill_rate: float = 1.0,
        proxy: dict | None = None,
    ) -> None:
        self._config = config
        self._redis_url = redis_url
        self.poll_interval = poll_interval
        self.running = False
        self.metrics: dict[str, Any] = {
            "posts_collected": 0,
            "errors": 0,
            "last_run": None,
        }
        self._redis: Redis | None = None
        self._rate_limiter = TokenBucket(max_tokens, refill_rate)
        self._backoff = 1.0
        self._backoff_max = 60.0
        self._keyword_engine = KeywordEngine(config)
        self._logger = log.bind(platform=self.platform)
        self._proxy = proxy or {}

    @property
    @abstractmethod
    def platform(self) -> str: ...

    @property
    async def redis(self) -> Redis:
        if self._redis is None:
            self._redis = Redis.from_url(self._redis_url, decode_responses=True)
        return self._redis

    async def start(self) -> None:
        self.running = True
        self._logger.info("collector_started")
        while self.running:
            try:
                async for post in self.collect():
                    if not self.running:
                        break
                    await self.publish_post(post)
                self._backoff = 1.0
                self.metrics["last_run"] = datetime.utcnow()
            except asyncio.CancelledError:
                self._logger.info("collector_cancelled")
                break
            except Exception:
                self.metrics["errors"] += 1
                self._logger.exception("collect_error")
                await self._exponential_backoff()
                continue
            if self.running:
                await asyncio.sleep(self.poll_interval)
        self._logger.info("collector_stopped")

    async def stop(self) -> None:
        self.running = False
        if self._redis is not None:
            await self._redis.close()
            self._redis = None

    @abstractmethod
    async def collect(self) -> AsyncIterator[SocialPost]: ...

    async def publish_post(self, post: SocialPost) -> None:
        redis = await self.redis
        data = post.model_dump()
        data["published_at"] = data["published_at"].isoformat()
        data["collected_at"] = data["collected_at"].isoformat()
        # Use consumer group stream for reliable delivery
        stream = "posts:incoming"
        await redis.xadd(stream, data, maxlen=10000)
        # Ensure consumer group exists (idempotent)
        try:
            await redis.xgroup_create(stream, "workers", mkstream=True)
        except Exception:
            pass  # Group already exists
        self.metrics["posts_collected"] += 1
        self._logger.debug("post_published", platform_id=post.platform_id, keyword=post.keyword_matched)

    async def report_health(self, status: str = "healthy") -> None:
        redis = await self.redis
        await redis.xadd(
            "collector:health",
            {
                "platform": self.platform,
                "status": status,
                "is_running": str(self.running),
                "posts_collected": str(self.metrics["posts_collected"]),
                "errors": str(self.metrics["errors"]),
                "last_run": str(self.metrics["last_run"] or ""),
                "timestamp": datetime.utcnow().isoformat(),
            },
            maxlen=1000,
        )

    @property
    def proxy_url(self) -> str | None:
        proto = self._proxy.get("protocol", "")
        if proto in ("http", "https", "socks5", "socks5h"):
            addr = self._proxy.get("address", "")
            port = self._proxy.get("port", 0)
            username = self._proxy.get("username")
            password = self._proxy.get("password")
            url = f"{proto}://"
            if username and password:
                url += f"{username}:{password}@"
            elif username:
                url += f"{username}@"
            url += f"{addr}:{port}"
            return url
        return None

    @property
    def proxy_playwright(self) -> dict | None:
        proto = self._proxy.get("protocol", "")
        if proto in ("http", "https", "socks5", "socks5h"):
            addr = self._proxy.get("address", "")
            port = self._proxy.get("port", 0)
            cfg: dict = {"server": f"{proto}://{addr}:{port}"}
            if self._proxy.get("username"):
                cfg["username"] = self._proxy["username"]
            if self._proxy.get("password"):
                cfg["password"] = self._proxy["password"]
            return cfg
        return None

    async def _exponential_backoff(self) -> None:
        delay = min(self._backoff, self._backoff_max)
        self._logger.warning("exponential_backoff", delay_seconds=delay)
        await asyncio.sleep(delay)
        self._backoff = min(self._backoff * 2, self._backoff_max)
