from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone
from typing import Any

import structlog
from redis.asyncio import Redis
from telegram import Update
from telegram.ext import Application, CommandHandler, ContextTypes

from shared.config import settings

logger = structlog.get_logger(__name__)

PLATFORM_EMOJIS = {
    "telegram": "✈️",
    "twitter": "𝕏",
    "instagram": "📷",
    "linkedin": "💼",
}

STREAM_KEY = "posts:matched"
STREAM_GROUP = "bot:notifications"
STREAM_CONSUMER = "bot:worker"
POLL_INTERVAL = 5.0


def format_post(post_data: dict) -> str:
    platform = post_data.get("platform", "unknown")
    emoji = PLATFORM_EMOJIS.get(platform, "🔔")
    keyword = post_data.get("keyword", "N/A")
    author = post_data.get("author", "Unknown")
    text = post_data.get("text", "")[:200]
    url = post_data.get("url", "")
    likes = post_data.get("likes", 0)
    shares = post_data.get("shares", 0)
    comments = post_data.get("comments", 0)
    published = post_data.get("published_at", "")

    if published and isinstance(published, str):
        try:
            dt = datetime.fromisoformat(published)
            published = dt.strftime("%Y-%m-%d %H:%M UTC")
        except (ValueError, TypeError):
            published = str(published)

    lines = [
        f"{emoji} New Post Found!",
        "",
        f"Platform: {platform}",
        f"Keyword: {keyword}",
        f"Author: {author}",
        f"{text}{'...' if len(post_data.get('text', '')) > 200 else ''}",
        f"{url}",
        f"❤️ {likes}  \U0001f504 {shares}  \U0001f4ac {comments}",
        f"🕐 {published}",
    ]
    return "\n".join(lines)


class NotificationBot:
    def __init__(self, redis_client: Redis | None = None) -> None:
        self._redis = redis_client
        self._application: Application | None = None
        self._running = False

    async def _get_redis(self) -> Redis:
        if self._redis is None:
            self._redis = Redis.from_url(str(settings.REDIS_URL), decode_responses=True)
        return self._redis

    async def start_command(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        await update.message.reply_text(
            "Welcome to Social Listening Bot!\n\n"
            "I will notify you when new posts matching your keywords are found.\n\n"
            "Commands:\n"
            "/start - Show this message\n"
            "/help - Show help\n"
            "/status - Show collector statuses\n"
            "/stats - Show today's statistics"
        )

    async def help_command(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        await update.message.reply_text(
            "Social Listening Bot - Help\n\n"
            "This bot monitors social media platforms for posts matching configured keywords.\n"
            "When a match is found, it sends a notification here.\n\n"
            "Available commands:\n"
            "/status - Check the health status of all collectors\n"
            "/stats - View collected posts statistics for today"
        )

    async def status_command(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        from backend.database.repositories import CollectorRepository
        from backend.database.session import async_session_factory

        async with async_session_factory() as session:
            repo = CollectorRepository(session)
            statuses = await repo.list_statuses()

        if not statuses:
            await update.message.reply_text("No collector status information available.")
            return

        lines = ["Collector Statuses:\n"]
        for s in statuses:
            status_icon = "🟢" if s.is_running else "🔴"
            health_icon = "✅" if s.health == "healthy" else "⚠️" if s.health == "degraded" else "❌"
            lines.append(
                f"{status_icon} {s.platform}: {health_icon} {s.health}\n"
                f"   Posts: {s.posts_collected} | Errors: {s.errors}"
            )
        await update.message.reply_text("\n".join(lines))

    async def stats_command(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        from backend.database.repositories import PostRepository
        from backend.database.session import async_session_factory

        async with async_session_factory() as session:
            repo = PostRepository(session)
            raw = await repo.get_analytics_summary(days=1)

        lines = [
            "Today's Statistics:\n",
            f"Total Posts: {raw['total_posts']}",
            f"Top Keywords: {', '.join(raw['top_keywords'][:5]) or 'None'}",
            f"Top Authors: {', '.join(raw['top_authors'][:5]) or 'None'}",
        ]
        await update.message.reply_text("\n".join(lines))

    async def poll_matched_posts(self) -> None:
        redis_client = await self._get_redis()
        chat_id = settings.TELEGRAM_CHAT_ID

        if not chat_id:
            logger.error("telegram_chat_id_not_configured")
            return

        try:
            await redis_client.xgroup_create(
                STREAM_KEY, STREAM_GROUP, id="0", mkstream=True
            )
        except Exception:
            logger.debug("consumer_group_already_exists")

        while self._running:
            try:
                results = await redis_client.xreadgroup(
                    groupname=STREAM_GROUP,
                    consumername=STREAM_CONSUMER,
                    streams={STREAM_KEY: ">"},
                    count=10,
                    block=1000,
                )

                for stream_name, messages in results:
                    for msg_id, msg_data in messages:
                        post_data = {k: v for k, v in msg_data.items()}
                        formatted = format_post(post_data)
                        await self._send_notification(chat_id, formatted)
                        await redis_client.xack(STREAM_KEY, STREAM_GROUP, msg_id)

            except Exception:
                logger.exception("error_polling_matched_posts")

            await asyncio.sleep(POLL_INTERVAL)

    async def _send_notification(self, chat_id: str, message: str) -> None:
        if not self._application:
            logger.error("application_not_initialized")
            return
        try:
            await self._application.bot.send_message(
                chat_id=chat_id,
                text=message,
                parse_mode="HTML",
                disable_web_page_preview=True,
            )
            logger.debug("notification_sent", chat_id=chat_id)
        except Exception:
            logger.exception("failed_to_send_notification", chat_id=chat_id)

    async def run(self) -> None:
        token = settings.TELEGRAM_BOT_TOKEN
        if not token:
            logger.error("telegram_bot_token_not_configured")
            return

        self._application = Application.builder().token(token).build()

        self._application.add_handler(CommandHandler("start", self.start_command))
        self._application.add_handler(CommandHandler("help", self.help_command))
        self._application.add_handler(CommandHandler("status", self.status_command))
        self._application.add_handler(CommandHandler("stats", self.stats_command))

        self._running = True

        async def polling_wrapper() -> None:
            async with self._application:
                await self._application.start()
                poll_task = asyncio.create_task(self.poll_matched_posts())
                await asyncio.gather(
                    poll_task,
                    self._application.updater.start_polling(),
                )

        await polling_wrapper()

    async def stop(self) -> None:
        self._running = False
        if self._application:
            await self._application.stop()
            await self._application.shutdown()


async def main() -> None:
    bot = NotificationBot()
    try:
        await bot.run()
    except KeyboardInterrupt:
        logger.info("bot_shutdown_by_keyboard_interrupt")
        await bot.stop()


if __name__ == "__main__":
    asyncio.run(main())
