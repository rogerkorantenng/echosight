"""
Events API endpoints for logging extension events
"""

from datetime import datetime
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.db.database import get_db
from app.models.event import Event
from app.models.session import Session

router = APIRouter()


# Schemas
class EventCreate(BaseModel):
    type: str
    command: str | None = None
    intent: str | None = None
    success: bool | None = None
    error: str | None = None
    duration: int | None = None
    url: str | None = None
    timestamp: str | None = None
    sessionId: str


class EventBatch(BaseModel):
    events: list[EventCreate]


class EventResponse(BaseModel):
    id: int
    event_type: str
    command: str | None
    success: bool | None
    timestamp: datetime

    class Config:
        from_attributes = True


# Endpoints
@router.post("")
async def log_events(batch: EventBatch, db: AsyncSession = Depends(get_db)):
    """Log a batch of events from the extension"""
    logged_count = 0

    for event_data in batch.events:
        # Get or create session
        session = await get_or_create_session(db, event_data.sessionId)

        # Create event
        event = Event(
            session_id=event_data.sessionId,
            event_type=event_data.type,
            command=event_data.command,
            intent=event_data.intent,
            success=event_data.success,
            error=event_data.error,
            duration_ms=event_data.duration,
            url=event_data.url,
            timestamp=datetime.fromisoformat(event_data.timestamp.replace("Z", "+00:00"))
            if event_data.timestamp
            else datetime.utcnow(),
        )
        db.add(event)
        logged_count += 1

        # Update session stats
        session.command_count += 1
        if event_data.success:
            session.success_count += 1
        elif event_data.error:
            session.error_count += 1
        session.last_activity = datetime.utcnow()

    await db.commit()

    return {"logged": logged_count}


@router.get("/recent", response_model=list[EventResponse])
async def get_recent_events(
    limit: int = 50,
    session_id: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    """Get recent events"""
    query = select(Event).order_by(Event.timestamp.desc()).limit(limit)

    if session_id:
        query = query.where(Event.session_id == session_id)

    result = await db.execute(query)
    events = result.scalars().all()

    return events


async def get_or_create_session(db: AsyncSession, session_id: str) -> Session:
    """Get existing session or create new one"""
    result = await db.execute(
        select(Session).where(Session.session_id == session_id)
    )
    session = result.scalar_one_or_none()

    if not session:
        session = Session(session_id=session_id)
        db.add(session)
        await db.flush()

    return session
