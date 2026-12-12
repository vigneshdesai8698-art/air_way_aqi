"""FastAPI REST API routes for AirAware AI."""

import asyncio
from datetime import datetime, timezone
import json
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import (
    SlidingWindowRateLimiter,
    create_access_token,
    decode_access_token,
    hash_password,
    round_coordinates_for_privacy,
    validate_and_save_upload,
    verify_password,
)
from app.db.models import (
    AirQualityReading,
    AlertEvent,
    AlertRule,
    CitizenReport,
    MLModelRun,
    MonitoringStation,
    User,
)
from app.db.session import get_db
from app.ml.aircast import train_and_forecast_aircast
from app.schemas.air import (
    AQIStandard,
    AlertRuleCreate,
    SensitivityGroup,
    UserLoginRequest,
    UserProfileUpdate,
    UserRegisterRequest,
)
from app.services.alerts import evaluate_alert_rules
from app.services.aqi import INDIA_CPCB_BREAKPOINTS, US_EPA_BREAKPOINTS, WHO_2021_GUIDELINES
from app.services.cleanair import compare_clean_locations
from app.services.guardian import build_personal_guidance
from app.services.intelligence import analyze_pollution_intelligence
from app.services.providers import (
    MONITORED_HUBS,
    fetch_air_and_weather,
    geocode_location,
    get_provider_status,
)

router = APIRouter(prefix="/api")
rate_limiter = SlidingWindowRateLimiter(max_requests=180, window_seconds=60)
bearer_scheme = HTTPBearer(auto_error=False)


def enforce_rate_limit(request: Request) -> None:
    rate_limiter.check(request)


async def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> Optional[User]:
    if not credentials:
        return None
    payload = decode_access_token(credentials.credentials)
    if not payload or not payload.get("sub"):
        return None
    res = await db.execute(select(User).where(User.id == payload["sub"]))
    return res.scalar_one_or_none()


async def require_user(user: Optional[User] = Depends(get_optional_user)) -> User:
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
    return user


async def _persist_reading_snapshot(db: AsyncSession, reading: Dict[str, Any]) -> None:
    """Persist live reading & station metadata asynchronously (non-fatal on conflict)."""
    if reading.get("data_mode") != "live" or reading.get("aqi") is None:
        return
    try:
        station_id = reading["station_id"]
        existing = await db.execute(select(MonitoringStation).where(MonitoringStation.id == station_id))
        st = existing.scalar_one_or_none()
        if st is None:
            st = MonitoringStation(
                id=station_id,
                provider=reading.get("provider", "open-meteo"),
                name=reading.get("station_name", "Station"),
                city=reading.get("location_name", "Unknown"),
                country="",
                latitude=reading["latitude"],
                longitude=reading["longitude"],
                last_seen_at=datetime.now(timezone.utc),
            )
            db.add(st)
        else:
            st.last_seen_at = datetime.now(timezone.utc)

        pol = reading.get("pollutants") or {}
        wx = reading.get("weather") or {}
        rec = AirQualityReading(
            station_id=station_id,
            provider=reading.get("provider", "open-meteo"),
            observed_at=datetime.now(timezone.utc),
            aqi_us=reading.get("aqi_us"),
            aqi_india=reading.get("aqi_india"),
            category=reading.get("category", "Unknown"),
            pm25=pol.get("pm25"),
            pm10=pol.get("pm10"),
            co=pol.get("co"),
            no2=pol.get("no2"),
            so2=pol.get("so2"),
            o3=pol.get("o3"),
            temperature=wx.get("temperature_c"),
            humidity=wx.get("humidity_pct"),
            wind_speed=wx.get("wind_speed_kmh"),
            precipitation=wx.get("precipitation_mm"),
            data_mode=reading.get("data_mode", "live"),
        )
        db.add(rec)
        await db.commit()
    except Exception:
        await db.rollback()


