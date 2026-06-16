from __future__ import annotations

import socket

import httpx
import structlog
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.models.proxy import Proxy
from backend.database.session import get_session

logger = structlog.get_logger(__name__)

proxies_router = APIRouter(prefix="/proxies", tags=["proxies"])

PROXY_PROTOCOLS = ["vless", "trojan"]


class ProxyCreate(BaseModel):
    name: str
    protocol: str
    address: str
    port: int
    uuid: str | None = None
    password: str | None = None
    encryption: str | None = None
    flow: str | None = None
    network: str | None = None


class ProxyResponse(BaseModel):
    id: str
    name: str
    protocol: str
    address: str
    port: int
    uuid: str | None = None
    password: str | None = None
    encryption: str | None = None
    flow: str | None = None
    network: str | None = None
    is_active: bool
    created_at: str
    updated_at: str


class ProxyTestResult(BaseModel):
    id: str
    name: str
    reachable: bool
    latency_ms: int | None = None
    error: str | None = None


def _serialize(proxy: Proxy) -> ProxyResponse:
    return ProxyResponse(
        id=str(proxy.id),
        name=proxy.name,
        protocol=proxy.protocol,
        address=proxy.address,
        port=proxy.port,
        uuid=proxy.uuid,
        password=proxy.password,
        encryption=proxy.encryption,
        flow=proxy.flow,
        network=proxy.network,
        is_active=proxy.is_active,
        created_at=proxy.created_at.isoformat(),
        updated_at=proxy.updated_at.isoformat(),
    )


@proxies_router.get("")
async def list_proxies(
    session: AsyncSession = Depends(get_session),
) -> list[ProxyResponse]:
    result = await session.execute(select(Proxy).order_by(Proxy.created_at.desc()))
    proxies = result.scalars().all()
    return [_serialize(p) for p in proxies]


@proxies_router.post("")
async def create_proxy(
    body: ProxyCreate,
    session: AsyncSession = Depends(get_session),
) -> ProxyResponse:
    if body.protocol not in PROXY_PROTOCOLS:
        raise HTTPException(400, f"Unsupported protocol: {body.protocol}. Supported: {', '.join(PROXY_PROTOCOLS)}")
    proxy = Proxy(**body.model_dump())
    session.add(proxy)
    await session.commit()
    await session.refresh(proxy)
    logger.info("proxy_created", name=body.name, protocol=body.protocol)
    return _serialize(proxy)


@proxies_router.put("/{proxy_id}")
async def update_proxy(
    proxy_id: str,
    body: ProxyCreate,
    session: AsyncSession = Depends(get_session),
) -> ProxyResponse:
    result = await session.execute(select(Proxy).where(Proxy.id == proxy_id))
    proxy = result.scalar_one_or_none()
    if not proxy:
        raise HTTPException(404, "Proxy not found")
    for key, value in body.model_dump().items():
        setattr(proxy, key, value)
    await session.commit()
    await session.refresh(proxy)
    return _serialize(proxy)


@proxies_router.delete("/{proxy_id}")
async def delete_proxy(
    proxy_id: str,
    session: AsyncSession = Depends(get_session),
) -> dict:
    result = await session.execute(select(Proxy).where(Proxy.id == proxy_id))
    proxy = result.scalar_one_or_none()
    if not proxy:
        raise HTTPException(404, "Proxy not found")
    await session.delete(proxy)
    await session.commit()
    return {"status": "ok"}


@proxies_router.post("/{proxy_id}/test")
async def test_proxy(
    proxy_id: str,
    session: AsyncSession = Depends(get_session),
) -> ProxyTestResult:
    result = await session.execute(select(Proxy).where(Proxy.id == proxy_id))
    proxy = result.scalar_one_or_none()
    if not proxy:
        raise HTTPException(404, "Proxy not found")

    import time
    start = time.time()
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.settimeout(5.0)
        sock.connect((proxy.address, proxy.port))
        sock.close()
        latency = int((time.time() - start) * 1000)
        return ProxyTestResult(id=str(proxy.id), name=proxy.name, reachable=True, latency_ms=latency)
    except socket.gaierror:
        return ProxyTestResult(id=str(proxy.id), name=proxy.name, reachable=False, error="dns_resolution_failed")
    except socket.timeout:
        return ProxyTestResult(id=str(proxy.id), name=proxy.name, reachable=False, error="timeout")
    except ConnectionRefusedError:
        return ProxyTestResult(id=str(proxy.id), name=proxy.name, reachable=False, error="connection_refused")
    except Exception as e:
        return ProxyTestResult(id=str(proxy.id), name=proxy.name, reachable=False, error=str(e))


@proxies_router.post("/{proxy_id}/activate")
async def activate_proxy(
    proxy_id: str,
    session: AsyncSession = Depends(get_session),
) -> ProxyResponse:
    result = await session.execute(select(Proxy).where(Proxy.id == proxy_id))
    proxy = result.scalar_one_or_none()
    if not proxy:
        raise HTTPException(404, "Proxy not found")

    await session.execute(Proxy.__table__.update().values(is_active=False))
    proxy.is_active = True
    await session.commit()
    await session.refresh(proxy)
    logger.info("proxy_activated", name=proxy.name)
    return _serialize(proxy)


@proxies_router.post("/{proxy_id}/deactivate")
async def deactivate_proxy(
    proxy_id: str,
    session: AsyncSession = Depends(get_session),
) -> ProxyResponse:
    result = await session.execute(select(Proxy).where(Proxy.id == proxy_id))
    proxy = result.scalar_one_or_none()
    if not proxy:
        raise HTTPException(404, "Proxy not found")
    proxy.is_active = False
    await session.commit()
    await session.refresh(proxy)
    return _serialize(proxy)
