"""Unit tests for AirCast AI ML preprocessing, leakage prevention, and inference."""

from datetime import datetime, timedelta, timezone
import math
from app.ml.aircast import train_and_forecast_aircast
from app.ml.preprocessing import (
    FEATURE_COLUMNS,
    build_hourly_dataframe,
    chronological_train_test_split,
    engineer_features,
)


def _make_synthetic_hourly(hours_past: int = 240, hours_future: int = 72):
    start = datetime(2026, 11, 1, 0, 0, tzinfo=timezone.utc)
    rows = []
    for i in range(hours_past + hours_future):
        ts = start + timedelta(hours=i)
        is_future = i >= hours_past
        diurnal = 15.0 * math.sin(2 * math.pi * (i % 24) / 24.0)
        pm25 = None if is_future else max(8.0, 55.0 + diurnal + (i % 7) * 1.4)
        rows.append(
            {
                "time": ts.strftime("%Y-%m-%dT%H:%M"),
                "pm25": pm25,
                "pm10": None if is_future else (pm25 * 1.8),
                "no2": None if is_future else 30.0,
                "temperature_c": 22.0 + 4.0 * math.sin(i / 6.0),
                "humidity_pct": 60.0,
                "wind_speed_kmh": 8.0 + (i % 5),
                "precipitation_mm": 0.0,
                "is_future": is_future,
            }
        )
    return rows


def test_preprocessing_is_strictly_causal():
    rows_a = _make_synthetic_hourly(180, 24)
    rows_b = _make_synthetic_hourly(180, 24)
    # Perturb the final past hour dramatically; earlier rows must remain identical
    rows_b[179]["pm25"] = 450.0

    past_a, _ = build_hourly_dataframe(rows_a)
    past_b, _ = build_hourly_dataframe(rows_b)
    feat_a = engineer_features(past_a, is_training=True)
    feat_b = engineer_features(past_b, is_training=True)

    assert list(feat_a.columns).count("pm25_lag_1h") == 1
    assert all(col in feat_a.columns for col in FEATURE_COLUMNS)
    # Every row except the very last must be unchanged
    assert feat_a.iloc[:-1]["pm25_roll_mean_6h"].equals(feat_b.iloc[:-1]["pm25_roll_mean_6h"])


def test_chronological_split_has_no_shuffle():
    rows = _make_synthetic_hourly(200, 0)
    past_df, _ = build_hourly_dataframe(rows)
    feat_df = engineer_features(past_df, is_training=True)
    train_df, test_df = chronological_train_test_split(feat_df, train_ratio=0.8)
    assert train_df["timestamp"].max() < test_df["timestamp"].min()


def test_aircast_insufficient_data_never_fabricates():
    short_rows = _make_synthetic_hourly(48, 24)
    res = train_and_forecast_aircast(short_rows, "Test City", 28.6, 77.2, horizon_hours=48)
    assert res["status"] == "insufficient_data"
    assert res["forecasts"] == []
    assert res["evaluation"] is None


def test_aircast_training_and_72h_forecast():
    rows = _make_synthetic_hourly(320, 72)
    res = train_and_forecast_aircast(rows, "Delhi Test", 28.61, 77.20, horizon_hours=72, standard="us_epa")
    assert res["status"] == "ready"
    assert len(res["forecasts"]) == 72
    ev = res["evaluation"]
    assert ev is not None
    assert ev["train_rows"] > ev["test_rows"] > 0
    assert ev["mae"] >= 0
    assert ev["rmse"] >= ev["mae"]
    assert len(ev["candidate_models"]) == 3
    for pt in res["forecasts"]:
        assert pt["lower_bound_aqi"] <= pt["predicted_aqi"] <= pt["upper_bound_aqi"]
