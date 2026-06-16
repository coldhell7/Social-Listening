from __future__ import annotations

import structlog
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.models.setting import AppSetting
from backend.database.session import get_session

logger = structlog.get_logger(__name__)

settings_router = APIRouter(prefix="/settings", tags=["settings"])


class SettingResponse(BaseModel):
    key: str
    value: str


class SettingUpdate(BaseModel):
    value: str


@settings_router.get("")
async def list_settings(
    session: AsyncSession = Depends(get_session),
) -> list[SettingResponse]:
    result = await session.execute(select(AppSetting))
    settings = result.scalars().all()
    return [SettingResponse(key=s.key, value=s.value) for s in settings]


@settings_router.get("/{key}")
async def get_setting(
    key: str,
    session: AsyncSession = Depends(get_session),
) -> SettingResponse:
    result = await session.execute(
        select(AppSetting).where(AppSetting.key == key)
    )
    setting = result.scalar_one_or_none()
    if not setting:
        return SettingResponse(key=key, value="")
    return SettingResponse(key=setting.key, value=setting.value)


@settings_router.put("/{key}")
async def update_setting(
    key: str,
    body: SettingUpdate,
    session: AsyncSession = Depends(get_session),
) -> SettingResponse:
    result = await session.execute(
        select(AppSetting).where(AppSetting.key == key)
    )
    setting = result.scalar_one_or_none()
    if setting:
        setting.value = body.value
    else:
        setting = AppSetting(key=key, value=body.value)
        session.add(setting)
    await session.commit()
    await session.refresh(setting)
    logger.info("setting_updated", key=key, value=body.value)
    return SettingResponse(key=setting.key, value=setting.value)
