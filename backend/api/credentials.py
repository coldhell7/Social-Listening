from __future__ import annotations

import os

import httpx
import structlog
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.models.setting import AppSetting
from backend.database.session import get_session

logger = structlog.get_logger(__name__)

credentials_router = APIRouter(prefix="/credentials", tags=["credentials"])

PLATFORMS = ["telegram", "twitter", "instagram", "linkedin"]

PLATFORM_FIELDS = {
    "telegram": ["TELEGRAM_API_ID", "TELEGRAM_API_HASH"],
    "twitter": ["TWITTER_USERNAME", "TWITTER_PASSWORD"],
    "instagram": ["INSTAGRAM_USERNAME", "INSTAGRAM_PASSWORD"],
    "linkedin": ["LINKEDIN_USERNAME", "LINKEDIN_PASSWORD"],
}

PLATFORM_TEST_URLS = {
    "telegram": "https://api.telegram.org",
    "twitter": "https://api.twitter.com/2/tweets/search/recent",
    "instagram": "https://graph.instagram.com",
    "linkedin": "https://api.linkedin.com/rest",
}


class CredentialField(BaseModel):
    key: str
    value: str


class CredentialUpdate(BaseModel):
    fields: list[CredentialField]


class CredentialStatus(BaseModel):
    platform: str
    configured: bool
    fields: list[str]


class ConnectionTestResult(BaseModel):
    platform: str
    reachable: bool
    latency_ms: int | None = None
    error: str | None = None


async def _get_credential(session: AsyncSession, key: str) -> str:
    result = await session.execute(select(AppSetting).where(AppSetting.key == f"cred_{key}"))
    setting = result.scalar_one_or_none()
    return setting.value if setting else ""


async def _set_credential(session: AsyncSession, key: str, value: str) -> None:
    result = await session.execute(select(AppSetting).where(AppSetting.key == f"cred_{key}"))
    setting = result.scalar_one_or_none()
    if setting:
        setting.value = value
    else:
        setting = AppSetting(key=f"cred_{key}", value=value)
        session.add(setting)


@credentials_router.get("")
async def list_credentials(
    session: AsyncSession = Depends(get_session),
) -> list[CredentialStatus]:
    statuses = []
    for platform in PLATFORMS:
        fields = PLATFORM_FIELDS[platform]
        configured = True
        for field in fields:
            val = await _get_credential(session, field)
            if not val:
                configured = False
        statuses.append(CredentialStatus(platform=platform, configured=configured, fields=fields))
    return statuses


@credentials_router.get("/{platform}")
async def get_platform_credentials(
    platform: str,
    session: AsyncSession = Depends(get_session),
) -> CredentialUpdate:
    if platform not in PLATFORM_FIELDS:
        raise HTTPException(404, f"Unknown platform: {platform}")
    fields = []
    for field_key in PLATFORM_FIELDS[platform]:
        val = await _get_credential(session, field_key)
        fields.append(CredentialField(key=field_key, value=val))
    return CredentialUpdate(fields=fields)


@credentials_router.put("/{platform}")
async def update_platform_credentials(
    platform: str,
    body: CredentialUpdate,
    session: AsyncSession = Depends(get_session),
) -> CredentialStatus:
    if platform not in PLATFORM_FIELDS:
        raise HTTPException(404, f"Unknown platform: {platform}")
    for field in body.fields:
        await _set_credential(session, field.key, field.value)
    await session.commit()
    logger.info("credentials_updated", platform=platform)
    configured = all(f.value for f in body.fields)
    return CredentialStatus(platform=platform, configured=configured, fields=[f.key for f in body.fields])


@credentials_router.post("/{platform}/test")
async def test_platform_connection(
    platform: str,
    body: CredentialUpdate | None = None,
    session: AsyncSession = Depends(get_session),
) -> ConnectionTestResult:
    if platform not in PLATFORM_FIELDS:
        raise HTTPException(404, f"Unknown platform: {platform}")

    if body:
        for field in body.fields:
            await _set_credential(session, field.key, field.value)
        await session.commit()

    test_url = PLATFORM_TEST_URLS.get(platform, f"https://{platform}.com")
    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
            resp = await client.head(test_url)
            return ConnectionTestResult(
                platform=platform,
                reachable=resp.status_code < 500,
                latency_ms=int(resp.elapsed.total_seconds() * 1000),
            )
    except httpx.ConnectError:
        return ConnectionTestResult(platform=platform, reachable=False, error="connection_refused")
    except httpx.TimeoutException:
        return ConnectionTestResult(platform=platform, reachable=False, error="timeout")
    except Exception as e:
        return ConnectionTestResult(platform=platform, reachable=False, error=str(e))
