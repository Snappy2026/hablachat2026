import os
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.database import engine, Base, ensure_columns
from app.seed import seed_demo_data
from app.routers import webhooks, reviews, sessions, bookings, settings, ws, reply_patterns, uploads, onboarding, phone_numbers, payments

# Configure Logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("main")

# Ensure uploads directory exists
UPLOADS_DIR = "/tmp/uploads" if os.environ.get("VERCEL") == "1" else os.path.join(os.path.dirname(os.path.dirname(__file__)), "uploads")
os.makedirs(os.path.join(UPLOADS_DIR, "videos"), exist_ok=True)
os.makedirs(os.path.join(UPLOADS_DIR, "photos"), exist_ok=True)

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize Database Tables
    logger.info("Initializing database tables...")
    Base.metadata.create_all(bind=engine)
    ensure_columns()
    # Seed initial demo data
    seed_demo_data()
    yield
    logger.info("Shutting down application...")

is_prod = os.environ.get("VERCEL") == "1"

app = FastAPI(
    title="HablaChat API",
    description="Backend API for HablaChat WhatsApp & SMS AI Manager",
    version="1.0.0",
    lifespan=lifespan,
    docs_url=None if is_prod else "/docs",
    redoc_url=None if is_prod else "/redoc",
    openapi_url=None if is_prod else "/openapi.json",
)

# Restrict CORS to trusted frontend origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://www.hablachat.app",
        "https://hablachat.app",
        "https://hablachat2026.vercel.app",
        "http://localhost:5173",
        "http://localhost:3000",
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

# Mount static file serving for uploaded videos
app.mount("/uploads", StaticFiles(directory=UPLOADS_DIR), name="uploads")

# Register Routers
app.include_router(webhooks.router)
app.include_router(reviews.router)
app.include_router(sessions.router)
app.include_router(bookings.router)
app.include_router(settings.router)
app.include_router(reply_patterns.router)
app.include_router(uploads.router)
app.include_router(onboarding.router)
app.include_router(phone_numbers.router)
app.include_router(payments.router)
app.include_router(ws.router)

@app.get("/healthcheck", tags=["Health Check"])
@app.get("/api/health", tags=["Health Check"])
def healthcheck():
    return {
        "status": "healthy",
        "service": "Claude (Haiku 4.5) Messaging Engine",
        "version": "1.0.0"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8085, reload=True)

