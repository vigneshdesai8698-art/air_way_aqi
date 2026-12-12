"""AirCast AI — genuine ML training, chronological evaluation, baseline comparison, and 24/48/72h forecasting."""

import math
from typing import Any, Dict, List
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from xgboost import XGBRegressor

from app.ml.preprocessing import (
    FEATURE_COLUMNS,
    build_hourly_dataframe,
    chronological_train_test_split,
    engineer_features,
)
from app.services.aqi import categorize_aqi, compute_india_cpcb_aqi, compute_us_epa_aqi


MIN_TRAINING_ROWS = 120  # Require >= 120 clean hourly rows (~5 days after lag warm-up)


def _pm25_to_aqi(pm25_val: float, standard: str = "us_epa") -> float:
    conc = max(0.0, float(pm25_val))
    if standard == "india_cpcb":
        aqi, _, _ = compute_india_cpcb_aqi({"pm25": conc})
    else:
        aqi, _, _ = compute_us_epa_aqi({"pm25": conc})
    return float(aqi if aqi is not None else 0)


def train_and_forecast_aircast(
    hourly_records: List[Dict[str, Any]],
    location_name: str,
    latitude: float,
    longitude: float,
    horizon_hours: int = 72,
    standard: str = "us_epa",
    data_mode: str = "live",
) -> Dict[str, Any]:
    """
    Train Random Forest & XGBoost on historical PM2.5 + weather features using strict chronological split.
    Compare against Persistence Baseline (y_hat(t) = y(t-1)) on holdout test set.
    Never invents metrics or forecasts when historical data is insufficient.
    """
    horizon_hours = max(24, min(72, int(horizon_hours)))
    past_df, future_df = build_hourly_dataframe(hourly_records)
    observed_count = len(past_df)

    if observed_count < MIN_TRAINING_ROWS:
        return {
            "status": "insufficient_data",
            "location_name": location_name,
            "latitude": latitude,
            "longitude": longitude,
            "horizon_hours": horizon_hours,
            "standard": standard,
            "data_mode": data_mode,
            "observed_history_hours": observed_count,
            "message": (
                f"Reliable ML forecast unavailable: only {observed_count} historical hourly observations exist "
                f"(minimum {MIN_TRAINING_ROWS} required after 24h lag window)."
            ),
            "evaluation": None,
            "forecasts": [],
            "key_drivers": [],
        }

    feat_df = engineer_features(past_df, is_training=True)
    if len(feat_df) < 80:
        return {
            "status": "insufficient_data",
            "location_name": location_name,
            "latitude": latitude,
            "longitude": longitude,
            "horizon_hours": horizon_hours,
            "standard": standard,
            "data_mode": data_mode,
            "observed_history_hours": len(feat_df),
            "message": f"Insufficient valid non-null training samples ({len(feat_df)} rows after lag alignment).",
            "evaluation": None,
            "forecasts": [],
            "key_drivers": [],
        }

    train_df, test_df = chronological_train_test_split(feat_df, train_ratio=0.8)
    X_train, y_train = train_df[FEATURE_COLUMNS], train_df["pm25"]
    X_test, y_test = test_df[FEATURE_COLUMNS], test_df["pm25"]

    # Persistence baseline: predict next hour equals previous hour (pm25_lag_1h)
    baseline_preds = test_df["pm25_lag_1h"].to_numpy(dtype=float)
    baseline_mae = float(mean_absolute_error(y_test, baseline_preds))
    baseline_rmse = float(math.sqrt(mean_squared_error(y_test, baseline_preds)))

    # Model 1: XGBoost Regressor
    xgb_model = XGBRegressor(
        n_estimators=140,
        max_depth=4,
        learning_rate=0.06,
        subsample=0.85,
        colsample_bytree=0.85,
        random_state=42,
        n_jobs=1,
    )
    xgb_model.fit(X_train, y_train)
    xgb_preds = xgb_model.predict(X_test)
    xgb_mae = float(mean_absolute_error(y_test, xgb_preds))
    xgb_rmse = float(math.sqrt(mean_squared_error(y_test, xgb_preds)))
    xgb_r2 = float(r2_score(y_test, xgb_preds))

    # Model 2: Random Forest Regressor
    rf_model = RandomForestRegressor(
        n_estimators=120,
        max_depth=10,
        min_samples_leaf=3,
        random_state=42,
        n_jobs=1,
    )
    rf_model.fit(X_train, y_train)
    rf_preds = rf_model.predict(X_test)
    rf_mae = float(mean_absolute_error(y_test, rf_preds))
    rf_rmse = float(math.sqrt(mean_squared_error(y_test, rf_preds)))
    rf_r2 = float(r2_score(y_test, rf_preds))

    candidates = [
        {
            "model": "XGBoost Regressor",
            "mae_pm25": round(xgb_mae, 2),
            "rmse_pm25": round(xgb_rmse, 2),
            "r2": round(xgb_r2, 3),
        },
        {
            "model": "Random Forest Regressor",
            "mae_pm25": round(rf_mae, 2),
            "rmse_pm25": round(rf_rmse, 2),
            "r2": round(rf_r2, 3),
        },
        {
            "model": "Persistence Baseline (t-1h)",
            "mae_pm25": round(baseline_mae, 2),
            "rmse_pm25": round(baseline_rmse, 2),
            "r2": round(float(r2_score(y_test, baseline_preds)), 3),
        },
    ]

    if xgb_rmse <= rf_rmse:
        best_model = xgb_model
        best_name = "XGBoost Regressor"
        best_mae, best_rmse, best_r2 = xgb_mae, xgb_rmse, xgb_r2
        best_test_preds = xgb_preds
    else:
        best_model = rf_model
        best_name = "Random Forest Regressor"
        best_mae, best_rmse, best_r2 = rf_mae, rf_rmse, rf_r2
        best_test_preds = rf_preds

    # Empirical test-set residual quantiles for uncertainty bands
    residuals = y_test.to_numpy(dtype=float) - best_test_preds
    q10 = float(np.percentile(residuals, 10))
    q90 = float(np.percentile(residuals, 90))
    # Ensure non-degenerate spread if residuals are tiny
    half_spread = max(1.5, (q90 - q10) / 2.0)

    # Refit best model on 100% of observed history before recursive multi-step forecasting
    X_all, y_all = feat_df[FEATURE_COLUMNS], feat_df["pm25"]
    best_model.fit(X_all, y_all)

    importances_raw = best_model.feature_importances_
    feature_importances = sorted(
        [
            {"feature": col, "importance": round(float(imp), 4)}
            for col, imp in zip(FEATURE_COLUMNS, importances_raw)
        ],
        key=lambda x: x["importance"],
        reverse=True,
    )

    # Recursive horizon forecast using upcoming weather forecasts from Open-Meteo
    history_pm25 = past_df["pm25"].dropna().tolist()
    last_pm10 = float(past_df["pm10"].dropna().iloc[-1]) if not past_df["pm10"].dropna().empty else 40.0
    last_no2 = float(past_df["no2"].dropna().iloc[-1]) if not past_df["no2"].dropna().empty else 25.0
    last_ts = past_df["timestamp"].iloc[-1]

    future_wx_rows = future_df.reset_index(drop=True)
    forecasts: List[Dict[str, Any]] = []

    for step in range(1, horizon_hours + 1):
        ts = last_ts + pd.Timedelta(hours=step)
        if step - 1 < len(future_wx_rows):
            wx_row = future_wx_rows.iloc[step - 1]
            temp_c = float(wx_row.get("temperature_c") if pd.notna(wx_row.get("temperature_c")) else past_df["temperature_c"].dropna().iloc[-1])
            hum_pct = float(wx_row.get("humidity_pct") if pd.notna(wx_row.get("humidity_pct")) else past_df["humidity_pct"].dropna().iloc[-1])
            wind_kmh = float(wx_row.get("wind_speed_kmh") if pd.notna(wx_row.get("wind_speed_kmh")) else past_df["wind_speed_kmh"].dropna().iloc[-1])
            precip_mm = float(wx_row.get("precipitation_mm") if pd.notna(wx_row.get("precipitation_mm")) else 0.0)
        else:
            temp_c = float(past_df["temperature_c"].dropna().iloc[-1]) if not past_df["temperature_c"].dropna().empty else 22.0
            hum_pct = float(past_df["humidity_pct"].dropna().iloc[-1]) if not past_df["humidity_pct"].dropna().empty else 55.0
            wind_kmh = float(past_df["wind_speed_kmh"].dropna().iloc[-1]) if not past_df["wind_speed_kmh"].dropna().empty else 8.0
            precip_mm = 0.0

        def _lag(k: int) -> float:
            return float(history_pm25[-k]) if len(history_pm25) >= k else float(history_pm25[0])

        roll6 = history_pm25[-6:] if len(history_pm25) >= 6 else history_pm25
        roll24 = history_pm25[-24:] if len(history_pm25) >= 24 else history_pm25

        row_feats = pd.DataFrame(
            [
                {
                    "pm25_lag_1h": _lag(1),
                    "pm25_lag_3h": _lag(3),
                    "pm25_lag_6h": _lag(6),
                    "pm25_lag_12h": _lag(12),
                    "pm25_lag_24h": _lag(24),
                    "pm25_roll_mean_6h": float(np.mean(roll6)),
                    "pm25_roll_std_6h": float(np.std(roll6)),
                    "pm25_roll_mean_24h": float(np.mean(roll24)),
                    "pm10_lag_1h": last_pm10,
                    "no2_lag_1h": last_no2,
                    "temperature_c": temp_c,
                    "humidity_pct": hum_pct,
                    "wind_speed_kmh": wind_kmh,
                    "precipitation_mm": precip_mm,
                    "stagnation_index": hum_pct / max(0.5, wind_kmh),
                    "hour_sin": math.sin(2.0 * math.pi * ts.hour / 24.0),
                    "hour_cos": math.cos(2.0 * math.pi * ts.hour / 24.0),
                    "dow_sin": math.sin(2.0 * math.pi * ts.day_of_week / 7.0),
                    "dow_cos": math.cos(2.0 * math.pi * ts.day_of_week / 7.0),
                }
            ]
        )[FEATURE_COLUMNS]

        pred_pm25 = max(1.0, float(best_model.predict(row_feats)[0]))
        history_pm25.append(pred_pm25)

        # Uncertainty widens modestly with forecast horizon sqrt(step / 12)
        horizon_scale = math.sqrt(max(1.0, step / 6.0))
        low_pm25 = max(0.5, pred_pm25 - half_spread * horizon_scale)
        high_pm25 = max(pred_pm25 + 1.0, pred_pm25 + half_spread * horizon_scale)

        pred_aqi = _pm25_to_aqi(pred_pm25, standard=standard)
        low_aqi = _pm25_to_aqi(low_pm25, standard=standard)
        high_aqi = _pm25_to_aqi(high_pm25, standard=standard)
        cat, _ = categorize_aqi(round(pred_aqi), standard=standard)

        forecasts.append(
            {
                "timestamp": ts.strftime("%Y-%m-%dT%H:%M:%SZ"),
                "horizon_hours": step,
                "predicted_aqi": round(pred_aqi, 1),
                "lower_bound_aqi": round(min(low_aqi, pred_aqi), 1),
                "upper_bound_aqi": round(max(high_aqi, pred_aqi), 1),
                "predicted_pm25": round(pred_pm25, 2),
                "category": cat,
                "temperature_c": round(temp_c, 1),
                "humidity_pct": round(hum_pct, 0),
                "wind_speed_kmh": round(wind_kmh, 1),
            }
        )

    improvement_pct = (
        round(((baseline_mae - best_mae) / baseline_mae) * 100.0, 1)
        if baseline_mae > 0
        else 0.0
    )

    top_3 = [f["feature"] for f in feature_importances[:3]]
    readable_map = {
        "pm25_lag_1h": "Immediate PM2.5 persistence (t-1h)",
        "pm25_lag_24h": "Diurnal 24-hour pollution cycle",
        "pm25_roll_mean_6h": "6-hour rolling particulate buildup",
        "pm25_roll_mean_24h": "24-hour baseline particulate load",
        "wind_speed_kmh": "Surface wind dispersion speed",
        "stagnation_index": "Humidity-to-wind atmospheric stagnation",
        "humidity_pct": "Relative humidity aerosol growth",
        "temperature_c": "Ambient temperature mixing height",
        "hour_sin": "Rush-hour & diurnal emission rhythm",
        "hour_cos": "Day-night boundary layer cycle",
    }
    key_drivers = [readable_map.get(name, name) for name in top_3]

    return {
        "status": "ready",
        "location_name": location_name,
        "latitude": latitude,
        "longitude": longitude,
        "horizon_hours": horizon_hours,
        "standard": standard,
        "data_mode": data_mode,
        "observed_history_hours": observed_count,
        "message": (
            f"Trained {best_name} on {len(train_df)} chronological hours and evaluated on {len(test_df)} holdout hours."
        ),
        "evaluation": {
            "selected_model": best_name,
            "baseline_model": "Persistence Baseline (t-1h)",
            "train_rows": len(train_df),
            "test_rows": len(test_df),
            "split_strategy": "Chronological 80/20 split (zero shuffle, strictly causal lags)",
            "mae": round(best_mae, 2),
            "rmse": round(best_rmse, 2),
            "r2_score": round(best_r2, 3),
            "baseline_mae": round(baseline_mae, 2),
            "baseline_rmse": round(baseline_rmse, 2),
            "mae_improvement_pct": improvement_pct,
            "candidate_models": candidates,
            "feature_importances": feature_importances[:8],
        },
        "forecasts": forecasts,
        "key_drivers": key_drivers,
    }
