"""Pydantic schemas for AirAware AI API requests and responses."""

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field


AQIStandard = Literal["us_epa", "india_cpcb"]
SensitivityGroup = Literal["general", "asthma", "cardiovascular", "elderly", "children"]
DataMode = Literal["live", "cached_stale", "unavailable"]


class PollutantReading(BaseModel):
    pm25: Optional[float] = Field(None, description="PM2.5 concentration in ug/m3")
    pm10: Optional[float] = Field(None, description="PM10 concentration in ug/m3")
    co: Optional[float] = Field(None, description="CO concentration in ug/m3")
    no2: Optional[float] = Field(None, description="NO2 concentration in ug/m3")
    so2: Optional[float] = Field(None, description="SO2 concentration in ug/m3")
    o3: Optional[float] = Field(None, description="O3 concentration in ug/m3")


class WeatherSnapshot(BaseModel):
    temperature_c: Optional[float] = None
    humidity_pct: Optional[float] = None
    wind_speed_kmh: Optional[float] = None
    wind_direction_deg: Optional[float] = None
    precipitation_mm: Optional[float] = None
    surface_pressure_hpa: Optional[float] = None


class SubIndexBreakdown(BaseModel):
    pollutant: str
    concentration: Optional[float]
    unit: str
    sub_index: Optional[int]
    who_guideline: Optional[float]
    exceeds_who: Optional[bool]


class LiveAirQualityResponse(BaseModel):
    location_name: str
    latitude: float
    longitude: float
    station_id: str
    station_name: str
    provider: str
    data_mode: DataMode
    stale_age_seconds: Optional[int] = None
    observed_at: Optional[str] = None
    standard: AQIStandard = "us_epa"
    aqi: Optional[int] = None
    aqi_us: Optional[int] = None
    aqi_india: Optional[int] = None
    category: str
    color_hex: str
    dominant_pollutant: Optional[str] = None
    pollutants: PollutantReading
    weather: WeatherSnapshot
    sub_indices: List[SubIndexBreakdown] = []
    hourly_history: List[Dict[str, Any]] = []
    status_note: str = ""


class MapStationItem(BaseModel):
    station_id: str
    station_name: str
    city: str
    country: str
    latitude: float
    longitude: float
    provider: str
    data_mode: DataMode
    observed_at: Optional[str] = None
    aqi: Optional[int] = None
    category: str
    color_hex: str
    pm25: Optional[float] = None
    pm10: Optional[float] = None
    no2: Optional[float] = None
    o3: Optional[float] = None
    so2: Optional[float] = None
    co: Optional[float] = None


class ForecastPoint(BaseModel):
    timestamp: str
    horizon_hours: int
    predicted_aqi: float
    lower_bound_aqi: float
    upper_bound_aqi: float
    predicted_pm25: float
    category: str
    temperature_c: Optional[float] = None
    humidity_pct: Optional[float] = None
    wind_speed_kmh: Optional[float] = None


class ModelEvaluationReport(BaseModel):
    selected_model: str
    baseline_model: str
    train_rows: int
    test_rows: int
    split_strategy: str
    mae: float
    rmse: float
    r2_score: Optional[float]
    baseline_mae: float
    baseline_rmse: float
    mae_improvement_pct: float
    candidate_models: List[Dict[str, Any]]
    feature_importances: List[Dict[str, Any]]


class AirCastResponse(BaseModel):
    status: Literal["ready", "insufficient_data", "unavailable"]
    location_name: str
    latitude: float
    longitude: float
    horizon_hours: int
    standard: AQIStandard
    data_mode: DataMode
    observed_history_hours: int
    message: str
    evaluation: Optional[ModelEvaluationReport] = None
    forecasts: List[ForecastPoint] = []
    key_drivers: List[str] = []


class MeasuredFact(BaseModel):
    metric: str
    observed_value: str
    threshold_reference: str
    status: Literal["elevated", "moderate", "normal", "favorable_dispersion", "poor_dispersion"]


class InferredContributor(BaseModel):
    source_name: str
    likelihood: Literal["high", "moderate", "low"]
    confidence_note: str
    supporting_signals: List[str]
    mitigation_context: str


class IntelligenceResponse(BaseModel):
    location_name: str
    observed_at: Optional[str]
    data_mode: DataMode
    aqi: Optional[int]
    category: str
    summary_headline: str
    measured_facts: List[MeasuredFact]
    inferred_contributors: List[InferredContributor]
    evidence_disclaimer: str
    environmental_insights: List[str]
    sustainability_suggestions: List[str]


class CleanAirCandidate(BaseModel):
    location_name: str
    latitude: float
    longitude: float
    distance_km: float
    aqi: Optional[int]
    category: str
    color_hex: str
    pm25: Optional[float]
    pm10: Optional[float]
    observed_at: Optional[str]
    data_mode: DataMode
    reliable_for_recommendation: bool
    reason: str


class CleanAirFinderResponse(BaseModel):
    reference_location: str
    reference_aqi: Optional[int]
    cleanest_location: Optional[CleanAirCandidate] = None
    comparisons: List[CleanAirCandidate]
    recommendation_summary: str


class ActivityGuidance(BaseModel):
    activity: str
    status: Literal["recommended", "caution", "avoid", "indoor_preferred"]
    guidance: str
    best_window: str


class GuardianResponse(BaseModel):
    location_name: str
    aqi: Optional[int]
    category: str
    sensitivity_group: SensitivityGroup
    overall_risk_level: str
    activities: List[ActivityGuidance]
    sensitive_group_precautions: List[str]
    indoor_suggestions: List[str]
    medical_disclaimer: str


class AlertRuleCreate(BaseModel):
    location_name: str = Field(..., min_length=2, max_length=120)
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    aqi_threshold: int = Field(150, ge=25, le=500)
    pollutant_trigger: Literal["aqi", "pm25", "pm10", "no2", "o3"] = "aqi"
    notify_spike: bool = True
    notify_forecast: bool = True
    channel_email: bool = False
    channel_in_app: bool = True


class CitizenReportResponse(BaseModel):
    id: str
    category: str
    description: str
    approx_latitude: float
    approx_longitude: float
    location_label: str
    image_url: Optional[str]
    status: str
    created_at: str


class UserRegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=8, max_length=128)
    aqi_standard: AQIStandard = "us_epa"
    sensitivity_group: SensitivityGroup = "general"


class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    aqi_standard: Optional[AQIStandard] = None
    sensitivity_group: Optional[SensitivityGroup] = None
    saved_locations: Optional[List[Dict[str, Any]]] = None
