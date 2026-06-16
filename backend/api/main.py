from __future__ import annotations

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Any

import structlog
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest

from backend.database.session import close_db, init_db
from shared.config import settings

from .routes import analytics_router, collectors_router, discover_router, health_router, posts_router, projects_router, sources_router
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

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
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
