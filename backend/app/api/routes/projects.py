import shutil
import tempfile
import uuid
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.db.database import get_db
from app.db.models import (
    CaptionSegment,
    CaptionTemplate,
    Export,
    Profile,
    Project,
    RenderJob,
    Transcript,
    TranscriptWord,
    UploadedVideo,
)
from app.schemas.project import (
    ProjectCreateRequest,
    ProjectDetailResponse,
    ProjectSummaryResponse,
    ProjectUpdateRequest,
    SegmentItem,
    VideoResponse,
    WordItem,
)
from app.services.credits import ensure_credit_account, get_user_plan
from app.services.ffmpeg_service import generate_thumbnail, probe_video
from app.services.storage import storage_service

router = APIRouter(prefix="/api/projects", tags=["projects"])

ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".mov", ".m4v", ".webm"}
ALLOWED_MIME_PREFIXES = ("video/mp4", "video/quicktime", "video/webm", "application/octet-stream")


async def _get_owned_project(db: AsyncSession, project_id: str, user_id: str) -> Project:
    proj = await db.get(Project, project_id)
    if not proj or proj.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return proj


@router.get("/dashboard/summary")
async def dashboard_summary(
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    total_projects = (
        await db.execute(select(func.count(Project.id)).where(Project.user_id == user.id))
    ).scalar_one()
    total_exports = (
        await db.execute(
            select(func.count(Export.id)).where(Export.user_id == user.id, Export.status == "completed")
        )
    ).scalar_one()
    acct = await ensure_credit_account(db, user.id)
    plan = await get_user_plan(db, user.id)

    active_jobs = (
        await db.execute(
            select(RenderJob)
            .where(RenderJob.user_id == user.id, RenderJob.status.in_(["queued", "uploading", "processing"]))
            .order_by(RenderJob.created_at.desc())
            .limit(10)
        )
    ).scalars().all()

    return {
        "total_projects": total_projects,
        "total_exports": total_exports,
        "available_credits": acct.available_credits,
        "used_credits": acct.used_credits,
        "plan_code": plan.code,
        "plan_name": plan.name,
        "max_duration_seconds": plan.max_duration_seconds,
        "max_resolution": plan.max_resolution,
        "active_jobs": [
            {
                "id": j.id,
                "project_id": j.project_id,
                "job_type": j.job_type,
                "status": j.status,
                "progress": j.progress,
                "created_at": j.created_at,
            }
            for j in active_jobs
        ],
    }


@router.get("", response_model=List[ProjectSummaryResponse])
async def list_projects(
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    projects = (
        await db.execute(select(Project).where(Project.user_id == user.id).order_by(Project.updated_at.desc()))
    ).scalars().all()

    summaries: List[ProjectSummaryResponse] = []
    for p in projects:
        vid = (
            await db.execute(
                select(UploadedVideo)
                .where(UploadedVideo.project_id == p.id)
                .order_by(UploadedVideo.created_at.desc())
            )
        ).scalars().first()
        thumb_url = (
            storage_service.create_signed_download_url(vid.thumbnail_key, user.id)
            if vid and vid.thumbnail_key
            else None
        )
        summaries.append(
            ProjectSummaryResponse(
                id=p.id,
                name=p.name,
                language_mode=p.language_mode,
                aspect_ratio=p.aspect_ratio,
                status=p.status,
                active_template_slug=p.active_template_slug,
                created_at=p.created_at,
                updated_at=p.updated_at,
                original_filename=vid.original_filename if vid else None,
                duration_seconds=vid.duration_seconds if vid else 0.0,
                thumbnail_url=thumb_url,
            )
        )
    return summaries


@router.post("", response_model=ProjectSummaryResponse, status_code=status.HTTP_201_CREATED)
async def create_project(
    payload: ProjectCreateRequest,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    tpl = None
    if payload.template_slug:
        tpl = (
            await db.execute(select(CaptionTemplate).where(CaptionTemplate.slug == payload.template_slug))
        ).scalar_one_or_none()
    if not tpl:
        tpl = (await db.execute(select(CaptionTemplate).limit(1))).scalar_one_or_none()

    style_cfg = tpl.config if tpl else {}
    seg_cfg = style_cfg.get(
        "segmentation",
        {
            "max_words_per_line": 4,
            "max_lines": 2,
            "words_per_caption": 6,
            "max_duration_ms": 2800,
            "mode": "phrase",
        },
    )

    proj = Project(
        user_id=user.id,
        name=payload.name.strip(),
        language_mode=payload.language_mode,
        aspect_ratio=payload.aspect_ratio,
        status="draft",
        active_template_slug=tpl.slug if tpl else None,
        style_config=style_cfg,
        segmentation_config=seg_cfg,
    )
    db.add(proj)
    await db.commit()
    await db.refresh(proj)

    return ProjectSummaryResponse(
        id=proj.id,
        name=proj.name,
        language_mode=proj.language_mode,
        aspect_ratio=proj.aspect_ratio,
        status=proj.status,
        active_template_slug=proj.active_template_slug,
        created_at=proj.created_at,
        updated_at=proj.updated_at,
    )


@router.get("/{project_id}", response_model=ProjectDetailResponse)
async def get_project(
    project_id: str,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    proj = await _get_owned_project(db, project_id, user.id)
    vid = (
        await db.execute(
            select(UploadedVideo)
            .where(UploadedVideo.project_id == proj.id)
            .order_by(UploadedVideo.created_at.desc())
        )
    ).scalars().first()

    video_out = None
    thumb_url = None
    if vid:
        thumb_url = (
            storage_service.create_signed_download_url(vid.thumbnail_key, user.id)
            if vid.thumbnail_key
            else None
        )
        video_out = VideoResponse(
            id=vid.id,
            project_id=vid.project_id,
            original_filename=vid.original_filename,
            mime_type=vid.mime_type,
            file_size_bytes=vid.file_size_bytes,
            duration_seconds=vid.duration_seconds,
            width=vid.width,
            height=vid.height,
            fps=vid.fps,
            status=vid.status,
            video_url=storage_service.create_signed_download_url(vid.storage_key, user.id),
            thumbnail_url=thumb_url,
            created_at=vid.created_at,
        )

    transcript = (
        await db.execute(
            select(Transcript)
            .where(Transcript.project_id == proj.id)
            .order_by(Transcript.created_at.desc())
        )
    ).scalars().first()

    seg_rows = (
        await db.execute(
            select(CaptionSegment)
            .where(CaptionSegment.project_id == proj.id)
            .order_by(CaptionSegment.segment_index.asc())
        )
    ).scalars().all()

    seg_items: List[SegmentItem] = []
    for s in seg_rows:
        word_rows = (
            await db.execute(
                select(TranscriptWord)
                .where(TranscriptWord.segment_id == s.id)
                .order_by(TranscriptWord.word_index.asc())
            )
        ).scalars().all()
        seg_items.append(
            SegmentItem(
                id=s.id,
                segment_index=s.segment_index,
                text=s.text,
                start_ms=s.start_ms,
                end_ms=s.end_ms,
                words=[
                    WordItem(
                        id=w.id,
                        word_index=w.word_index,
                        text=w.text,
                        start_ms=w.start_ms,
                        end_ms=w.end_ms,
                        confidence=w.confidence,
                    )
                    for w in word_rows
                ],
            )
        )

    jobs = (
        await db.execute(
            select(RenderJob)
            .where(RenderJob.project_id == proj.id)
            .order_by(RenderJob.created_at.desc())
            .limit(5)
        )
    ).scalars().all()

    return ProjectDetailResponse(
        id=proj.id,
        name=proj.name,
        language_mode=proj.language_mode,
        aspect_ratio=proj.aspect_ratio,
        status=proj.status,
        active_template_slug=proj.active_template_slug,
        created_at=proj.created_at,
        updated_at=proj.updated_at,
        original_filename=vid.original_filename if vid else None,
        duration_seconds=vid.duration_seconds if vid else 0.0,
        thumbnail_url=thumb_url,
        style_config=proj.style_config or {},
        segmentation_config=proj.segmentation_config or {},
        video=video_out,
        transcript={
            "id": transcript.id,
            "provider": transcript.provider,
            "model_name": transcript.model_name,
            "is_mock": transcript.is_mock,
            "language_mode": transcript.language_mode,
            "raw_text": transcript.raw_text,
            "status": transcript.status,
            "error_message": transcript.error_message,
        }
        if transcript
        else None,
        segments=seg_items,
        active_jobs=[
            {
                "id": j.id,
                "job_type": j.job_type,
                "status": j.status,
                "progress": j.progress,
                "error_message": j.error_message,
                "created_at": j.created_at,
            }
            for j in jobs
        ],
    )


@router.patch("/{project_id}", response_model=ProjectSummaryResponse)
async def update_project(
    project_id: str,
    payload: ProjectUpdateRequest,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    proj = await _get_owned_project(db, project_id, user.id)
    if payload.name is not None:
        proj.name = payload.name.strip()
    if payload.language_mode is not None:
        proj.language_mode = payload.language_mode
    if payload.aspect_ratio is not None:
        proj.aspect_ratio = payload.aspect_ratio
    if payload.active_template_slug is not None:
        proj.active_template_slug = payload.active_template_slug
    if payload.style_config is not None:
        proj.style_config = payload.style_config
    if payload.segmentation_config is not None:
        proj.segmentation_config = payload.segmentation_config

    await db.commit()
    await db.refresh(proj)
    return ProjectSummaryResponse(
        id=proj.id,
        name=proj.name,
        language_mode=proj.language_mode,
        aspect_ratio=proj.aspect_ratio,
        status=proj.status,
        active_template_slug=proj.active_template_slug,
        created_at=proj.created_at,
        updated_at=proj.updated_at,
    )


@router.post("/{project_id}/duplicate", response_model=ProjectSummaryResponse, status_code=status.HTTP_201_CREATED)
async def duplicate_project(
    project_id: str,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    src = await _get_owned_project(db, project_id, user.id)
    clone = Project(
        user_id=user.id,
        name=f"{src.name} (Copy)",
        language_mode=src.language_mode,
        aspect_ratio=src.aspect_ratio,
        status=src.status,
        active_template_slug=src.active_template_slug,
        style_config=src.style_config,
        segmentation_config=src.segmentation_config,
    )
    db.add(clone)
    await db.flush()

    vid = (
        await db.execute(select(UploadedVideo).where(UploadedVideo.project_id == src.id))
    ).scalars().first()
    if vid:
        db.add(
            UploadedVideo(
                project_id=clone.id,
                user_id=user.id,
                original_filename=vid.original_filename,
                storage_key=vid.storage_key,
                thumbnail_key=vid.thumbnail_key,
                audio_key=vid.audio_key,
                mime_type=vid.mime_type,
                file_size_bytes=vid.file_size_bytes,
                duration_seconds=vid.duration_seconds,
                width=vid.width,
                height=vid.height,
                fps=vid.fps,
                status=vid.status,
            )
        )

    src_segs = (
        await db.execute(
            select(CaptionSegment)
            .where(CaptionSegment.project_id == src.id)
            .order_by(CaptionSegment.segment_index.asc())
        )
    ).scalars().all()
    if src_segs:
        tr = Transcript(
            project_id=clone.id,
            user_id=user.id,
            language_mode=clone.language_mode,
            provider="duplicated",
            model_name="duplicated",
            raw_text=" ".join(s.text for s in src_segs),
            status="completed",
        )
        db.add(tr)
        await db.flush()
        for s in src_segs:
            ns = CaptionSegment(
                transcript_id=tr.id,
                project_id=clone.id,
                user_id=user.id,
                segment_index=s.segment_index,
                text=s.text,
                start_ms=s.start_ms,
                end_ms=s.end_ms,
            )
            db.add(ns)
            await db.flush()
            words = (
                await db.execute(
                    select(TranscriptWord)
                    .where(TranscriptWord.segment_id == s.id)
                    .order_by(TranscriptWord.word_index.asc())
                )
            ).scalars().all()
            for w in words:
                db.add(
                    TranscriptWord(
                        transcript_id=tr.id,
                        segment_id=ns.id,
                        project_id=clone.id,
                        user_id=user.id,
                        word_index=w.word_index,
                        text=w.text,
                        start_ms=w.start_ms,
                        end_ms=w.end_ms,
                        confidence=w.confidence,
                    )
                )

    await db.commit()
    await db.refresh(clone)
    return ProjectSummaryResponse(
        id=clone.id,
        name=clone.name,
        language_mode=clone.language_mode,
        aspect_ratio=clone.aspect_ratio,
        status=clone.status,
        active_template_slug=clone.active_template_slug,
        created_at=clone.created_at,
        updated_at=clone.updated_at,
    )


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project(
    project_id: str,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    proj = await _get_owned_project(db, project_id, user.id)
    vids = (await db.execute(select(UploadedVideo).where(UploadedVideo.project_id == proj.id))).scalars().all()
    for v in vids:
        # Only delete storage objects not referenced by cloned projects
        refs = (
            await db.execute(
                select(func.count(UploadedVideo.id)).where(
                    UploadedVideo.storage_key == v.storage_key,
                    UploadedVideo.project_id != proj.id,
                )
            )
        ).scalar_one()
        if refs == 0:
            storage_service.delete_key(v.storage_key)
            storage_service.delete_key(v.thumbnail_key)
            storage_service.delete_key(v.audio_key)

    exps = (await db.execute(select(Export).where(Export.project_id == proj.id))).scalars().all()
    for e in exps:
        storage_service.delete_key(e.storage_key)

    await db.delete(proj)
    await db.commit()


@router.post("/{project_id}/upload", response_model=VideoResponse)
async def upload_project_video(
    project_id: str,
    file: UploadFile = File(...),
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    proj = await _get_owned_project(db, project_id, user.id)
    plan = await get_user_plan(db, user.id)
    settings = get_settings()

    orig_name = file.filename or "video.mp4"
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_VIDEO_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Unsupported file format '{ext}'. Allowed formats: MP4, MOV, M4V, WEBM.",
        )

    mime = (file.content_type or "video/mp4").lower()
    if not any(mime.startswith(p) for p in ALLOWED_MIME_PREFIXES):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid video MIME type")

    max_bytes = min(plan.max_file_size_mb, settings.MAX_UPLOAD_MB) * 1024 * 1024

    with tempfile.TemporaryDirectory(prefix="monocaption_upload_") as tmpdir:
        tmp_video = Path(tmpdir) / f"upload{ext}"
        total_bytes = 0
        with tmp_video.open("wb") as out_f:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise HTTPException(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail=f"File exceeds {plan.name} plan upload limit ({plan.max_file_size_mb} MB).",
                    )
                out_f.write(chunk)

        if total_bytes == 0:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Uploaded file is empty")

        try:
            meta = probe_video(tmp_video)
        except Exception as exc:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=f"Invalid video file: {exc}")

        if meta["duration_seconds"] > plan.max_duration_seconds:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Video duration ({int(meta['duration_seconds'])}s) exceeds {plan.name} plan limit ({plan.max_duration_seconds}s).",
            )

        thumb_tmp = Path(tmpdir) / "thumb.jpg"
        try:
            generate_thumbnail(tmp_video, thumb_tmp, meta["duration_seconds"])
        except Exception:
            thumb_tmp = None

        video_uid = str(uuid.uuid4())
        storage_key = f"users/{user.id}/projects/{proj.id}/videos/{video_uid}{ext}"
        storage_service.save_file(storage_key, tmp_video, content_type=mime)

        thumb_key = None
        if thumb_tmp and thumb_tmp.exists():
            thumb_key = f"users/{user.id}/projects/{proj.id}/thumbs/{video_uid}.jpg"
            storage_service.save_file(thumb_key, thumb_tmp, content_type="image/jpeg")

        vid = UploadedVideo(
            project_id=proj.id,
            user_id=user.id,
            original_filename=orig_name,
            storage_key=storage_key,
            thumbnail_key=thumb_key,
            mime_type=mime,
            file_size_bytes=total_bytes,
            duration_seconds=meta["duration_seconds"],
            width=meta["width"],
            height=meta["height"],
            fps=meta["fps"],
            status="ready",
        )
        db.add(vid)
        proj.status = "ready"
        await db.commit()
        await db.refresh(vid)

    return VideoResponse(
        id=vid.id,
        project_id=vid.project_id,
        original_filename=vid.original_filename,
        mime_type=vid.mime_type,
        file_size_bytes=vid.file_size_bytes,
        duration_seconds=vid.duration_seconds,
        width=vid.width,
        height=vid.height,
        fps=vid.fps,
        status=vid.status,
        video_url=storage_service.create_signed_download_url(vid.storage_key, user.id),
        thumbnail_url=storage_service.create_signed_download_url(vid.thumbnail_key, user.id) if vid.thumbnail_key else None,
        created_at=vid.created_at,
    )
