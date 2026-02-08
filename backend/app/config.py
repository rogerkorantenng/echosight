"""
Application configuration
"""

from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    """Application settings"""

    # App
    app_name: str = "EchoSight API"
    debug: bool = False

    # Database (SQLite for development, PostgreSQL for production)
    database_url: str = "sqlite+aiosqlite:///./echosight.db"

    # JWT
    jwt_secret_key: str = "your-secret-key-change-in-production"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24 * 7  # 7 days

    # AWS
    aws_region: str = "us-east-1"
    aws_access_key_id: str = ""
    aws_secret_access_key: str = ""

    # Nova Models (via AWS Bedrock)
    nova_lite_model_id: str = "amazon.nova-lite-v1:0"
    nova_pro_model_id: str = "amazon.nova-pro-v1:0"
    nova_sonic_model_id: str = "amazon.nova-sonic-v1:0"

    class Config:
        env_file = ".env"
        extra = "ignore"


@lru_cache
def get_settings() -> Settings:
    """Get cached settings"""
    return Settings()
