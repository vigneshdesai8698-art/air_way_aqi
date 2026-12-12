"""Real air quality, weather, and geocoding API adapters with caching and stale-data fallback."""

from datetime import datetime, timezone
import math
from typing import Any, Dict, List, Optional, Tuple
import httpx

from app.core.cache import global_cache
from app.core.config import get_settings
from app.services.aqi import (
    WHO_2021_GUIDELINES,
    categorize_aqi,
    compute_india_cpcb_aqi,
    compute_us_epa_aqi,
    parse_pollutant_value,
)


# Real geographic coordinates of major global & Indian monitoring hubs.
# Readings for these hubs are ALWAYS fetched live from upstream APIs (never fabricated).
MONITORED_HUBS: List[Dict[str, Any]] = [
    {"id": "hub-delhi-ito", "name": "New Delhi (Central)", "city": "New Delhi", "country": "India", "lat": 28.6139, "lon": 77.2090},
    {"id": "hub-gurugram", "name": "Gurugram NCR", "city": "Gurugram", "country": "India", "lat": 28.4595, "lon": 77.0266},
    {"id": "hub-noida", "name": "Noida Sector 62", "city": "Noida", "country": "India", "lat": 28.6279, "lon": 77.3649},
    {"id": "hub-mumbai", "name": "Mumbai (Bandra Kurla)", "city": "Mumbai", "country": "India", "lat": 19.0760, "lon": 72.8777},
    {"id": "hub-bengaluru", "name": "Bengaluru (Hebbal)", "city": "Bengaluru", "country": "India", "lat": 12.9716, "lon": 77.5946},
    {"id": "hub-hyderabad", "name": "Hyderabad (Jubilee Hills)", "city": "Hyderabad", "country": "India", "lat": 17.3850, "lon": 78.4867},
    {"id": "hub-chennai", "name": "Chennai (Guindy)", "city": "Chennai", "country": "India", "lat": 13.0827, "lon": 80.2707},
    {"id": "hub-pune", "name": "Pune (Shivajinagar)", "city": "Pune", "country": "India", "lat": 18.5204, "lon": 73.8567},
    {"id": "hub-kolkata", "name": "Kolkata (Ballygunge)", "city": "Kolkata", "country": "India", "lat": 22.5726, "lon": 88.3639},
    {"id": "hub-dehradun", "name": "Dehradun (Himalayan Foothills)", "city": "Dehradun", "country": "India", "lat": 30.3165, "lon": 78.0322},
    {"id": "hub-london", "name": "London (Westminster)", "city": "London", "country": "United Kingdom", "lat": 51.5074, "lon": -0.1278},
    {"id": "hub-nyc", "name": "New York (Manhattan)", "city": "New York", "country": "United States", "lat": 40.7128, "lon": -74.0060},
    {"id": "hub-singapore", "name": "Singapore (Central)", "city": "Singapore", "country": "Singapore", "lat": 1.3521, "lon": 103.8198},
    {"id": "hub-zurich", "name": "Zurich (Kaserne)", "city": "Zurich", "country": "Switzerland", "lat": 47.3769, "lon": 8.5417},
]


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two lat/lon coordinates in kilometers."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


async def geocode_location(query: str, count: int = 5) -> List[Dict[str, Any]]:
    """Resolve city/area names to coordinates via Open-Meteo Geocoding API."""
    q = query.strip()
    if not q:
        return []
    cache_key = f"geo:{q.lower()}:{count}"
    cached = global_cache.get_fresh(cache_key)
    if cached is not None:
        return cached

    url = "https://geocoding-api.open-meteo.com/v1/search"
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url, params={"name": q, "count": count, "language": "en", "format": "json"})
            resp.raise_for_status()
            results = resp.json().get("results") or []
            formatted = [
                {
                    "name": item.get("name"),
                    "admin1": item.get("admin1", ""),
                    "country": item.get("country", ""),
                    "latitude": item.get("latitude"),
                    "longitude": item.get("longitude"),
                    "display_name": ", ".join(
                        p for p in [item.get("name"), item.get("admin1"), item.get("country")] if p
                    ),
                }
                for item in results
                if item.get("latitude") is not None and item.get("longitude") is not None
            ]
            global_cache.set(cache_key, formatted)
            return formatted
    except Exception:
        # Fallback to matching known hubs locally if geocoder is unreachable
        q_low = q.lower()
        return [
            {
                "name": h["city"],
                "admin1": "",
                "country": h["country"],
                "latitude": h["lat"],
                "longitude": h["lon"],
                "display_name": f"{h['city']}, {h['country']}",
            }
            for h in MONITORED_HUBS
            if q_low in h["city"].lower() or q_low in h["name"].lower() or q_low in h["country"].lower()
        ][:count]


