# AirAware AI — 3-Minute Hackathon Pitch Script

**[0:00 – 0:35] The Problem & Hook**
> "Every day, millions of people check a single number — AQI — and still have no idea what is causing the pollution, whether tomorrow afternoon will be safer for a run, or where cleaner air exists nearby. Worse, many apps quietly show stale or fabricated numbers when sensors go offline.
> We built **AirAware AI** — *Breathe Smarter. Live Healthier* — an Explainable Climate-Tech Intelligence Platform that answers four real-world questions: **What is happening, Why is it happening, What might happen next, and What should I do?**"

**[0:35 – 1:15] Live Telemetry & Explainable Intelligence ("What & Why")**
> "On our Command Dashboard, AirAware AI pulls live 6-pollutant telemetry and weather data, computes both **US EPA 2024** and **India CPCB NAQI** scores in real time, and visibly badges whether data is live, cached-stale, or unavailable — zero fabricated numbers.
> Click into **Why Is My Air Polluted?** and you see our signature **Explainable Pollution Intelligence Engine**. Instead of making unverified guesses, it strictly separates *Measured Facts* — like elevated NO₂, coarse PM10/PM2.5 ratios, and 4 km/h stagnant winds — from *Inferred Contributors* such as traffic exhaust, construction dust, or atmospheric inversion, complete with confidence levels."

**[1:15 – 2:05] AirCast AI — Honest Machine Learning ("What Next")**
> "Next is **AirCast AI**, our genuine 24-to-72-hour forecasting pipeline. Using 45 days of real hourly pollutant and weather history, we engineer strictly causal lags, rolling means, and wind-stagnation indices, split the data chronologically 80/20 with zero leakage, and race **XGBoost** and **Random Forest** against a **Persistence Baseline**.
> On live New Delhi telemetry, Random Forest achieves **6.0 ug/m³ MAE** and **0.973 R²** — beating the persistence baseline by **27.9%** — and displays empirical 10th–90th percentile uncertainty bands right on the chart. And if a station lacks enough history, AirCast honestly reports *Forecast Unavailable*."

**[2:05 – 2:45] Actionability: CleanAir Finder, Guardian, Map & Community ("What Should I Do")**
> "Intelligence only matters when it changes action. Our **CleanAir Finder** compares nearby monitoring zones by distance and data freshness to point you to cleaner air. **Personal Air Guardian** adapts walking, jogging, and cycling advice to your sensitivity profile—like asthma or elderly care—without overstepping into medical diagnosis. Users can also inspect our lazy-loaded **Leaflet Pollution Map**, configure **Smart Spike & Forecast Alerts**, and submit privacy-preserving **Citizen Pollution Reports** with coarsened coordinates."

**[2:45 – 3:00] Engineering Rigor & Close**
> "AirAware AI is built production-ready with Next.js 16, TypeScript, FastAPI, Supabase PostgreSQL schema, and a full automated test suite across Pytest, Vitest, and Playwright. **AirAware AI: Breathe Smarter. Live Healthier.** Thank you!"
