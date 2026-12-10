# Production Deployment Guide — MonoCaption Studio

Recommended long-term stack (zero credit card to start, scales cleanly to paid tiers):
- **Frontend**: Vercel (`https://monocaption.vercel.app`) — *already deployed*
- **Database & Private Storage**: Supabase PostgreSQL + Supabase Storage (`monocaption-media`) — *already provisioned*
- **Backend API & FFmpeg Worker**: Render (Docker Web Service on Free tier to start, then upgrade to always-on + split worker via `render.yaml`)
- **Speech Recognition (ASR)**: `ASR_PROVIDER=groq` (`whisper-large-v3-turbo`, fast & low-RAM; free tier available without a card at `console.groq.com`)

---

## Step 1 — Get Your Supabase Keys (Important: Use Session Pooler)
In your [Supabase Dashboard](https://supabase.com/dashboard/project/wxfyzsxqcsbciqzausyv):
1. Click **Connect** (top bar) → **Connection String** → select **Session pooler** (port `5432`, IPv4-compatible for Render/Docker). Copy that URI as `DATABASE_URL` (replace `[YOUR-PASSWORD]` with your DB password).
   - *Avoid the Direct `db.*.supabase.co` URI on Render/Docker because Supabase Direct connections are IPv6-only on free plans.*
2. Go to **Project Settings → API** and copy:
   - `SUPABASE_URL`: `https://wxfyzsxqcsbciqzausyv.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY`: your `service_role` secret key (never put this on Vercel frontend).

## Step 2 — Get a Free Groq API Key (No Card Required)
1. Sign in at `console.groq.com` and create an API key (`GROQ_API_KEY`).
2. Set `ASR_PROVIDER=groq` so `whisper-large-v3-turbo` runs via API in ~1–3s without exhausting 512 MB container RAM.

## Step 3 — Deploy Backend on Render (No Credit Card Required)
1. Sign in to [Render](https://dashboard.render.com/) with GitHub.
2. Click **New + → Web Service** → select `singhdibyansh702-sketch/Monocaption`.
3. Configure:
   - **Root Directory**: `backend`
   - **Runtime**: `Docker`
   - **Instance Type**: `Free` (upgrade to Starter + `render.yaml` Blueprint when scaling)
   - **Health Check Path**: `/api/health`
4. Add Environment Variables:
   - `APP_ENV=production`
   - `ENABLE_EMBEDDED_WORKER=true`
   - `DATABASE_URL=<Supabase Session Pooler URI>`
   - `SUPABASE_URL=https://wxfyzsxqcsbciqzausyv.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>`
   - `STORAGE_PROVIDER=supabase`
   - `SUPABASE_STORAGE_BUCKET=monocaption-media`
   - `ASR_PROVIDER=groq`
   - `GROQ_API_KEY=<your-groq-key>`
   - `CORS_ORIGINS=https://monocaption.vercel.app`
   - `JWT_SECRET=<64-char-random-hex>`
   - `SIGNED_URL_SECRET=<64-char-random-hex>`

## Step 4 — Connect Vercel Frontend to Backend
Once Render finishes deploying (`https://<your-service>.onrender.com`), set `NEXT_PUBLIC_API_URL` on your Vercel `monocaption` project and redeploy.

## Step 5 — Razorpay Payments & Webhook (When Ready for Billing)
Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` on Render, and register `https://<your-service>.onrender.com/api/billing/webhook/razorpay`.
