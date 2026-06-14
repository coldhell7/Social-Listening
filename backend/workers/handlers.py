from __future__ import annotations

import json
from typing import Any

import structlog

logger = structlog.get_logger(__name__)


async def process_post_stream(message: dict) -> None:
    stream_data = message.get("data") or message
    if isinstance(stream_data, str):
        try:
            stream_data = json.loads(stream_data)
        except json.JSONDecodeError:
            logger.error("invalid_json_in_post_stream", raw=stream_data)
            return

    logger.info("post_stream_message_received", platform=stream_data.get("platform"))
    from backend.workers.main import process_post

    ctx: dict[str, Any] = {}
    result = await process_post(ctx, stream_data)
    logger.info("post_stream_processed", result=result.get("status"))


async def process_health_stream(message: dict) -> None:
    stream_data = message.get("data") or message
    if isinstance(stream_data, str):
        try:
            stream_data = json.loads(stream_data)
        except json.JSONDecodeError:
            logger.error("invalid_json_in_health_stream", raw=stream_data)
            return

    logger.info("health_stream_message_received", platform=stream_data.get("platform"))
    from backend.workers.main import process_health

    ctx: dict[str, Any] = {}
    await process_health(ctx, stream_data)
