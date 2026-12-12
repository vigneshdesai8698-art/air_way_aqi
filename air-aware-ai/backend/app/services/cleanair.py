"""CleanAir Finder — compares live air quality across nearby & benchmark locations."""

import asyncio
from datetime import datetime, timezone
from typing import Any, Dict, List

from app.services.providers import MONITORED_HUBS, fetch_air_and_weather, haversine_km


def _is_recent_enough(observed_at: str | None, max_age_hours: int = 6) -> bool:
    if not observed_at:
        return False
    try:
        clean = observed_at.replace("Z", "+00:00")
        dt = datetime.fromisoformat(clean)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        age_hours = (datetime.now(timezone.utc) - dt).total_seconds() / 3600.0
        return age_hours <= max_age_hours
    except Exception:
        return True  # Open-Meteo returns YYYY-MM-DDTHH:MM in UTC current slot


async def compare_clean_locations(
    ref_lat: float,
    ref_lon: float,
    ref_name: str,
    standard: str = "us_epa",
    candidate_hubs: List[Dict[str, Any]] | None = None,
) -> Dict[str, Any]:
    """Compare reference location with up to 6 nearby/regional monitoring hubs."""
    hubs = candidate_hubs or MONITORED_HUBS
    ranked_by_dist = sorted(
        hubs,
        key=lambda h: haversine_km(ref_lat, ref_lon, h["lat"], h["lon"]),
    )
    # Pick closest 6 hubs (excluding exact identical spot if within 2 km, unless fewer exist)
    selected = [h for h in ranked_by_dist if haversine_km(ref_lat, ref_lon, h["lat"], h["lon"]) > 2.0][:6]
    if not selected:
        selected = ranked_by_dist[:5]

    ref_task = fetch_air_and_weather(ref_lat, ref_lon, ref_name, standard=standard, past_days=2, forecast_days=1)
    hub_tasks = [
        fetch_air_and_weather(h["lat"], h["lon"], h["name"], standard=standard, past_days=2, forecast_days=1)
        for h in selected
    ]
    results = await asyncio.gather(ref_task, *hub_tasks)
    ref_reading = results[0]
    hub_readings = results[1:]

    comparisons: List[Dict[str, Any]] = []
    for hub, r in zip(selected, hub_readings):
        dist = haversine_km(ref_lat, ref_lon, hub["lat"], hub["lon"])
        is_recent = _is_recent_enough(r.get("observed_at"))
        reliable = r.get("data_mode") == "live" and r.get("aqi") is not None and is_recent
        reason = (
            "Fresh live reading verified"
            if reliable
            else "Excluded from top recommendation due to stale or unavailable measurement"
        )
        comparisons.append(
            {
                "location_name": hub["name"],
                "latitude": hub["lat"],
                "longitude": hub["lon"],
                "distance_km": dist,
                "aqi": r.get("aqi"),
                "category": r.get("category", "Unavailable"),
                "color_hex": r.get("color_hex", "#64748b"),
                "pm25": (r.get("pollutants") or {}).get("pm25"),
                "pm10": (r.get("pollutants") or {}).get("pm10"),
                "observed_at": r.get("observed_at"),
                "data_mode": r.get("data_mode", "unavailable"),
                "reliable_for_recommendation": reliable,
                "reason": reason,
            }
        )

    comparisons.sort(key=lambda c: (not c["reliable_for_recommendation"], c["aqi"] if c["aqi"] is not None else 9999))
    reliable_candidates = [c for c in comparisons if c["reliable_for_recommendation"]]
    cleanest = reliable_candidates[0] if reliable_candidates else None

    ref_aqi = ref_reading.get("aqi")
    if cleanest and ref_aqi is not None:
        diff = ref_aqi - (cleanest["aqi"] or 0)
        if diff > 10:
            summary = (
                f"{cleanest['location_name']} ({cleanest['distance_km']} km away) is the cleanest reliable zone "
                f"at AQI {cleanest['aqi']} — {diff} AQI points cleaner than {ref_name}."
            )
        else:
            summary = f"{ref_name} (AQI {ref_aqi}) is comparable to the cleanest nearby hub {cleanest['location_name']} (AQI {cleanest['aqi']})."
    elif cleanest:
        summary = f"Cleanest verified hub: {cleanest['location_name']} at AQI {cleanest['aqi']}."
    else:
        summary = "No sufficiently recent live measurements are available to recommend an alternative zone."

    return {
        "reference_location": ref_name,
        "reference_aqi": ref_aqi,
        "cleanest_location": cleanest,
        "comparisons": comparisons,
        "recommendation_summary": summary,
    }
