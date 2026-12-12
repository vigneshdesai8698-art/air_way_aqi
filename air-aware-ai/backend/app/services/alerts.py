"""Smart Alerts evaluator — checks custom AQI thresholds, sudden spikes, and forecast warnings."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.models import AlertEvent, AlertRule
from app.services.providers import fetch_air_and_weather


async def _dispatch_external_webhook(event_payload: Dict[str, Any]) -> None:
    """Send optional webhook notification if ALERT_WEBHOOK_URL is configured."""
    settings = get_settings()
    if not settings.alert_webhook_url:
        return
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            await client.post(settings.alert_webhook_url, json=event_payload)
    except Exception:
        pass


async def evaluate_alert_rules(
    db: AsyncSession,
    user_id: Optional[str] = None,
    forecast_peak_aqi: Optional[int] = None,
) -> List[Dict[str, Any]]:
    """Evaluate active alert rules against live AQI, recent spike delta, and optional forecast peaks."""
    stmt = select(AlertRule).where(AlertRule.enabled.is_(True))
    if user_id:
        stmt = stmt.where((AlertRule.user_id == user_id) | (AlertRule.user_id.is_(None)))

    rules = (await db.execute(stmt)).scalars().all()
    created_events: List[Dict[str, Any]] = []

    for rule in rules:
        reading = await fetch_air_and_weather(
            rule.latitude,
            rule.longitude,
            location_name=rule.location_name,
            past_days=2,
            forecast_days=1,
        )
        measured_aqi = reading.get("aqi")
        if measured_aqi is None:
            continue

        triggers: List[tuple[str, str]] = []
        if measured_aqi >= rule.aqi_threshold:
            triggers.append(
                (
                    "threshold_exceeded",
                    f"{rule.location_name} reached AQI {measured_aqi} (exceeds your threshold of {rule.aqi_threshold}).",
                )
            )

        # Spike check across recent hourly history
        history = reading.get("hourly_history") or []
        if rule.notify_spike and len(history) >= 4:
            recent_pms = [h.get("pm25") for h in history[-4:] if h.get("pm25") is not None]
            if len(recent_pms) >= 2 and (recent_pms[-1] - recent_pms[0]) >= 20.0:
                triggers.append(
                    (
                        "pollution_spike",
                        f"Rapid PM2.5 spike detected in {rule.location_name}: +{recent_pms[-1] - recent_pms[0]:.1f} ug/m3 over the last 3 hours.",
                    )
                )

        if rule.notify_forecast and forecast_peak_aqi is not None and forecast_peak_aqi >= rule.aqi_threshold:
            triggers.append(
                (
                    "forecast_warning",
                    f"AirCast AI forecasts AQI peaking near {forecast_peak_aqi} in {rule.location_name} (threshold: {rule.aqi_threshold}).",
                )
            )

        for trig_type, msg in triggers:
            evt = AlertEvent(
                rule_id=rule.id,
                user_id=rule.user_id,
                location_name=rule.location_name,
                trigger_type=trig_type,
                measured_aqi=measured_aqi,
                predicted_aqi=forecast_peak_aqi,
                message=msg,
                triggered_at=datetime.now(timezone.utc),
            )
            db.add(evt)
            payload = {
                "location_name": rule.location_name,
                "trigger_type": trig_type,
                "measured_aqi": measured_aqi,
                "predicted_aqi": forecast_peak_aqi,
                "message": msg,
            }
            created_events.append(payload)
            await _dispatch_external_webhook(payload)

    if created_events:
        await db.commit()
    return created_events
