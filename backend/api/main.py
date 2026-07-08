from __future__ import annotations

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Any

import structlog
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse, Response
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest

from backend.database.session import close_db, init_db
from shared.config import settings

from .routes import (
    analytics_router,
    collectors_router,
    discover_router,
    health_router,
    posts_router,
    projects_router,
    sources_router,
)
from .settings import settings_router
from .credentials import credentials_router
from .proxies import proxies_router

logger = structlog.get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    logger.info("starting_up")
    await init_db()
    yield
    logger.info("shutting_down")
    await close_db()


app = FastAPI(
    title="Social Listening API",
    version="0.1.0",
    lifespan=lifespan,
    redirect_slashes=False,
)

# ── CORS configuration ────────────────────────────────────────────────────────
# Static list of allowed origins.  Requests that match one of these are handled
# entirely by the built-in CORSMiddleware below.
ALLOWED_ORIGINS = [
    "https://social.cloudtools.ir",
    "http://localhost:3000",
    "http://localhost:8000",
]


@app.middleware("http")
async def dynamic_origin_middleware(request: Request, call_next: Any) -> Any:
    """Dynamically allow origins whose host matches the X-Forwarded-Host header.

    This middleware runs **before** the built-in CORSMiddleware (registered
    below), so it can:

    * Intercept OPTIONS preflight requests with a dynamic origin before CORS
      rejects them.
    * Override/add ``Access-Control-Allow-Origin`` on the response for actual
      (non-preflight) requests with a dynamic origin.

    An origin is treated as "dynamic" when:
      ``Origin == "https://{X-Forwarded-Host}"``
    and the origin is **not** already in the static ``ALLOWED_ORIGINS`` list.
    """
    origin = request.headers.get("origin")
    x_forwarded_host = request.headers.get("X-Forwarded-Host")

    # Resolve the dynamic origin candidate, if any
    dynamic_origin: str | None = None
    if origin and x_forwarded_host and origin not in ALLOWED_ORIGINS:
        # Take the first host when X-Forwarded-Host contains a comma-separated list
        forwarded_host = x_forwarded_host.split(",")[0].strip()
        # Also strip port if present (e.g. "social.cloudtools.ir:443")
        forwarded_origin = f"https://{forwarded_host}"
        if origin == forwarded_origin:
            dynamic_origin = origin

    if dynamic_origin:
        logger.debug("allowing_dynamic_origin", origin=dynamic_origin)

        # ── Preflight (OPTIONS) ──────────────────────────────────────────
        if request.method == "OPTIONS" and "access-control-request-method" in request.headers:
            response = Response()
            response.headers["Access-Control-Allow-Origin"] = dynamic_origin
            response.headers["Access-Control-Allow-Methods"] = (
                "GET, POST, PUT, DELETE, PATCH, OPTIONS"
            )
            response.headers["Access-Control-Allow-Headers"] = "*"
            response.headers["Access-Control-Allow-Credentials"] = "true"
            response.headers["Access-Control-Max-Age"] = "600"
            return response

        # ── Actual request ───────────────────────────────────────────────
        response = await call_next(request)
        response.headers["Access-Control-Allow-Origin"] = dynamic_origin
        response.headers["Access-Control-Allow-Credentials"] = "true"
        return response

    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def structlog_middleware(request: Request, call_next: Any) -> Any:
    structlog.contextvars.bind_contextvars(
        method=request.method,
        path=request.url.path,
        request_id=request.headers.get("X-Request-ID", "unknown"),
    )
    logger.info("request_started")
    response = await call_next(request)
    logger.info(
        "request_finished",
        status_code=response.status_code,
    )
    return response


@app.get("/metrics", include_in_schema=False)
async def metrics() -> PlainTextResponse:
    return PlainTextResponse(generate_latest(), media_type=CONTENT_TYPE_LATEST)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "social-listening-backend"}


app.include_router(posts_router, prefix="/api/v1")
app.include_router(analytics_router, prefix="/api/v1")
app.include_router(collectors_router, prefix="/api/v1")
app.include_router(health_router, prefix="/api/v1")
app.include_router(sources_router, prefix="/api/v1")
app.include_router(projects_router, prefix="/api/v1")
app.include_router(discover_router, prefix="/api/v1")
app.include_router(settings_router, prefix="/api/v1")
app.include_router(credentials_router, prefix="/api/v1")
app.include_router(proxies_router, prefix="/api/v1")
