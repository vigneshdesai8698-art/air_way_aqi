"""Documented AQI calculation standards (US EPA 2024 & India CPCB NAQI) and pollutant parsers."""

import math
from typing import Dict, List, Optional, Tuple


# US EPA 2024 Final PM2.5 breakpoints + EPA standard breakpoints for PM10, NO2, SO2, O3, CO
US_EPA_BREAKPOINTS: Dict[str, List[Tuple[float, float, int, int]]] = {
    # PM2.5 (ug/m3, 24h avg) — updated EPA 2024 standard (Good up to 9.0 ug/m3)
    "pm25": [
        (0.0, 9.0, 0, 50),
        (9.1, 35.4, 51, 100),
        (35.5, 55.4, 101, 150),
        (55.5, 125.4, 151, 200),
        (125.5, 225.4, 201, 300),
        (225.5, 325.4, 301, 500),
    ],
    # PM10 (ug/m3)
    "pm10": [
        (0.0, 54.0, 0, 50),
        (55.0, 154.0, 51, 100),
        (155.0, 254.0, 101, 150),
        (255.0, 354.0, 151, 200),
        (355.0, 424.0, 201, 300),
        (425.0, 604.0, 301, 500),
    ],
    # NO2 (ppb, 1h)
    "no2_ppb": [
        (0.0, 53.0, 0, 50),
        (54.0, 100.0, 51, 100),
        (101.0, 360.0, 101, 150),
        (361.0, 649.0, 151, 200),
        (650.0, 1249.0, 201, 300),
        (1250.0, 2049.0, 301, 500),
    ],
    # SO2 (ppb, 1h)
    "so2_ppb": [
        (0.0, 35.0, 0, 50),
        (36.0, 75.0, 51, 100),
        (76.0, 185.0, 101, 150),
        (186.0, 304.0, 151, 200),
        (305.0, 604.0, 201, 300),
        (605.0, 1004.0, 301, 500),
    ],
    # O3 (ppm, 8h)
    "o3_ppm": [
        (0.000, 0.054, 0, 50),
        (0.055, 0.070, 51, 100),
        (0.071, 0.085, 101, 150),
        (0.086, 0.105, 151, 200),
        (0.106, 0.200, 201, 300),
        (0.201, 0.604, 301, 500),
    ],
    # CO (ppm, 8h)
    "co_ppm": [
        (0.0, 4.4, 0, 50),
        (4.5, 9.4, 51, 100),
        (9.5, 12.4, 101, 150),
        (12.5, 15.4, 151, 200),
        (15.5, 30.4, 201, 300),
        (30.5, 50.4, 301, 500),
    ],
}

# India CPCB National Air Quality Index (NAQI) breakpoints (ug/m3 except CO in mg/m3)
INDIA_CPCB_BREAKPOINTS: Dict[str, List[Tuple[float, float, int, int]]] = {
    "pm25": [
        (0.0, 30.0, 0, 50),
        (31.0, 60.0, 51, 100),
        (61.0, 90.0, 101, 200),
        (91.0, 120.0, 201, 300),
        (121.0, 250.0, 301, 400),
        (251.0, 500.0, 401, 500),
    ],
    "pm10": [
        (0.0, 50.0, 0, 50),
        (51.0, 100.0, 51, 100),
        (101.0, 250.0, 101, 200),
        (251.0, 350.0, 201, 300),
        (351.0, 430.0, 301, 400),
        (431.0, 600.0, 401, 500),
    ],
    "no2": [
        (0.0, 40.0, 0, 50),
        (41.0, 80.0, 51, 100),
        (81.0, 180.0, 101, 200),
        (181.0, 280.0, 201, 300),
        (281.0, 400.0, 301, 400),
        (401.0, 800.0, 401, 500),
    ],
    "so2": [
        (0.0, 40.0, 0, 50),
        (41.0, 80.0, 51, 100),
        (81.0, 380.0, 101, 200),
        (381.0, 800.0, 201, 300),
        (801.0, 1600.0, 301, 400),
        (1601.0, 2620.0, 401, 500),
    ],
    "o3": [
        (0.0, 50.0, 0, 50),
        (51.0, 100.0, 51, 100),
        (101.0, 168.0, 101, 200),
        (169.0, 208.0, 201, 300),
        (209.0, 748.0, 301, 400),
        (749.0, 1000.0, 401, 500),
    ],
    "co_mg": [
        (0.0, 1.0, 0, 50),
        (1.1, 2.0, 51, 100),
        (2.1, 10.0, 101, 200),
        (10.1, 17.0, 201, 300),
        (17.1, 34.0, 301, 400),
        (34.1, 50.0, 401, 500),
    ],
}

