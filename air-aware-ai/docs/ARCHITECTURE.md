# AirAware AI — System Architecture

## 1. High-Level Data Flow
```
[Browser / Next.js 16 App Router]
   │  REST (HTTPS/JSON) + Multipart Form (Reports)
   ▼
[FastAPI Backend (backend/app/main.py)]
   ├── API Protection: SlidingWindowRateLimiter, Pydantic v2 Validation, Magic-Byte Image Checks
   ├── Cache Layer (core/cache.py): 5-min Fresh TTL + 2-hr Stale Recovery Window
   ├── Data Adapters (services/providers.py):
   │     ├── Open-Meteo Air Quality & Weather (Active default, no key required)
   │     ├── Open-Meteo Geocoding API (City/area search)
   │     ├── OpenAQ v3 Adapter (Activates when OPENAQ_API_KEY is set)
   │     ├── India CPCB / data.gov.in Adapter (Activates when CPCB_API_KEY is set)
   │     └── WAQI Adapter (Activates when WAQI_TOKEN is set)
   ├── Domain Engines:
   │     ├── services/aqi.py — US EPA 2024 & India CPCB NAQI Calculators
   │     ├── services/intelligence.py — Explainable Facts vs Inferred Contributors
   │     ├── ml/preprocessing.py & ml/aircast.py — XGBoost & Random Forest Pipeline
   │     ├── services/cleanair.py — Multi-hub freshness-verified comparison
   │     ├── services/guardian.py — Sensitivity-aware exposure guidance
   │     └── services/alerts.py — Threshold, 3h spike, and forecast alert evaluator
   └── Database (db/session.py & db/schema.sql):
         ├── Supabase PostgreSQL (asyncpg) in production
         └── Local SQLite (aiosqlite) fallback when DATABASE_URL is unset
```

## 2. Database Schema (`backend/db/schema.sql`)
- `users`: User accounts, bcrypt hashes, regional AQI standard (`us_epa` | `india_cpcb`), sensitivity group, saved locations.
- `monitoring_stations`: Normalized station metadata and coordinates.
- `air_quality_readings`: Time-series pollutant + weather snapshots tagged with `data_mode`.
- `ml_model_runs`: Logged chronological ML evaluation runs (MAE, RMSE, R², baseline metrics, feature importances).
- `alert_rules` & `alert_events`: User thresholds, spike/forecast flags, trigger history, and acknowledgment state.
- `citizen_reports`: Community submissions with privacy-coarsened coordinates (`round(coord, 2)` ~ 1.1 km) and default `unverified` status.

## 3. Security & Privacy Controls
- Passwords hashed with `bcrypt` (cost 12); stateless JWT (`HS256`) authentication.
- Secret keys (`OPENAQ_API_KEY`, `CPCB_API_KEY`, `JWT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`) remain strictly server-side.
- Citizen photo uploads verify PNG/JPEG/WEBP magic bytes, enforce a 5 MB cap, and assign randomized UUID filenames.
- Citizen report coordinates are coarsened before persistence to protect reporter privacy.
