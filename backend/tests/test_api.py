import hashlib
import hmac
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Configure isolated test environment before importing app
TEST_DIR = Path(tempfile.mkdtemp(prefix="monocaption_test_"))
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{(TEST_DIR / 'test.db').as_posix()}"
os.environ["LOCAL_STORAGE_DIR"] = (TEST_DIR / "storage").as_posix()
os.environ["ENABLE_EMBEDDED_WORKER"] = "false"
os.environ["RAZORPAY_WEBHOOK_SECRET"] = "test_rzp_webhook_secret_123"
os.environ["RAZORPAY_KEY_SECRET"] = "test_rzp_key_secret_123"

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.main import app  # noqa: E402
from app.services.transcription import (  # noqa: E402
    WordTiming,
    generate_srt,
    generate_vtt,
    normalize_hinglish_text,
    segment_words,
)


def _create_sample_mp4(dest: Path) -> Path:
    cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "lavfi",
        "-i",
        "color=c=black:s=640x360:d=2",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:duration=2",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        str(dest),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    assert proc.returncode == 0, proc.stderr
    return dest


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_hinglish_preservation_and_segmentation():
    # Devanagari Hinglish normalizes to Roman Hinglish, English preserved
    mixed = "आज हम एक new business idea discuss करेंगे."
    norm = normalize_hinglish_text(mixed)
    assert "aaj" in norm.lower()
    assert "new business idea discuss" in norm
    assert "karenge" in norm.lower()

    words = [
        WordTiming("Aaj", 0, 300),
        WordTiming("hum", 320, 520),
        WordTiming("ek", 540, 700),
        WordTiming("new", 720, 950),
        WordTiming("idea", 970, 1250),
        WordTiming("discuss", 1270, 1600),
        WordTiming("karenge.", 1620, 2000),
    ]
    segs = segment_words(words, {"words_per_caption": 4, "max_duration_ms": 2000, "mode": "phrase"})
    assert len(segs) == 2
    srt = generate_srt(segs)
    vtt = generate_vtt(segs)
    assert "00:00:00,000 -->" in srt
    assert vtt.startswith("WEBVTT")