# WHO 2021 Air Quality Guidelines (ug/m3)
WHO_2021_GUIDELINES: Dict[str, float] = {
    "pm25": 15.0,    # 24-hour mean
    "pm10": 45.0,    # 24-hour mean
    "no2": 25.0,     # 24-hour mean
    "so2": 40.0,     # 24-hour mean
    "o3": 100.0,     # 8-hour peak season
    "co": 4000.0,    # 24-hour mean (4 mg/m3 = 4000 ug/m3)
}


def parse_pollutant_value(value: object) -> Optional[float]:
    """Safely parse a numeric pollutant reading, returning None for invalid or negative inputs."""
    if value is None or isinstance(value, bool):
        return None
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(parsed) or parsed < 0:
        return None
    return round(parsed, 2)


def _linear_sub_index(conc: float, breakpoints: List[Tuple[float, float, int, int]]) -> int:
    for c_low, c_high, i_low, i_high in breakpoints:
        if conc <= c_high:
            if c_high == c_low:
                return i_high
            ratio = (max(conc, c_low) - c_low) / (c_high - c_low)
            return round(i_low + ratio * (i_high - i_low))
    return 500


# Gas unit conversions at 25 C and 1 atm (standard EPA/WHO conversion factors):
# NO2: 1 ppb = 1.88 ug/m3 | SO2: 1 ppb = 2.62 ug/m3 | O3: 1 ppm = 1960 ug/m3 | CO: 1 ppm = 1145 ug/m3
def ugm3_to_no2_ppb(ugm3: float) -> float:
    return ugm3 / 1.88


def ugm3_to_so2_ppb(ugm3: float) -> float:
    return ugm3 / 2.62


def ugm3_to_o3_ppm(ugm3: float) -> float:
    return ugm3 / 1960.0


def ugm3_to_co_ppm(ugm3: float) -> float:
    return ugm3 / 1145.0


def ugm3_to_co_mgm3(ugm3: float) -> float:
    return ugm3 / 1000.0


def compute_us_epa_aqi(pollutants_ugm3: Dict[str, Optional[float]]) -> Tuple[Optional[int], Optional[str], Dict[str, Optional[int]]]:
    """Compute US EPA AQI (0-500), dominant pollutant, and sub-indices from ug/m3 concentrations."""
    sub_indices: Dict[str, Optional[int]] = {}
    pm25 = parse_pollutant_value(pollutants_ugm3.get("pm25"))
    pm10 = parse_pollutant_value(pollutants_ugm3.get("pm10"))
    no2 = parse_pollutant_value(pollutants_ugm3.get("no2"))
    so2 = parse_pollutant_value(pollutants_ugm3.get("so2"))
    o3 = parse_pollutant_value(pollutants_ugm3.get("o3"))
    co = parse_pollutant_value(pollutants_ugm3.get("co"))

    if pm25 is not None:
        sub_indices["PM2.5"] = _linear_sub_index(round(pm25, 1), US_EPA_BREAKPOINTS["pm25"])
    if pm10 is not None:
        sub_indices["PM10"] = _linear_sub_index(round(pm10), US_EPA_BREAKPOINTS["pm10"])
    if no2 is not None:
        sub_indices["NO2"] = _linear_sub_index(round(ugm3_to_no2_ppb(no2)), US_EPA_BREAKPOINTS["no2_ppb"])
    if so2 is not None:
        sub_indices["SO2"] = _linear_sub_index(round(ugm3_to_so2_ppb(so2)), US_EPA_BREAKPOINTS["so2_ppb"])
    if o3 is not None:
        sub_indices["O3"] = _linear_sub_index(round(ugm3_to_o3_ppm(o3), 3), US_EPA_BREAKPOINTS["o3_ppm"])
    if co is not None:
        sub_indices["CO"] = _linear_sub_index(round(ugm3_to_co_ppm(co), 1), US_EPA_BREAKPOINTS["co_ppm"])

    valid = {k: v for k, v in sub_indices.items() if v is not None}
    if not valid:
        return None, None, sub_indices
    dominant = max(valid, key=lambda k: valid[k])
    return valid[dominant], dominant, sub_indices