async def _try_openaq_nearest_station(lat: float, lon: float) -> Optional[Dict[str, Any]]:
    """Optional OpenAQ v3 adapter — activates only when OPENAQ_API_KEY is configured."""
    settings = get_settings()
    if not settings.openaq_api_key:
        return None
    try:
        headers = {"X-API-Key": settings.openaq_api_key}
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                "https://api.openaq.org/v3/locations",
                headers=headers,
                params={"coordinates": f"{lat},{lon}", "radius": 25000, "limit": 3},
            )
            if resp.status_code != 200:
                return None
            results = resp.json().get("results") or []
            if not results:
                return None
            loc = results[0]
            return {
                "station_id": f"openaq-{loc.get('id')}",
                "station_name": loc.get("name") or "OpenAQ Ground Station",
                "provider": "openaq-v3 + open-meteo",
            }
    except Exception:
        return None


async def _try_cpcb_station(city: str) -> Optional[Dict[str, Any]]:
    """Optional Indian CPCB / data.gov.in adapter — activates only when CPCB_API_KEY is configured."""
    settings = get_settings()
    if not settings.cpcb_api_key or not city:
        return None
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                f"https://api.data.gov.in/resource/{settings.cpcb_resource_id}",
                params={
                    "api-key": settings.cpcb_api_key,
                    "format": "json",
                    "limit": 10,
                    "filters[city]": city,
                },
            )
            if resp.status_code != 200:
                return None
            records = resp.json().get("records") or []
            if not records:
                return None
            return {"records": records, "station": records[0].get("station", f"CPCB {city}")}
    except Exception:
        return None