def test_auth_ownership_upload_export_credits_and_webhook(client: TestClient):
    # 1. Signup User A and User B
    r_a = client.post(
        "/api/auth/signup",
        json={"email": "creator_a@example.com", "password": "Password123!", "full_name": "Creator A"},
    )
    assert r_a.status_code == 201, r_a.text
    token_a = r_a.json()["access_token"]
    user_a_id = r_a.json()["user"]["id"]

    r_b = client.post(
        "/api/auth/signup",
        json={"email": "creator_b@example.com", "password": "Password123!", "full_name": "Creator B"},
    )
    assert r_b.status_code == 201
    token_b = r_b.json()["access_token"]

    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # Verify initial 3 free credits
    bill_a = client.get("/api/billing/summary", headers=headers_a)
    assert bill_a.status_code == 200
    assert bill_a.json()["available_credits"] == 3

    # 2. User A creates a project & uploads a real video
    proj_r = client.post(
        "/api/projects",
        headers=headers_a,
        json={"name": "Hinglish Reel 1", "language_mode": "hinglish", "aspect_ratio": "9:16"},
    )
    assert proj_r.status_code == 201
    proj_id = proj_r.json()["id"]

    # Ownership check: User B must NOT access User A's project
    assert client.get(f"/api/projects/{proj_id}", headers=headers_b).status_code == 404
    assert client.delete(f"/api/projects/{proj_id}", headers=headers_b).status_code == 404

    sample_mp4 = _create_sample_mp4(TEST_DIR / "sample.mp4")
    with sample_mp4.open("rb") as f:
        up_r = client.post(
            f"/api/projects/{proj_id}/upload",
            headers=headers_a,
            files={"file": ("sample.mp4", f, "video/mp4")},
        )
    assert up_r.status_code == 200, up_r.text
    assert up_r.json()["duration_seconds"] > 1.0
    assert up_r.json()["thumbnail_url"] is not None

    # 3. Save transcript segments manually and run real FFmpeg export job synchronously via worker helper
    save_tr = client.put(
        f"/api/projects/{proj_id}/transcript",
        headers=headers_a,
        json={
            "segments": [
                {
                    "segment_index": 0,
                    "text": "Aaj hum ek new video banayenge",
                    "start_ms": 100,
                    "end_ms": 1800,
                    "words": [
                        {"word_index": 0, "text": "Aaj", "start_ms": 100, "end_ms": 350},
                        {"word_index": 1, "text": "hum", "start_ms": 360, "end_ms": 600},
                        {"word_index": 2, "text": "ek", "start_ms": 620, "end_ms": 820},
                        {"word_index": 3, "text": "new", "start_ms": 840, "end_ms": 1100},
                        {"word_index": 4, "text": "video", "start_ms": 1120, "end_ms": 1450},
                        {"word_index": 5, "text": "banayenge", "start_ms": 1460, "end_ms": 1800},
                    ],
                }
            ]
        },
    )
    assert save_tr.status_code == 200

    # Free plan should block 1080p export
    blocked_1080 = client.post(
        f"/api/projects/{proj_id}/exports",
        headers=headers_a,
        json={"format": "mp4", "resolution": "1080p"},
    )
    assert blocked_1080.status_code == 403

    # Free plan allows 720p export
    exp_r = client.post(
        f"/api/projects/{proj_id}/exports",
        headers=headers_a,
        json={"format": "mp4", "resolution": "720p", "idempotency_key": "idem-exp-1"},
    )
    assert exp_r.status_code == 202, exp_r.text
    job_id = exp_r.json()["job_id"]

    # Process queued export job on TestClient's event loop
    from app.db.database import AsyncSessionLocal
    from app.services.jobs import claim_next_job, execute_job

    async def _run_one():
        async with AsyncSessionLocal() as db:
            job = await claim_next_job(db)
        assert job is not None
        await execute_job(job)

    assert client.portal is not None
    client.portal.call(_run_one)

    job_status = client.get(f"/api/jobs/{job_id}", headers=headers_a).json()
    assert job_status["status"] == "completed", job_status

    # Verify credit deducted exactly once (3 -> 2)
    bill_after = client.get("/api/billing/summary", headers=headers_a).json()
    assert bill_after["available_credits"] == 2
    assert bill_after["used_credits"] == 1

    # Verify export history and signed download
    exps = client.get("/api/exports", headers=headers_a).json()
    assert len(exps) == 1
    assert exps[0]["status"] == "completed"
    dl_r = client.get(exps[0]["download_url"])
    assert dl_r.status_code == 200
    assert len(dl_r.content) > 1000

    # 4. Razorpay webhook verification (reject invalid, accept valid & grant credits)
    webhook_payload = json.dumps(
        {
            "event": "subscription.activated",
            "payload": {
                "subscription": {
                    "entity": {
                        "id": "sub_test_999",
                        "notes": {"user_id": user_a_id, "plan_code": "creator"},
                    }
                }
            },
        }
    ).encode("utf-8")

    bad_wh = client.post(
        "/api/billing/webhook/razorpay",
        content=webhook_payload,
        headers={"X-Razorpay-Signature": "invalid_sig", "X-Razorpay-Event-Id": "evt_1"},
    )
    assert bad_wh.status_code == 401

    valid_sig = hmac.new(b"test_rzp_webhook_secret_123", webhook_payload, hashlib.sha256).hexdigest()
    good_wh = client.post(
        "/api/billing/webhook/razorpay",
        content=webhook_payload,
        headers={"X-Razorpay-Signature": valid_sig, "X-Razorpay-Event-Id": "evt_1"},
    )
    assert good_wh.status_code == 200
    assert good_wh.json()["ok"] is True

    # Idempotent duplicate webhook must not double-credit
    dup_wh = client.post(
        "/api/billing/webhook/razorpay",
        content=webhook_payload,
        headers={"X-Razorpay-Signature": valid_sig, "X-Razorpay-Event-Id": "evt_1"},
    )
    assert dup_wh.status_code == 200
    assert dup_wh.json()["duplicate"] is True

    bill_upgraded = client.get("/api/billing/summary", headers=headers_a).json()
    assert bill_upgraded["plan_code"] == "creator"
    assert bill_upgraded["available_credits"] == 32  # 2 + 30 creator credits

    # 5. Admin authorization & credit adjustment audit check
    assert client.get("/api/admin/overview", headers=headers_a).status_code == 403
    adm_login = client.post(
        "/api/auth/login",
        json={"email": "admin@monocaption.studio", "password": "AdminStudio!2026"},
    )
    assert adm_login.status_code == 200
    adm_headers = {"Authorization": f"Bearer {adm_login.json()['access_token']}"}
    ov = client.get("/api/admin/overview", headers=adm_headers)
    assert ov.status_code == 200
    assert ov.json()["total_users"] >= 3

    adj = client.post(
        f"/api/admin/users/{user_a_id}/credits",
        headers=adm_headers,
        json={"delta": 5, "reason": "QA verification bonus"},
    )
    assert adj.status_code == 200
    assert adj.json()["balance_after"] == 37

    # 6. Templates (>= 15 system templates), custom user preset, resegment, SRT/VTT free exports
    tpl_res = client.get("/api/templates", headers=headers_a)
    assert tpl_res.status_code == 200
    assert len(tpl_res.json()["system_templates"]) >= 15

    reseg = client.post(
        f"/api/projects/{proj_id}/resegment",
        headers=headers_a,
        json={"max_words_per_line": 2, "max_lines": 2, "words_per_caption": 3, "max_duration_ms": 1500, "mode": "word_count"},
    )
    assert reseg.status_code == 200
    assert len(reseg.json()) >= 2

    srt_r = client.post(
        f"/api/projects/{proj_id}/exports",
        headers=headers_a,
        json={"format": "srt", "idempotency_key": "idem-srt-1"},
    )
    assert srt_r.status_code == 202
    client.portal.call(_run_one)
    exps_after_srt = client.get("/api/exports", headers=headers_a).json()
    srt_exp = next(e for e in exps_after_srt if e["format"] == "srt")
    assert srt_exp["status"] == "completed"
    assert srt_exp["credits_charged"] == 0
    assert "-->" in client.get(srt_exp["download_url"]).text

    # 7. Failed export MUST NOT deduct credits
    from app.services.storage import storage_service
    from app.db.models import UploadedVideo
    from sqlalchemy import select as sa_select

    async def _delete_source_video():
        async with AsyncSessionLocal() as db:
            vid = (await db.execute(sa_select(UploadedVideo).where(UploadedVideo.project_id == proj_id))).scalar_one()
            storage_service.delete_key(vid.storage_key)

    client.portal.call(_delete_source_video)
    bal_before_fail = client.get("/api/billing/summary", headers=headers_a).json()["available_credits"]
    fail_exp = client.post(
        f"/api/projects/{proj_id}/exports",
        headers=headers_a,
        json={"format": "mp4", "resolution": "720p", "idempotency_key": "idem-fail-1"},
    )
    assert fail_exp.status_code == 202
    # Exhaust retries (max_attempts = 3)
    for _ in range(3):
        client.portal.call(_run_one)
    bal_after_fail = client.get("/api/billing/summary", headers=headers_a).json()["available_credits"]
    assert bal_after_fail == bal_before_fail

    # 8. Password reset flow
    pr_req = client.post("/api/auth/password-reset/request", json={"email": "creator_a@example.com"})
    assert pr_req.status_code == 200
    reset_tok = pr_req.json().get("dev_reset_token")
    assert reset_tok
    pr_conf = client.post(
        "/api/auth/password-reset/confirm",
        json={"token": reset_tok, "new_password": "NewPassword456!"},
    )
    assert pr_conf.status_code == 200
    assert client.post("/api/auth/login", json={"email": "creator_a@example.com", "password": "NewPassword456!"}).status_code == 200
