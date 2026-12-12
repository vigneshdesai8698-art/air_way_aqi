"""Personal Air Guardian — tailored activity & exposure guidance (non-diagnostic)."""

from typing import Any, Dict, List


def build_personal_guidance(
    location_name: str,
    aqi: int | None,
    category: str,
    sensitivity_group: str = "general",
    hourly_history: List[Dict[str, Any]] | None = None,
) -> Dict[str, Any]:
    """Generate personalized non-medical outdoor/indoor activity recommendations."""
    if aqi is None:
        return {
            "location_name": location_name,
            "aqi": None,
            "category": "Unavailable",
            "sensitivity_group": sensitivity_group,
            "overall_risk_level": "Unknown",
            "activities": [],
            "sensitive_group_precautions": ["Live AQI data is currently unavailable. Check local official advisories before strenuous outdoor exertion."],
            "indoor_suggestions": ["Keep indoor spaces well ventilated only when outdoor air appears clear."],
            "medical_disclaimer": "Informational environmental guidance only — not a medical diagnosis or clinical advice.",
        }

    # Lower thresholds slightly for sensitive groups
    is_sensitive = sensitivity_group != "general"
    caution_cut = 75 if is_sensitive else 100
    avoid_cut = 135 if is_sensitive else 175

    if aqi <= 50:
        risk = "Low"
    elif aqi <= caution_cut:
        risk = "Moderate"
    elif aqi <= avoid_cut:
        risk = "Elevated"
    else:
        risk = "High"

    # Identify relatively lower-pollution hours from recent 24h profile if available
    best_window = "06:00 - 09:00 UTC (early morning)"
    if hourly_history:
        valid_hrs = [h for h in hourly_history if h.get("pm25") is not None]
        if valid_hrs:
            lowest = min(valid_hrs, key=lambda h: h["pm25"])
            ts = str(lowest.get("time", ""))[-5:]
            best_window = f"Around {ts} UTC (lowest recent PM2.5: {lowest['pm25']} ug/m3)"

    def _status(mult: float) -> str:
        eff = aqi * mult
        if eff <= 60:
            return "recommended"
        if eff <= caution_cut:
            return "caution"
        if eff <= avoid_cut:
            return "indoor_preferred"
        return "avoid"

    activities = [
        {
            "activity": "Walking",
            "status": _status(0.95),
            "guidance": (
                "Safe for normal-paced walks along tree-lined streets."
                if aqi <= caution_cut
                else "Keep walks brief (<20 min) and avoid high-traffic arterial roads."
                if aqi <= avoid_cut
                else "Move walking indoors or wear a well-fitted N95/FFP2 respirator if travel is essential."
            ),
            "best_window": best_window,
        },
        {
            "activity": "Jogging & Running",
            "status": _status(1.25),
            "guidance": (
                "Favorable air quality for outdoor cardio."
                if aqi * 1.25 <= 70
                else "Reduce pace and duration; higher breathing rates increase inhaled particle dose."
                if aqi <= avoid_cut
                else "Switch to an indoor treadmill or filtered gym space."
            ),
            "best_window": best_window,
        },
        {
            "activity": "Cycling & Commuting",
            "status": _status(1.20),
            "guidance": (
                "Good conditions for cycling; prefer greenways away from tailpipes."
                if aqi * 1.20 <= 75
                else "Avoid busy intersections during rush hour; consider enclosed transit."
                if aqi <= avoid_cut
                else "Avoid outdoor cycling exertion until AQI drops below 150."
            ),
            "best_window": best_window,
        },
        {
            "activity": "Outdoor Recreation (Families)",
            "status": _status(1.05),
            "guidance": (
                "Great conditions for parks and outdoor play."
                if aqi <= 75
                else "Take frequent breaks indoors if anyone notices throat irritation or coughing."
                if aqi <= 150
                else "Keep children and older adults indoors with filtered air."
            ),
            "best_window": best_window,
        },
    ]

    precautions: List[str] = []
    if sensitivity_group == "asthma":
        precautions.append("Keep prescribed rescue inhalers accessible when AQI exceeds 75 and avoid dusty or smoky corridors.")
    elif sensitivity_group == "cardiovascular":
        precautions.append("Minimize prolonged exposure near heavy traffic corridors when PM2.5 is elevated.")
    elif sensitivity_group == "elderly":
        precautions.append("Choose calm morning hours for light outdoor activity and monitor comfort closely.")
    elif sensitivity_group == "children":
        precautions.append("Shorten vigorous playground sessions when AQI rises above 100.")
    else:
        precautions.append("Even healthy adults benefit from reducing intense roadside exertion when AQI exceeds 100.")

    if aqi > 100:
        precautions.append("Consider a properly fitted N95/KN95 mask during unavoidable outdoor exposure.")

    indoor_suggestions = [
        "Run HEPA air purifiers on medium/high if indoor ventilation is limited." if aqi > 100 else "Cross-ventilate rooms during cleaner early morning hours.",
        "Avoid indoor smoke sources (incense, frying without exhaust fan, candles) when outdoor AQI is elevated.",
        "Wet-mop floors instead of dry sweeping to avoid resuspending settled dust.",
    ]

    return {
        "location_name": location_name,
        "aqi": aqi,
        "category": category,
        "sensitivity_group": sensitivity_group,
        "overall_risk_level": risk,
        "activities": activities,
        "sensitive_group_precautions": precautions,
        "indoor_suggestions": indoor_suggestions,
        "medical_disclaimer": (
            "AirAware AI provides environmental exposure guidance for informational planning only and does NOT provide medical diagnoses. "
            "Consult a qualified healthcare professional if you experience respiratory or cardiac symptoms."
        ),
    }
