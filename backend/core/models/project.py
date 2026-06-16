from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Integer, JSON, String
from sqlalchemy.dialects.postgresql import UUID

from backend.database.session import Base


class Project(Base):
    __tablename__ = "projects"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String(255), nullable=False)
    keywords = Column(JSON, nullable=False, default=list)
    platforms = Column(JSON, nullable=False, default=list)
    is_active = Column(Boolean, default=True, nullable=False)
    show_on_dashboard = Column(Boolean, default=True, nullable=False)
    is_sample = Column(Boolean, default=False, nullable=False)
    check_interval_minutes = Column(Integer, default=60, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
