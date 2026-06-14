from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from datetime import datetime, timezone
from typing import Any

import structlog
import twscrape
from twscrape.models import Tweet

from shared.models import KeywordConfig, SocialPost

from ..base import BaseCollector

log = structlog.get_logger()


class TwitterCollector(BaseCollector):
    def __init__(
        self,
        config: KeywordConfig,
        keywords: list[str],
        username: str,
        password: str,
        email: str = "",
        redis_url: str = "redis://localhost:6379/0",
        poll_interval: int = 120,
    ) -> None:
        super().__init__(config, redis_url=redis_url, poll_interval=poll_interval)
        self.search_keywords = keywords or config.keywords
        self.username = username
        self.password = password
        self.email = email
        self._api: twscrape.API | None = None
        self._seen_ids: set[int] = set()
        self._since_id: int | None = None

    @property
    def platform(self) -> str:
        return "twitter"

    async def _get_api(self) -> twscrape.API:
        if self._api is None:
            self._api = twscrape.API()
            await self._api.pool.add_account(
                self.username,
                self.password,
                self.email,
                self.email,
            )
            await self._api.pool.login_all()
            self._logger.info("twitter_api_initialized")
        return self._api

    async def collect(self) -> AsyncIterator[SocialPost]:
        await self._rate_limiter.acquire()
        try:
            api = await self._get_api()

            for keyword in self.search_keywords:
                if not self.running:
                    return

                await self._rate_limiter.acquire()
                query = f"({keyword}) lang:en -filter:retweets"

                if self._since_id:
                    query += f" since_id:{self._since_id}"

                self._logger.debug("searching_twitter", keyword=keyword)

                try:
                    async for tweet in api.search(query, limit=50):
                        if not self.running:
                            return
                        if not isinstance(tweet, Tweet):
                            continue
                        if tweet.id in self._seen_ids:
                            continue

                        self._seen_ids.add(tweet.id)
                        if self._since_id is None or tweet.id > self._since_id:
                            self._since_id = tweet.id

                        matched_keyword = self._keyword_engine.matches(tweet.rawContent)
                        if matched_keyword is None:
                            continue

                        post = self._tweet_to_post(tweet, matched_keyword)
                        if post is not None:
                            yield post

                except Exception:
                    self._logger.exception("twitter_search_error", keyword=keyword)
                    await asyncio.sleep(5)

        except Exception:
            self._logger.exception("twitter_api_error")
            self._api = None

    def _tweet_to_post(self, tweet: Tweet, matched_keyword: str) -> SocialPost | None:
        try:
            username = tweet.user.username if tweet.user else "unknown"
            published_at = tweet.date.replace(tzinfo=timezone.utc) if tweet.date else datetime.now(timezone.utc)

            return SocialPost(
                platform="twitter",
                platform_id=str(tweet.id),
                author=username,
                text=tweet.rawContent or "",
                url=tweet.url or f"https://x.com/{username}/status/{tweet.id}",
                published_at=published_at,
                likes=tweet.likeCount or 0,
                shares=(tweet.retweetCount or 0) + (tweet.quoteCount or 0),
                comments=tweet.replyCount or 0,
                keyword_matched=matched_keyword,
            )
        except Exception:
            self._logger.exception("failed_to_convert_tweet", tweet_id=tweet.id)
            return None
