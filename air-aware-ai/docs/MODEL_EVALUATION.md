# AirCast AI — Model Evaluation Report

## 1. Pipeline Design & Leakage Prevention
- **Target Variable:** Hourly fine particulate matter (`PM2.5` in `ug/m³`), converted to regional AQI (`US EPA 2024` or `India CPCB NAQI`).
- **Feature Engineering (`backend/app/ml/preprocessing.py`):**
  - Strictly causal lags: `pm25_lag_1h`, `pm25_lag_3h`, `pm25_lag_6h`, `pm25_lag_12h`, `pm25_lag_24h`, `pm10_lag_1h`, `no2_lag_1h`.
  - Shifted rolling statistics (`shift(1)` applied prior to rolling windows): `pm25_roll_mean_6h`, `pm25_roll_std_6h`, `pm25_roll_mean_24h`.
  - Meteorological predictors: `temperature_c`, `humidity_pct`, `wind_speed_kmh`, `precipitation_mm`, `stagnation_index` (`humidity / max(0.5, wind_speed)`).
  - Cyclical time encoding: `hour_sin`, `hour_cos`, `dow_sin`, `dow_cos`.
- **Train / Test Split:** Strict chronological 80/20 split (`chronological_train_test_split`) with zero shuffling.
- **Minimum Data Guardrail:** Requires `>= 120` observed hours; otherwise returns `status: "insufficient_data"` without inventing forecasts.
- **Uncertainty Estimation:** Empirical 10th–90th percentile residuals from the chronological holdout test set scaled by `sqrt(horizon / 6)`.

---

## 2. Live Observed Evaluation Results (45-Day Real Telemetry)
Evaluated live against Open-Meteo CAMS & Weather hourly archives (`852` chronological training hours, `214` chronological holdout test hours):

### New Delhi (`28.6139, 77.2090`)
| Model | MAE (`ug/m³`) | RMSE (`ug/m³`) | R² |
| --- | ---: | ---: | ---: |
| **Random Forest Regressor (Selected)** | **6.00** | **8.51** | **0.973** |
| XGBoost Regressor | 6.37 | 8.89 | 0.971 |
| Persistence Baseline (`t-1h`) | 8.32 | 12.24 | 0.945 |

- **MAE Improvement vs Persistence Baseline:** **27.9%**
- **Top Feature Importances:** `pm25_lag_1h` (0.9439), `hour_cos` (0.0152), `hour_sin` (0.0126), `pm10_lag_1h` (0.0057), `no2_lag_1h` (0.0055).

### Bengaluru (`12.9716, 77.5946`)
| Model | MAE (`ug/m³`) | RMSE (`ug/m³`) | R² |
| --- | ---: | ---: | ---: |
| **Random Forest Regressor (Selected)** | **1.84** | **2.55** | **0.956** |
| XGBoost Regressor | 1.88 | 2.57 | 0.955 |
| Persistence Baseline (`t-1h`) | 2.52 | 3.83 | 0.901 |

- **MAE Improvement vs Persistence Baseline:** **26.9%**
- **Top Feature Importances:** `pm25_lag_1h` (0.7953), `pm10_lag_1h` (0.1597), `hour_sin` (0.0087), `hour_cos` (0.0061), `pm25_lag_3h` (0.0059).

---

## 3. Known Modeling Limitations
- Multi-step 24–72h forecasts use recursive auto-regression (`t+1` feeds `t+2`), so forecast uncertainty widens over longer horizons.
- Open-Meteo provides atmospheric grid assimilation (CAMS/ECMWF); connecting `OPENAQ_API_KEY` or `CPCB_API_KEY` adds hyper-local ground station metadata where available.
