import re
import subprocess
import sys
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from tests.test_api import client  # noqa: F401, E402

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"
HAS_DEVANAGARI = re.compile(r"[\u0900-\u097F]")


def _run_next_worker_job(test_client: TestClient) -> None:
    from app.db.database import AsyncSessionLocal
    from app.services.jobs import claim_next_job, execute_job

    async def _run_one():
        async with AsyncSessionLocal() as db:
            job = await claim_next_job(db)
        assert job is not None, "Expected a queued job in render_jobs"
        await execute_job(job)

    assert test_client.portal is not None
    test_client.portal.call(_run_one)


def test_real_audio_hindi_hinglish_mixed_and_english_e2e(client: TestClient):
    # Sign up dedicated user for language E2E test
    signup = client.post(
        "/api/auth/signup",
        json={"email": "lang_e2e@example.com", "password": "Password123!", "full_name": "Language E2E"},
    )
    assert signup.status_code == 201
    token = signup.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Upgrade credits via admin so we can render both Hindi and Hinglish MP4s
    adm = client.post(
        "/api/auth/login",
        json={"email": "admin@monocaption.studio", "password": "AdminStudio!2026"},
    ).json()["access_token"]
    client.post(
        f"/api/admin/users/{signup.json()['user']['id']}/credits",
        headers={"Authorization": f"Bearer {adm}"},
        json={"delta": 10, "reason": "E2E language test"},
    )

    cases = [
        {
            "name": "Hindi Devanagari Clip",
            "file": "hindi.mp4",
            "mode": "hindi",
            "must_have_devanagari": True,
            "expected_tokens": ["आज", "हम", "नया", "शुरू", "करने", "बारे", "बात", "करेंगे"],
            "regex_tokens": [r"बिजन[ेि]स"],
        },
        {
            "name": "Hinglish Clip",
            "file": "hinglish.mp4",
            "mode": "hinglish",
            "must_have_devanagari": False,
            "expected_tokens": ["aaj", "hum", "new", "business", "start", "karne", "baare", "mein", "baat", "karenge"],
            "regex_tokens": [],
        },
        {
            "name": "Mixed Hinglish Clip",
            "file": "mixed_hinglish.mp4",
            "mode": "hinglish",
            "must_have_devanagari": False,
            "expected_tokens": ["guys", "aaj", "hum", "baare", "mein", "discuss", "karenge"],
            "regex_tokens": [r"(ai\s*tools|itools)"],
        },
        {
            "name": "English Clip",
            "file": "english.mp4",
            "mode": "english",
            "must_have_devanagari": False,
            "expected_tokens": ["today", "going", "discuss", "new", "business", "idea"],
            "regex_tokens": [],
        },
    ]

    project_ids = {}
    for case in cases:
        mp4_path = FIXTURES_DIR / case["file"]
        assert mp4_path.exists(), f"Missing real audio fixture: {mp4_path}"

        proj = client.post(
            "/api/projects",
            headers=headers,
            json={"name": case["name"], "language_mode": case["mode"], "aspect_ratio": "16:9"},
        )
        assert proj.status_code == 201
        pid = proj.json()["id"]
        project_ids[case["file"]] = pid

        with mp4_path.open("rb") as f:
            up = client.post(
                f"/api/projects/{pid}/upload",
                headers=headers,
                files={"file": (case["file"], f, "video/mp4")},
            )
        assert up.status_code == 200, up.text

        tr = client.post(
            f"/api/projects/{pid}/transcribe",
            headers=headers,
            json={"language_mode": case["mode"]},
        )
        assert tr.status_code == 202
        job_id = tr.json()["job_id"]

        _run_next_worker_job(client)

        job_res = client.get(f"/api/jobs/{job_id}", headers=headers).json()
        assert job_res["status"] == "completed", job_res

        detail = client.get(f"/api/projects/{pid}", headers=headers).json()
        raw_text = detail["transcript"]["raw_text"]
        assert detail["transcript"]["is_mock"] is False
        assert detail["transcript"]["language_mode"] == case["mode"]
        assert len(detail["segments"]) >= 1

        # Verify word-level timestamps exist and are valid
        all_words = [w for s in detail["segments"] for w in s["words"]]
        assert len(all_words) >= 4
        for w in all_words:
            assert w["start_ms"] >= 0
            assert w["end_ms"] > w["start_ms"]

        if case["must_have_devanagari"]:
            assert HAS_DEVANAGARI.search(raw_text), f"Expected Devanagari in Hindi mode, got: {raw_text}"
        else:
            assert not HAS_DEVANAGARI.search(raw_text), f"Unexpected Devanagari in {case['mode']} mode: {raw_text}"

        lowered = raw_text.lower()
        for tok in case["expected_tokens"]:
            assert tok in lowered, f"Missing '{tok}' in {case['file']} ({case['mode']}) transcript: {raw_text}"
        for pat in case["regex_tokens"]:
            assert re.search(pat, raw_text, re.IGNORECASE), f"Missing pattern '{pat}' in {case['file']}: {raw_text}"

    # Verify Hindi transcript editing + conjuncts/matras DB save/retrieve + SRT/VTT + MP4 export
    hindi_pid = project_ids["hindi.mp4"]
    hindi_detail = client.get(f"/api/projects/{hindi_pid}", headers=headers).json()
    segs = hindi_detail["segments"]
    # Append conjunct & matra test words and save
    segs[0]["text"] = f"{segs[0]['text']} क्षत्रिय ज्ञान श्रृंखला"
    segs[0]["words"].append(
        {"word_index": len(segs[0]["words"]), "text": "क्षत्रिय", "start_ms": segs[0]["end_ms"] - 300, "end_ms": segs[0]["end_ms"]}
    )
    saved = client.put(f"/api/projects/{hindi_pid}/transcript", headers=headers, json={"segments": segs})
    assert saved.status_code == 200
    reloaded = client.get(f"/api/projects/{hindi_pid}", headers=headers).json()
    assert "क्षत्रिय" in reloaded["segments"][0]["text"]

    # Export Hindi SRT, VTT, and 720p MP4
    for fmt in ("srt", "vtt", "mp4"):
        exp = client.post(
            f"/api/projects/{hindi_pid}/exports",
            headers=headers,
            json={"format": fmt, "resolution": "720p", "aspect_ratio": "16:9"},
        )
        assert exp.status_code == 202
        _run_next_worker_job(client)

    # Also export Hinglish 720p MP4
    hinglish_pid = project_ids["hinglish.mp4"]
    exp_h = client.post(
        f"/api/projects/{hinglish_pid}/exports",
        headers=headers,
        json={"format": "mp4", "resolution": "720p", "aspect_ratio": "16:9"},
    )
    assert exp_h.status_code == 202
    _run_next_worker_job(client)

    exports = client.get("/api/exports", headers=headers).json()
    srt_item = next(e for e in exports if e["project_id"] == hindi_pid and e["format"] == "srt")
    vtt_item = next(e for e in exports if e["project_id"] == hindi_pid and e["format"] == "vtt")
    mp4_hindi = next(e for e in exports if e["project_id"] == hindi_pid and e["format"] == "mp4")
    mp4_hinglish = next(e for e in exports if e["project_id"] == hinglish_pid and e["format"] == "mp4")

    assert srt_item["status"] == "completed"
    assert vtt_item["status"] == "completed"
    assert mp4_hindi["status"] == "completed" and mp4_hindi["file_size_bytes"] > 5000
    assert mp4_hinglish["status"] == "completed" and mp4_hinglish["file_size_bytes"] > 5000

    srt_text = client.get(srt_item["download_url"]).content.decode("utf-8")
    vtt_text = client.get(vtt_item["download_url"]).content.decode("utf-8")
    assert "क्षत्रिय" in srt_text
    assert "क्षत्रिय" in vtt_text and vtt_text.startswith("WEBVTT")
