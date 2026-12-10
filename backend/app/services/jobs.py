import asyncio
import os
import tempfile
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.database import AsyncSessionLocal
from app.db.models import (
    AdminLog,
    CaptionSegment,
    Export,
    Project,
    RenderJob,
    Transcript,
    TranscriptWord,
    UploadedVideo,
)
from app.services.credits import apply_credit_delta, assert_export_allowed
from app.services.ffmpeg_service import (
    build_ass_subtitles,
    extract_audio_wav,
    get_target_dimensions,
    render_captioned_video,
)
from app.services.storage import storage_service
from app.services.transcription import (
    generate_srt,
    generate_vtt,
    get_asr_provider,
    segment_words,
)


WORKER_ID = f"worker-{os.getpid()}-{uuid.uuid4().hex[:6]}"


async def claim_next_job(db: AsyncSession) -> Optional[RenderJob]:
    res = await db.execute(
        select(RenderJob)
        .where(RenderJob.status == "queued")
        .order_by(RenderJob.created_at.asc())
        .limit(1)
    )
    job = res.scalar_one_or_none()
    if not job:
        return None
    job.status = "processing"
    job.progress = 5
    job.attempts += 1
    job.worker_id = WORKER_ID
    job.started_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(job)
    return job


async def _update_job_progress(job_id: str, progress: int) -> None:
    async with AsyncSessionLocal() as db:
        job = await db.get(RenderJob, job_id)
        if job and job.status == "processing":
            job.progress = max(0, min(99, progress))
            await db.commit()


async def _process_transcription_job(job: RenderJob) -> None:
    async with AsyncSessionLocal() as db:
        project = await db.get(Project, job.project_id)
        res_v = await db.execute(
            select(UploadedVideo)
            .where(UploadedVideo.project_id == job.project_id)
            .order_by(UploadedVideo.created_at.desc())
        )
        video = res_v.scalars().first()
        if not project or not video:
            raise RuntimeError("Project or uploaded video not found")

        language_mode = job.payload.get("language_mode", project.language_mode)
        provider_override = job.payload.get("provider")

        transcript = Transcript(
            project_id=project.id,
            user_id=project.user_id,
            language_mode=language_mode,
            provider=provider_override or get_settings().ASR_PROVIDER,
            model_name="pending",
            status="processing",
        )
        db.add(transcript)
        project.status = "transcribing"
        project.language_mode = language_mode
        await db.commit()
        await db.refresh(transcript)

        with tempfile.TemporaryDirectory(prefix="monocaption_asr_") as tmpdir:
            tmp = Path(tmpdir)
            local_video = storage_service.download_to_local(video.storage_key, tmp / "input_video.mp4")
            audio_wav = tmp / "audio_16k.wav"

            await asyncio.to_thread(extract_audio_wav, local_video, audio_wav)

            job_ref = await db.get(RenderJob, job.id)
            if job_ref and job_ref.status == "cancelled":
                return
            if job_ref:
                job_ref.progress = 35
                await db.commit()

            asr = get_asr_provider(provider_override)
            asr_result = await asyncio.to_thread(asr.transcribe, audio_wav, language_mode)

            # Save extracted wav key optionally if helpful
            audio_key = f"users/{project.user_id}/projects/{project.id}/audio.wav"
            storage_service.save_file(audio_key, audio_wav, content_type="audio/wav")
            video.audio_key = audio_key

            segments_data = segment_words(asr_result.words, project.segmentation_config)

            # Replace any prior segments/words for this project
            old_segs = (
                await db.execute(select(CaptionSegment).where(CaptionSegment.project_id == project.id))
            ).scalars().all()
            for s in old_segs:
                await db.delete(s)
            await db.flush()

            for seg in segments_data:
                seg_model = CaptionSegment(
                    transcript_id=transcript.id,
                    project_id=project.id,
                    user_id=project.user_id,
                    segment_index=seg["segment_index"],
                    text=seg["text"],
                    start_ms=seg["start_ms"],
                    end_ms=seg["end_ms"],
                )
                db.add(seg_model)
                await db.flush()
                for w in seg["words"]:
                    db.add(
                        TranscriptWord(
                            transcript_id=transcript.id,
                            segment_id=seg_model.id,
                            project_id=project.id,
                            user_id=project.user_id,
                            word_index=w["word_index"],
                            text=w["text"],
                            start_ms=w["start_ms"],
                            end_ms=w["end_ms"],
                            confidence=w.get("confidence"),
                        )
                    )

            transcript.provider = asr_result.provider
            transcript.model_name = asr_result.model_name
            transcript.is_mock = asr_result.is_mock
            transcript.raw_text = asr_result.raw_text
            transcript.status = "completed"

            project.status = "ready"
            job_ref = await db.get(RenderJob, job.id)
            if job_ref:
                job_ref.status = "completed"
                job_ref.progress = 100
                job_ref.completed_at = datetime.now(timezone.utc)
                job_ref.result = {
                    "transcript_id": transcript.id,
                    "segment_count": len(segments_data),
                    "word_count": len(asr_result.words),
                    "provider": asr_result.provider,
                    "model_name": asr_result.model_name,
                }
            await db.commit()


