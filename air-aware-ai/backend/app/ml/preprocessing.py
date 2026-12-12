"""AirCast AI — leakage-free time-series feature engineering for hourly PM2.5 & AQI prediction."""

import math
from typing import Any, Dict, List, Tuple
import numpy as np
import pandas as pd


FEATURE_COLUMNS: List[str] = [
    "pm25_lag_1h",
    "pm25_lag_3h",
    "pm25_lag_6h",
    "pm25_lag_12h",
    "pm25_lag_24h",
    "pm25_roll_mean_6h",
    "pm25_roll_std_6h",
    "pm25_roll_mean_24h",
    "pm10_lag_1h",
    "no2_lag_1h",
    "temperature_c",
    "humidity_pct",
    "wind_speed_kmh",
    "precipitation_mm",
    "stagnation_index",
    "hour_sin",
    "hour_cos",
    "dow_sin",
    "dow_cos",
]


def build_hourly_dataframe(hourly_records: List[Dict[str, Any]]) -> Tuple[pd.DataFrame, pd.DataFrame]:
    """Split upstream hourly records into past observed DataFrame and future weather DataFrame."""
    if not hourly_records:
        return pd.DataFrame(), pd.DataFrame()

    df = pd.DataFrame(hourly_records)
    df["timestamp"] = pd.to_datetime(df["time"], utc=True, errors="coerce")
    df = df.dropna(subset=["timestamp"]).sort_values("timestamp").reset_index(drop=True)

    past_df = df[~df["is_future"].astype(bool)].copy()
    future_df = df[df["is_future"].astype(bool)].copy()
    return past_df, future_df


def engineer_features(df: pd.DataFrame, is_training: bool = True) -> pd.DataFrame:
    """
    Create strictly causal (past-only) lag, rolling, weather, and cyclical time features.
    Zero future rows are ever used in rolling windows or lags.
    """
    work = df.copy().sort_values("timestamp").reset_index(drop=True)

    for col in ["pm25", "pm10", "no2", "temperature_c", "humidity_pct", "wind_speed_kmh", "precipitation_mm"]:
        if col not in work.columns:
            work[col] = np.nan
        work[col] = pd.to_numeric(work[col], errors="coerce")

    # Forward-fill small meteorological gaps only (no backward fill to prevent leakage)
    for wx_col in ["temperature_c", "humidity_pct", "wind_speed_kmh", "precipitation_mm"]:
        work[wx_col] = work[wx_col].ffill()

    work["pm25_lag_1h"] = work["pm25"].shift(1)
    work["pm25_lag_3h"] = work["pm25"].shift(3)
    work["pm25_lag_6h"] = work["pm25"].shift(6)
    work["pm25_lag_12h"] = work["pm25"].shift(12)
    work["pm25_lag_24h"] = work["pm25"].shift(24)

    # Shifted by 1 before rolling so current hour target never leaks into its own rolling features
    shifted_pm25 = work["pm25"].shift(1)
    work["pm25_roll_mean_6h"] = shifted_pm25.rolling(window=6, min_periods=3).mean()
    work["pm25_roll_std_6h"] = shifted_pm25.rolling(window=6, min_periods=3).std().fillna(0.0)
    work["pm25_roll_mean_24h"] = shifted_pm25.rolling(window=24, min_periods=12).mean()

    work["pm10_lag_1h"] = work["pm10"].shift(1).ffill()
    work["no2_lag_1h"] = work["no2"].shift(1).ffill()

    # Stagnation index: high humidity + low wind traps particulates
    wind_safe = work["wind_speed_kmh"].clip(lower=0.5).fillna(5.0)
    hum_safe = work["humidity_pct"].fillna(50.0)
    work["stagnation_index"] = hum_safe / wind_safe

    hours = work["timestamp"].dt.hour
    dows = work["timestamp"].dt.day_of_week
    work["hour_sin"] = np.sin(2.0 * math.pi * hours / 24.0)
    work["hour_cos"] = np.cos(2.0 * math.pi * hours / 24.0)
    work["dow_sin"] = np.sin(2.0 * math.pi * dows / 7.0)
    work["dow_cos"] = np.cos(2.0 * math.pi * dows / 7.0)

    if is_training:
        required = FEATURE_COLUMNS + ["pm25"]
        work = work.dropna(subset=required).reset_index(drop=True)

    return work


def chronological_train_test_split(df: pd.DataFrame, train_ratio: float = 0.8) -> Tuple[pd.DataFrame, pd.DataFrame]:
    """Split DataFrame strictly in chronological order without shuffling."""
    n = len(df)
    split_idx = int(n * train_ratio)
    train_df = df.iloc[:split_idx].copy().reset_index(drop=True)
    test_df = df.iloc[split_idx:].copy().reset_index(drop=True)
    return train_df, test_df
