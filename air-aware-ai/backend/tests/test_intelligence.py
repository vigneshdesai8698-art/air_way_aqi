"""Tests for Explainable Pollution Intelligence Engine and Personal Air Guardian."""

from app.services.guardian import build_personal_guidance
from app.services.intelligence import analyze_pollution_intelligence


def test_intelligence_separates_facts_and_inferences():
    reading = {
        "location_name": "Test Hub",
        "observed_at": "2026-12-12T08:00",
        "data_mode": "live",
        "aqi": 165,
        "category": "Unhealthy",
        "dominant_pollutant": "PM10",
        "pollutants": {
            "pm25": 68.0,
            "pm10": 185.0,
            "no2": 52.0,
            "so2": 28.0,
            "co": 620.0,
            "o3": 45.0,
        },
        "weather": {
            "temperature_c": 21.0,
            "humidity_pct": 55.0,
            "wind_speed_kmh": 4.2,
            "precipitation_mm": 0.0,
        },
    }
    res = analyze_pollution_intelligence(reading)
    assert len(res["measured_facts"]) >= 6
    names = [c["source_name"] for c in res["inferred_contributors"]]
    assert any("Vehicle" in n for n in names)
    assert any("Construction" in n for n in names)
    assert any("Stagnation" in n for n in names)
    assert "chemical speciation" in res["evidence_disclaimer"].lower()


def test_intelligence_handles_unavailable_data():
    res = analyze_pollution_intelligence({"location_name": "Offline", "data_mode": "unavailable", "aqi": None})
    assert res["aqi"] is None
    assert res["measured_facts"] == []
    assert res["inferred_contributors"] == []


def test_guardian_sensitivity_and_disclaimer():
    gen = build_personal_guidance("City", 90, "Moderate", "general")
    asthma = build_personal_guidance("City", 90, "Moderate", "asthma")
    assert gen["overall_risk_level"] == "Moderate"
    assert asthma["overall_risk_level"] == "Elevated"
    assert "does not provide medical diagnoses" in asthma["medical_disclaimer"].lower()
