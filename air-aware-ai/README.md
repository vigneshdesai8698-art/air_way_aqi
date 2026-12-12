# AirAware AI

**Tagline:** *Breathe Smarter. Live Healthier.*

AirAware AI is an explainable climate-tech SaaS platform that monitors real-time air quality, diagnoses likely pollution contributors without fabricating source attribution, forecasts 24–72 hour AQI trajectories with genuine machine learning (AirCast AI), identifies cleaner nearby zones (CleanAir Finder), and delivers personalized exposure guidance (Personal Air Guardian) and smart alerts.

---

## Core Questions Answered
1. **What is happening?** — Live 6-pollutant monitoring (`PM2.5`, `PM10`, `NO2`, `SO2`, `O3`, `CO`) with US EPA (2024) & India CPCB NAQI calculators, interactive Leaflet pollution map, and explicit live/stale/unavailable telemetry badges.
2. **Why is it happening?** — **Explainable Pollution Intelligence Engine** separating *Measured Facts* (pollutant ratios & weather conditions vs WHO 2021 guidelines) from *Inferred Contributors* (traffic exhaust, construction dust, biomass/waste burning, industrial plumes, meteorological stagnation).
3. **What might happen next?** — **AirCast AI** trains XGBoost and Random Forest regressors on 45-day hourly telemetry using strict chronological 80/20 splits and benchmarks against a Persistence Baseline (`t-1h`) with MAE, RMSE, R², and 10th–90th percentile uncertainty bands.
4. **What should I do?** — **Personal Air Guardian**, **CleanAir Finder**, **Smart Alerts**, and privacy-first **Citizen Pollution Reporting**.

---

## Tech Stack
- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Recharts, Leaflet + OpenStreetMap, Lucide Icons
- **Backend:** Python 3.14, FastAPI, Pydantic v2, Async SQLAlchemy 2.0
- **Database:** Supabase PostgreSQL (`backend/db/schema.sql`) with automatic local SQLite (`aiosqlite`) fallback when `DATABASE_URL` is unset
- **AI / ML:** Pandas, NumPy, Scikit-learn (Random Forest), XGBoost
- **Testing:** Pytest (`pytest-asyncio`), Vitest + React Testing Library, Playwright (Chromium)

---

## Quick Start (Local Development)

### 1. Environment Setup
Copy `.env.example` to `backend/.env` (optional for default local mode; Open-Meteo works with zero API keys):
```bash
cp .env.example backend/.env
```

### 2. Run Backend (FastAPI)
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
API docs: `http://127.0.0.1:8000/docs`

### 3. Run Frontend (Next.js)
```bash
cd frontend
npm install
npm run dev
```
Open `http://127.0.0.1:3000`.

### 4. Production Build
```bash
cd frontend
npm run build
npm run start
```

---

## Running Tests
```bash
# Backend unit, ML, DB & API integration tests
cd backend
python -m pytest -v

# Frontend unit tests, TypeScript check, ESLint, and Next.js build
cd frontend
npm test
npx tsc --noEmit
npm run lint
npm run build

# End-to-End Playwright tests (with backend on :8000 and frontend on :3000)
npx playwright test --reporter=list
```

---

## Documentation
- [Architecture Overview](docs/ARCHITECTURE.md)
- [AirCast AI Model Evaluation Report](docs/MODEL_EVALUATION.md)
- [Deployment Guide (Vercel + Render + Supabase)](docs/DEPLOYMENT.md)
- [3-Minute Hackathon Pitch Script](docs/HACKATHON_PITCH.md)
