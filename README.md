# MonoCaption Studio — AI Caption Studio SaaS

Production-oriented, desktop-first AI Caption Studio built for creators in India and worldwide, with dedicated support for **English**, **Hindi (Devanagari)**, and **Hinglish (Roman mixed with English)**.

## Architecture

- **Frontend (`frontend/`)**: Next.js (App Router), React, TypeScript, Tailwind CSS v4, Lucide icons, Monochrome + Slate design system (`#0A0A0A`, `#202020`, `#FFFFFF`, `#64748B`, `#94A3B8`) with Light / Dark / System theme support.
- **Backend (`backend/`)**: Python 3.14, FastAPI, Pydantic v2, SQLAlchemy async ORM (`aiosqlite` locally / PostgreSQL + Supabase in production).
- **Database & Auth (`supabase/migrations/001_initial_schema.sql`)**: Normalized 16-table schema with Supabase Row Level Security (`ENABLE ROW LEVEL SECURITY`) and ownership policies. Supports both local scrypt+JWT auth and Supabase Auth JWTs.
- **Storage (`backend/app/services/storage.py`)**: Modular adapter supporting private local object storage with HMAC-signed expiring URLs and S3/Cloudflare R2 (`boto3`).
- **AI Transcription (`backend/app/services/transcription.py`)**: FFmpeg 16kHz WAV audio extraction + provider-independent ASR interface (`faster-whisper` local default, plus OpenAI Whisper, Groq Whisper, and custom HTTP adapters for Tara, Maya Transcribe, ZRT ASR, MAI Transcribe, Sarvam) with Hinglish Roman code-switch preservation and phrase-aware segmentation.
- **Video Rendering & Worker (`backend/app/services/ffmpeg_service.py`, `backend/worker.py`)**: Background job queue generating ASS subtitles with matching preview typography, colors, positioning, and animations, burning captions into 720p/1080p/4K MP4 across `9:16`, `16:9`, `1:1`, and `4:5` aspect ratios, plus free SRT & WebVTT exports.
- **Payments & Credits (`backend/app/api/routes/billing.py`, `backend/app/services/credits.py`)**: Razorpay orders/subscriptions + HMAC-SHA256 webhook verification + idempotent credit ledger (zero deductions on failed exports).

## Local Development

1. **Copy environment variables**:
   ```powershell
   Copy-Item .env.example .env
   ```
2. **Start Backend API**:
   ```powershell
   cd backend
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
   ```
   *(Optional standalone worker when `ENABLE_EMBEDDED_WORKER=false`)*:
   ```powershell
   cd backend
   .\.venv\Scripts\python.exe worker.py
   ```
3. **Start Frontend**:
   ```powershell
   cd frontend
   npm run dev
   ```
4. **Run Backend Tests**:
   ```powershell
   cd backend
   .\.venv\Scripts\python.exe -m pytest -v
   ```
5. **Benchmark ASR Providers (English / Hindi / Hinglish)**:
   ```powershell
   python scripts/benchmark_asr.py --audio path\to\clip.wav --mode hinglish --providers faster_whisper
   ```
