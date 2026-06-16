from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, JSON, String, Text
from sqlalchemy.dialects.postgresql import UUID

from backend.database.session import Base


class MonitoredSource(Base):
    __tablename__ = "monitored_sources"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    platform = Column(String(50), nullable=False)
    name = Column(String(255), nullable=False)
    identifier = Column(String(255), nullable=False)
    keywords = Column(JSON, nullable=False, default=list)
    is_active = Column(Boolean, default=True, nullable=False)
    show_on_dashboard = Column(Boolean, default=True, nullable=False)
    is_sample = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
