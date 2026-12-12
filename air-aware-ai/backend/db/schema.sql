-- AirAware AI — Supabase PostgreSQL Database Schema
-- Compatible with Supabase Postgres 15+ (uses pgcrypto / gen_random_uuid)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Users & Personalization Profiles
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    aqi_standard TEXT NOT NULL DEFAULT 'us_epa' CHECK (aqi_standard IN ('us_epa', 'india_cpcb')),
    sensitivity_group TEXT NOT NULL DEFAULT 'general' CHECK (sensitivity_group IN ('general', 'asthma', 'cardiovascular', 'elderly', 'children')),
    saved_locations JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Monitoring Stations Registry
CREATE TABLE IF NOT EXISTS monitoring_stations (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT '',
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    last_seen_at TIMESTAMPTZ,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stations_city ON monitoring_stations (city);
CREATE INDEX IF NOT EXISTS idx_stations_coords ON monitoring_stations (latitude, longitude);

-- 3. Air Quality & Weather Readings
CREATE TABLE IF NOT EXISTS air_quality_readings (
    id BIGSERIAL PRIMARY KEY,
    station_id TEXT NOT NULL REFERENCES monitoring_stations(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    observed_at TIMESTAMPTZ NOT NULL,
    aqi_us INTEGER,
    aqi_india INTEGER,
    category TEXT NOT NULL,
    pm25 DOUBLE PRECISION,
    pm10 DOUBLE PRECISION,
    co DOUBLE PRECISION,
    no2 DOUBLE PRECISION,
    so2 DOUBLE PRECISION,
    o3 DOUBLE PRECISION,
    temperature DOUBLE PRECISION,
    humidity DOUBLE PRECISION,
    wind_speed DOUBLE PRECISION,
    precipitation DOUBLE PRECISION,
    data_mode TEXT NOT NULL DEFAULT 'live' CHECK (data_mode IN ('live', 'cached_stale', 'unavailable')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_readings_station_time ON air_quality_readings (station_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_readings_observed_at ON air_quality_readings (observed_at DESC);

-- 4. AirCast AI Model Evaluation Runs
CREATE TABLE IF NOT EXISTS ml_model_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_key TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    selected_model TEXT NOT NULL,
    baseline_model TEXT NOT NULL,
    train_rows INTEGER NOT NULL,
    test_rows INTEGER NOT NULL,
    mae DOUBLE PRECISION NOT NULL,
    rmse DOUBLE PRECISION NOT NULL,
    r2_score DOUBLE PRECISION,
    baseline_mae DOUBLE PRECISION NOT NULL,
    baseline_rmse DOUBLE PRECISION NOT NULL,
    feature_importances JSONB NOT NULL DEFAULT '[]'::jsonb,
    trained_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ml_runs_location_trained ON ml_model_runs (location_key, trained_at DESC);

-- 5. Smart Alert Rules
CREATE TABLE IF NOT EXISTS alert_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    location_name TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    aqi_threshold INTEGER NOT NULL DEFAULT 150 CHECK (aqi_threshold BETWEEN 25 AND 500),
    pollutant_trigger TEXT NOT NULL DEFAULT 'aqi',
    notify_spike BOOLEAN NOT NULL DEFAULT TRUE,
    notify_forecast BOOLEAN NOT NULL DEFAULT TRUE,
    channel_email BOOLEAN NOT NULL DEFAULT FALSE,
    channel_in_app BOOLEAN NOT NULL DEFAULT TRUE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alert_rules_user ON alert_rules (user_id);

-- 6. Alert Trigger History
CREATE TABLE IF NOT EXISTS alert_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_id UUID REFERENCES alert_rules(id) ON DELETE SET NULL,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    location_name TEXT NOT NULL,
    trigger_type TEXT NOT NULL CHECK (trigger_type IN ('threshold_exceeded', 'pollution_spike', 'forecast_warning')),
    measured_aqi INTEGER,
    predicted_aqi INTEGER,
    message TEXT NOT NULL,
    acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
    triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alert_events_user_time ON alert_events (user_id, triggered_at DESC);

-- 7. Citizen Pollution Reports (Privacy-conscious: approximate coords only, unverified by default)
CREATE TABLE IF NOT EXISTS citizen_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    category TEXT NOT NULL CHECK (category IN ('smoke', 'construction_dust', 'waste_burning', 'visible_pollution', 'other')),
    description TEXT NOT NULL,
    approx_latitude DOUBLE PRECISION NOT NULL,
    approx_longitude DOUBLE PRECISION NOT NULL,
    location_label TEXT NOT NULL,
    image_url TEXT,
    status TEXT NOT NULL DEFAULT 'unverified' CHECK (status IN ('unverified', 'under_review', 'verified', 'dismissed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_status_created ON citizen_reports (status, created_at DESC);

-- Row Level Security (Supabase recommended)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE alert_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE alert_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE citizen_reports ENABLE ROW LEVEL SECURITY;

-- Public read access for verified/community reports (no user PII exposed)
CREATE POLICY "Public can view citizen reports" ON citizen_reports
    FOR SELECT USING (true);
