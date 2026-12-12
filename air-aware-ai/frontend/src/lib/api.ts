import type {
  AQIStandard,
  AirCastResponse,
  AlertEvent,
  AlertRule,
  CitizenReport,
  CleanAirResponse,
  GeocodeResult,
  GuardianResponse,
  IntelligenceResponse,
  LiveAirQualityResponse,
  MapStation,
  SensitivityGroup,
  UserProfile,
} from "./types";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000";

async function apiFetch<T>(path: string, init?: RequestInit, token?: string | null): Promise<T> {
  const headers = new Headers(init?.headers || {});
  if (!(init?.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errJson = await res.json();
      detail = errJson.detail || detail;
    } catch {
      // ignore json parse failure
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const airApi = {
  geocode: (q: string) =>
    apiFetch<{ query: string; results: GeocodeResult[] }>(
      `/api/geocode?q=${encodeURIComponent(q)}`
    ),

  getLive: (lat: number, lon: number, name: string, standard: AQIStandard) =>
    apiFetch<LiveAirQualityResponse>(
      `/api/air-quality/live?lat=${lat}&lon=${lon}&name=${encodeURIComponent(name)}&standard=${standard}`
    ),

  getMapStations: (standard: AQIStandard) =>
    apiFetch<{ standard: string; count: number; stations: MapStation[] }>(
      `/api/map/stations?standard=${standard}`
    ),

  getAirCast: (lat: number, lon: number, name: string, horizon: number, standard: AQIStandard) =>
    apiFetch<AirCastResponse>(
      `/api/aircast/predict?lat=${lat}&lon=${lon}&name=${encodeURIComponent(name)}&horizon=${horizon}&standard=${standard}`
    ),

  getIntelligence: (lat: number, lon: number, name: string, standard: AQIStandard) =>
    apiFetch<IntelligenceResponse>(
      `/api/intelligence?lat=${lat}&lon=${lon}&name=${encodeURIComponent(name)}&standard=${standard}`
    ),

  getCleanAir: (lat: number, lon: number, name: string, standard: AQIStandard) =>
    apiFetch<CleanAirResponse>(
      `/api/cleanair?lat=${lat}&lon=${lon}&name=${encodeURIComponent(name)}&standard=${standard}`
    ),

  getGuardian: (
    lat: number,
    lon: number,
    name: string,
    standard: AQIStandard,
    sensitivity: SensitivityGroup
  ) =>
    apiFetch<GuardianResponse>(
      `/api/guardian?lat=${lat}&lon=${lon}&name=${encodeURIComponent(name)}&standard=${standard}&sensitivity=${sensitivity}`
    ),

  getAnalytics: (lat: number, lon: number, name: string, standard: AQIStandard) =>
    apiFetch<{
      location_name: string;
      data_mode: string;
      daily_trends: Array<{
        date: string;
        pm25: number | null;
        pm10: number | null;
        no2: number | null;
        o3: number | null;
        aqi_approx: number | null;
        wind_speed_kmh: number | null;
      }>;
      current_pollutants: Record<string, number | null>;
      environmental_insights: string[];
      sustainability_suggestions: string[];
    }>(
      `/api/analytics?lat=${lat}&lon=${lon}&name=${encodeURIComponent(name)}&standard=${standard}`
    ),

  getMethodology: () =>
    apiFetch<{
      providers: Array<{
        name: string;
        status: string;
        auth_required: boolean;
        configured: boolean;
        coverage: string;
        rate_limit: string;
      }>;
      standards: Record<string, unknown>;
      ml_pipeline: Record<string, unknown>;
    }>(`/api/methodology`),

  getReports: (category?: string) =>
    apiFetch<{ reports: CitizenReport[] }>(
      category ? `/api/reports?category=${encodeURIComponent(category)}` : `/api/reports`
    ),

  createReport: (formData: FormData, token?: string | null) =>
    apiFetch<CitizenReport>(`/api/reports`, { method: "POST", body: formData }, token),

  getAlertRules: (token?: string | null) =>
    apiFetch<{ rules: AlertRule[] }>(`/api/alerts/rules`, undefined, token),

  createAlertRule: (
    payload: {
      location_name: string;
      latitude: number;
      longitude: number;
      aqi_threshold: number;
      pollutant_trigger: string;
      notify_spike: boolean;
      notify_forecast: boolean;
      channel_email: boolean;
      channel_in_app: boolean;
    },
    token?: string | null
  ) => apiFetch<AlertRule>(`/api/alerts/rules`, { method: "POST", body: JSON.stringify(payload) }, token),

  deleteAlertRule: (ruleId: string, token?: string | null) =>
    apiFetch<{ status: string }>(`/api/alerts/rules/${ruleId}`, { method: "DELETE" }, token),

  getAlertEvents: (token?: string | null) =>
    apiFetch<{ events: AlertEvent[] }>(`/api/alerts/events`, undefined, token),

  evaluateAlerts: (forecastPeak?: number, token?: string | null) =>
    apiFetch<{ triggered_count: number; events: AlertEvent[] }>(
      forecastPeak !== undefined ? `/api/alerts/evaluate?forecast_peak_aqi=${forecastPeak}` : `/api/alerts/evaluate`,
      { method: "POST" },
      token
    ),

  acknowledgeAlert: (eventId: string, token?: string | null) =>
    apiFetch<{ id: string; acknowledged: boolean }>(
      `/api/alerts/events/${eventId}/acknowledge`,
      { method: "PATCH" },
      token
    ),

  register: (payload: {
    email: string;
    full_name: string;
    password: string;
    aqi_standard: AQIStandard;
    sensitivity_group: SensitivityGroup;
  }) => apiFetch<{ access_token: string; user: UserProfile }>(`/api/auth/register`, {
    method: "POST",
    body: JSON.stringify(payload),
  }),

  login: (payload: { email: string; password: string }) =>
    apiFetch<{ access_token: string; user: UserProfile }>(`/api/auth/login`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getProfile: (token: string) =>
    apiFetch<{ user: UserProfile }>(`/api/auth/me`, undefined, token),

  updateProfile: (
    payload: Partial<{
      full_name: string;
      aqi_standard: AQIStandard;
      sensitivity_group: SensitivityGroup;
      saved_locations: Array<{ name: string; lat: number; lon: number }>;
    }>,
    token: string
  ) =>
    apiFetch<{ user: UserProfile }>(
      `/api/auth/me`,
      { method: "PATCH", body: JSON.stringify(payload) },
      token
    ),
};