async def fetch_air_and_weather(
    latitude: float,
    longitude: float,
    location_name: Optional[str] = None,
    standard: str = "us_epa",
    past_days: int = 45,
    forecast_days: int = 3,
) -> Dict[str, Any]:
    """
    Fetch real-time + historical hourly air quality and weather data.
    Never fabricates readings: returns 'cached_stale' or 'unavailable' if upstream fails.
    """
    lat_r = round(float(latitude), 4)
    lon_r = round(float(longitude), 4)
    cache_key = f"aqw:{lat_r}:{lon_r}:{past_days}:{forecast_days}"

    fresh = global_cache.get_fresh(cache_key)
    if fresh is not None:
        return _format_payload(fresh, standard=standard, location_name=location_name, data_mode="live")

    settings = get_settings()
    if not settings.openmeteo_enabled:
        return _unavailable_payload(lat_r, lon_r, location_name or f"{lat_r}, {lon_r}", standard, "Upstream Open-Meteo provider is disabled.")

    aq_url = "https://air-quality-api.open-meteo.com/v1/air-quality"
    wx_url = "https://api.open-meteo.com/v1/forecast"

    aq_params = {
        "latitude": lat_r,
        "longitude": lon_r,
        "current": "pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,us_aqi",
        "hourly": "pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,us_aqi",
        "past_days": past_days,
        "forecast_days": forecast_days,
        "timezone": "UTC",
    }
    wx_params = {
        "latitude": lat_r,
        "longitude": lon_r,
        "current": "temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,precipitation,surface_pressure",
        "hourly": "temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,surface_pressure",
        "past_days": past_days,
        "forecast_days": forecast_days,
        "timezone": "UTC",
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            aq_resp, wx_resp = await client.get(aq_url, params=aq_params), await client.get(wx_url, params=wx_params)
            aq_resp.raise_for_status()
            wx_resp.raise_for_status()
            aq_data = aq_resp.json()
            wx_data = wx_resp.json()

        station_meta = await _try_openaq_nearest_station(lat_r, lon_r)
        raw_bundle = {
            "aq": aq_data,
            "wx": wx_data,
            "station_meta": station_meta,
            "fetched_at": datetime.now(timezone.utc).isoformat(),
            "latitude": lat_r,
            "longitude": lon_r,
        }
        global_cache.set(cache_key, raw_bundle)
        return _format_payload(raw_bundle, standard=standard, location_name=location_name, data_mode="live")
    except Exception as exc:
        stale = global_cache.get_stale(cache_key)
        if stale is not None:
            raw_bundle, age_sec = stale
            return _format_payload(
                raw_bundle,
                standard=standard,
                location_name=location_name,
                data_mode="cached_stale",
                stale_age_seconds=age_sec,
            )
        return _unavailable_payload(
            lat_r,
            lon_r,
            location_name or f"{lat_r:.2f}, {lon_r:.2f}",
            standard,
            f"Live monitoring service temporarily unreachable ({type(exc).__name__}). No fabricated fallback data displayed.",
        )


def _nearest_hub_name(lat: float, lon: float) -> Tuple[str, str]:
    best = min(MONITORED_HUBS, key=lambda h: haversine_km(lat, lon, h["lat"], h["lon"]))
    dist = haversine_km(lat, lon, best["lat"], best["lon"])
    if dist <= 35:
        return best["name"], best["id"]
    return f"Grid ({lat:.2f}, {lon:.2f})", f"om-{lat:.2f}-{lon:.2f}"


def _format_payload(
    bundle: Dict[str, Any],
    standard: str,
    location_name: Optional[str],
    data_mode: str,
    stale_age_seconds: Optional[int] = None,
) -> Dict[str, Any]:
    aq = bundle["aq"]
    wx = bundle["wx"]
    lat = bundle["latitude"]
    lon = bundle["longitude"]

    cur_aq = aq.get("current") or {}
    cur_wx = wx.get("current") or {}

    pollutants = {
        "pm25": parse_pollutant_value(cur_aq.get("pm2_5")),
        "pm10": parse_pollutant_value(cur_aq.get("pm10")),
        "co": parse_pollutant_value(cur_aq.get("carbon_monoxide")),
        "no2": parse_pollutant_value(cur_aq.get("nitrogen_dioxide")),
        "so2": parse_pollutant_value(cur_aq.get("sulphur_dioxide")),
        "o3": parse_pollutant_value(cur_aq.get("ozone")),
    }

    aqi_us, dom_us, sub_us = compute_us_epa_aqi(pollutants)
    aqi_india, dom_in, sub_in = compute_india_cpcb_aqi(pollutants)

    selected_aqi = aqi_india if standard == "india_cpcb" else aqi_us
    selected_dom = dom_in if standard == "india_cpcb" else dom_us
    selected_subs = sub_in if standard == "india_cpcb" else sub_us
    category, color_hex = categorize_aqi(selected_aqi, standard=standard)

    hub_name, hub_id = _nearest_hub_name(lat, lon)
    station_meta = bundle.get("station_meta")
    station_id = station_meta["station_id"] if station_meta else hub_id
    station_name = station_meta["station_name"] if station_meta else f"{hub_name} Atmospheric Grid"
    provider = station_meta["provider"] if station_meta else "Open-Meteo CAMS & Weather"

    hourly_aq = aq.get("hourly") or {}
    hourly_wx = wx.get("hourly") or {}
    times = hourly_aq.get("time") or []
    wx_times = hourly_wx.get("time") or []
    wx_index = {t: i for i, t in enumerate(wx_times)}

    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:00")
    hourly_records: List[Dict[str, Any]] = []
    for i, ts in enumerate(times):
        wi = wx_index.get(ts)
        rec = {
            "time": ts,
            "pm25": parse_pollutant_value((hourly_aq.get("pm2_5") or [None])[i] if i < len(hourly_aq.get("pm2_5") or []) else None),
            "pm10": parse_pollutant_value((hourly_aq.get("pm10") or [None])[i] if i < len(hourly_aq.get("pm10") or []) else None),
            "co": parse_pollutant_value((hourly_aq.get("carbon_monoxide") or [None])[i] if i < len(hourly_aq.get("carbon_monoxide") or []) else None),
            "no2": parse_pollutant_value((hourly_aq.get("nitrogen_dioxide") or [None])[i] if i < len(hourly_aq.get("nitrogen_dioxide") or []) else None),
            "so2": parse_pollutant_value((hourly_aq.get("sulphur_dioxide") or [None])[i] if i < len(hourly_aq.get("sulphur_dioxide") or []) else None),
            "o3": parse_pollutant_value((hourly_aq.get("ozone") or [None])[i] if i < len(hourly_aq.get("ozone") or []) else None),
            "us_aqi_upstream": parse_pollutant_value((hourly_aq.get("us_aqi") or [None])[i] if i < len(hourly_aq.get("us_aqi") or []) else None),
            "temperature_c": parse_pollutant_value((hourly_wx.get("temperature_2m") or [None])[wi]) if wi is not None else None,
            "humidity_pct": parse_pollutant_value((hourly_wx.get("relative_humidity_2m") or [None])[wi]) if wi is not None else None,
            "wind_speed_kmh": parse_pollutant_value((hourly_wx.get("wind_speed_10m") or [None])[wi]) if wi is not None else None,
            "precipitation_mm": parse_pollutant_value((hourly_wx.get("precipitation") or [None])[wi]) if wi is not None else None,
            "is_future": ts > now_iso,
        }
        hourly_records.append(rec)

    past_only = [r for r in hourly_records if not r["is_future"]]
    recent_24h = past_only[-24:] if len(past_only) >= 24 else past_only

    sub_breakdown = [
        {
            "pollutant": "PM2.5",
            "concentration": pollutants["pm25"],
            "unit": "ug/m3",
            "sub_index": selected_subs.get("PM2.5"),
            "who_guideline": WHO_2021_GUIDELINES["pm25"],
            "exceeds_who": pollutants["pm25"] > WHO_2021_GUIDELINES["pm25"] if pollutants["pm25"] is not None else None,
        },
        {
            "pollutant": "PM10",
            "concentration": pollutants["pm10"],
            "unit": "ug/m3",
            "sub_index": selected_subs.get("PM10"),
            "who_guideline": WHO_2021_GUIDELINES["pm10"],
            "exceeds_who": pollutants["pm10"] > WHO_2021_GUIDELINES["pm10"] if pollutants["pm10"] is not None else None,
        },
        {
            "pollutant": "NO2",
            "concentration": pollutants["no2"],
            "unit": "ug/m3",
            "sub_index": selected_subs.get("NO2"),
            "who_guideline": WHO_2021_GUIDELINES["no2"],
            "exceeds_who": pollutants["no2"] > WHO_2021_GUIDELINES["no2"] if pollutants["no2"] is not None else None,
        },
        {
            "pollutant": "SO2",
            "concentration": pollutants["so2"],
            "unit": "ug/m3",
            "sub_index": selected_subs.get("SO2"),
            "who_guideline": WHO_2021_GUIDELINES["so2"],
            "exceeds_who": pollutants["so2"] > WHO_2021_GUIDELINES["so2"] if pollutants["so2"] is not None else None,
        },
        {
            "pollutant": "O3",
            "concentration": pollutants["o3"],
            "unit": "ug/m3",
            "sub_index": selected_subs.get("O3"),
            "who_guideline": WHO_2021_GUIDELINES["o3"],
            "exceeds_who": pollutants["o3"] > WHO_2021_GUIDELINES["o3"] if pollutants["o3"] is not None else None,
        },
        {
            "pollutant": "CO",
            "concentration": pollutants["co"],
            "unit": "ug/m3",
            "sub_index": selected_subs.get("CO"),
            "who_guideline": WHO_2021_GUIDELINES["co"],
            "exceeds_who": pollutants["co"] > WHO_2021_GUIDELINES["co"] if pollutants["co"] is not None else None,
        },
    ]

    return {
        "location_name": location_name or hub_name,
        "latitude": lat,
        "longitude": lon,
        "station_id": station_id,
        "station_name": station_name,
        "provider": provider,
        "data_mode": data_mode,
        "stale_age_seconds": stale_age_seconds,
        "observed_at": cur_aq.get("time") or bundle.get("fetched_at"),
        "standard": standard,
        "aqi": selected_aqi,
        "aqi_us": aqi_us,
        "aqi_india": aqi_india,
        "category": category,
        "color_hex": color_hex,
        "dominant_pollutant": selected_dom,
        "pollutants": pollutants,
        "weather": {
            "temperature_c": parse_pollutant_value(cur_wx.get("temperature_2m")),
            "humidity_pct": parse_pollutant_value(cur_wx.get("relative_humidity_2m")),
            "wind_speed_kmh": parse_pollutant_value(cur_wx.get("wind_speed_10m")),
            "wind_direction_deg": parse_pollutant_value(cur_wx.get("wind_direction_10m")),
            "precipitation_mm": parse_pollutant_value(cur_wx.get("precipitation")),
            "surface_pressure_hpa": parse_pollutant_value(cur_wx.get("surface_pressure")),
        },
        "sub_indices": sub_breakdown,
        "hourly_history": recent_24h,
        "all_hourly": hourly_records,
        "status_note": (
            "Live atmospheric & weather telemetry"
            if data_mode == "live"
            else f"Cached reading ({stale_age_seconds}s old) — upstream temporarily unavailable"
        ),
    }


def _unavailable_payload(lat: float, lon: float, name: str, standard: str, note: str) -> Dict[str, Any]:
    return {
        "location_name": name,
        "latitude": lat,
        "longitude": lon,
        "station_id": f"unavailable-{lat:.2f}-{lon:.2f}",
        "station_name": "Unavailable",
        "provider": "none",
        "data_mode": "unavailable",
        "stale_age_seconds": None,
        "observed_at": None,
        "standard": standard,
        "aqi": None,
        "aqi_us": None,
        "aqi_india": None,
        "category": "Unavailable",
        "color_hex": "#64748b",
        "dominant_pollutant": None,
        "pollutants": {"pm25": None, "pm10": None, "co": None, "no2": None, "so2": None, "o3": None},
        "weather": {
            "temperature_c": None,
            "humidity_pct": None,
            "wind_speed_kmh": None,
            "wind_direction_deg": None,
            "precipitation_mm": None,
            "surface_pressure_hpa": None,
        },
        "sub_indices": [],
        "hourly_history": [],
        "all_hourly": [],
        "status_note": note,
    }


def get_provider_status() -> List[Dict[str, Any]]:
    """Return transparent integration status for all data adapters."""
    settings = get_settings()
    return [
        {
            "name": "Open-Meteo Air Quality & Weather (CAMS/ECMWF)",
            "status": "active" if settings.openmeteo_enabled else "disabled",
            "auth_required": False,
            "configured": settings.openmeteo_enabled,
            "coverage": "Global 11km/40km grid, 6 criteria pollutants + weather, 45+ days hourly archive",
            "rate_limit": "10,000 calls/day (non-commercial), cached at 5-min TTL",
        },
        {
            "name": "OpenAQ v3 Ground Monitoring Network",
            "status": "active" if bool(settings.openaq_api_key) else "awaiting_api_key",
            "auth_required": True,
            "configured": bool(settings.openaq_api_key),
            "coverage": "Global physical reference-grade & low-cost ground monitors",
            "rate_limit": "60 requests/min with free X-API-Key",
        },
        {
            "name": "India CPCB Official NAQI (data.gov.in)",
            "status": "active" if bool(settings.cpcb_api_key) else "awaiting_api_key",
            "auth_required": True,
            "configured": bool(settings.cpcb_api_key),
            "coverage": "Indian CAAQMS official stations across 240+ cities",
            "rate_limit": "data.gov.in API key quota",
        },
        {
            "name": "WAQI / AQICN Real-Time Feed",
            "status": "active" if bool(settings.waqi_token) else "awaiting_api_key",
            "auth_required": True,
            "configured": bool(settings.waqi_token),
            "coverage": "12,000+ international stations",
            "rate_limit": "1,000 requests/second token limit",
        },
    ]
