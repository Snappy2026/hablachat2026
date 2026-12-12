import base64
import os
import uuid
import logging
from fastapi import APIRouter, UploadFile, File, HTTPException, Depends, Response
from sqlalchemy.orm import Session as DBSession

from app.auth import require_auth
from app.database import get_db
from app.models import MediaFile

logger = logging.getLogger("uploads_router")
router = APIRouter(prefix="/api/uploads", tags=["File Uploads"])

UPLOAD_DIR = "/tmp/uploads/videos" if os.environ.get("VERCEL") == "1" else os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "uploads", "videos")
MAX_FILE_SIZE = 50 * 1024 * 1024  # 50MB
ALLOWED_TYPES = {"video/mp4", "video/quicktime", "video/webm", "video/mov", "video/x-m4v"}


@router.post("/video", dependencies=[Depends(require_auth)])
async def upload_video(file: UploadFile = File(...), db: DBSession = Depends(get_db)):
    """
    Upload a building entrance or profile video.
    Accepts MP4, MOV, WebM. Persists in database so it works reliably on Vercel serverless.
    """
    ext_check = os.path.splitext(file.filename or "")[1].lower()
    if file.content_type and file.content_type.lower() not in ALLOWED_TYPES:
        if ext_check not in {".mp4", ".mov", ".webm", ".m4v"}:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid file type: {file.content_type}. Allowed: MP4, MOV, WebM"
            )

    contents = await file.read()
    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=400,
            detail="File too large. Maximum size is 50MB."
        )

    ext = ext_check or ".mp4"
    unique_name = f"{uuid.uuid4().hex}{ext}"
    ctype = file.content_type or "video/mp4"

    media = MediaFile(
        filename=unique_name,
        content_type=ctype,
        data_base64=base64.b64encode(contents).decode("ascii"),
    )
    db.add(media)
    db.commit()

    url = f"/api/uploads/file/{unique_name}"
    logger.info(f"Video saved to DB: {unique_name} ({len(contents)} bytes)")

    return {
        "url": url,
        "filename": unique_name,
        "size": len(contents),
        "content_type": ctype
    }


PHOTO_UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "uploads", "photos")
ALLOWED_PHOTO_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif", "image/jpg"}
MAX_PHOTO_SIZE = 15 * 1024 * 1024  # 15MB

@router.post("/photo", dependencies=[Depends(require_auth)])
async def upload_photo(file: UploadFile = File(...), db: DBSession = Depends(get_db)):
    """
    Upload a model photo for auto-sending to customers.
    Persists in database (Supabase/SQLite) so it works reliably on Vercel serverless.
    """
    if file.content_type and file.content_type.lower() not in ALLOWED_PHOTO_TYPES:
        ext_check = os.path.splitext(file.filename or "")[1].lower()
        if ext_check not in {".jpg", ".jpeg", ".png", ".webp", ".gif"}:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid image type: {file.content_type}. Allowed: JPG, PNG, WebP, GIF"
            )

    contents = await file.read()
    if len(contents) > MAX_PHOTO_SIZE:
        raise HTTPException(
            status_code=400,
            detail="Image too large. Maximum size is 15MB."
        )

    ext = os.path.splitext(file.filename or "photo.jpg")[1] or ".jpg"
    unique_name = f"{uuid.uuid4().hex}{ext}"
    ctype = file.content_type or "image/jpeg"

    media = MediaFile(
        filename=unique_name,
        content_type=ctype,
        data_base64=base64.b64encode(contents).decode("ascii"),
    )
    db.add(media)
    db.commit()

    url = f"/api/uploads/file/{unique_name}"
    logger.info(f"Model photo saved to DB: {unique_name} ({len(contents)} bytes)")

    return {
        "url": url,
        "filename": unique_name,
        "size": len(contents),
        "content_type": ctype
    }


@router.get("/file/{filename}")
def get_uploaded_file(filename: str, db: DBSession = Depends(get_db)):
    """Serve an uploaded photo from the database."""
    media = db.query(MediaFile).filter(MediaFile.filename == filename).first()
    if not media:
        raise HTTPException(status_code=404, detail="File not found")
    return Response(content=base64.b64decode(media.data_base64), media_type=media.content_type)
