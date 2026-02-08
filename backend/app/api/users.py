"""
Users API endpoints
"""

import json
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.models.user import User
from app.api.auth import get_current_user

router = APIRouter()


# Schemas
class UserPreferences(BaseModel):
    voice_speed: float = 1.0
    voice_pitch: float = 1.0
    language: str = "en-US"
    confirm_actions: bool = True
    auto_describe_pages: bool = False
    theme: str = "dark"


class UserUpdate(BaseModel):
    name: str | None = None
    preferences: UserPreferences | None = None


class UserProfileResponse(BaseModel):
    id: int
    email: str
    name: str | None
    preferences: UserPreferences

    class Config:
        from_attributes = True


# Endpoints
@router.get("/profile", response_model=UserProfileResponse)
async def get_profile(current_user: User = Depends(get_current_user)):
    """Get user profile with preferences"""
    prefs = json.loads(current_user.preferences or "{}")
    return UserProfileResponse(
        id=current_user.id,
        email=current_user.email,
        name=current_user.name,
        preferences=UserPreferences(**prefs),
    )


@router.put("/profile")
async def update_profile(
    update: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update user profile"""
    if update.name is not None:
        current_user.name = update.name

    if update.preferences is not None:
        current_user.preferences = json.dumps(update.preferences.model_dump())

    await db.commit()
    await db.refresh(current_user)

    return {"message": "Profile updated"}


@router.get("/preferences", response_model=UserPreferences)
async def get_preferences(current_user: User = Depends(get_current_user)):
    """Get user preferences"""
    prefs = json.loads(current_user.preferences or "{}")
    return UserPreferences(**prefs)


@router.put("/preferences")
async def update_preferences(
    preferences: UserPreferences,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update user preferences"""
    current_user.preferences = json.dumps(preferences.model_dump())
    await db.commit()

    return {"message": "Preferences updated"}