@router.get("/health")
async def health_check() -> Dict[str, Any]:
    return {
        "status": "ok",
        "service": "AirAware AI API",
        "providers": get_provider_status(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/geocode", dependencies=[Depends(enforce_rate_limit)])
async def search_locations(q: str = Query(..., min_length=2, max_length=80)) -> Dict[str, Any]:
    results = await geocode_location(q, count=6)
    return {"query": q, "results": results}


@router.get("/air-quality/live", dependencies=[Depends(enforce_rate_limit)])
async def get_live_air_quality(
    lat: float = Query(28.6139, ge=-90, le=90),
    lon: float = Query(77.2090, ge=-180, le=180),
    name: Optional[str] = Query(None, max_length=120),
    standard: AQIStandard = Query("us_epa"),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    data = await fetch_air_and_weather(lat, lon, location_name=name, standard=standard, past_days=3, forecast_days=1)
    await _persist_reading_snapshot(db, data)
    # Strip full 45-day array from live endpoint to keep payload fast
    payload = {k: v for k, v in data.items() if k != "all_hourly"}
    return payload


@router.get("/map/stations", dependencies=[Depends(enforce_rate_limit)])
async def get_map_stations(
    standard: AQIStandard = Query("us_epa"),
) -> Dict[str, Any]:
    tasks = [
        fetch_air_and_weather(h["lat"], h["lon"], location_name=h["name"], standard=standard, past_days=1, forecast_days=1)
        for h in MONITORED_HUBS
    ]
    readings = await asyncio.gather(*tasks)
    stations = []
    for hub, r in zip(MONITORED_HUBS, readings):
        pol = r.get("pollutants") or {}
        stations.append(
            {
                "station_id": r.get("station_id", hub["id"]),
                "station_name": hub["name"],
                "city": hub["city"],
                "country": hub["country"],
                "latitude": hub["lat"],
                "longitude": hub["lon"],
                "provider": r.get("provider", "Open-Meteo"),
                "data_mode": r.get("data_mode", "unavailable"),
                "observed_at": r.get("observed_at"),
                "aqi": r.get("aqi"),
                "category": r.get("category", "Unavailable"),
                "color_hex": r.get("color_hex", "#64748b"),
                "pm25": pol.get("pm25"),
                "pm10": pol.get("pm10"),
                "no2": pol.get("no2"),
                "o3": pol.get("o3"),
                "so2": pol.get("so2"),
                "co": pol.get("co"),
            }
        )
    return {"standard": standard, "count": len(stations), "stations": stations}


@router.get("/aircast/predict", dependencies=[Depends(enforce_rate_limit)])
async def predict_aircast(
    lat: float = Query(28.6139, ge=-90, le=90),
    lon: float = Query(77.2090, ge=-180, le=180),
    name: Optional[str] = Query(None, max_length=120),
    horizon: int = Query(72, ge=24, le=72),
    standard: AQIStandard = Query("us_epa"),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    data = await fetch_air_and_weather(lat, lon, location_name=name, standard=standard, past_days=45, forecast_days=3)
    if data.get("data_mode") == "unavailable":
        return {
            "status": "unavailable",
            "location_name": data["location_name"],
            "latitude": lat,
            "longitude": lon,
            "horizon_hours": horizon,
            "standard": standard,
            "data_mode": "unavailable",
            "observed_history_hours": 0,
            "message": "AirCast AI cannot train or forecast because upstream historical telemetry is unreachable.",
            "evaluation": None,
            "forecasts": [],
            "key_drivers": [],
        }

    result = await asyncio.to_thread(
        train_and_forecast_aircast,
        data.get("all_hourly") or [],
        data["location_name"],
        lat,
        lon,
        horizon,
        standard,
        data.get("data_mode", "live"),
    )

    if result["status"] == "ready" and result.get("evaluation"):
        ev = result["evaluation"]
        try:
            run = MLModelRun(
                location_key=f"{lat:.2f},{lon:.2f}",
                latitude=lat,
                longitude=lon,
                selected_model=ev["selected_model"],
                baseline_model=ev["baseline_model"],
                train_rows=ev["train_rows"],
                test_rows=ev["test_rows"],
                mae=ev["mae"],
                rmse=ev["rmse"],
                r2_score=ev["r2_score"],
                baseline_mae=ev["baseline_mae"],
                baseline_rmse=ev["baseline_rmse"],
                feature_importances_json=json.dumps(ev["feature_importances"]),
            )
            db.add(run)
            await db.commit()
        except Exception:
            await db.rollback()

    return result


@router.get("/intelligence", dependencies=[Depends(enforce_rate_limit)])
async def get_pollution_intelligence(
    lat: float = Query(28.6139, ge=-90, le=90),
    lon: float = Query(77.2090, ge=-180, le=180),
    name: Optional[str] = Query(None, max_length=120),
    standard: AQIStandard = Query("us_epa"),
) -> Dict[str, Any]:
    reading = await fetch_air_and_weather(lat, lon, location_name=name, standard=standard, past_days=2, forecast_days=1)
    return analyze_pollution_intelligence(reading)


@router.get("/cleanair", dependencies=[Depends(enforce_rate_limit)])
async def get_cleanair_finder(
    lat: float = Query(28.6139, ge=-90, le=90),
    lon: float = Query(77.2090, ge=-180, le=180),
    name: str = Query("Current Location", max_length=120),
    standard: AQIStandard = Query("us_epa"),
) -> Dict[str, Any]:
    return await compare_clean_locations(lat, lon, name, standard=standard)


@router.get("/guardian", dependencies=[Depends(enforce_rate_limit)])
async def get_personal_guardian(
    lat: float = Query(28.6139, ge=-90, le=90),
    lon: float = Query(77.2090, ge=-180, le=180),
    name: Optional[str] = Query(None, max_length=120),
    standard: AQIStandard = Query("us_epa"),
    sensitivity: SensitivityGroup = Query("general"),
) -> Dict[str, Any]:
    reading = await fetch_air_and_weather(lat, lon, location_name=name, standard=standard, past_days=2, forecast_days=1)
    return build_personal_guidance(
        location_name=reading["location_name"],
        aqi=reading.get("aqi"),
        category=reading.get("category", "Unavailable"),
        sensitivity_group=sensitivity,
        hourly_history=reading.get("hourly_history"),
    )


@router.get("/analytics", dependencies=[Depends(enforce_rate_limit)])
async def get_environmental_analytics(
    lat: float = Query(28.6139, ge=-90, le=90),
    lon: float = Query(77.2090, ge=-180, le=180),
    name: Optional[str] = Query(None, max_length=120),
    standard: AQIStandard = Query("us_epa"),
) -> Dict[str, Any]:
    reading = await fetch_air_and_weather(lat, lon, location_name=name, standard=standard, past_days=14, forecast_days=1)
    all_past = [r for r in (reading.get("all_hourly") or []) if not r.get("is_future")]

    # Aggregate daily averages across past 14 days
    daily_buckets: Dict[str, List[Dict[str, Any]]] = {}
    for row in all_past:
        day = str(row["time"])[:10]
        daily_buckets.setdefault(day, []).append(row)

    daily_trends = []
    for day in sorted(daily_buckets.keys()):
        rows = daily_buckets[day]
        def _avg(field: str) -> Optional[float]:
            vals = [r[field] for r in rows if r.get(field) is not None]
            return round(sum(vals) / len(vals), 2) if vals else None

        daily_trends.append(
            {
                "date": day,
                "pm25": _avg("pm25"),
                "pm10": _avg("pm10"),
                "no2": _avg("no2"),
                "o3": _avg("o3"),
                "aqi_approx": _avg("us_aqi_upstream"),
                "wind_speed_kmh": _avg("wind_speed_kmh"),
            }
        )

    intel = analyze_pollution_intelligence(reading)
    return {
        "location_name": reading["location_name"],
        "data_mode": reading["data_mode"],
        "daily_trends": daily_trends,
        "current_pollutants": reading["pollutants"],
        "environmental_insights": intel["environmental_insights"],
        "sustainability_suggestions": intel["sustainability_suggestions"],
    }


@router.get("/methodology")
async def get_methodology() -> Dict[str, Any]:
    return {
        "providers": get_provider_status(),
        "standards": {
            "us_epa": {
                "name": "US EPA AQI (2024 Updated PM2.5 Rule)",
                "breakpoints": US_EPA_BREAKPOINTS,
            },
            "india_cpcb": {
                "name": "India CPCB National Air Quality Index (NAQI)",
                "breakpoints": INDIA_CPCB_BREAKPOINTS,
            },
            "who_2021": WHO_2021_GUIDELINES,
        },
        "ml_pipeline": {
            "models": ["XGBoost Regressor", "Random Forest Regressor"],
            "baseline": "Persistence Baseline (t-1h)",
            "split": "Chronological 80/20 split without shuffling",
            "metrics": ["MAE", "RMSE", "R2"],
            "uncertainty": "Empirical 10th-90th percentile test residual bands scaled by forecast horizon",
        },
    }


# --- Citizen Pollution Reporting ---
@router.get("/reports")
async def list_reports(
    category: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    stmt = select(CitizenReport).order_by(desc(CitizenReport.created_at)).limit(50)
    if category:
        stmt = stmt.where(CitizenReport.category == category)
    if status_filter:
        stmt = stmt.where(CitizenReport.status == status_filter)
    rows = (await db.execute(stmt)).scalars().all()
    return {
        "reports": [
            {
                "id": r.id,
                "category": r.category,
                "description": r.description,
                "approx_latitude": r.approx_latitude,
                "approx_longitude": r.approx_longitude,
                "location_label": r.location_label,
                "image_url": r.image_url,
                "status": r.status,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    }


@router.post("/reports", status_code=status.HTTP_201_CREATED, dependencies=[Depends(enforce_rate_limit)])
async def create_citizen_report(
    category: str = Form(...),
    description: str = Form(..., min_length=8, max_length=800),
    latitude: float = Form(..., ge=-90, le=90),
    longitude: float = Form(..., ge=-180, le=180),
    location_label: str = Form(..., min_length=2, max_length=140),
    image: Optional[UploadFile] = File(None),
    user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    allowed_cats = {"smoke", "construction_dust", "waste_burning", "visible_pollution", "other"}
    if category not in allowed_cats:
        raise HTTPException(status_code=400, detail=f"Category must be one of {sorted(allowed_cats)}.")

    image_url = None
    if image is not None and image.filename:
        image_url = await validate_and_save_upload(image)

    approx_lat, approx_lon = round_coordinates_for_privacy(latitude, longitude, precision=2)
    report = CitizenReport(
        user_id=user.id if user else None,
        category=category,
        description=description.strip(),
        approx_latitude=approx_lat,
        approx_longitude=approx_lon,
        location_label=location_label.strip(),
        image_url=image_url,
        status="unverified",  # Always unverified until reviewed
    )
    db.add(report)
    await db.commit()
    await db.refresh(report)
    return {
        "id": report.id,
        "category": report.category,
        "description": report.description,
        "approx_latitude": report.approx_latitude,
        "approx_longitude": report.approx_longitude,
        "location_label": report.location_label,
        "image_url": report.image_url,
        "status": report.status,
        "created_at": report.created_at.isoformat() if report.created_at else None,
    }


# --- Smart Alerts ---
@router.get("/alerts/rules")
async def list_alert_rules(
    user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    stmt = select(AlertRule).order_by(desc(AlertRule.created_at))
    if user:
        stmt = stmt.where((AlertRule.user_id == user.id) | (AlertRule.user_id.is_(None)))
    else:
        stmt = stmt.where(AlertRule.user_id.is_(None))
    rules = (await db.execute(stmt)).scalars().all()
    return {
        "rules": [
            {
                "id": r.id,
                "location_name": r.location_name,
                "latitude": r.latitude,
                "longitude": r.longitude,
                "aqi_threshold": r.aqi_threshold,
                "pollutant_trigger": r.pollutant_trigger,
                "notify_spike": r.notify_spike,
                "notify_forecast": r.notify_forecast,
                "channel_email": r.channel_email,
                "channel_in_app": r.channel_in_app,
                "enabled": r.enabled,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rules
        ]
    }


@router.post("/alerts/rules", status_code=status.HTTP_201_CREATED)
async def create_alert_rule(
    body: AlertRuleCreate,
    user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    rule = AlertRule(
        user_id=user.id if user else None,
        location_name=body.location_name.strip(),
        latitude=body.latitude,
        longitude=body.longitude,
        aqi_threshold=body.aqi_threshold,
        pollutant_trigger=body.pollutant_trigger,
        notify_spike=body.notify_spike,
        notify_forecast=body.notify_forecast,
        channel_email=body.channel_email,
        channel_in_app=body.channel_in_app,
        enabled=True,
    )
    db.add(rule)
    await db.commit()
    await db.refresh(rule)
    return {
        "id": rule.id,
        "location_name": rule.location_name,
        "latitude": rule.latitude,
        "longitude": rule.longitude,
        "aqi_threshold": rule.aqi_threshold,
        "pollutant_trigger": rule.pollutant_trigger,
        "notify_spike": rule.notify_spike,
        "notify_forecast": rule.notify_forecast,
        "channel_email": rule.channel_email,
        "channel_in_app": rule.channel_in_app,
        "enabled": rule.enabled,
        "created_at": rule.created_at.isoformat() if rule.created_at else None,
    }


@router.delete("/alerts/rules/{rule_id}")
async def delete_alert_rule(
    rule_id: str,
    user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, str]:
    res = await db.execute(select(AlertRule).where(AlertRule.id == rule_id))
    rule = res.scalar_one_or_none()
    if rule is None:
        raise HTTPException(status_code=404, detail="Alert rule not found.")
    if rule.user_id is not None and (user is None or rule.user_id != user.id):
        raise HTTPException(status_code=403, detail="Not authorized to delete this alert rule.")
    await db.delete(rule)
    await db.commit()
    return {"status": "deleted"}


@router.get("/alerts/events")
async def list_alert_events(
    user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    stmt = select(AlertEvent).order_by(desc(AlertEvent.triggered_at)).limit(40)
    if user:
        stmt = stmt.where((AlertEvent.user_id == user.id) | (AlertEvent.user_id.is_(None)))
    else:
        stmt = stmt.where(AlertEvent.user_id.is_(None))
    events = (await db.execute(stmt)).scalars().all()
    return {
        "events": [
            {
                "id": e.id,
                "location_name": e.location_name,
                "trigger_type": e.trigger_type,
                "measured_aqi": e.measured_aqi,
                "predicted_aqi": e.predicted_aqi,
                "message": e.message,
                "acknowledged": e.acknowledged,
                "triggered_at": e.triggered_at.isoformat() if e.triggered_at else None,
            }
            for e in events
        ]
    }


@router.post("/alerts/evaluate")
async def trigger_alert_evaluation(
    forecast_peak_aqi: Optional[int] = Query(None, ge=0, le=500),
    user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    events = await evaluate_alert_rules(db, user_id=user.id if user else None, forecast_peak_aqi=forecast_peak_aqi)
    return {"triggered_count": len(events), "events": events}


@router.patch("/alerts/events/{event_id}/acknowledge")
async def acknowledge_alert_event(event_id: str, db: AsyncSession = Depends(get_db)) -> Dict[str, Any]:
    res = await db.execute(select(AlertEvent).where(AlertEvent.id == event_id))
    evt = res.scalar_one_or_none()
    if evt is None:
        raise HTTPException(status_code=404, detail="Alert event not found.")
    evt.acknowledged = True
    await db.commit()
    return {"id": evt.id, "acknowledged": True}


# --- Authentication & Profile ---
@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
async def register_user(body: UserRegisterRequest, db: AsyncSession = Depends(get_db)) -> Dict[str, Any]:
    existing = await db.execute(select(User).where(User.email == body.email.lower()))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    user = User(
        email=body.email.lower(),
        full_name=body.full_name.strip(),
        password_hash=hash_password(body.password),
        aqi_standard=body.aqi_standard,
        sensitivity_group=body.sensitivity_group,
        saved_locations_json=json.dumps([{"name": "New Delhi", "lat": 28.6139, "lon": 77.2090}]),
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    token = create_access_token(user.id, {"email": user.email})
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _serialize_user(user),
    }


@router.post("/auth/login")
async def login_user(body: UserLoginRequest, db: AsyncSession = Depends(get_db)) -> Dict[str, Any]:
    res = await db.execute(select(User).where(User.email == body.email.lower()))
    user = res.scalar_one_or_none()
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    token = create_access_token(user.id, {"email": user.email})
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _serialize_user(user),
    }


@router.get("/auth/me")
async def get_profile(user: User = Depends(require_user)) -> Dict[str, Any]:
    return {"user": _serialize_user(user)}


@router.patch("/auth/me")
async def update_profile(
    body: UserProfileUpdate,
    user: User = Depends(require_user),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    if body.full_name is not None:
        user.full_name = body.full_name.strip()
    if body.aqi_standard is not None:
        user.aqi_standard = body.aqi_standard
    if body.sensitivity_group is not None:
        user.sensitivity_group = body.sensitivity_group
    if body.saved_locations is not None:
        user.saved_locations_json = json.dumps(body.saved_locations[:10])
    await db.commit()
    await db.refresh(user)
    return {"user": _serialize_user(user)}


def _serialize_user(user: User) -> Dict[str, Any]:
    try:
        saved = json.loads(user.saved_locations_json or "[]")
    except Exception:
        saved = []
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "aqi_standard": user.aqi_standard,
        "sensitivity_group": user.sensitivity_group,
        "saved_locations": saved,
    }