async def _process_export_job(job: RenderJob) -> None:
    export_id = job.payload.get("export_id")
    async with AsyncSessionLocal() as db:
        export_row = await db.get(Export, export_id)
        project = await db.get(Project, job.project_id)
        res_v = await db.execute(
            select(UploadedVideo)
            .where(UploadedVideo.project_id == job.project_id)
            .order_by(UploadedVideo.created_at.desc())
        )
        video = res_v.scalars().first()
        if not export_row or not project or not video:
            raise RuntimeError("Export record, project, or video missing")

        export_row.status = "processing"
        project.status = "rendering"
        await db.commit()

        # Verify plan & credits prior to heavy work (actual deduction occurs AFTER verified storage)
        needed_credits = await assert_export_allowed(
            db,
            project.user_id,
            video.duration_seconds,
            export_row.resolution,
            export_row.format,
        )

        # Fetch segments + words
        segs = (
            await db.execute(
                select(CaptionSegment)
                .where(CaptionSegment.project_id == project.id)
                .order_by(CaptionSegment.segment_index.asc())
            )
        ).scalars().all()

        seg_dicts: List[Dict[str, Any]] = []
        for s in segs:
            words = (
                await db.execute(
                    select(TranscriptWord)
                    .where(TranscriptWord.segment_id == s.id)
                    .order_by(TranscriptWord.word_index.asc())
                )
            ).scalars().all()
            seg_dicts.append(
                {
                    "id": s.id,
                    "segment_index": s.segment_index,
                    "text": s.text,
                    "start_ms": s.start_ms,
                    "end_ms": s.end_ms,
                    "words": [
                        {
                            "text": w.text,
                            "start_ms": w.start_ms,
                            "end_ms": w.end_ms,
                        }
                        for w in words
                    ],
                }
            )

        settings = get_settings()
        with tempfile.TemporaryDirectory(prefix="monocaption_export_") as tmpdir:
            tmp = Path(tmpdir)
            out_key = f"users/{project.user_id}/projects/{project.id}/exports/{export_row.id}.{export_row.format}"

            if export_row.format in ("srt", "vtt"):
                content = generate_srt(seg_dicts) if export_row.format == "srt" else generate_vtt(seg_dicts)
                out_bytes = content.encode("utf-8")
                storage_service.save_bytes(
                    out_key,
                    out_bytes,
                    content_type="application/x-subrip" if export_row.format == "srt" else "text/vtt",
                )
                file_size = len(out_bytes)
                duration_sec = video.duration_seconds
            else:
                local_video = storage_service.download_to_local(video.storage_key, tmp / "source.mp4")
                target_w, target_h = get_target_dimensions(export_row.aspect_ratio, export_row.resolution)
                ass_text = build_ass_subtitles(seg_dicts, project.style_config or {}, target_w, target_h)
                ass_path = tmp / "captions.ass"
                ass_path.write_text(ass_text, encoding="utf-8")
                out_mp4 = tmp / f"{export_row.id}.mp4"

                loop = asyncio.get_running_loop()

                def on_prog(pct: int) -> None:
                    asyncio.run_coroutine_threadsafe(_update_job_progress(job.id, pct), loop)

                render_info = await asyncio.to_thread(
                    render_captioned_video,
                    local_video,
                    ass_path,
                    out_mp4,
                    export_row.aspect_ratio,
                    export_row.resolution,
                    video.duration_seconds,
                    on_prog,
                )
                storage_service.save_file(out_key, out_mp4, content_type="video/mp4")
                file_size = render_info["file_size_bytes"]
                duration_sec = render_info["duration_seconds"]

            # Verify stored artifact exists before marking success or deducting credits
            if not storage_service.is_s3:
                stored_path = storage_service.get_readable_local_path(out_key)
                if not stored_path or stored_path.stat().st_size == 0:
                    raise RuntimeError("Rendered export file could not be verified in storage")

            # Idempotent transactional credit deduction ONLY after verified completion
            if needed_credits > 0:
                await apply_credit_delta(
                    db,
                    user_id=project.user_id,
                    delta=-needed_credits,
                    tx_type="export_deduction",
                    idempotency_key=f"export_{export_row.id}",
                    description=f"MP4 {export_row.resolution} export for '{project.name}'",
                    export_id=export_row.id,
                    metadata={"resolution": export_row.resolution, "aspect_ratio": export_row.aspect_ratio},
                )

            export_row.storage_key = out_key
            export_row.file_size_bytes = file_size
            export_row.duration_seconds = duration_sec
            export_row.credits_charged = needed_credits
            export_row.status = "completed"
            export_row.expires_at = datetime.now(timezone.utc) + timedelta(days=settings.EXPORT_RETENTION_DAYS)

            project.status = "exported"
            job_ref = await db.get(RenderJob, job.id)
            if job_ref:
                job_ref.status = "completed"
                job_ref.progress = 100
                job_ref.completed_at = datetime.now(timezone.utc)
                job_ref.result = {
                    "export_id": export_row.id,
                    "format": export_row.format,
                    "file_size_bytes": file_size,
                    "credits_charged": needed_credits,
                }
            await db.commit()


