"""
Event model for logging commands and actions
"""

from datetime import datetime
from sqlalchemy import String, DateTime, Integer, Boolean, ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


class Event(Base):
    """Event model for tracking all user interactions"""

    __tablename__ = "events"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=True)
    session_id: Mapped[str] = mapped_column(String(100), index=True)

    # Event details
    event_type: Mapped[str] = mapped_column(String(50))  # command, error, pageview, action
    command: Mapped[str] = mapped_column(Text, nullable=True)
    intent: Mapped[str] = mapped_column(String(100), nullable=True)
    success: Mapped[bool] = mapped_column(Boolean, nullable=True)
    error: Mapped[str] = mapped_column(Text, nullable=True)

    # Context
    url: Mapped[str] = mapped_column(Text, nullable=True)
    page_title: Mapped[str] = mapped_column(String(500), nullable=True)

    # Metrics
    duration_ms: Mapped[int] = mapped_column(Integer, nullable=True)

    # Timestamps
    timestamp: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    # Extra data stored as JSON string
    extra_data: Mapped[str] = mapped_column(Text, nullable=True, default="{}")

    # Relationships
    user = relationship("User", back_populates="events")

    def __repr__(self) -> str:
        return f"Event(id={self.id}, type={self.event_type}, command={self.command})"
