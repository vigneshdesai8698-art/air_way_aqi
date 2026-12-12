# AirAware AI — Deployment Guide

## 1. Database (Supabase PostgreSQL)
1. Create a Supabase project at https://supabase.com.
2. Open the **SQL Editor** and run `backend/db/schema.sql` to create all 7 tables, indexes, and Row Level Security (RLS) policies.
3. Copy your Supabase Transaction/Session Pooler connection string:
   `postgresql+asyncpg://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres`

## 2. Backend Deployment (Render)
1. Create a new **Web Service** on Render pointing to `backend/`.
2. **Build Command:** `pip install -r requirements.txt`
3. **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
4. **Environment Variables:**
   - `ENVIRONMENT=production`
   - `DATABASE_URL=<your-supabase-asyncpg-url>`
   - `JWT_SECRET=<32+ char random secret>`
   - `CORS_ORIGINS=https://your-vercel-app.vercel.app`
   - `OPENMETEO_ENABLED=true`
   - Optional: `OPENAQ_API_KEY`, `CPCB_API_KEY`, `WAQI_TOKEN`, `ALERT_WEBHOOK_URL`

## 3. Frontend Deployment (Vercel)
1. Import the repository in Vercel with Root Directory set to `frontend/`.
2. **Framework Preset:** Next.js (`npm run build`).
3. **Environment Variables:**
   - `NEXT_PUBLIC_API_BASE_URL=https://your-render-backend.onrender.com`
   - `NEXT_PUBLIC_APP_NAME=AirAware AI`
4. Deploy and verify `/api/health` connectivity from `/methodology`.
