from __future__ import annotations

import uuid
from datetime import datetime, timedelta

import structlog
from sqlalchemy import Select, func, select, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from sqlalchemy import Select, Boolean

from shared.schemas import PostFilter

from ..core.models.collector import CollectorStatus
from ..core.models.post import SocialPost
from ..core.models.project import Project
from ..core.models.source import MonitoredSource

logger = structlog.get_logger(__name__)


class PostRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def add_post(self, post: SocialPost) -> SocialPost:
        try:
            self.session.add(post)
            await self.session.commit()
            await self.session.refresh(post)
            return post
        except Exception:
            await self.session.rollback()
            logger.exception("failed_to_add_post", platform=post.platform)
            raise

    async def get_by_platform_id(
        self, platform: str, platform_id: str
    ) -> SocialPost | None:
        stmt = (
            select(SocialPost)
            .where(
                SocialPost.platform == platform,
                SocialPost.platform_id == platform_id,
            )
            .limit(1)
        )
        result = await self.session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_by_url_hash(self, url_hash: str) -> SocialPost | None:
        stmt = (
            select(SocialPost)
            .where(SocialPost.url_hash == url_hash)
            .limit(1)
        )
        result = await self.session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_by_content_hash(self, content_hash: str) -> SocialPost | None:
        stmt = (
            select(SocialPost)
            .where(SocialPost.content_hash == content_hash)
            .limit(1)
        )
        result = await self.session.execute(stmt)
        return result.scalar_one_or_none()

    async def list_posts(
        self,
        filters: PostFilter | None = None,
        show_sample: bool = True,
    ) -> tuple[list[SocialPost], int]:
        base_query = select(SocialPost)

        count_query = select(func.count(SocialPost.id))

        if not show_sample:
            base_query = base_query.where(SocialPost.is_sample == False)
            count_query = count_query.where(SocialPost.is_sample == False)

        if filters:
            base_query, count_query = self._apply_filters(filters, base_query, count_query)

        total_stmt = await self.session.execute(count_query)
        total = total_stmt.scalar_one()

        if filters:
            page = filters.page
            page_size = filters.page_size
        else:
            page = 1
            page_size = 50

        offset = (page - 1) * page_size

        base_query = base_query.options(selectinload("*"))
        base_query = base_query.order_by(SocialPost.published_at.desc())
        base_query = base_query.offset(offset).limit(page_size)

        result = await self.session.execute(base_query)
        posts = list(result.scalars().all())

        return posts, total

    def _apply_filters(
        self,
        filters: PostFilter,
        query: Select,
        count_query: Select,
    ) -> tuple[Select, Select]:
        if filters.platform:
            query = query.where(SocialPost.platform == filters.platform)
            count_query = count_query.where(SocialPost.platform == filters.platform)

        if filters.keyword:
            keywords = [k.strip() for k in filters.keyword.split(",") if k.strip()]
            if len(keywords) > 1:
                query = query.where(SocialPost.keyword_matched.in_(keywords))
                count_query = count_query.where(SocialPost.keyword_matched.in_(keywords))
            else:
                query = query.where(SocialPost.keyword_matched == filters.keyword)
                count_query = count_query.where(SocialPost.keyword_matched == filters.keyword)

        if filters.date_from:
            query = query.where(SocialPost.published_at >= filters.date_from)
            count_query = count_query.where(
                SocialPost.published_at >= filters.date_from
            )

        if filters.date_to:
            query = query.where(SocialPost.published_at <= filters.date_to)
            count_query = count_query.where(
                SocialPost.published_at <= filters.date_to
            )

        return query, count_query

    async def get_analytics_summary(
        self,
        days: int = 30,
        show_sample: bool = True,
    ) -> dict:
        cutoff = datetime.utcnow() - timedelta(days=days)

        sample_filter = [] if show_sample else [SocialPost.is_sample == False]  # noqa: SIM300

        total_stmt = await self.session.execute(
            select(func.count(SocialPost.id)).where(
                SocialPost.published_at >= cutoff, *sample_filter
            )
        )
        total_posts = total_stmt.scalar_one()

        daily_stmt = await self.session.execute(
            select(
                func.date_trunc("day", SocialPost.published_at).label("day"),
                func.count(SocialPost.id).label("count"),
            )
            .where(SocialPost.published_at >= cutoff, *sample_filter)
            .group_by(text("day"))
            .order_by(text("day"))
        )
        daily_counts = {str(row.day): row.count for row in daily_stmt.all()}

        weekly_stmt = await self.session.execute(
            select(
                func.date_trunc("week", SocialPost.published_at).label("week"),
                func.count(SocialPost.id).label("count"),
            )
            .where(SocialPost.published_at >= cutoff, *sample_filter)
            .group_by(text("week"))
            .order_by(text("week"))
        )
        weekly_counts = {str(row.week): row.count for row in weekly_stmt.all()}

        keywords_stmt = await self.session.execute(
            select(
                SocialPost.keyword_matched,
                func.count(SocialPost.id).label("count"),
            )
            .where(
                SocialPost.published_at >= cutoff,
                SocialPost.keyword_matched.isnot(None),
                *sample_filter,
            )
            .group_by(SocialPost.keyword_matched)
            .order_by(text("count DESC"))
            .limit(20)
        )
        top_keywords = [
            {"keyword": row.keyword_matched, "count": row.count}
            for row in keywords_stmt.all()
        ]

        authors_stmt = await self.session.execute(
            select(
                SocialPost.author,
                func.count(SocialPost.id).label("count"),
            )
            .where(
                SocialPost.published_at >= cutoff,
                *sample_filter,
            )
            .group_by(SocialPost.author)
            .order_by(text("count DESC"))
            .limit(20)
        )
        top_authors = [
            {"author": row.author, "count": row.count}
            for row in authors_stmt.all()
        ]

        prev_cutoff = cutoff - timedelta(days=days)
        prev_stmt = await self.session.execute(
            select(func.count(SocialPost.id)).where(
                SocialPost.published_at >= prev_cutoff,
                SocialPost.published_at < cutoff,
                *sample_filter,
            )
        )
        prev_count = prev_stmt.scalar_one()

        growth_trend = 0.0
        if prev_count > 0:
            growth_trend = round((total_posts - prev_count) / prev_count * 100, 2)

        return {
            "total_posts": total_posts,
            "daily_counts": daily_counts,
            "weekly_counts": weekly_counts,
            "top_keywords": top_keywords,
            "top_authors": top_authors,
            "growth_trend": growth_trend,
        }

    async def get_project_stats(
        self,
        project: Project,
        days: int = 1,
        show_sample: bool = True,
    ) -> dict:
        platforms = project.platforms or []
        keywords = project.keywords or []
        cutoff = datetime.utcnow() - timedelta(days=days)

        platform_conditions = [SocialPost.platform == p for p in platforms] if platforms else []

        stmt = select(func.count(SocialPost.id)).where(SocialPost.published_at >= cutoff)
        for cond in platform_conditions:
            stmt = stmt.where(cond)
        if keywords:
            stmt = stmt.where(SocialPost.keyword_matched.in_(keywords))
        total_24h_result = await self.session.execute(stmt)
        total_24h = total_24h_result.scalar_one()

        per_platform = {}
        for p in platforms:
            p_stmt = (
                select(func.count(SocialPost.id))
                .where(SocialPost.platform == p, SocialPost.published_at >= cutoff)
            )
            if keywords:
                p_stmt = p_stmt.where(SocialPost.keyword_matched.in_(keywords))
            p_result = await self.session.execute(p_stmt)
            per_platform[p] = p_result.scalar_one()

        recent_cutoff = datetime.utcnow() - timedelta(minutes=5)
        recent_stmt = select(func.count(SocialPost.id)).where(SocialPost.published_at >= recent_cutoff)
        for cond in platform_conditions:
            recent_stmt = recent_stmt.where(cond)
        recent_result = await self.session.execute(recent_stmt)
        recent_count = recent_result.scalar_one()

        return {
            "total_24h": total_24h,
            "per_platform": per_platform,
            "recent_count": recent_count,
        }


    async def get_platform_trends(self, days: int = 7, show_sample: bool = True) -> list[dict]:
        cutoff = datetime.utcnow() - timedelta(days=days)
        sample_condition = [] if show_sample else [SocialPost.is_sample == False]  # noqa: SIM300
        stmt = select(
            SocialPost.platform,
            func.date_trunc("day", SocialPost.published_at).label("day"),
            func.count(SocialPost.id).label("count"),
        ).where(SocialPost.published_at >= cutoff, *sample_condition)
        stmt = stmt.group_by(SocialPost.platform, text("day")).order_by(text("day"))
        result = await self.session.execute(stmt)
        rows = result.all()
        trends: dict[str, dict[str, int]] = {}
        for row in rows:
            p = row.platform
            d = row.day.isoformat()[:10] if hasattr(row.day, "isoformat") else str(row.day)
            if p not in trends:
                trends[p] = {}
            trends[p][d] = row.count
        return [{"platform": p, "daily": trends[p]} for p in sorted(trends)]


class CollectorRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def upsert_status(self, status: CollectorStatus) -> CollectorStatus:
        try:
            existing = await self.get_status(status.platform)
            if existing:
                existing.is_running = status.is_running
                existing.last_run_at = status.last_run_at
                existing.posts_collected = status.posts_collected
                existing.errors = status.errors
                existing.health = status.health
                existing.last_error = status.last_error
                result = existing
            else:
                self.session.add(status)
                result = status

            await self.session.commit()
            await self.session.refresh(result)
            return result
        except Exception:
            await self.session.rollback()
            logger.exception(
                "failed_to_upsert_collector_status", platform=status.platform
            )
            raise

    async def get_status(self, platform: str) -> CollectorStatus | None:
        stmt = (
            select(CollectorStatus)
            .where(CollectorStatus.platform == platform)
            .limit(1)
        )
        result = await self.session.execute(stmt)
        return result.scalar_one_or_none()

    async def list_statuses(self) -> list[CollectorStatus]:
        stmt = select(CollectorStatus).order_by(CollectorStatus.platform)
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def update_error(
        self, platform: str, error: str
    ) -> CollectorStatus | None:
        try:
            status = await self.get_status(platform)
            if status:
                status.errors = CollectorStatus.errors + 1
                status.last_error = error
                status.health = "degraded"
                await self.session.commit()
                await self.session.refresh(status)
            return status
        except Exception:
            await self.session.rollback()
            logger.exception(
                "failed_to_update_collector_error", platform=platform
            )
            raise


class SourceRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def create(self, data: dict) -> MonitoredSource:
        source = MonitoredSource(**data)
        self.session.add(source)
        await self.session.commit()
        await self.session.refresh(source)
        return source

    async def list_all(self, show_sample: bool = True) -> list[MonitoredSource]:
        stmt = select(MonitoredSource).order_by(MonitoredSource.created_at.desc())
        if not show_sample:
            stmt = stmt.where(MonitoredSource.is_sample == False)
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def get_by_id(self, source_id: uuid.UUID) -> MonitoredSource | None:
        stmt = select(MonitoredSource).where(MonitoredSource.id == source_id)
        result = await self.session.execute(stmt)
        return result.scalar_one_or_none()

    async def update(self, source_id: uuid.UUID, data: dict) -> MonitoredSource | None:
        source = await self.get_by_id(source_id)
        if not source:
            return None
        for key, value in data.items():
            setattr(source, key, value)
        await self.session.commit()
        await self.session.refresh(source)
        return source

    async def delete(self, source_id: uuid.UUID) -> bool:
        source = await self.get_by_id(source_id)
        if not source:
            return False
        await self.session.delete(source)
        await self.session.commit()
        return True


class ProjectRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def create(self, data: dict) -> Project:
        project = Project(**data)
        self.session.add(project)
        await self.session.commit()
        await self.session.refresh(project)
        return project

    async def list_all(self, show_sample: bool = True, page: int = 1, page_size: int = 50) -> list[Project]:
        stmt = select(Project).order_by(Project.created_at.desc())
        if not show_sample:
            stmt = stmt.where(Project.is_sample == False)
        offset = (page - 1) * page_size
        stmt = stmt.offset(offset).limit(page_size)
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def get_by_id(self, project_id: uuid.UUID) -> Project | None:
        stmt = select(Project).where(Project.id == project_id)
        result = await self.session.execute(stmt)
        return result.scalar_one_or_none()

    async def update(self, project_id: uuid.UUID, data: dict) -> Project | None:
        project = await self.get_by_id(project_id)
        if not project:
            return None
        for key, value in data.items():
            setattr(project, key, value)
        await self.session.commit()
        await self.session.refresh(project)
        return project

    async def delete(self, project_id: uuid.UUID) -> bool:
        project = await self.get_by_id(project_id)
        if not project:
            return False
        await self.session.delete(project)
        await self.session.commit()
        return True
