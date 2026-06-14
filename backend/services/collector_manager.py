from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any

import structlog
from redis.asyncio import Redis

from backend.database.repositories import CollectorRepository
from backend.database.session import async_session_factory
from shared.config import settings
from shared.models import CollectorStatus

logger = structlog.get_logger(__name__)

COLLECTOR_CONFIG_KEY = "collector:config:"
COLLECTOR_COMMAND_KEY = "collector:command:"
PLATFORMS = ["telegram", "twitter", "instagram", "linkedin"]


class CollectorManager:
    def __init__(self, redis_client: Redis | None = None) -> None:
        self._redis = redis_client

    async def _get_redis(self) -> Redis:
        if self._redis is None:
            self._redis = Redis.from_url(str(settings.REDIS_URL), decode_responses=True)
        return self._redis

    async def start_collector(self, platform: str) -> None:
        redis_client = await self._get_redis()
        await redis_client.publish(
            f"{COLLECTOR_COMMAND_KEY}{platform}",
            json.dumps({"action": "start", "timestamp": datetime.now(timezone.utc).isoformat()}),
        )
        await redis_client.set(
            f"{COLLECTOR_CONFIG_KEY}{platform}",
            json.dumps({"is_running": True}),
        )
        async with async_session_factory() as session:
            repo = CollectorRepository(session)
            existing = await repo.get_status(platform)
            if existing:
                existing.is_running = True
                existing.health = "healthy"
                session.add(existing)
                await session.commit()
        logger.info("collector_started", platform=platform)

    async def stop_collector(self, platform: str) -> None:
        redis_client = await self._get_redis()
        await redis_client.publish(
            f"{COLLECTOR_COMMAND_KEY}{platform}",
            json.dumps({"action": "stop", "timestamp": datetime.now(timezone.utc).isoformat()}),
        )
        await redis_client.set(
            f"{COLLECTOR_CONFIG_KEY}{platform}",
            json.dumps({"is_running": False}),
        )
        async with async_session_factory() as session:
            repo = CollectorRepository(session)
            existing = await repo.get_status(platform)
            if existing:
                existing.is_running = False
                session.add(existing)
                await session.commit()
        logger.info("collector_stopped", platform=platform)

    async def restart_collector(self, platform: str) -> None:
        await self.stop_collector(platform)
        await self.start_collector(platform)
        logger.info("collector_restarted", platform=platform)

    async def get_status(self, platform: str) -> CollectorStatus | None:
        async with async_session_factory() as session:
            repo = CollectorRepository(session)
            return await repo.get_status(platform)

    async def list_statuses(self) -> list[CollectorStatus]:
        async with async_session_factory() as session:
            repo = CollectorRepository(session)
            statuses = await repo.list_statuses()
            return statuses

    async def get_config(self, platform: str) -> dict[str, Any]:
        redis_client = await self._get_redis()
        raw = await redis_client.get(f"{COLLECTOR_CONFIG_KEY}{platform}")
        if raw:
            return json.loads(raw)
        return {"is_running": False}

    async def set_config(self, platform: str, config: dict[str, Any]) -> None:
        redis_client = await self._get_redis()
        await redis_client.set(
            f"{COLLECTOR_CONFIG_KEY}{platform}",
            json.dumps(config),
        )
        logger.info("collector_config_updated", platform=platform, config=config)
