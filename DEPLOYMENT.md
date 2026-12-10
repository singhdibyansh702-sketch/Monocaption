# Production Deployment Guide — MonoCaption Studio

This repository is structured for split production deployment:
- **Database & Auth**: Supabase PostgreSQL (`supabase/migrations/001_initial_schema.sql`)
- **Object Storage**: Supabase Storage (`STORAGE_PROVIDER=supabase`, zero credit card required) or Cloudflare R2 / AWS S3 (`STORAGE_PROVIDER=s3`)
- **Backend API & FFmpeg Worker**: Persistent Docker host (Render Free Web Service, Hugging Face Spaces Docker, Railway, or Fly.io)
- **Frontend**: Vercel (`frontend/`)

---

## Step 1 — Supabase PostgreSQL & Storage (Already Provisioned)
- Database schema (`001_initial_schema.sql` + `002_fk_indexes_and_policies.sql`) and private storage bucket (`monocaption-media`) are ready in Supabase.
- From **Supabase Dashboard → Project Settings → Database**, copy your Postgres URI (`DATABASE_URL`).
- From **Project Settings → API**, copy `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.

## Step 2 — Backend API & FFmpeg Worker (Zero-Card Docker Options)
Deploy `backend/Dockerfile`:
- **Option A — Render Free Web Service (No credit card)**:
  1. Create a **New Web Service** connected to `singhdibyansh702-sketch/Monocaption` with **Root Directory** `backend` and **Runtime** `Docker`.
  2. Set `ENABLE_EMBEDDED_WORKER=true` (runs background jobs inside the web service without needing a paid worker) and `ASR_PROVIDER=groq` (`GROQ_API_KEY` from `console.groq.com`, free tier with no card).
- **Option B — Hugging Face Spaces Docker (16 GB RAM, No credit card)**:
  1. Create a Docker Space (`port 7860`, set `PORT=7860`), push `backend/`, and run with `ENABLE_EMBEDDED_WORKER=true` and `ASR_PROVIDER=faster_whisper` (`WHISPER_MODEL_SIZE=large-v3-turbo`).
- **Option C — Render Blueprint (`render.yaml`)**: Paid/card setup with separate `monocaption-api` + `monocaption-worker`.

Required backend environment variables:
- `APP_ENV=production`
- `DATABASE_URL=<your-supabase-postgres-uri>`
- `SUPABASE_URL=https://wxfyzsxqcsbciqzausyv.supabase.co`
- `SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>`
- `STORAGE_PROVIDER=supabase`
- `SUPABASE_STORAGE_BUCKET=monocaption-media`
- `JWT_SECRET=<64-char-random-hex>`
- `SIGNED_URL_SECRET=<64-char-random-hex>`
- `CORS_ORIGINS=https://monocaption.vercel.app`

## Step 3 — Link Vercel Frontend
- Set `NEXT_PUBLIC_API_URL=https://<your-deployed-backend-domain>` in Vercel Project Settings → Environment Variables and redeploy `monocaption`.

## Step 4 — Razorpay Payments & Webhook
- Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` on the backend, and register `https://<your-backend-domain>/api/billing/webhook/razorpay`.
