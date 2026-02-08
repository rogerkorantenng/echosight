"""
Analytics API endpoints
"""

from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, Integer

from app.db.database import get_db
from app.models.event import Event

router = APIRouter()


# Schemas
class SummaryResponse(BaseModel):
    total_commands: int
    success_rate: float
    sites_visited: int
    time_saved_minutes: float
    commands_today: int
    commands_this_week: int


class CommandBreakdown(BaseModel):
    intent: str
    count: int
    success_rate: float


class SiteStats(BaseModel):
    domain: str
    command_count: int
    success_rate: float
    avg_duration_ms: float


class TimeSeriesPoint(BaseModel):
    date: str
    count: int


# Helpers
def extract_domain(url: str) -> str:
    """Extract domain from URL"""
    if not url:
        return "unknown"
    try:
        from urllib.parse import urlparse
        parsed = urlparse(url)
        return parsed.netloc or "unknown"
    except Exception:
        return "unknown"


# Endpoints
@router.get("/summary", response_model=SummaryResponse)
async def get_summary(
    session_id: str | None = None,
    user_id: int | None = None,
    db: AsyncSession = Depends(get_db),
):
    """Get analytics summary"""
    now = datetime.utcnow()
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week_ago = now - timedelta(days=7)

    # Base query filters
    filters = [Event.event_type == "command"]
    if session_id:
        filters.append(Event.session_id == session_id)
    if user_id:
        filters.append(Event.user_id == user_id)

    # Total commands
    result = await db.execute(
        select(func.count(Event.id)).where(and_(*filters))
    )
    total_commands = result.scalar() or 0

    # Success rate
    if total_commands > 0:
        result = await db.execute(
            select(func.count(Event.id)).where(
                and_(*filters, Event.success.is_(True))
            )
        )
        success_count = result.scalar() or 0
        success_rate = (success_count / total_commands) * 100
    else:
        success_rate = 0.0

    # Unique sites
    result = await db.execute(
        select(func.count(func.distinct(Event.url))).where(and_(*filters))
    )
    sites_visited = result.scalar() or 0

    # Commands today
    result = await db.execute(
        select(func.count(Event.id)).where(
            and_(*filters, Event.timestamp >= today)
        )
    )
    commands_today = result.scalar() or 0

    # Commands this week
    result = await db.execute(
        select(func.count(Event.id)).where(
            and_(*filters, Event.timestamp >= week_ago)
        )
    )
    commands_this_week = result.scalar() or 0

    # Estimate time saved (assume 30 seconds per automated command)
    time_saved_minutes = (total_commands * 30) / 60

    return SummaryResponse(
        total_commands=total_commands,
        success_rate=round(success_rate, 1),
        sites_visited=sites_visited,
        time_saved_minutes=round(time_saved_minutes, 1),
        commands_today=commands_today,
        commands_this_week=commands_this_week,
    )


@router.get("/commands", response_model=list[CommandBreakdown])
async def get_command_breakdown(
    session_id: str | None = None,
    limit: int = Query(default=10, le=50),
    db: AsyncSession = Depends(get_db),
):
    """Get breakdown of commands by intent"""
    filters = [Event.event_type == "command", Event.intent.isnot(None)]
    if session_id:
        filters.append(Event.session_id == session_id)

    # Get counts by intent
    result = await db.execute(
        select(
            Event.intent,
            func.count(Event.id).label("count"),
            func.sum(func.cast(Event.success, Integer)).label("success_count"),
        )
        .where(and_(*filters))
        .group_by(Event.intent)
        .order_by(func.count(Event.id).desc())
        .limit(limit)
    )

    breakdowns = []
    for row in result:
        intent, count, success_count = row
        success_rate = ((success_count or 0) / count) * 100 if count > 0 else 0
        breakdowns.append(
            CommandBreakdown(
                intent=intent or "unknown",
                count=count,
                success_rate=round(success_rate, 1),
            )
        )

    return breakdowns


@router.get("/sites", response_model=list[SiteStats])
async def get_site_stats(
    session_id: str | None = None,
    limit: int = Query(default=10, le=50),
    db: AsyncSession = Depends(get_db),
):
    """Get statistics by site/domain"""
    filters = [Event.event_type == "command", Event.url.isnot(None)]
    if session_id:
        filters.append(Event.session_id == session_id)

    # Get all events with URLs
    result = await db.execute(
        select(Event.url, Event.success, Event.duration_ms).where(and_(*filters))
    )

    # Aggregate by domain
    domain_stats: dict = {}
    for url, success, duration in result:
        domain = extract_domain(url)
        if domain not in domain_stats:
            domain_stats[domain] = {
                "count": 0,
                "success": 0,
                "total_duration": 0,
            }
        domain_stats[domain]["count"] += 1
        if success:
            domain_stats[domain]["success"] += 1
        if duration:
            domain_stats[domain]["total_duration"] += duration

    # Convert to response
    sites = []
    for domain, stats in sorted(
        domain_stats.items(), key=lambda x: x[1]["count"], reverse=True
    )[:limit]:
        success_rate = (stats["success"] / stats["count"]) * 100 if stats["count"] > 0 else 0
        avg_duration = stats["total_duration"] / stats["count"] if stats["count"] > 0 else 0
        sites.append(
            SiteStats(
                domain=domain,
                command_count=stats["count"],
                success_rate=round(success_rate, 1),
                avg_duration_ms=round(avg_duration, 0),
            )
        )

    return sites


@router.get("/timeline", response_model=list[TimeSeriesPoint])
async def get_timeline(
    days: int = Query(default=7, le=30),
    session_id: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    """Get command count over time"""
    now = datetime.utcnow()
    start_date = now - timedelta(days=days)

    filters = [Event.event_type == "command", Event.timestamp >= start_date]
    if session_id:
        filters.append(Event.session_id == session_id)

    # Get all events in range
    result = await db.execute(
        select(Event.timestamp).where(and_(*filters))
    )

    # Aggregate by date
    date_counts: dict = {}
    for (timestamp,) in result:
        date_str = timestamp.strftime("%Y-%m-%d")
        date_counts[date_str] = date_counts.get(date_str, 0) + 1

    # Fill in missing dates
    timeline = []
    current = start_date
    while current <= now:
        date_str = current.strftime("%Y-%m-%d")
        timeline.append(
            TimeSeriesPoint(date=date_str, count=date_counts.get(date_str, 0))
        )
        current += timedelta(days=1)

    return timeline
