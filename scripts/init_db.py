#!/usr/bin/env python3
from __future__ import annotations

import asyncio
import sys

import structlog
from sqlalchemy import text

from backend.core.models.collector import CollectorStatus
from backend.core.models.post import SocialPost
from backend.database.session import Base, async_session_factory, engine

logger = structlog.get_logger(__name__)

PLATFORMS = ["telegram", "twitter", "instagram", "linkedin"]


async def init_database() -> None:
    logger.info("creating_tables")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    logger.info("tables_created")

    async with async_session_factory() as session:
        for platform in PLATFORMS:
            result = await session.execute(
                text("SELECT 1 FROM collector_status WHERE platform = :platform"),
                {"platform": platform},
            )
            exists = result.scalar_one_or_none()
            if not exists:
                status = CollectorStatus(
                    platform=platform,
                    is_running=False,
                    posts_collected=0,
                    errors=0,
                    health="unknown",
                )
                session.add(status)
                logger.info("initialized_collector_status", platform=platform)
            else:
                logger.info("collector_status_already_exists", platform=platform)

        await session.commit()

    logger.info("database_initialization_complete")


def main() -> None:
    asyncio.run(init_database())


if __name__ == "__main__":
    sys.exit(main())
