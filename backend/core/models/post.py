from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    DateTime,
    Float,
    Index,
    Integer,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from ...database.session import Base


class SocialPost(Base):
    __tablename__ = "social_posts"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    platform: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    author: Mapped[str] = mapped_column(Text, nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    url: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    published_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), index=True, nullable=False
    )
    collected_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    likes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    shares: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    comments: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    keyword_matched: Mapped[str] = mapped_column(String(256), nullable=True, default=None)
    platform_id: Mapped[str] = mapped_column(
        String(256), index=True, nullable=True, default=None
    )
    content_hash: Mapped[str] = mapped_column(
        String(64), index=True, nullable=True, default=None
    )
    url_hash: Mapped[str] = mapped_column(
        String(64), index=True, nullable=True, default=None
    )
    raw_data: Mapped[dict] = mapped_column(JSONB, nullable=True, default=None)
    is_sample: Mapped[bool] = mapped_column(nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        Index("ix_social_posts_platform_published", "platform", "published_at"),
        Index("ix_social_posts_keyword_published", "keyword_matched", "published_at"),
        Index("ix_social_posts_is_sample", "is_sample"),
    )
