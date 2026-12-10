import asyncio
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import admin, auth, billing, captions, exports, projects, storage
from app.core.config import get_settings
from app.db.database import AsyncSessionLocal, engine
from app.db.models import Base
from app.db.seed import seed_initial_data
from app.services.jobs import worker_loop


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with AsyncSessionLocal() as db:
        await seed_initial_data(db)

    stop_event = asyncio.Event()
    worker_task = None
    if os.getenv("ENABLE_EMBEDDED_WORKER", "true").lower() == "true":
        worker_task = asyncio.create_task(worker_loop(stop_event, poll_interval=0.8))

    try:
        yield
    finally:
        stop_event.set()
        if worker_task:
            try:
                await asyncio.wait_for(worker_task, timeout=5.0)
            except asyncio.TimeoutError:
                worker_task.cancel()


settings = get_settings()

app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(projects.router)
app.include_router(captions.router)
app.include_router(exports.router)
app.include_router(billing.router)
app.include_router(admin.router)
app.include_router(storage.router)


@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "asr_provider": settings.ASR_PROVIDER,
        "storage_provider": settings.STORAGE_PROVIDER,
    }
