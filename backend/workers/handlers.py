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


async def stream_consumer(ctx: dict) -> None:
    """Continuously read from Redis consumer groups and process messages.

    Reads from 'posts:incoming' and 'collector:health' streams using
    consumer groups for reliable delivery.
    """
    redis = ctx.get("redis")
    if not redis:
        logger.error("stream_consumer_no_redis")
        return

    consumer_name = f"worker-{id(ctx)}"
    streams = {
        "posts:incoming": ">",
        "collector:health": ">",
    }

    # Ensure consumer groups exist
    for stream in streams:
        try:
            await redis.xgroup_create(stream, "workers", mkstream=True)
        except Exception:
            pass  # Already exists

    logger.info("stream_consumer_started", streams=list(streams.keys()), consumer=consumer_name)

    while True:
        try:
            results = await redis.xreadgroup(
                "workers", consumer_name, streams, count=10, block=5000
            )
            for stream_name, messages in results:
                for msg_id, msg_data in messages:
                    try:
                        data = {k: v for k, v in msg_data.items()}
                        if stream_name == "posts:incoming":
                            await process_post_stream({"data": data})
                        elif stream_name == "collector:health":
                            await process_health_stream({"data": data})
                        # Acknowledge message
                        await redis.xack(stream_name, "workers", msg_id)
                    except Exception:
                        logger.exception(
                            "stream_message_failed",
                            stream=stream_name,
                            msg_id=msg_id,
                        )
        except Exception:
            logger.exception("stream_consumer_error")
            import asyncio
            await asyncio.sleep(1)
