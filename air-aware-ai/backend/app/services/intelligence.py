"""Explainable Pollution Intelligence Engine — strictly separates measured facts from inferred explanations."""

from datetime import datetime, timezone
from typing import Any, Dict, List

from app.services.aqi import WHO_2021_GUIDELINES


def analyze_pollution_intelligence(reading: Dict[str, Any]) -> Dict[str, Any]:
    """Produce transparent fact-vs-inference diagnostics for 'Why is my air polluted?'."""
    pollutants = reading.get("pollutants") or {}
    weather = reading.get("weather") or {}
    aqi = reading.get("aqi")
    location_name = reading.get("location_name", "Selected Location")
    data_mode = reading.get("data_mode", "unavailable")

    if data_mode == "unavailable" or aqi is None:
        return {
            "location_name": location_name,
            "observed_at": reading.get("observed_at"),
            "data_mode": data_mode,
            "aqi": None,
            "category": "Unavailable",
            "summary_headline": "Insufficient live measurements to diagnose local pollution drivers.",
            "measured_facts": [],
            "inferred_contributors": [],
            "evidence_disclaimer": "No live sensor or atmospheric grid data is currently available for this location.",
            "environmental_insights": ["Verify network connectivity or try another monitored station."],
            "sustainability_suggestions": [],
        }

    pm25 = pollutants.get("pm25")
    pm10 = pollutants.get("pm10")
    no2 = pollutants.get("no2")
    so2 = pollutants.get("so2")
    co = pollutants.get("co")
    o3 = pollutants.get("o3")

    wind = weather.get("wind_speed_kmh")
    humidity = weather.get("humidity_pct")
    precip = weather.get("precipitation_mm")
    temp = weather.get("temperature_c")

    measured_facts: List[Dict[str, Any]] = []

    def _add_pollutant_fact(label: str, val: float | None, guideline: float, unit: str = "ug/m3") -> None:
        if val is None:
            return
        ratio = val / guideline if guideline > 0 else 0
        if ratio >= 1.5:
            st = "elevated"
        elif ratio >= 0.85:
            st = "moderate"
        else:
            st = "normal"
        measured_facts.append(
            {
                "metric": label,
                "observed_value": f"{val:.1f} {unit}",
                "threshold_reference": f"WHO 2021 guideline: {guideline:.0f} {unit} ({ratio:.1f}x)",
                "status": st,
            }
        )

    _add_pollutant_fact("PM2.5 (Fine Particulates)", pm25, WHO_2021_GUIDELINES["pm25"])
    _add_pollutant_fact("PM10 (Coarse Dust)", pm10, WHO_2021_GUIDELINES["pm10"])
    _add_pollutant_fact("NO2 (Nitrogen Dioxide)", no2, WHO_2021_GUIDELINES["no2"])
    _add_pollutant_fact("SO2 (Sulfur Dioxide)", so2, WHO_2021_GUIDELINES["so2"])
    _add_pollutant_fact("O3 (Ground Ozone)", o3, WHO_2021_GUIDELINES["o3"])
    _add_pollutant_fact("CO (Carbon Monoxide)", co, WHO_2021_GUIDELINES["co"])

    if wind is not None:
        measured_facts.append(
            {
                "metric": "Surface Wind Speed (10m)",
                "observed_value": f"{wind:.1f} km/h",
                "threshold_reference": "Dispersion threshold >= 12 km/h",
                "status": "poor_dispersion" if wind < 8.0 else ("moderate" if wind < 12.0 else "favorable_dispersion"),
            }
        )
    if humidity is not None:
        measured_facts.append(
            {
                "metric": "Relative Humidity",
                "observed_value": f"{humidity:.0f}%",
                "threshold_reference": "Hygroscopic particle growth risk > 75%",
                "status": "poor_dispersion" if humidity > 75 else "normal",
            }
        )
    if precip is not None:
        measured_facts.append(
            {
                "metric": "Precipitation (Washout)",
                "observed_value": f"{precip:.1f} mm",
                "threshold_reference": "Wet deposition occurs > 0.5 mm/h",
                "status": "favorable_dispersion" if precip >= 0.5 else "moderate",
            }
        )

    # Inferred contributors (strictly evidence-weighted, never claiming absolute attribution)
    inferred: List[Dict[str, Any]] = []
    hour_utc = datetime.now(timezone.utc).hour

    # 1. Vehicle / Traffic Emissions
    traffic_signals: List[str] = []
    if no2 is not None and no2 >= 25:
        traffic_signals.append(f"NO2 is {no2:.1f} ug/m3 (above WHO 24h benchmark of 25 ug/m3)")
    if co is not None and co >= 400:
        traffic_signals.append(f"CO measured at {co:.0f} ug/m3 indicating incomplete combustion")
    if pm25 is not None and pm25 >= 20 and (no2 or 0) >= 20:
        traffic_signals.append("Co-elevation of PM2.5 and NO2 aligns with tailpipe exhaust signatures")
    if traffic_signals:
        inferred.append(
            {
                "source_name": "Vehicle & Urban Traffic Emissions",
                "likelihood": "high" if (no2 or 0) >= 40 and (co or 0) >= 450 else "moderate",
                "confidence_note": "Inferred from combustion gas co-elevation (NO2 + CO); exact traffic share requires roadside receptor modeling.",
                "supporting_signals": traffic_signals,
                "mitigation_context": "Shifting peak commutes, EV transit corridors, and anti-idling zones lower NO2/PM2.5 spikes.",
            }
        )

    # 2. Construction & Resuspended Road Dust
    dust_signals: List[str] = []
    pm_ratio = (pm10 / pm25) if (pm10 is not None and pm25 is not None and pm25 > 0) else None
    if pm10 is not None and pm10 >= 45:
        dust_signals.append(f"PM10 is {pm10:.1f} ug/m3 (exceeding 45 ug/m3 WHO 24h level)")
    if pm_ratio is not None and pm_ratio >= 2.0:
        dust_signals.append(f"Coarse-to-fine ratio PM10/PM2.5 = {pm_ratio:.2f} (>= 2.0 points toward mechanical dust)")
    if (precip or 0) == 0 and (humidity or 100) < 60:
        dust_signals.append("Dry surface conditions reduce natural dust suppression")
    if dust_signals and (pm10 or 0) >= 45:
        inferred.append(
            {
                "source_name": "Construction Activity & Resuspended Road Dust",
                "likelihood": "high" if (pm_ratio or 0) >= 2.2 and (pm10 or 0) >= 75 else "moderate",
                "confidence_note": "Inferred from coarse particulate dominance (PM10 relative to PM2.5) and dry air.",
                "supporting_signals": dust_signals,
                "mitigation_context": "Covered haulage, water misting at excavation sites, and paved road sweeping reduce PM10.",
            }
        )

    # 3. Stagnant Meteorology / Atmospheric Accumulation
    wx_signals: List[str] = []
    if wind is not None and wind < 9.0:
        wx_signals.append(f"Light winds ({wind:.1f} km/h) limit horizontal pollutant dispersion")
    if humidity is not None and humidity >= 72:
        wx_signals.append(f"High humidity ({humidity:.0f}%) promotes secondary aerosol swelling & haze")
    if precip is not None and precip == 0:
        wx_signals.append("Zero rainfall prevents wet scavenging of suspended particulates")
    if wx_signals and aqi >= 60:
        inferred.append(
            {
                "source_name": "Meteorological Stagnation & Seasonal Accumulation",
                "likelihood": "high" if (wind is not None and wind < 6.0) else "moderate",
                "confidence_note": "Weather measurements indicate weak atmospheric mixing, amplifying local emissions.",
                "supporting_signals": wx_signals,
                "mitigation_context": "During low-wind inversion episodes, temporary emission curbs yield the largest AQI drop.",
            }
        )

    # 4. Biomass / Waste Burning
    burn_signals: List[str] = []
    if pm25 is not None and pm25 >= 35 and (pm_ratio is None or pm_ratio < 1.9):
        burn_signals.append(f"Fine-mode PM2.5 ({pm25:.1f} ug/m3) dominates over coarse dust")
    if co is not None and co >= 500:
        burn_signals.append(f"Elevated CO ({co:.0f} ug/m3) accompanies fine particles")
    if burn_signals and (pm25 or 0) >= 35:
        inferred.append(
            {
                "source_name": "Biomass, Solid Fuel, or Open Waste Burning",
                "likelihood": "moderate" if (co or 0) >= 500 else "low",
                "confidence_note": "Fine particulate + CO ratio is consistent with biomass/waste burning, though urban traffic can overlap.",
                "supporting_signals": burn_signals,
                "mitigation_context": "Strict open-burning enforcement and clean cooking/heating fuels curb fine smoke aerosols.",
            }
        )

    # 5. Industrial / Thermal Power Activity
    ind_signals: List[str] = []
    if so2 is not None and so2 >= 20:
        ind_signals.append(f"SO2 measured at {so2:.1f} ug/m3 (sulfur-bearing fuel combustion indicator)")
    if no2 is not None and no2 >= 35 and so2 is not None and so2 >= 15:
        ind_signals.append("Simultaneous SO2 and NO2 elevation suggests stationary industrial/power plumes")
    if ind_signals:
        inferred.append(
            {
                "source_name": "Industrial Combustion & Power Generation",
                "likelihood": "high" if (so2 or 0) >= 40 else "moderate",
                "confidence_note": "SO2 primarily originates from sulfur-rich industrial fuels or coal generation.",
                "supporting_signals": ind_signals,
                "mitigation_context": "Flue-gas desulfurization and cleaner industrial fuels directly lower SO2.",
            }
        )

    # 6. Photochemical Ozone Formation
    if o3 is not None and o3 >= 85 and (temp or 0) >= 22:
        inferred.append(
            {
                "source_name": "Photochemical Ozone Formation",
                "likelihood": "moderate",
                "confidence_note": "Warm temperatures accelerate sunlight-driven reactions between NOx and VOCs.",
                "supporting_signals": [
                    f"Ozone at {o3:.1f} ug/m3 with ambient temperature {temp:.1f} C",
                ],
                "mitigation_context": "Afternoon ozone peaks drop after sunset; schedule strenuous exercise in morning hours.",
            }
        )

    if not inferred:
        inferred.append(
            {
                "source_name": "Background Urban & Regional Baseline",
                "likelihood": "low",
                "confidence_note": "All monitored criteria pollutants are within or near low-risk benchmarks.",
                "supporting_signals": [f"Current AQI is {aqi} ({reading.get('category')}) with no major spike signature."],
                "mitigation_context": "Maintain clean transit habits to preserve favorable local air quality.",
            }
        )

    elevated_names = [f["metric"].split(" (")[0] for f in measured_facts if f["status"] == "elevated"]
    if elevated_names:
        headline = f"{location_name} shows elevated {', '.join(elevated_names[:3])} (AQI {aqi} — {reading.get('category')})."
    else:
        headline = f"{location_name} currently records AQI {aqi} ({reading.get('category')}) with no severe criteria spikes."

    insights = [
        f"Dominant pollutant driving the current index is {reading.get('dominant_pollutant') or 'PM2.5'}.",
        (
            f"Wind speed of {wind:.1f} km/h is restricting atmospheric dispersion."
            if wind is not None and wind < 9
            else f"Current wind speed ({wind:.1f} km/h) aids pollutant dispersion."
            if wind is not None
            else "Surface wind speed telemetry is unavailable."
        ),
    ]
    if pm_ratio is not None:
        insights.append(
            f"PM10/PM2.5 ratio is {pm_ratio:.2f} ({'coarse dust tilted' if pm_ratio >= 2.0 else 'fine combustion aerosol tilted'})."
        )

    suggestions = [
        "Prefer public transit, cycling (when AQI < 100), or carpooling to lower urban NO2 and fine particulate loads.",
        "Report visible waste burning or unmitigated construction dust in the Community tab to help flag local hotspots.",
        "Use CleanAir Finder before planning outdoor exercise to pick nearby neighborhoods with fresher air.",
    ]

    return {
        "location_name": location_name,
        "observed_at": reading.get("observed_at"),
        "data_mode": data_mode,
        "aqi": aqi,
        "category": reading.get("category", "Unknown"),
        "summary_headline": headline,
        "measured_facts": measured_facts,
        "inferred_contributors": inferred,
        "evidence_disclaimer": (
            "Measured Facts come directly from upstream telemetry compared against WHO 2021 thresholds. "
            "Inferred Contributors are evidence-weighted hypotheses based on pollutant ratios and weather — "
            "definitive source apportionment requires chemical speciation and local emissions inventories."
        ),
        "environmental_insights": insights,
        "sustainability_suggestions": suggestions,
    }
