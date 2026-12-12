export type AQIStandard = "us_epa" | "india_cpcb";
export type SensitivityGroup = "general" | "asthma" | "cardiovascular" | "elderly" | "children";
export type DataMode = "live" | "cached_stale" | "unavailable";

export interface SelectedLocation {
  name: string;
  lat: number;
  lon: number;
}

export interface GeocodeResult {
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
  display_name: string;
}

export interface PollutantReading {
  pm25: number | null;
  pm10: number | null;
  co: number | null;
  no2: number | null;
  so2: number | null;
  o3: number | null;
}

export interface WeatherSnapshot {
  temperature_c: number | null;
  humidity_pct: number | null;
  wind_speed_kmh: number | null;
  wind_direction_deg: number | null;
  precipitation_mm: number | null;
  surface_pressure_hpa: number | null;
}

export interface SubIndexBreakdown {
  pollutant: string;
  concentration: number | null;
  unit: string;
  sub_index: number | null;
  who_guideline: number | null;
  exceeds_who: boolean | null;
}

export interface LiveAirQualityResponse {
  location_name: string;
  latitude: number;
  longitude: number;
  station_id: string;
  station_name: string;
  provider: string;
  data_mode: DataMode;
  stale_age_seconds: number | null;
  observed_at: string | null;
  standard: AQIStandard;
  aqi: number | null;
  aqi_us: number | null;
  aqi_india: number | null;
  category: string;
  color_hex: string;
  dominant_pollutant: string | null;
  pollutants: PollutantReading;
  weather: WeatherSnapshot;
  sub_indices: SubIndexBreakdown[];
  hourly_history: Array<{
    time: string;
    pm25: number | null;
    pm10: number | null;
    no2: number | null;
    o3: number | null;
    us_aqi_upstream: number | null;
    temperature_c: number | null;
    humidity_pct: number | null;
    wind_speed_kmh: number | null;
  }>;
  status_note: string;
}

export interface MapStation {
  station_id: string;
  station_name: string;
  city: string;
  country: string;
  latitude: number;
  longitude: number;
  provider: string;
  data_mode: DataMode;
  observed_at: string | null;
  aqi: number | null;
  category: string;
  color_hex: string;
  pm25: number | null;
  pm10: number | null;
  no2: number | null;
  o3: number | null;
  so2: number | null;
  co: number | null;
}

export interface ForecastPoint {
  timestamp: string;
  horizon_hours: number;
  predicted_aqi: number;
  lower_bound_aqi: number;
  upper_bound_aqi: number;
  predicted_pm25: number;
  category: string;
  temperature_c: number | null;
  humidity_pct: number | null;
  wind_speed_kmh: number | null;
}

export interface ModelEvaluationReport {
  selected_model: string;
  baseline_model: string;
  train_rows: number;
  test_rows: number;
  split_strategy: string;
  mae: number;
  rmse: number;
  r2_score: number | null;
  baseline_mae: number;
  baseline_rmse: number;
  mae_improvement_pct: number;
  candidate_models: Array<{ model: string; mae_pm25: number; rmse_pm25: number; r2: number }>;
  feature_importances: Array<{ feature: string; importance: number }>;
}

export interface AirCastResponse {
  status: "ready" | "insufficient_data" | "unavailable";
  location_name: string;
  latitude: number;
  longitude: number;
  horizon_hours: number;
  standard: AQIStandard;
  data_mode: DataMode;
  observed_history_hours: number;
  message: string;
  evaluation: ModelEvaluationReport | null;
  forecasts: ForecastPoint[];
  key_drivers: string[];
}

export interface IntelligenceResponse {
  location_name: string;
  observed_at: string | null;
  data_mode: DataMode;
  aqi: number | null;
  category: string;
  summary_headline: string;
  measured_facts: Array<{
    metric: string;
    observed_value: string;
    threshold_reference: string;
    status: "elevated" | "moderate" | "normal" | "favorable_dispersion" | "poor_dispersion";
  }>;
  inferred_contributors: Array<{
    source_name: string;
    likelihood: "high" | "moderate" | "low";
    confidence_note: string;
    supporting_signals: string[];
    mitigation_context: string;
  }>;
  evidence_disclaimer: string;
  environmental_insights: string[];
  sustainability_suggestions: string[];
}

export interface CleanAirComparison {
  location_name: string;
  latitude: number;
  longitude: number;
  distance_km: number;
  aqi: number | null;
  category: string;
  color_hex: string;
  pm25: number | null;
  pm10: number | null;
  observed_at: string | null;
  data_mode: DataMode;
  reliable_for_recommendation: boolean;
  reason: string;
}

export interface CleanAirResponse {
  reference_location: string;
  reference_aqi: number | null;
  cleanest_location: CleanAirComparison | null;
  comparisons: CleanAirComparison[];
  recommendation_summary: string;
}

export interface GuardianResponse {
  location_name: string;
  aqi: number | null;
  category: string;
  sensitivity_group: SensitivityGroup;
  overall_risk_level: string;
  activities: Array<{
    activity: string;
    status: "recommended" | "caution" | "avoid" | "indoor_preferred";
    guidance: string;
    best_window: string;
  }>;
  sensitive_group_precautions: string[];
  indoor_suggestions: string[];
  medical_disclaimer: string;
}

export interface CitizenReport {
  id: string;
  category: string;
  description: string;
  approx_latitude: number;
  approx_longitude: number;
  location_label: string;
  image_url: string | null;
  status: string;
  created_at: string | null;
}

export interface AlertRule {
  id: string;
  location_name: string;
  latitude: number;
  longitude: number;
  aqi_threshold: number;
  pollutant_trigger: string;
  notify_spike: boolean;
  notify_forecast: boolean;
  channel_email: boolean;
  channel_in_app: boolean;
  enabled: boolean;
  created_at: string | null;
}

export interface AlertEvent {
  id: string;
  location_name: string;
  trigger_type: string;
  measured_aqi: number | null;
  predicted_aqi: number | null;
  message: string;
  acknowledged: boolean;
  triggered_at: string | null;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  aqi_standard: AQIStandard;
  sensitivity_group: SensitivityGroup;
  saved_locations: SelectedLocation[];
}
