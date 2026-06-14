from __future__ import annotations

from datetime import datetime
from hashlib import sha256
from typing import Literal

from pydantic import AliasGenerator, BaseModel, Field, field_validator
from pydantic.alias_generators import to_camel

HealthStatus = Literal["healthy", "degraded", "unhealthy"]
MatchType = Literal["exact", "partial", "regex"]


class KeywordConfig(BaseModel):
    keywords: list[str]
    match_type: MatchType = "exact"
    exact_match: bool | None = None
    partial_match: bool | None = None
    regex_pattern: str | None = None
    boolean_query: str | None = None


class SocialPost(BaseModel):
    model_config = {"alias_generator": AliasGenerator(alias=to_camel), "populate_by_name": True}

    platform: str
    author: str
    text: str
    url: str
    published_at: datetime
    collected_at: datetime = Field(default_factory=datetime.utcnow)
    likes: int = 0
    shares: int = 0
    comments: int = 0
    keyword_matched: str | None = None
    platform_id: str | None = None
    content_hash: str | None = None
    url_hash: str | None = None

    @field_validator("content_hash", mode="before")
    @classmethod
    def compute_content_hash(cls, v: str | None, info) -> str | None:
        if v is not None:
            return v
        text = info.data.get("text")
        if text:
            return sha256(text.encode("utf-8")).hexdigest()
        return None

    @field_validator("url_hash", mode="before")
    @classmethod
    def compute_url_hash(cls, v: str | None, info) -> str | None:
        if v is not None:
            return v
        url = info.data.get("url")
        if url:
            return sha256(url.encode("utf-8")).hexdigest()
        return None


class CollectorStatus(BaseModel):
    model_config = {"alias_generator": AliasGenerator(alias=to_camel), "populate_by_name": True}

    platform: str
    is_running: bool = False
    last_run_at: datetime | None = None
    posts_collected: int = 0
    errors: int = 0
    health: HealthStatus = "healthy"


class KeywordCount(BaseModel):
    model_config = {"alias_generator": AliasGenerator(alias=to_camel), "populate_by_name": True}

    keyword: str
    count: int


class AuthorCount(BaseModel):
    model_config = {"alias_generator": AliasGenerator(alias=to_camel), "populate_by_name": True}

    author: str
    count: int


class AnalyticsSummary(BaseModel):
    model_config = {"alias_generator": AliasGenerator(alias=to_camel), "populate_by_name": True}

    total_posts: int = 0
    daily_counts: dict[str, int] = Field(default_factory=dict)
    weekly_counts: dict[str, int] = Field(default_factory=dict)
    top_keywords: list[KeywordCount] = Field(default_factory=list)
    top_authors: list[AuthorCount] = Field(default_factory=list)
    growth_trend: float = 0.0


class MonitoredSourceCreate(BaseModel):
    model_config = {"alias_generator": AliasGenerator(alias=to_camel), "populate_by_name": True}

    platform: str
    name: str
    identifier: str
    keywords: list[str] = Field(default_factory=list)
    is_active: bool = True
    show_on_dashboard: bool = True


class MonitoredSourceResponse(BaseModel):
    model_config = {"alias_generator": AliasGenerator(alias=to_camel), "populate_by_name": True}

    id: str
    platform: str
    name: str
    identifier: str
    keywords: list[str]
    is_active: bool
    show_on_dashboard: bool
    created_at: str
    updated_at: str


class ProjectCreate(BaseModel):
    model_config = {"alias_generator": AliasGenerator(alias=to_camel), "populate_by_name": True}

    name: str
    keywords: list[str] = Field(default_factory=list)
    platforms: list[str] = Field(default_factory=list)
    is_active: bool = True
    show_on_dashboard: bool = True
    check_interval_minutes: int = 60


class ProjectResponse(BaseModel):
    model_config = {"alias_generator": AliasGenerator(alias=to_camel), "populate_by_name": True}

    id: str
    name: str
    keywords: list[str]
    platforms: list[str]
    is_active: bool
    show_on_dashboard: bool
    check_interval_minutes: int
    created_at: str
    updated_at: str