async def execute_job(job: RenderJob) -> None:
    try:
        if job.job_type == "transcription":
            await _process_transcription_job(job)
        elif job.job_type == "export":
            await _process_export_job(job)
        else:
            raise RuntimeError(f"Unsupported job_type: {job.job_type}")
    except Exception as exc:
        async with AsyncSessionLocal() as db:
            job_ref = await db.get(RenderJob, job.id)
            if job_ref:
                job_ref.error_message = str(exc)[:1000]
                if job_ref.attempts < job_ref.max_attempts and "Insufficient credits" not in str(exc) and "exceeds" not in str(exc):
                    job_ref.status = "queued"
                    job_ref.progress = 0
                else:
                    job_ref.status = "failed"
                    job_ref.completed_at = datetime.now(timezone.utc)

            if job.job_type == "export" and job.payload.get("export_id"):
                exp = await db.get(Export, job.payload["export_id"])
                if exp and (not job_ref or job_ref.status == "failed"):
                    exp.status = "failed"
                    exp.error_message = str(exc)[:1000]
                    # Zero credit deduction on failed exports guaranteed

            proj = await db.get(Project, job.project_id)
            if proj and (not job_ref or job_ref.status == "failed"):
                proj.status = "failed" if job.job_type == "transcription" else "ready"

            db.add(
                AdminLog(
                    target_user_id=job.user_id,
                    action=f"job_failed:{job.job_type}",
                    level="error",
                    details={"job_id": job.id, "project_id": job.project_id, "error": str(exc)[:500]},
                )
            )
            await db.commit()


async def worker_loop(stop_event: asyncio.Event, poll_interval: float = 1.0) -> None:
    while not stop_event.is_set():
        try:
            async with AsyncSessionLocal() as db:
                job = await claim_next_job(db)
            if job:
                await execute_job(job)
                continue
        except Exception:
            pass
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=poll_interval)
        except asyncio.TimeoutError:
            pass
