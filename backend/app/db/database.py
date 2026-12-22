from pathlib import Path
from typing import Any, AsyncGenerator, Dict

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import get_settings


def _normalize_db_url(raw_url: str) -> str:
    if raw_url.startswith("sqlite+aiosqlite:///./"):
        rel = raw_url.removeprefix("sqlite+aiosqlite:///./")
        abs_path = Path(__file__).resolve().parents[2] / rel
        abs_path.parent.mkdir(parents=True, exist_ok=True)
        return f"sqlite+aiosqlite:///{abs_path.as_posix()}"
    if raw_url.startswith("postgres://"):
        return "postgresql+asyncpg://" + raw_url.removeprefix("postgres://")
    if raw_url.startswith("postgresql://"):
        return "postgresql+asyncpg://" + raw_url.removeprefix("postgresql://")
    return raw_url


settings = get_settings()
DATABASE_URL = _normalize_db_url(settings.DATABASE_URL)

connect_args: Dict[str, Any] = {}
if DATABASE_URL.startswith("postgresql+asyncpg://"):
    connect_args["timeout"] = 10
    connect_args["command_timeout"] = 30
    if ":6543/" in DATABASE_URL:
        # Required for Supabase PgBouncer transaction pooler
        connect_args["statement_cache_size"] = 0

engine = create_async_engine(
    DATABASE_URL,
    echo=False,
    future=True,
    pool_pre_ping=True,
    pool_timeout=15,
    pool_recycle=300,
    connect_args=connect_args,
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session
