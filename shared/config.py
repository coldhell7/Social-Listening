from __future__ import annotations

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://social:social@localhost:5432/social_listening"

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"

    # Telegram API (for collector)
    TELEGRAM_API_ID: int | None = None
    TELEGRAM_API_HASH: str | None = None
    TELEGRAM_PHONE: str | None = None

    # Telegram Bot (for notifications)
    TELEGRAM_BOT_TOKEN: str | None = None
    TELEGRAM_CHAT_ID: str | None = None

    # Twitter/X
    TWITTER_USERNAME: str | None = None
    TWITTER_PASSWORD: str | None = None
    TWITTER_EMAIL: str | None = None

    # Instagram
    INSTAGRAM_USERNAME: str | None = None
    INSTAGRAM_PASSWORD: str | None = None

    # LinkedIn
    LINKEDIN_EMAIL: str | None = None
    LINKEDIN_PASSWORD: str | None = None

    # App
    SECRET_KEY: str = "change-this-to-a-random-secret-key"
    LOG_LEVEL: str = "INFO"
    POSTS_PER_PAGE: int = 50

    @field_validator("TELEGRAM_API_ID", mode="before")
    @classmethod
    def empty_str_to_none_int(cls, v: str | None) -> int | None:
        if v is None or v == "":
            return None
        return int(v)

    @field_validator(
        "TELEGRAM_API_HASH", "TELEGRAM_PHONE", "TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID",
        "TWITTER_USERNAME", "TWITTER_PASSWORD", "TWITTER_EMAIL",
        "INSTAGRAM_USERNAME", "INSTAGRAM_PASSWORD",
        "LINKEDIN_EMAIL", "LINKEDIN_PASSWORD",
        mode="before",
    )
    @classmethod
    def empty_str_to_none_str(cls, v: str | None) -> str | None:
        if v is None or v == "":
            return None
        return str(v)


settings = Settings()
