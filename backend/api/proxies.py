from __future__ import annotations

import socket
import time
from urllib.parse import urlparse, parse_qs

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


class TestStep(BaseModel):
    step: str
    status: str
    detail: str | None = None
    duration_ms: int | None = None


class ProxyTestResult(BaseModel):
    id: str
    name: str
    reachable: bool
    latency_ms: int | None = None
    error: str | None = None


class ProxyTestDetailResult(BaseModel):
    id: str
    name: str
    reachable: bool
    latency_ms: int | None = None
    error: str | None = None
    steps: list[TestStep] = []


class ParseUrlRequest(BaseModel):
    url: str


class ParseUrlResponse(BaseModel):
    protocol: str
    address: str
    port: int
    uuid: str | None = None
    password: str | None = None
    encryption: str | None = None
    flow: str | None = None
    network: str | None = None
    name: str | None = None


def _parse_proxy_url(url: str) -> dict:
    purl = urlparse(url)
    qs = parse_qs(purl.query)
    suggest_name = purl.fragment or None

    if url.startswith("vless://"):
        cfg = {
            "protocol": "vless",
            "address": purl.hostname or "",
            "port": purl.port or 443,
            "uuid": purl.username or "",
            "password": None,
            "encryption": next(iter(qs.get("encryption", [])), "none"),
            "flow": next(iter(qs.get("flow", [])), ""),
            "network": next(iter(qs.get("type", [])), "tcp"),
        }
    elif url.startswith("trojan://"):
        cfg = {
            "protocol": "trojan",
            "address": purl.hostname or "",
            "port": purl.port or 443,
            "uuid": None,
            "password": purl.username or "",
            "encryption": next(iter(qs.get("encryption", [])), ""),
            "flow": None,
            "network": next(iter(qs.get("type", [])), "tcp"),
        }
    else:
        raise HTTPException(400, "Unsupported proxy URL format. Use vless:// or trojan://")

    if suggest_name:
        cfg["name"] = suggest_name
    return cfg


@proxies_router.post("/parse-url")
async def parse_proxy_url(body: ParseUrlRequest) -> ParseUrlResponse:
    cfg = _parse_proxy_url(body.url.strip())
    return ParseUrlResponse(**cfg)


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


@proxies_router.post("/{proxy_id}/test-detail")
async def test_proxy_detail(
    proxy_id: str,
    session: AsyncSession = Depends(get_session),
) -> ProxyTestDetailResult:
    result = await session.execute(select(Proxy).where(Proxy.id == proxy_id))
    proxy = result.scalar_one_or_none()
    if not proxy:
        raise HTTPException(404, "Proxy not found")

    steps: list[TestStep] = []
    total_start = time.time()

    t = time.time()
    try:
        addrinfo = socket.getaddrinfo(proxy.address, proxy.port, socket.AF_INET, socket.SOCK_STREAM)
        ip = addrinfo[0][4][0]
        steps.append(TestStep(step="dns_resolution", status="success", detail=ip, duration_ms=int((time.time() - t) * 1000)))
    except socket.gaierror as e:
        steps.append(TestStep(step="dns_resolution", status="failed", detail=str(e), duration_ms=int((time.time() - t) * 1000)))
        return ProxyTestDetailResult(id=str(proxy.id), name=proxy.name, reachable=False, error="dns_resolution_failed", steps=steps, latency_ms=int((time.time() - total_start) * 1000))

    t = time.time()
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.settimeout(5.0)
        sock.connect((proxy.address, proxy.port))
        sock.close()
        steps.append(TestStep(step="tcp_connect", status="success", detail=f"{proxy.address}:{proxy.port}", duration_ms=int((time.time() - t) * 1000)))
    except socket.timeout:
        steps.append(TestStep(step="tcp_connect", status="failed", detail="timeout after 5s", duration_ms=int((time.time() - t) * 1000)))
        return ProxyTestDetailResult(id=str(proxy.id), name=proxy.name, reachable=False, error="timeout", steps=steps, latency_ms=int((time.time() - total_start) * 1000))
    except ConnectionRefusedError:
        steps.append(TestStep(step="tcp_connect", status="failed", detail="connection refused", duration_ms=int((time.time() - t) * 1000)))
        return ProxyTestDetailResult(id=str(proxy.id), name=proxy.name, reachable=False, error="connection_refused", steps=steps, latency_ms=int((time.time() - total_start) * 1000))
    except Exception as e:
        steps.append(TestStep(step="tcp_connect", status="failed", detail=str(e), duration_ms=int((time.time() - t) * 1000)))
        return ProxyTestDetailResult(id=str(proxy.id), name=proxy.name, reachable=False, error=str(e), steps=steps, latency_ms=int((time.time() - total_start) * 1000))

    total_latency = int((time.time() - total_start) * 1000)
    return ProxyTestDetailResult(id=str(proxy.id), name=proxy.name, reachable=True, latency_ms=total_latency, steps=steps)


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
