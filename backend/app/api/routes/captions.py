from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.security import job_rate_limiter
from app.db.database import get_db
from app.db.models import (
    CaptionSegment,
    CaptionTemplate,
    Profile,
    Project,
    RenderJob,
    Transcript,
    TranscriptWord,
    UploadedVideo,
    UserTemplate,
)
from app.schemas.project import (
    ResegmentRequest,
    SegmentItem,
    TranscribeTriggerRequest,
    TranscriptUpdateRequest,
    UserTemplateCreateRequest,
    WordItem,
)
from app.services.transcription import WordTiming, segment_words

router = APIRouter(tags=["captions"])


async def _assert_project_owner(db: AsyncSession, project_id: str, user_id: str) -> Project:
    proj = await db.get(Project, project_id)
    if not proj or proj.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return proj


@router.post("/api/projects/{project_id}/transcribe", status_code=status.HTTP_202_ACCEPTED)
async def trigger_transcription(
    project_id: str,
    payload: TranscribeTriggerRequest,
    request: Request,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    job_rate_limiter.check(f"transcribe:{user.id}")
    proj = await _assert_project_owner(db, project_id, user.id)

    vid = (
        await db.execute(
            select(UploadedVideo)
            .where(UploadedVideo.project_id == proj.id)
            .order_by(UploadedVideo.created_at.desc())
        )
    ).scalars().first()
    if not vid:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Upload a video before transcribing")

    existing_active = (
        await db.execute(
            select(RenderJob).where(
                RenderJob.project_id == proj.id,
                RenderJob.job_type == "transcription",
                RenderJob.status.in_(["queued", "processing"]),
            )
        )
    ).scalars().first()
    if existing_active:
        return {
            "job_id": existing_active.id,
            "status": existing_active.status,
            "progress": existing_active.progress,
        }

    proj.language_mode = payload.language_mode
    proj.status = "transcribing"

    job = RenderJob(
        project_id=proj.id,
        user_id=user.id,
        job_type="transcription",
        status="queued",
        progress=0,
        payload={
            "language_mode": payload.language_mode,
            "provider": payload.provider,
        },
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)

    return {
        "job_id": job.id,
        "status": job.status,
        "progress": job.progress,
    }


@router.get("/api/jobs/{job_id}")
async def get_job_status(
    job_id: str,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    job = await db.get(RenderJob, job_id)
    if not job or (job.user_id != user.id and user.role != "admin"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")
    return {
        "id": job.id,
        "project_id": job.project_id,
        "job_type": job.job_type,
        "status": job.status,
        "progress": job.progress,
        "result": job.result,
        "error_message": job.error_message,
        "attempts": job.attempts,
        "created_at": job.created_at,
        "started_at": job.started_at,
        "completed_at": job.completed_at,
    }


@router.post("/api/jobs/{job_id}/cancel")
async def cancel_job(
    job_id: str,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    job = await db.get(RenderJob, job_id)
    if not job or job.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")
    if job.status in ("completed", "failed", "cancelled"):
        return {"id": job.id, "status": job.status}
    job.status = "cancelled"
    await db.commit()
    return {"id": job.id, "status": job.status}


@router.put("/api/projects/{project_id}/transcript", response_model=List[SegmentItem])
async def save_transcript_segments(
    project_id: str,
    payload: TranscriptUpdateRequest,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    proj = await _assert_project_owner(db, project_id, user.id)
    transcript = (
        await db.execute(
            select(Transcript)
            .where(Transcript.project_id == proj.id)
            .order_by(Transcript.created_at.desc())
        )
    ).scalars().first()
    if not transcript:
        transcript = Transcript(
            project_id=proj.id,
            user_id=user.id,
            language_mode=proj.language_mode,
            provider="manual",
            model_name="manual",
            status="completed",
        )
        db.add(transcript)
        await db.flush()

    old_segs = (
        await db.execute(select(CaptionSegment).where(CaptionSegment.project_id == proj.id))
    ).scalars().all()
    for s in old_segs:
        await db.delete(s)
    await db.flush()

    saved_items: List[SegmentItem] = []
    raw_texts: List[str] = []

    for idx, seg in enumerate(payload.segments):
        seg_start = max(0, seg.start_ms)
        seg_end = max(seg_start + 80, seg.end_ms)
        seg_text = seg.text.strip() or " ".join(w.text for w in seg.words).strip()
        raw_texts.append(seg_text)

        seg_row = CaptionSegment(
            transcript_id=transcript.id,
            project_id=proj.id,
            user_id=user.id,
            segment_index=idx,
            text=seg_text,
            start_ms=seg_start,
            end_ms=seg_end,
        )
        db.add(seg_row)
        await db.flush()

        words_payload = seg.words
        if not words_payload and seg_text:
            toks = seg_text.split()
            step = max(40, (seg_end - seg_start) // max(1, len(toks)))
            words_payload = [
                WordItem(
                    word_index=w_idx,
                    text=tok,
                    start_ms=seg_start + w_idx * step,
                    end_ms=min(seg_end, seg_start + (w_idx + 1) * step),
                )
                for w_idx, tok in enumerate(toks)
            ]

        saved_words: List[WordItem] = []
        for w_idx, w in enumerate(words_payload):
            w_start = max(0, w.start_ms)
            w_end = max(w_start + 30, w.end_ms)
            w_row = TranscriptWord(
                transcript_id=transcript.id,
                segment_id=seg_row.id,
                project_id=proj.id,
                user_id=user.id,
                word_index=w_idx,
                text=w.text.strip(),
                start_ms=w_start,
                end_ms=w_end,
                confidence=w.confidence,
            )
            db.add(w_row)
            await db.flush()
            saved_words.append(
                WordItem(
                    id=w_row.id,
                    word_index=w_row.word_index,
                    text=w_row.text,
                    start_ms=w_row.start_ms,
                    end_ms=w_row.end_ms,
                    confidence=w_row.confidence,
                )
            )

        saved_items.append(
            SegmentItem(
                id=seg_row.id,
                segment_index=seg_row.segment_index,
                text=seg_row.text,
                start_ms=seg_row.start_ms,
                end_ms=seg_row.end_ms,
                words=saved_words,
            )
        )

    transcript.raw_text = " ".join(raw_texts).strip()
    await db.commit()
    return saved_items


@router.post("/api/projects/{project_id}/resegment", response_model=List[SegmentItem])
async def resegment_project_captions(
    project_id: str,
    payload: ResegmentRequest,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    proj = await _assert_project_owner(db, project_id, user.id)
    seg_cfg = payload.model_dump()
    proj.segmentation_config = seg_cfg

    existing_segs = (
        await db.execute(
            select(CaptionSegment)
            .where(CaptionSegment.project_id == proj.id)
            .order_by(CaptionSegment.segment_index.asc())
        )
    ).scalars().all()
    if not existing_segs:
        await db.commit()
        return []

    transcript_id = existing_segs[0].transcript_id
    all_words: List[WordTiming] = []
    for s in existing_segs:
        words = (
            await db.execute(
                select(TranscriptWord)
                .where(TranscriptWord.segment_id == s.id)
                .order_by(TranscriptWord.word_index.asc())
            )
        ).scalars().all()
        for w in words:
            all_words.append(
                WordTiming(text=w.text, start_ms=w.start_ms, end_ms=w.end_ms, confidence=w.confidence)
            )

    new_segments = segment_words(all_words, seg_cfg)
    for s in existing_segs:
        await db.delete(s)
    await db.flush()

    out: List[SegmentItem] = []
    for seg in new_segments:
        s_row = CaptionSegment(
            transcript_id=transcript_id,
            project_id=proj.id,
            user_id=user.id,
            segment_index=seg["segment_index"],
            text=seg["text"],
            start_ms=seg["start_ms"],
            end_ms=seg["end_ms"],
        )
        db.add(s_row)
        await db.flush()
        w_items: List[WordItem] = []
        for w in seg["words"]:
            w_row = TranscriptWord(
                transcript_id=transcript_id,
                segment_id=s_row.id,
                project_id=proj.id,
                user_id=user.id,
                word_index=w["word_index"],
                text=w["text"],
                start_ms=w["start_ms"],
                end_ms=w["end_ms"],
                confidence=w.get("confidence"),
            )
            db.add(w_row)
            await db.flush()
            w_items.append(
                WordItem(
                    id=w_row.id,
                    word_index=w_row.word_index,
                    text=w_row.text,
                    start_ms=w_row.start_ms,
                    end_ms=w_row.end_ms,
                    confidence=w_row.confidence,
                )
            )
        out.append(
            SegmentItem(
                id=s_row.id,
                segment_index=s_row.segment_index,
                text=s_row.text,
                start_ms=s_row.start_ms,
                end_ms=s_row.end_ms,
                words=w_items,
            )
        )

    await db.commit()
    return out


@router.get("/api/templates")
async def list_templates(
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    system_tpls = (
        await db.execute(select(CaptionTemplate).order_by(CaptionTemplate.category.asc(), CaptionTemplate.name.asc()))
    ).scalars().all()
    user_tpls = (
        await db.execute(
            select(UserTemplate).where(UserTemplate.user_id == user.id).order_by(UserTemplate.created_at.desc())
        )
    ).scalars().all()

    return {
        "system_templates": [
            {
                "id": t.id,
                "slug": t.slug,
                "name": t.name,
                "category": t.category,
                "description": t.description,
                "config": t.config,
                "is_system": True,
            }
            for t in system_tpls
        ],
        "user_templates": [
            {
                "id": t.id,
                "slug": f"user-{t.id}",
                "name": t.name,
                "category": t.category,
                "description": "Custom saved preset",
                "config": t.config,
                "is_system": False,
            }
            for t in user_tpls
        ],
    }


@router.post("/api/templates", status_code=status.HTTP_201_CREATED)
async def create_user_template(
    payload: UserTemplateCreateRequest,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    tpl = UserTemplate(
        user_id=user.id,
        name=payload.name.strip(),
        category=payload.category,
        config=payload.config,
    )
    db.add(tpl)
    await db.commit()
    await db.refresh(tpl)
    return {
        "id": tpl.id,
        "slug": f"user-{tpl.id}",
        "name": tpl.name,
        "category": tpl.category,
        "config": tpl.config,
        "is_system": False,
    }


@router.delete("/api/templates/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user_template(
    template_id: str,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    tpl = await db.get(UserTemplate, template_id)
    if not tpl or tpl.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Preset not found")
    await db.delete(tpl)
    await db.commit()
