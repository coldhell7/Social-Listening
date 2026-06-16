from __future__ import annotations

import asyncio
import os
from datetime import datetime, timedelta
from uuid import UUID

import httpx
import structlog
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.models.collector import CollectorStatus as CollectorStatusDB
from backend.core.models.post import SocialPost as SocialPostDB
from backend.core.models.project import Project as ProjectDB
from backend.core.models.source import MonitoredSource as MonitoredSourceDB
from backend.database.repositories import CollectorRepository, PostRepository, ProjectRepository, SourceRepository
from backend.database.session import get_session
from backend.services.collector_manager import CollectorManager
from shared.models import (
    AnalyticsSummary,
    CollectorStatus,
    MonitoredSourceCreate,
    MonitoredSourceResponse,
    ProjectCreate,
    ProjectResponse,
    SocialPost,
)
from shared.schemas import PaginatedResponse, PostFilter

logger = structlog.get_logger(__name__)

posts_router = APIRouter(prefix="/posts", tags=["posts"])
analytics_router = APIRouter(prefix="/analytics", tags=["analytics"])
collectors_router = APIRouter(prefix="/collectors", tags=["collectors"])
health_router = APIRouter(prefix="/health", tags=["health"])
sources_router = APIRouter(prefix="/sources", tags=["sources"])
projects_router = APIRouter(prefix="/projects", tags=["projects"])
discover_router = APIRouter(prefix="/discover", tags=["discover"])


def _serialize_post(post: SocialPostDB) -> dict:
    return {
        "id": str(post.id),
        "platform": post.platform,
        "author": post.author,
        "text": post.text,
        "url": post.url,
        "published_at": post.published_at.isoformat(),
        "collected_at": post.collected_at.isoformat(),
        "likes": post.likes,
        "shares": post.shares,
        "comments": post.comments,
        "keyword_matched": post.keyword_matched,
        "platform_id": post.platform_id,
        "content_hash": post.content_hash,
        "url_hash": post.url_hash,
        "raw_data": post.raw_data,
        "created_at": post.created_at.isoformat(),
    }


def _serialize_collector(status: CollectorStatusDB) -> dict:
    return {
        "platform": status.platform,
        "isRunning": status.is_running,
        "lastRunAt": status.last_run_at.isoformat() if status.last_run_at else None,
        "postsCollected": status.posts_collected,
        "errors": status.errors,
        "health": status.health,
        "lastError": status.last_error,
        "updatedAt": status.updated_at.isoformat(),
    }


