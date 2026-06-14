from __future__ import annotations

import asyncio
import os
from collections.abc import AsyncIterator
from datetime import datetime, timezone
from typing import Any

import structlog
from telethon import TelegramClient
from telethon.errors import FloodWaitError, RPCError
from telethon.tl.types import Message, User, Channel

from shared.models import KeywordConfig, SocialPost

from ..base import BaseCollector

log = structlog.get_logger()


class TelegramCollector(BaseCollector):
    def __init__(
        self,
        config: KeywordConfig,
        api_id: int,
        api_hash: str,
        phone: str,
        channels: list[str],
        redis_url: str = "redis://localhost:6379/0",
        poll_interval: int = 30,
    ) -> None:
        super().__init__(config, redis_url=redis_url, poll_interval=poll_interval)
        self.api_id = api_id
        self.api_hash = api_hash
        self.phone = phone
        self.channels = channels
        self._client: TelegramClient | None = None
        self._last_message_ids: dict[str, int] = {}
        self._session_dir = os.path.join(
            os.path.dirname(os.path.abspath(__file__)),
            "sessions",
        )
        os.makedirs(self._session_dir, exist_ok=True)

    @property
    def platform(self) -> str:
        return "telegram"

    async def _get_client(self) -> TelegramClient:
        if self._client is None or not self._client.is_connected():
            session_path = os.path.join(self._session_dir, f"telegram_{self.phone}")
            self._client = TelegramClient(session_path, self.api_id, self.api_hash)
            await self._client.start(phone=self.phone)
            self._logger.info("telegram_client_connected")
        return self._client

    async def _disconnect_client(self) -> None:
        if self._client is not None:
            try:
                await self._client.disconnect()
            except Exception:
                pass
            self._client = None

    async def collect(self) -> AsyncIterator[SocialPost]:
        await self._rate_limiter.acquire()
        client = await self._get_client()

        for channel_username in self.channels:
            await self._rate_limiter.acquire()
            try:
                entity = await client.get_entity(channel_username)
                limit = 100
                min_id = self._last_message_ids.get(channel_username, 0)

                self._logger.debug(
                    "fetching_channel_messages",
                    channel=channel_username,
                    limit=limit,
                    min_id=min_id,
                )

                async for message in client.iter_messages(
                    entity,
                    limit=limit,
                    min_id=min_id if min_id > 0 else 0,
                ):
                    if not self.running:
                        return
                    if not isinstance(message, Message) or not message.text:
                        continue

                    matched_keyword = self._keyword_engine.matches(message.text)
                    if matched_keyword is None:
                        continue

                    post = self._message_to_post(message, channel_username, matched_keyword)
                    if post is not None:
                        yield post

                if min_id == 0:
                    async for message in client.iter_messages(entity, limit=1):
                        if isinstance(message, Message):
                            self._last_message_ids[channel_username] = message.id

            except FloodWaitError as e:
                self._logger.warning(
                    "flood_wait",
                    channel=channel_username,
                    seconds=e.seconds,
                )
                await asyncio.sleep(e.seconds)
            except RPCError as e:
                self._logger.error(
                    "telegram_rpc_error",
                    channel=channel_username,
                    error=str(e),
                )
            except ValueError as e:
                self._logger.error(
                    "channel_not_found",
                    channel=channel_username,
                    error=str(e),
                )

    def _message_to_post(
        self,
        message: Message,
        channel_username: str,
        matched_keyword: str,
    ) -> SocialPost | None:
        try:
            author = ""
            if message.sender:
                if isinstance(message.sender, User):
                    author = (
                        message.sender.username
                        or f"{message.sender.first_name or ''} {message.sender.last_name or ''}".strip()
                    )
                elif isinstance(message.sender, Channel):
                    author = message.sender.username or message.sender.title or ""

            published_at = message.date.replace(tzinfo=timezone.utc) if message.date else datetime.now(timezone.utc)

            post = SocialPost(
                platform="telegram",
                platform_id=str(message.id),
                author=author or channel_username,
                text=message.text or "",
                url=f"https://t.me/{channel_username}/{message.id}",
                published_at=published_at,
                keyword_matched=matched_keyword,
            )

            self._last_message_ids[channel_username] = max(
                self._last_message_ids.get(channel_username, 0),
                message.id,
            )

            return post
        except Exception:
            self._logger.exception("failed_to_convert_message")
            return None

    async def stop(self) -> None:
        await super().stop()
        await self._disconnect_client()