def compute_india_cpcb_aqi(pollutants_ugm3: Dict[str, Optional[float]]) -> Tuple[Optional[int], Optional[str], Dict[str, Optional[int]]]:
    """Compute India CPCB NAQI (0-500) from ug/m3 concentrations."""
    sub_indices: Dict[str, Optional[int]] = {}
    pm25 = parse_pollutant_value(pollutants_ugm3.get("pm25"))
    pm10 = parse_pollutant_value(pollutants_ugm3.get("pm10"))
    no2 = parse_pollutant_value(pollutants_ugm3.get("no2"))
    so2 = parse_pollutant_value(pollutants_ugm3.get("so2"))
    o3 = parse_pollutant_value(pollutants_ugm3.get("o3"))
    co = parse_pollutant_value(pollutants_ugm3.get("co"))

    if pm25 is not None:
        sub_indices["PM2.5"] = _linear_sub_index(round(pm25), INDIA_CPCB_BREAKPOINTS["pm25"])
    if pm10 is not None:
        sub_indices["PM10"] = _linear_sub_index(round(pm10), INDIA_CPCB_BREAKPOINTS["pm10"])
    if no2 is not None:
        sub_indices["NO2"] = _linear_sub_index(round(no2), INDIA_CPCB_BREAKPOINTS["no2"])
    if so2 is not None:
        sub_indices["SO2"] = _linear_sub_index(round(so2), INDIA_CPCB_BREAKPOINTS["so2"])
    if o3 is not None:
        sub_indices["O3"] = _linear_sub_index(round(o3), INDIA_CPCB_BREAKPOINTS["o3"])
    if co is not None:
        sub_indices["CO"] = _linear_sub_index(round(ugm3_to_co_mgm3(co), 1), INDIA_CPCB_BREAKPOINTS["co_mg"])

    valid = {k: v for k, v in sub_indices.items() if v is not None}
    if not valid:
        return None, None, sub_indices
    dominant = max(valid, key=lambda k: valid[k])
    return valid[dominant], dominant, sub_indices


def categorize_aqi(aqi: Optional[int], standard: str = "us_epa") -> Tuple[str, str]:
    """Return (category_label, hex_color) for a given AQI value and regional standard."""
    if aqi is None:
        return "Unavailable", "#64748b"

    if standard == "india_cpcb":
        if aqi <= 50:
            return "Good", "#10b981"
        if aqi <= 100:
            return "Satisfactory", "#22c55e"
        if aqi <= 200:
            return "Moderately Polluted", "#eab308"
        if aqi <= 300:
            return "Poor", "#f97316"
        if aqi <= 400:
            return "Very Poor", "#ef4444"
        return "Severe", "#991b1b"

    # Default: US EPA
    if aqi <= 50:
        return "Good", "#10b981"
    if aqi <= 100:
        return "Moderate", "#eab308"
    if aqi <= 150:
        return "Unhealthy for Sensitive Groups", "#f97316"
    if aqi <= 200:
        return "Unhealthy", "#ef4444"
    if aqi <= 300:
        return "Very Unhealthy", "#a855f7"
    return "Hazardous", "#991b1b"