@posts_router.get("")
async def list_posts(
    platform: str | None = Query(None),
    keyword: str | None = Query(None),
    date_from: datetime | None = Query(None),
    date_to: datetime | None = Query(None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    show_sample: bool = Query(default=True),
    session: AsyncSession = Depends(get_session),
) -> PaginatedResponse:
    repo = PostRepository(session)
    filters = PostFilter(
        platform=platform,
        keyword=keyword,
        date_from=date_from,
        date_to=date_to,
        page=page,
        page_size=page_size,
    )
    posts, total = await repo.list_posts(filters, show_sample=show_sample)
    serialized = [_serialize_post(p) for p in posts]
    return PaginatedResponse.from_query(
        items=serialized,
        total=total,
        page=page,
        page_size=page_size,
    )


@posts_router.get("/{post_id}")
async def get_post(
    post_id: UUID,
    session: AsyncSession = Depends(get_session),
) -> dict:
    repo = PostRepository(session)
    filters = PostFilter(page=1, page_size=1)
    posts, _ = await repo.list_posts(filters)
    for post in posts:
        if post.id == post_id:
            return _serialize_post(post)
    raise HTTPException(status_code=404, detail="Post not found")


@analytics_router.get("/summary")
async def analytics_summary(
    days: int = Query(default=30, ge=1, le=365),
    show_sample: bool = Query(default=True),
    session: AsyncSession = Depends(get_session),
) -> AnalyticsSummary:
    repo = PostRepository(session)
    raw = await repo.get_analytics_summary(days=days, show_sample=show_sample)
    return AnalyticsSummary(**raw)


@analytics_router.get("/daily")
async def daily_counts(
    days: int = Query(default=30, ge=1, le=365),
    session: AsyncSession = Depends(get_session),
) -> list[dict]:
    repo = PostRepository(session)
    raw = await repo.get_analytics_summary(days=days)
    return [
        {"date": date, "count": count}
        for date, count in raw["daily_counts"].items()
    ]


@analytics_router.get("/keywords")
async def top_keywords(
    days: int = Query(default=30, ge=1, le=365),
    session: AsyncSession = Depends(get_session),
) -> dict:
    repo = PostRepository(session)
    raw = await repo.get_analytics_summary(days=days)
    return {"top_keywords": raw["top_keywords"]}


@collectors_router.get("")
async def list_collectors(
    session: AsyncSession = Depends(get_session),
) -> list:
    repo = CollectorRepository(session)
    statuses = await repo.list_statuses()
    return [_serialize_collector(s) for s in statuses]


@collectors_router.get("/{platform}")
async def get_collector(
    platform: str,
    session: AsyncSession = Depends(get_session),
) -> dict:
    repo = CollectorRepository(session)
    status = await repo.get_status(platform)
    if not status:
        raise HTTPException(status_code=404, detail=f"Collector '{platform}' not found")
    return _serialize_collector(status)


@collectors_router.post("/{platform}/restart")
async def restart_collector(
    platform: str,
    session: AsyncSession = Depends(get_session),
) -> dict:
    repo = CollectorRepository(session)
    status = await repo.get_status(platform)
    if not status:
        raise HTTPException(status_code=404, detail=f"Collector '{platform}' not found")
    status.is_running = True
    status.health = "healthy"
    status.errors = 0
    status.last_error = None
    session.add(status)
    await session.commit()
    logger.info("collector_restart_triggered", platform=platform)
    return {"status": "ok", "platform": platform, "action": "restart"}


@sources_router.get("")
async def list_sources(
    show_sample: bool = Query(default=True),
    session: AsyncSession = Depends(get_session),
) -> list[MonitoredSourceResponse]:
    repo = SourceRepository(session)
    sources = await repo.list_all(show_sample=show_sample)
    return [
        MonitoredSourceResponse(
            id=str(s.id),
            platform=s.platform,
            name=s.name,
            identifier=s.identifier,
            keywords=s.keywords or [],
            is_active=s.is_active,
            show_on_dashboard=s.show_on_dashboard,
            created_at=s.created_at.isoformat(),
            updated_at=s.updated_at.isoformat(),
        )
        for s in sources
    ]


@sources_router.post("")
async def create_source(
    body: MonitoredSourceCreate,
    session: AsyncSession = Depends(get_session),
) -> MonitoredSourceResponse:
    repo = SourceRepository(session)
    source = await repo.create(body.model_dump(by_alias=False))
    return MonitoredSourceResponse(
        id=str(source.id),
        platform=source.platform,
        name=source.name,
        identifier=source.identifier,
        keywords=source.keywords or [],
        is_active=source.is_active,
        show_on_dashboard=source.show_on_dashboard,
        created_at=source.created_at.isoformat(),
        updated_at=source.updated_at.isoformat(),
    )


@sources_router.patch("/{source_id}")
async def update_source(
    source_id: UUID,
    body: MonitoredSourceCreate,
    session: AsyncSession = Depends(get_session),
) -> MonitoredSourceResponse:
    repo = SourceRepository(session)
    source = await repo.update(source_id, body.model_dump(by_alias=False))
    if not source:
        raise HTTPException(status_code=404, detail="Source not found")
    return MonitoredSourceResponse(
        id=str(source.id),
        platform=source.platform,
        name=source.name,
        identifier=source.identifier,
        keywords=source.keywords or [],
        is_active=source.is_active,
        show_on_dashboard=source.show_on_dashboard,
        created_at=source.created_at.isoformat(),
        updated_at=source.updated_at.isoformat(),
    )


@sources_router.delete("/{source_id}")
async def delete_source(
    source_id: UUID,
    session: AsyncSession = Depends(get_session),
) -> dict:
    repo = SourceRepository(session)
    deleted = await repo.delete(source_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Source not found")
    return {"status": "ok"}


@projects_router.get("")
async def list_projects(
    show_sample: bool = Query(default=True),
    session: AsyncSession = Depends(get_session),
) -> list[ProjectResponse]:
    repo = ProjectRepository(session)
    projects = await repo.list_all(show_sample=show_sample)
    return [
        ProjectResponse(
            id=str(p.id),
            name=p.name,
            keywords=p.keywords or [],
            platforms=p.platforms or [],
            is_active=p.is_active,
            show_on_dashboard=p.show_on_dashboard,
            check_interval_minutes=getattr(p, 'check_interval_minutes', 60),
            created_at=p.created_at.isoformat(),
            updated_at=p.updated_at.isoformat(),
        )
        for p in projects
    ]


@projects_router.post("")
async def create_project(
    body: ProjectCreate,
    session: AsyncSession = Depends(get_session),
) -> ProjectResponse:
    repo = ProjectRepository(session)
    project = await repo.create(body.model_dump(by_alias=False))
    return ProjectResponse(
        id=str(project.id),
        name=project.name,
        keywords=project.keywords or [],
        platforms=project.platforms or [],
        is_active=project.is_active,
        show_on_dashboard=project.show_on_dashboard,
        check_interval_minutes=getattr(project, 'check_interval_minutes', 60),
        created_at=project.created_at.isoformat(),
        updated_at=project.updated_at.isoformat(),
    )


@projects_router.patch("/{project_id}")
async def update_project(
    project_id: UUID,
    body: ProjectCreate,
    session: AsyncSession = Depends(get_session),
) -> ProjectResponse:
    repo = ProjectRepository(session)
    project = await repo.update(project_id, body.model_dump(by_alias=False))
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return ProjectResponse(
        id=str(project.id),
        name=project.name,
        keywords=project.keywords or [],
        platforms=project.platforms or [],
        is_active=project.is_active,
        show_on_dashboard=project.show_on_dashboard,
        check_interval_minutes=getattr(project, 'check_interval_minutes', 60),
        created_at=project.created_at.isoformat(),
        updated_at=project.updated_at.isoformat(),
    )


@projects_router.get("/{project_id}")
async def get_project(
    project_id: UUID,
    session: AsyncSession = Depends(get_session),
) -> ProjectResponse:
    repo = ProjectRepository(session)
    project = await repo.get_by_id(project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return ProjectResponse(
        id=str(project.id),
        name=project.name,
        keywords=project.keywords or [],
        platforms=project.platforms or [],
        is_active=project.is_active,
        show_on_dashboard=project.show_on_dashboard,
        check_interval_minutes=getattr(project, 'check_interval_minutes', 60),
        created_at=project.created_at.isoformat(),
        updated_at=project.updated_at.isoformat(),
    )


@projects_router.delete("/{project_id}")
async def delete_project(
    project_id: UUID,
    session: AsyncSession = Depends(get_session),
) -> dict:
    repo = ProjectRepository(session)
    deleted = await repo.delete(project_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Project not found")
    return {"status": "ok"}


@projects_router.get("/{project_id}/stats")
async def project_stats(
    project_id: UUID,
    days: int = Query(default=1, ge=1, le=365),
    session: AsyncSession = Depends(get_session),
) -> dict:
    repo = ProjectRepository(session)
    project = await repo.get_by_id(project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    post_repo = PostRepository(session)
    stats = await post_repo.get_project_stats(project, days=days)
    stats["project_id"] = str(project_id)
    stats["project_name"] = project.name
    return stats


@projects_router.post("/{project_id}/collect")
async def collect_project(
    project_id: UUID,
    days: int = Query(default=7, ge=1, le=365),
    session: AsyncSession = Depends(get_session),
) -> dict:
    repo = ProjectRepository(session)
    project = await repo.get_by_id(project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    platforms = project.platforms or []
    results = {}
    mgr = CollectorManager()

    for platform in platforms:
        try:
            await mgr.restart_collector(platform)
            status = await mgr.get_status(platform)
            results[platform] = {
                "action": "restarted",
                "posts_collected": status.posts_collected if status else 0,
            }
        except Exception as e:
            logger.exception("collect_failed", platform=platform)
            results[platform] = {"action": "error", "error": str(e)}

    # Short wait for collectors to start producing
    import asyncio

    await asyncio.sleep(2)

    post_repo = PostRepository(session)
    stats = await post_repo.get_project_stats(project, days=days)
    recent = await post_repo.get_project_stats(project, days=1)

    collector_repo = CollectorRepository(session)
    collector_statuses = {}
    for p in platforms:
        s = await collector_repo.get_status(p)
        collector_statuses[p] = {
            "posts_collected": s.posts_collected if s else 0,
            "is_running": s.is_running if s else False,
            "health": s.health if s else "unknown",
            "errors": s.errors if s else 0,
        }

    return {
        "project_id": str(project_id),
        "project_name": project.name,
        "platforms": results,
        "collector_statuses": collector_statuses,
        "stats": stats,
        "recent": recent,
    }


DISCOVERY_MOCK = {
    "twitter": {
        "elonmusk": {"name": "Elon Musk", "followers": 150_000_000},
        "jack": {"name": "Jack Dorsey", "followers": 5_200_000},
        "briankrebs": {"name": "Brian Krebs", "followers": 1_200_000},
        "taylorlorenz": {"name": "Taylor Lorenz", "followers": 850_000},
        "caseynewton": {"name": "Casey Newton", "followers": 620_000},
    },
    "telegram": {
        "bbcrussian": {"name": "BBC Russian", "subscribers": 850_000},
        "dw_russian": {"name": "DW Russian", "subscribers": 420_000},
        "meduzaproject": {"name": "Meduza", "subscribers": 310_000},
    },
    "instagram": {
        "natgeo": {"name": "National Geographic", "followers": 280_000_000},
        "bbcnews": {"name": "BBC News", "followers": 55_000_000},
        "cnn": {"name": "CNN", "followers": 28_000_000},
    },
    "linkedin": {
        "satyanadella": {"name": "Satya Nadella", "followers": 12_000_000},
        "reidhoffman": {"name": "Reid Hoffman", "followers": 8_500_000},
        "sundarpichai": {"name": "Sundar Pichai", "followers": 6_200_000},
    },
}


@discover_router.get("/search")
async def discover_sources(
    platform: str = Query(...),
    keyword: str = Query(..., min_length=1),
    session: AsyncSession = Depends(get_session),
) -> list[dict]:
    repo = PostRepository(session)
    filters = PostFilter(platform=platform, keyword=keyword, page=1, page_size=50)
    posts, _ = await repo.list_posts(filters)
    known = DISCOVERY_MOCK.get(platform, {})

    author_set: dict[str, dict] = {}
    for post in posts:
        if post.author not in author_set:
            author_set[post.author] = {
                "identifier": post.author,
                "name": post.author,
                "platform": platform,
                "posts_found": 0,
                "relevance": 0,
            }
        author_set[post.author]["posts_found"] += 1

    for identifier, data in known.items():
        if identifier not in author_set:
            author_set[identifier] = {
                "identifier": identifier,
                "name": data["name"],
                "platform": platform,
                "posts_found": 0,
                "relevance": 85,
            }

    sorted_authors = sorted(
        author_set.values(),
        key=lambda a: a["posts_found"],
        reverse=True,
    )
    return sorted_authors[:20]


PLATFORM_CONNECTIVITY_URLS = {
    "telegram": "https://api.telegram.org",
    "twitter": "https://api.twitter.com/2/tweets/search/recent",
    "instagram": "https://graph.instagram.com",
    "linkedin": "https://api.linkedin.com/rest",
}


async def _check_platform_connectivity(platform: str) -> dict:
    url = PLATFORM_CONNECTIVITY_URLS.get(platform)
    if not url:
        return {"reachable": False, "latency_ms": None, "error": "unknown platform"}

    try:
        async with httpx.AsyncClient(timeout=5.0, follow_redirects=True) as client:
            resp = await client.head(url)
            return {
                "reachable": resp.status_code < 500,
                "status_code": resp.status_code,
                "latency_ms": int(resp.elapsed.total_seconds() * 1000),
                "error": None,
            }
    except httpx.ConnectError:
        return {"reachable": False, "status_code": None, "latency_ms": None, "error": "connection_refused"}
    except httpx.TimeoutException:
        return {"reachable": False, "status_code": None, "latency_ms": None, "error": "timeout"}
    except Exception as e:
        return {"reachable": False, "status_code": None, "latency_ms": None, "error": str(e)}


def _derive_health(reachable: bool, has_credentials: bool, db_health: str) -> str:
    if not has_credentials:
        return "not_configured"
    if not reachable:
        return "unreachable"
    return db_health


@health_router.get("/platforms")
async def platform_health(
    days: int = Query(default=7, ge=1, le=90),
    show_sample: bool = Query(default=True),
    session: AsyncSession = Depends(get_session),
) -> dict:
    collector_repo = CollectorRepository(session)
    statuses = await collector_repo.list_statuses()
    post_repo = PostRepository(session)
    trends = await post_repo.get_platform_trends(days=days, show_sample=show_sample)

    connectivity_results = {}
    checks = await asyncio.gather(
        *[_check_platform_connectivity(s.platform) for s in statuses],
        return_exceptions=True,
    )
    for s, result in zip(statuses, checks):
        connectivity_results[s.platform] = (
            result if isinstance(result, dict) else {"reachable": False, "error": str(result)}
        )

    platform_map = {}
    for s in statuses:
        serialized = _serialize_collector(s)
        conn = connectivity_results.get(s.platform, {})
        has_creds = _platform_has_credentials(s.platform)
        real_health = _derive_health(conn.get("reachable", False), has_creds, s.health)
        serialized["health"] = real_health
        serialized["reachable"] = conn.get("reachable", False)
        serialized["latencyMs"] = conn.get("latency_ms")
        serialized["connectivityError"] = conn.get("error")
        serialized["configured"] = has_creds
        platform_map[s.platform] = serialized

    for t in trends:
        p = t["platform"]
        if p in platform_map:
            platform_map[p]["trends"] = t["daily"]

    return {"platforms": list(platform_map.values()), "trends": trends}


def _platform_has_credentials(platform: str) -> bool:
    if platform == "telegram":
        return bool(os.getenv("TELEGRAM_API_ID") and os.getenv("TELEGRAM_API_HASH"))
    if platform == "twitter":
        return bool(os.getenv("TWITTER_USERNAME") and os.getenv("TWITTER_PASSWORD"))
    if platform == "instagram":
        return bool(os.getenv("INSTAGRAM_USERNAME") and os.getenv("INSTAGRAM_PASSWORD"))
    if platform == "linkedin":
        return bool(os.getenv("LINKEDIN_USERNAME") and os.getenv("LINKEDIN_PASSWORD"))
    return False


async def _platform_has_db_credentials(platform: str, session: AsyncSession) -> bool:
    from backend.api.credentials import PLATFORM_FIELDS, _get_credential

    fields = PLATFORM_FIELDS.get(platform, [])
    if not fields:
        return False
    for field in fields:
        val = await _get_credential(session, field)
        if not val:
            return False
    return True


@health_router.get("/connectivity")
async def connectivity_check() -> dict:
    results = {}
    for platform, url in PLATFORM_CONNECTIVITY_URLS.items():
        results[platform] = await _check_platform_connectivity(platform)
        results[platform]["configured"] = _platform_has_credentials(platform)
    return results


@health_router.get("")
async def detailed_health(
    session: AsyncSession = Depends(get_session),
) -> dict:
    from backend.database.session import engine

    db_healthy = False
    try:
        async with engine.connect() as conn:
            await conn.execute(
                __import__("sqlalchemy").text("SELECT 1")
            )
        db_healthy = True
    except Exception:
        logger.exception("db_health_check_failed")

    repo = CollectorRepository(session)
    statuses = await repo.list_statuses()

    connectivity = {}
    checks = await asyncio.gather(
        *[_check_platform_connectivity(s.platform) for s in statuses],
        return_exceptions=True,
    )
    for s, result in zip(statuses, checks):
        conn = result if isinstance(result, dict) else {"reachable": False, "error": str(result)}
        has_creds = _platform_has_credentials(s.platform)
        connectivity[s.platform] = {
            "reachable": conn.get("reachable", False),
            "configured": has_creds,
            "health": _derive_health(conn.get("reachable", False), has_creds, s.health),
        }

    any_unreachable = any(not c["reachable"] and c["configured"] for c in connectivity.values())
    any_unhealthy = any(s.health == "unhealthy" for s in statuses)

    overall = "ok"
    if not db_healthy:
        overall = "degraded"
    elif any_unhealthy:
        overall = "degraded"

    return {
        "service": "social-listening-backend",
        "status": overall,
        "database": "connected" if db_healthy else "disconnected",
        "connectivity": connectivity,
        "total_collectors": len(statuses),
    }
