# Production Deployment Guide — MonoCaption Studio

This repository is structured for split production deployment:
- **Database & Auth**: Supabase PostgreSQL (`supabase/migrations/001_initial_schema.sql`)
- **Object Storage**: Cloudflare R2 (or AWS S3)
- **Backend API & FFmpeg Worker**: Persistent Docker host (Render via `render.yaml`, Railway, or Fly.io)
- **Frontend**: Vercel (`frontend/`)

---

## Step 1 — Supabase PostgreSQL
1. Create a Supabase project.
2. Open the **SQL Editor** and run `supabase/migrations/001_initial_schema.sql`.
3. Copy the **Connection String** (URI) from *Project Settings → Database* (replace `[YOUR-PASSWORD]`).
4. Note your `SUPABASE_JWT_SECRET` if using Supabase Auth JWTs directly.

## Step 2 — Cloudflare R2 Storage
1. Create a private R2 bucket (e.g. `monocaption-media`).
2. Create an R2 API token with **Object Read & Write** on that bucket.
3. Record:
   - `STORAGE_PROVIDER=s3`
   - `S3_ENDPOINT_URL=https://<account_id>.r2.cloudflarestorage.com`
   - `S3_BUCKET=monocaption-media`
   - `S3_ACCESS_KEY_ID=...`
   - `S3_SECRET_ACCESS_KEY=...`
   - `S3_REGION=auto`

## Step 3 — Backend API & FFmpeg Worker (Docker)
Deploy `backend/Dockerfile` as two services (defined in `render.yaml`, or equivalent on Railway/Fly.io):
1. **API Service**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT` with `ENABLE_EMBEDDED_WORKER=false`.
2. **Worker Service**: `python worker.py` (handles FFmpeg audio extraction, ASR, and MP4 burn-in without serverless timeouts).
3. Recommended ASR config on small CPU containers:
   - Set `ASR_PROVIDER=groq` (`GROQ_API_KEY`) or `ASR_PROVIDER=openai` (`OPENAI_API_KEY`) for fast low-RAM cloud Whisper transcription, OR run `ASR_PROVIDER=faster_whisper` with `WHISPER_MODEL_SIZE=large-v3-turbo` on a >= 4 GB RAM worker.

## Step 4 — Frontend (Vercel)
1. Import this repository in Vercel with **Root Directory** set to `frontend`.
2. Set environment variables:
   - `NEXT_PUBLIC_API_URL=https://<your-backend-api-domain>`
   - `NEXT_PUBLIC_APP_NAME=MonoCaption Studio`
3. Add the Vercel domain to `CORS_ORIGINS` on the backend API service (`https://your-app.vercel.app`).

## Step 5 — Razorpay Payments & Webhook
1. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` on the backend API service.
2. In the Razorpay Dashboard → **Webhooks**, register:
   - URL: `https://<your-backend-api-domain>/api/billing/webhook/razorpay`
   - Events: `payment.captured`, `subscription.activated`, `subscription.charged`, `subscription.cancelled`, `subscription.halted`.
