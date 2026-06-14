"""Seed test posts into the database so pages show content."""

import asyncio
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import text

from backend.database.session import async_session_factory


TEST_POSTS = [
    # Telegram posts
    {
        "platform": "telegram",
        "author": "BBC Persian",
        "text": "آمریکا تحریم‌های جدیدی علیه ایران اعمال کرد. وزیر خارجه آمریکا گفت که این تحریم‌ها در پاسخ به فعالیت‌های هسته‌ای ایران اعمال شده است.",
        "url": "https://t.me/bbcrussian/5001",
        "published_at_delta": 0.1,
        "likes": 234,
        "shares": 56,
        "comments": 12,
        "keyword_matched": "آمریکا",
        "platform_id": "telegram:5001",
    },
    {
        "platform": "telegram",
        "author": "DW Persian",
        "text": "نشست شورای امنیت درباره ایران و آمریکا برگزار شد. آمریکا خواستار افزایش فشارها بر ایران شد.",
        "url": "https://t.me/dw_russian/3200",
        "published_at_delta": 0.5,
        "likes": 189,
        "shares": 34,
        "comments": 8,
        "keyword_matched": "آمریکا",
        "platform_id": "telegram:3200",
    },
    {
        "platform": "telegram",
        "author": "Euronews Persian",
        "text": "هشدار آمریکا درباره حملات سایبری ایران: آمریکا اعلام کرد آماده پاسخ به هرگونه حمله سایبری است.",
        "url": "https://t.me/euronews_pe/1500",
        "published_at_delta": 1.2,
        "likes": 145,
        "shares": 28,
        "comments": 5,
        "keyword_matched": "آمریکا",
        "platform_id": "telegram:1500",
    },
    # Twitter posts
    {
        "platform": "twitter",
        "author": "Iran International",
        "text": "Breaking: آمریکا و ایران مذاکرات جدیدی را در عمان آغاز کردند. طرفین از پیشرفت نسبی خبر داده‌اند.",
        "url": "https://twitter.com/IranIntl/status/1",
        "published_at_delta": 0.3,
        "likes": 567,
        "shares": 123,
        "comments": 45,
        "keyword_matched": "آمریکا",
        "platform_id": "twitter:1",
    },
    {
        "platform": "twitter",
        "author": "NYT Politics",
        "text": "U.S. officials confirm new sanctions against Iran. The U.S. Treasury announced measures targeting Iranian oil exports. آمریکا دور جدید تحریم‌ها را اعلام کرد.",
        "url": "https://twitter.com/nytpolitics/status/2",
        "published_at_delta": 1.5,
        "likes": 1234,
        "shares": 456,
        "comments": 89,
        "keyword_matched": "آمریکا",
        "platform_id": "twitter:2",
    },
    {
        "platform": "twitter",
        "author": "Reuters World",
        "text": "Iran says it will respond proportionally to any U.S. action. Iranian foreign ministry: آمریکا باید عواقب اقدامات خود را بپذیرد.",
        "url": "https://twitter.com/reuters/status/3",
        "published_at_delta": 2.5,
        "likes": 890,
        "shares": 234,
        "comments": 67,
        "keyword_matched": "آمریکا",
        "platform_id": "twitter:3",
    },
    # Instagram posts
    {
        "platform": "instagram",
        "author": "bbcnews",
        "text": "آمریکا و ایران: آیا توافق جدیدی در راه است؟ تحلیل روابط دو کشور پس از سال‌ها تنش #آمریکا #ایران #دیپلماسی",
        "url": "https://instagram.com/p/1",
        "published_at_delta": 0.8,
        "likes": 2345,
        "shares": 567,
        "comments": 123,
        "keyword_matched": "آمریکا",
        "platform_id": "instagram:1",
    },
    {
        "platform": "instagram",
        "author": "cnn",
        "text": "The U.S. - Iran relationship: what's next? Here's what experts are saying. آمریکا در حال تغییر استراتژی خود در قبال ایران است.",
        "url": "https://instagram.com/p/2",
        "published_at_delta": 2.0,
        "likes": 1890,
        "shares": 345,
        "comments": 78,
        "keyword_matched": "آمریکا",
        "platform_id": "instagram:2",
    },
    # LinkedIn posts
    {
        "platform": "linkedin",
        "author": "John Smith - Geopolitical Analyst",
        "text": "تحلیل: تأثیر تحریم‌های جدید آمریکا بر اقتصاد ایران. صنعت نفت ایران با چالش‌های جدیدی روبرو خواهد شد. آمریکا به دنبال کاهش صادرات نفت ایران است.",
        "url": "https://linkedin.com/posts/1",
        "published_at_delta": 1.0,
        "likes": 456,
        "shares": 89,
        "comments": 34,
        "keyword_matched": "آمریکا",
        "platform_id": "linkedin:1",
    },
    {
        "platform": "linkedin",
        "author": "مریم احمدی - روزنامه‌نگار",
        "text": "آمریکا و آینده برجام: مذاکرات جدید در وین آغاز شده است. دیپلمات‌های ایرانی و آمریکایی در حال بحث درباره برنامه هسته‌ای هستند.",
        "url": "https://linkedin.com/posts/2",
        "published_at_delta": 3.0,
        "likes": 312,
        "shares": 67,
        "comments": 23,
        "keyword_matched": "آمریکا",
        "platform_id": "linkedin:2",
    },
]


async def seed():
    print("Seeding test posts...")
    now = datetime.now(timezone.utc)

    async with async_session_factory() as session:
        for post_data in TEST_POSTS:
            published_at = now - timedelta(hours=post_data["published_at_delta"] * 24)
            post_id = uuid.uuid4()

            await session.execute(
                text("""
                    INSERT INTO social_posts (id, platform, author, text, url, published_at, collected_at, likes, shares, comments, keyword_matched, platform_id)
                    VALUES (:id, :platform, :author, :text, :url, :published_at, :collected_at, :likes, :shares, :comments, :keyword_matched, :platform_id)
                    ON CONFLICT (url) DO NOTHING
                """),
                {
                    "id": post_id,
                    "platform": post_data["platform"],
                    "author": post_data["author"],
                    "text": post_data["text"],
                    "url": post_data["url"],
                    "published_at": published_at,
                    "collected_at": now,
                    "likes": post_data["likes"],
                    "shares": post_data["shares"],
                    "comments": post_data["comments"],
                    "keyword_matched": post_data["keyword_matched"],
                    "platform_id": post_data["platform_id"],
                },
            )
            print(f"  + {post_data['platform']}: {post_data['author'][:30]}...")

        await session.commit()

    # Verify
    async with async_session_factory() as session:
        result = await session.execute(text("SELECT count(*) FROM social_posts"))
        count = result.scalar()
        print(f"\nTotal posts: {count}")


if __name__ == "__main__":
    asyncio.run(seed())
