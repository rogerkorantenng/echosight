"""
EchoSight Backend API
FastAPI application for handling Nova AI requests and analytics
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from app.api import auth, events, analytics, nova, users
from app.db.database import init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan handler"""
    # Startup
    await init_db()
    yield
    # Shutdown
    pass


app = FastAPI(
    title="EchoSight API",
    description="Backend API for EchoSight - Voice-Driven Agentic UI Assistant",
    version="0.1.0",
    lifespan=lifespan,
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",  # Dashboard dev
        "http://localhost:3000",  # Alternative dev
        "https://main.d3b70blj8317cd.amplifyapp.com",  # Dashboard production
        "https://d3b70blj8317cd.amplifyapp.com",  # Dashboard production alt
    ],
    allow_origin_regex=r"chrome-extension://.*",  # Chrome extension
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(events.router, prefix="/api/events", tags=["events"])
app.include_router(analytics.router, prefix="/api/analytics", tags=["analytics"])
app.include_router(nova.router, prefix="/api/nova", tags=["nova"])
app.include_router(users.router, prefix="/api/users", tags=["users"])


@app.get("/")
async def root():
    """Root endpoint"""
    return {
        "name": "EchoSight API",
        "version": "0.1.0",
        "status": "running",
    }


@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {"status": "healthy"}
