"""
Seed test data for dashboard demo
"""

import asyncio
from datetime import datetime, timedelta
import random

from sqlalchemy.ext.asyncio import AsyncSession
from app.db.database import async_session_maker, init_db
from app.models.event import Event
from app.models.session import Session


SAMPLE_COMMANDS = [
    ("describe this page", "describe_page", True),
    ("read the main content", "read_content", True),
    ("click submit button", "click_element", True),
    ("scroll down", "scroll", True),
    ("click login", "click_element", True),
    ("describe page", "describe_page", True),
    ("list buttons", "list_elements", True),
    ("scroll up", "scroll", True),
    ("click sign up", "click_element", False),
    ("navigate to home", "navigate", True),
    ("fill the form", "fill_form", True),
    ("read content", "read_content", True),
    ("click menu", "click_element", True),
    ("scroll to top", "scroll", True),
    ("describe", "describe_page", True),
]

SAMPLE_URLS = [
    "https://amazon.com/products",
    "https://google.com/search",
    "https://github.com/dashboard",
    "https://nytimes.com/article",
    "https://twitter.com/home",
    "https://linkedin.com/feed",
    "https://reddit.com/r/accessibility",
    "https://stackoverflow.com/questions",
]


async def seed_events(db: AsyncSession, count: int = 100):
    """Seed sample events"""
    session_id = f"demo-session-{random.randint(1000, 9999)}"

    # Create session
    session = Session(
        session_id=session_id,
        command_count=0,
        success_count=0,
        error_count=0,
    )
    db.add(session)

    now = datetime.utcnow()

    for i in range(count):
        # Random time in the past 7 days
        days_ago = random.randint(0, 6)
        hours_ago = random.randint(0, 23)
        timestamp = now - timedelta(days=days_ago, hours=hours_ago, minutes=random.randint(0, 59))

        # Random command
        command, intent, success = random.choice(SAMPLE_COMMANDS)
        # Sometimes fail
        if random.random() < 0.1:
            success = False

        event = Event(
            session_id=session_id,
            event_type="command",
            command=command,
            intent=intent,
            success=success,
            error="Element not found" if not success else None,
            duration_ms=random.randint(100, 2000),
            url=random.choice(SAMPLE_URLS),
            timestamp=timestamp,
        )
        db.add(event)

        session.command_count += 1
        if success:
            session.success_count += 1
        else:
            session.error_count += 1

    session.pages_visited = len(set(SAMPLE_URLS))
    await db.commit()

    print(f"Seeded {count} events with session {session_id}")
    return session_id


async def main():
    """Run seeding"""
    await init_db()

    async with async_session_maker() as db:
        session_id = await seed_events(db, count=150)
        print(f"Done! Session ID: {session_id}")


if __name__ == "__main__":
    asyncio.run(main())
