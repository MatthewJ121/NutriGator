"""Start the NutriGator API and connect its routers."""
import asyncio
import logging
import os
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routers import externals, goals, meals, profiles

logger = logging.getLogger(__name__)
SERVER_PING_INTERVAL = 5 * 60 #seconds


async def keep_render_service_awake(render_url: str):
    health_url = f"{render_url.rstrip('/')}/health"
    async with httpx.AsyncClient(timeout=10) as client:
        while True:
            await asyncio.sleep(SERVER_PING_INTERVAL)
            try:
                response = await client.get(health_url)
                response.raise_for_status()
            except httpx.HTTPError:
                logger.exception("Render health ping failed")
            else:
                logger.info("Render health ping succeeded")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    keep_alive_task = (
        asyncio.create_task(keep_render_service_awake("https://nutrigator.onrender.com"))
    )
    try:
        yield
    finally:
        if keep_alive_task:
            keep_alive_task.cancel()
            try:
                await keep_alive_task
            except asyncio.CancelledError:
                pass


app = FastAPI(title="NutriGator Backend", lifespan=lifespan)


@app.get("/health")
def health_check():
    return {"status": "ok"}


allowed_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:5174,http://127.0.0.1:5174,"
        "https://matthewj121.github.io",
    ).split(",")
    if origin.strip()
]

app.include_router(goals.router)
app.include_router(profiles.auth_router)
app.include_router(profiles.password_router)
app.include_router(profiles.premium_router)
app.include_router(externals.router)
app.include_router(meals.router)
app.include_router(meals.progress_router)
app.include_router(meals.legacy_router)

# Allow our local React frontend to call FastAPI with session cookies.
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Detail"],
)
