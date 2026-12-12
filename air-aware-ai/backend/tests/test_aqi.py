"""Unit tests for AQI calculation standards and pollutant parsing."""

import math
from app.services.aqi import (
    categorize_aqi,
    compute_india_cpcb_aqi,
    compute_us_epa_aqi,
    parse_pollutant_value,
)


def test_parse_pollutant_value_handles_edge_cases():
    assert parse_pollutant_value(None) is None
    assert parse_pollutant_value(-5.0) is None
    assert parse_pollutant_value(float("nan")) is None
    assert parse_pollutant_value(float("inf")) is None
    assert parse_pollutant_value(True) is None
    assert parse_pollutant_value("not-a-number") is None
    assert parse_pollutant_value("42.346") == 42.35
    assert parse_pollutant_value("42.341") == 42.34
    assert parse_pollutant_value(0) == 0.0


def test_us_epa_2024_pm25_breakpoints():
    aqi_good, dom, _ = compute_us_epa_aqi({"pm25": 9.0})
    assert aqi_good == 50
    assert dom == "PM2.5"

    aqi_mod, _, _ = compute_us_epa_aqi({"pm25": 35.4})
    assert aqi_mod == 100

    aqi_usg, _, _ = compute_us_epa_aqi({"pm25": 55.4})
    assert aqi_usg == 150

    aqi_none, dom_none, _ = compute_us_epa_aqi({})
    assert aqi_none is None
    assert dom_none is None


def test_india_cpcb_naqi_breakpoints():
    aqi, dom, subs = compute_india_cpcb_aqi({"pm25": 60.0, "pm10": 100.0})
    assert aqi == 100
    assert dom in {"PM2.5", "PM10"}
    assert subs["PM2.5"] == 100
    assert subs["PM10"] == 100


def test_categorize_aqi_standards():
    assert categorize_aqi(35, "us_epa")[0] == "Good"
    assert categorize_aqi(85, "us_epa")[0] == "Moderate"
    assert categorize_aqi(130, "us_epa")[0] == "Unhealthy for Sensitive Groups"
    assert categorize_aqi(85, "india_cpcb")[0] == "Satisfactory"
    assert categorize_aqi(250, "india_cpcb")[0] == "Poor"
    assert categorize_aqi(None, "us_epa")[0] == "Unavailable"
