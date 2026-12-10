import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.security import job_rate_limiter
from app.db.database import get_db
from app.db.models import CaptionSegment, Export, Profile, Project, RenderJob, UploadedVideo
from app.schemas.project import ExportCreateRequest
from app.services.credits import assert_export_allowed, calculate_export_credits
from app.services.storage import storage_service

router = APIRouter(tags=["exports"])


@router.post("/api/projects/{project_id}/exports", status_code=status.HTTP_202_ACCEPTED)
async def create_export(
    project_id: str,
    payload: ExportCreateRequest,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    job_rate_limiter.check(f"export:{user.id}")
    proj = await db.get(Project, project_id)
    if not proj or proj.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    vid = (
        await db.execute(
            select(UploadedVideo)
            .where(UploadedVideo.project_id == proj.id)
            .order_by(UploadedVideo.created_at.desc())
        )
    ).scalars().first()
    if not vid:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Upload a video before exporting")

    segs_exist = (
        await db.execute(select(CaptionSegment.id).where(CaptionSegment.project_id == proj.id).limit(1))
    ).scalar_one_or_none()
    if not segs_exist:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Generate or add captions before exporting",
        )

    resolution = payload.resolution if payload.format == "mp4" else "subtitle"
    aspect = payload.aspect_ratio or proj.aspect_ratio

    # Check plan limits & available credits upfront (no deduction yet)
    estimated_credits = await assert_export_allowed(
        db,
        user.id,
        vid.duration_seconds,
        payload.resolution,
        payload.format,
    )

    if payload.idempotency_key:
        existing_job = (
            await db.execute(select(RenderJob).where(RenderJob.idempotency_key == payload.idempotency_key))
        ).scalar_one_or_none()
        if existing_job and existing_job.user_id == user.id:
            exp_id = existing_job.payload.get("export_id")
            exp_row = await db.get(Export, exp_id) if exp_id else None
            return {
                "export_id": exp_row.id if exp_row else None,
                "job_id": existing_job.id,
                "status": existing_job.status,
                "estimated_credits": estimated_credits,
            }

    export_row = Export(
        project_id=proj.id,
        user_id=user.id,
        format=payload.format,
        resolution=resolution,
        aspect_ratio=aspect,
        duration_seconds=vid.duration_seconds,
        credits_charged=0,
        status="queued",
    )
    db.add(export_row)
    await db.flush()

    job = RenderJob(
        project_id=proj.id,
        user_id=user.id,
        job_type="export",
        status="queued",
        progress=0,
        idempotency_key=payload.idempotency_key or f"exp-{uuid.uuid4()}",
        payload={"export_id": export_row.id},
    )
    db.add(job)
    await db.flush()

    export_row.render_job_id = job.id
    await db.commit()

    return {
        "export_id": export_row.id,
        "job_id": job.id,
        "status": "queued",
        "estimated_credits": estimated_credits,
    }


@router.get("/api/exports")
async def list_exports(
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(Export).where(Export.user_id == user.id).order_by(Export.created_at.desc()).limit(100)
        )
    ).scalars().all()

    items = []
    for e in rows:
        proj = await db.get(Project, e.project_id)
        job = await db.get(RenderJob, e.render_job_id) if e.render_job_id else None
        download_url = None
        if e.status == "completed" and e.storage_key:
            safe_name = f"{(proj.name if proj else 'caption-studio').replace(' ', '_')}_{e.resolution}.{e.format}"
            download_url = storage_service.create_signed_download_url(
                e.storage_key,
                user.id,
                expires_in=3600,
                filename=safe_name,
            )
        items.append(
            {
                "id": e.id,
                "project_id": e.project_id,
                "project_name": proj.name if proj else "Deleted project",
                "render_job_id": e.render_job_id,
                "format": e.format,
                "resolution": e.resolution,
                "aspect_ratio": e.aspect_ratio,
                "file_size_bytes": e.file_size_bytes,
                "duration_seconds": e.duration_seconds,
                "credits_charged": e.credits_charged,
                "status": e.status,
                "progress": job.progress if job else (100 if e.status == "completed" else 0),
                "error_message": e.error_message,
                "download_url": download_url,
                "created_at": e.created_at,
                "expires_at": e.expires_at,
            }
        )
    return items


@router.post("/api/exports/{export_id}/retry", status_code=status.HTTP_202_ACCEPTED)
async def retry_export(
    export_id: str,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    exp = await db.get(Export, export_id)
    if not exp or exp.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Export not found")
    if exp.status not in ("failed", "cancelled"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only failed or cancelled exports can be retried")

    await assert_export_allowed(db, user.id, exp.duration_seconds, exp.resolution, exp.format)

    exp.status = "queued"
    exp.error_message = None
    job = RenderJob(
        project_id=exp.project_id,
        user_id=user.id,
        job_type="export",
        status="queued",
        progress=0,
        idempotency_key=f"retry-{exp.id}-{uuid.uuid4().hex[:8]}",
        payload={"export_id": exp.id},
    )
    db.add(job)
    await db.flush()
    exp.render_job_id = job.id
    await db.commit()

    return {"export_id": exp.id, "job_id": job.id, "status": "queued"}


@router.get("/api/projects/{project_id}/export-quote")
async def get_export_quote(
    project_id: str,
    format: str = "mp4",
    resolution: str = "1080p",
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    proj = await db.get(Project, project_id)
    if not proj or proj.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    vid = (
        await db.execute(select(UploadedVideo).where(UploadedVideo.project_id == proj.id))
    ).scalars().first()
    dur = vid.duration_seconds if vid else 0.0
    credits_needed = calculate_export_credits(dur, resolution, format)
    return {
        "duration_seconds": dur,
        "format": format,
        "resolution": resolution,
        "credits_needed": credits_needed,
    }
