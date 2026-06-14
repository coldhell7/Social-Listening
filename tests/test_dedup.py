from __future__ import annotations

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from datetime import datetime

import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from backend.core.pipeline.dedup import (
    DedupChecker,
    compute_content_hash,
    compute_url_hash,
    normalize_text,
)
from shared.config import settings
from shared.models import SocialPost


class TestNormalizeText:
    def test_lowercase(self) -> None:
        assert normalize_text("Hello World") == "hello world"

    def test_strip_whitespace(self) -> None:
        assert normalize_text("  hello  world  ") == "hello world"

    def test_remove_punctuation(self) -> None:
        result = normalize_text("hello, world! how are you?")
        assert "hello world how are you" == result

    def test_collapse_spaces(self) -> None:
        assert normalize_text("hello    world") == "hello world"


class TestComputeContentHash:
    def test_consistency(self) -> None:
        h1 = compute_content_hash("Hello World")
        h2 = compute_content_hash("Hello World")
        assert h1 == h2

    def test_different_text_different_hash(self) -> None:
        h1 = compute_content_hash("Hello World")
        h2 = compute_content_hash("Goodbye World")
        assert h1 != h2

    def test_whitespace_insensitive(self) -> None:
        h1 = compute_content_hash("Hello World")
        h2 = compute_content_hash("  hello   world  ")
        assert h1 == h2

    def test_punctuation_insensitive(self) -> None:
        h1 = compute_content_hash("Hello, World!")
        h2 = compute_content_hash("Hello World")
        assert h1 == h2


class TestComputeUrlHash:
    def test_consistency(self) -> None:
        h1 = compute_url_hash("https://example.com/post/1")
        h2 = compute_url_hash("https://example.com/post/1")
        assert h1 == h2

    def test_case_insensitive(self) -> None:
        h1 = compute_url_hash("https://Example.com/Post")
        h2 = compute_url_hash("https://example.com/post")
        assert h1 == h2

    def test_trailing_slash(self) -> None:
        h1 = compute_url_hash("https://example.com/post")
        h2 = compute_url_hash("https://example.com/post/")
        assert h1 != h2


class TestDedupChecker:
    @pytest.fixture
    async def checker(self) -> AsyncGenerator[DedupChecker, None]:
        engine = create_async_engine(str(settings.DATABASE_URL))
        factory = async_sessionmaker(engine, expire_on_commit=False)

        @asynccontextmanager
        async def session_factory() -> AsyncGenerator[AsyncSession, None]:
            async with factory() as session:
                yield session

        yield DedupChecker(redis_client=None, session_factory=session_factory)
        await engine.dispose()

    @pytest.mark.asyncio
    async def test_different_posts_not_duplicates(self, checker: DedupChecker) -> None:
        post1 = SocialPost(
            platform="twitter",
            author="user1",
            text="Hello World",
            url="https://twitter.com/user1/status/1",
            published_at=datetime.utcnow(),
            platform_id="twitter:1",
        )
        post2 = SocialPost(
            platform="twitter",
            author="user2",
            text="Goodbye World",
            url="https://twitter.com/user2/status/2",
            published_at=datetime.utcnow(),
            platform_id="twitter:2",
        )
        assert not await checker.is_duplicate(post1)
        assert not await checker.is_duplicate(post2)

    @pytest.mark.asyncio
    async def test_same_platform_id_is_duplicate(self, checker: DedupChecker) -> None:
        post = SocialPost(
            platform="twitter",
            author="user1",
            text="Hello World",
            url="https://twitter.com/user1/status/1",
            published_at=datetime.utcnow(),
            platform_id="twitter:1",
        )
        await checker.mark_as_seen(post)
        duplicate = SocialPost(
            platform="twitter",
            author="user1",
            text="Hello World",
            url="https://twitter.com/user1/status/1",
            published_at=datetime.utcnow(),
            platform_id="twitter:1",
        )
        assert await checker.is_duplicate(duplicate)

    @pytest.mark.asyncio
    async def test_url_hash_matching(self, checker: DedupChecker) -> None:
        post1 = SocialPost(
            platform="twitter",
            author="user1",
            text="Hello",
            url="https://twitter.com/user1/status/1",
            published_at=datetime.utcnow(),
        )
        await checker.mark_as_seen(post1)
        post2 = SocialPost(
            platform="twitter",
            author="user1",
            text="Hello",
            url="https://twitter.com/user1/status/1",
            published_at=datetime.utcnow(),
        )
        assert await checker.is_duplicate(post2)

    @pytest.mark.asyncio
    async def test_content_hash_matching(self, checker: DedupChecker) -> None:
        post1 = SocialPost(
            platform="twitter",
            author="user1",
            text="This is a unique post text for dedup test",
            url="https://twitter.com/user1/status/10",
            published_at=datetime.utcnow(),
        )
        await checker.mark_as_seen(post1)
        post2 = SocialPost(
            platform="twitter",
            author="user1",
            text="This is a unique post text for dedup test",
            url="https://twitter.com/user1/status/11",
            published_at=datetime.utcnow(),
        )
        assert await checker.is_duplicate(post2)

    @pytest.mark.asyncio
    async def test_clear_expired(self, checker: DedupChecker) -> None:
        post = SocialPost(
            platform="twitter",
            author="user1",
            text="Testing clear expired",
            url="https://twitter.com/user1/status/clear",
            published_at=datetime.utcnow(),
            platform_id="twitter:clear",
        )
        await checker.mark_as_seen(post)
        assert await checker.is_duplicate(post)
        await checker.clear_expired()
