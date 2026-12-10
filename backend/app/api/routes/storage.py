from fastapi import APIRouter, HTTPException, Query, status
from fastapi.responses import FileResponse

from app.services.storage import storage_service

router = APIRouter(prefix="/api/storage", tags=["storage"])


@router.get("/signed-download")
async def signed_download(
    key: str = Query(...),
    uid: str = Query(...),
    exp: int = Query(...),
    sig: str = Query(...),
    filename: str | None = Query(default=None),
):
    if not storage_service.verify_signed_download(key, uid, exp, sig):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid or expired signed URL")

    path = storage_service.get_readable_local_path(key)
    if not path or not path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored file not found")

    media_type = "application/octet-stream"
    if key.endswith(".mp4"):
        media_type = "video/mp4"
    elif key.endswith(".mov"):
        media_type = "video/quicktime"
    elif key.endswith(".jpg") or key.endswith(".jpeg"):
        media_type = "image/jpeg"
    elif key.endswith(".srt"):
        media_type = "application/x-subrip"
    elif key.endswith(".vtt"):
        media_type = "text/vtt"

    return FileResponse(
        path=path,
        media_type=media_type,
        filename=filename,
    )
