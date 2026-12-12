"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BrainCircuit,
  Compass,
  Droplets,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Wind,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/AppShell";
import {
  Badge,
  Button,
  Card,
  DataFreshnessBadge,
  ErrorState,
  SkeletonCard,
} from "@/components/ui/Primitives";
import { useAirAware } from "@/context/AirAwareContext";
import { airApi } from "@/lib/api";
import { useAsyncResource } from "@/lib/useAsyncResource";
import { formatUtcTime, getAqiBadgeStyle } from "@/lib/utils";

export default function DashboardPage() {
  const { location, standard, sensitivity } = useAirAware();
  const { data: bundle, loading, error, reload } = useAsyncResource(async () => {
    const [liveRes, intelRes, guardRes, castRes] = await Promise.all([
      airApi.getLive(location.lat, location.lon, location.name, standard),
      airApi.getIntelligence(location.lat, location.lon, location.name, standard),
      airApi.getGuardian(location.lat, location.lon, location.name, standard, sensitivity),
      airApi.getAirCast(location.lat, location.lon, location.name, 24, standard),
    ]);
    return { live: liveRes, intel: intelRes, guardian: guardRes, aircast: castRes };
  }, [location.lat, location.lon, location.name, standard, sensitivity]);

  const live = bundle?.live || null;
  const intel = bundle?.intel || null;
  const guardian = bundle?.guardian || null;
  const aircast = bundle?.aircast || null;
  const badge = getAqiBadgeStyle(live?.aqi);

  return (
    <AppShell
      title="Environmental Command Dashboard"
      subtitle="Unified real-time monitoring, explainable drivers, AirCast ML forecast, and personal guidance"
    >
      {error && <ErrorState message={error} onRetry={reload} />}

      {loading ? (
        <div className="grid md:grid-cols-3 gap-5">
          <SkeletonCard rows={5} />
          <SkeletonCard rows={5} />
          <SkeletonCard rows={5} />
        </div>
      ) : (
        <>
          {/* Pillar 1: WHAT IS HAPPENING */}
          <div className="grid lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    1. What Is Happening
                  </span>
                  {live && (
                    <DataFreshnessBadge
                      mode={live.data_mode}
                      staleAgeSeconds={live.stale_age_seconds}
                    />
                  )}
                </div>

                <div className="mt-4 flex items-end justify-between gap-4">
                  <div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {standard === "india_cpcb" ? "India CPCB NAQI" : "US EPA AQI (2024)"}
                    </p>
                    <p className="text-6xl font-extrabold font-mono tracking-tight mt-1">
                      {live?.aqi ?? "N/A"}
                    </p>
                  </div>
                  <Badge className={`${badge.bg} ${badge.text} ${badge.ring} px-3 py-1 text-sm`}>
                    <span className={`h-2 w-2 rounded-full ${badge.dot}`} />
                    {live?.category || "Unavailable"}
                  </Badge>
                </div>

                <div className="mt-5 grid grid-cols-3 gap-2.5 text-xs">
                  <div className="subtle-panel rounded-xl p-2.5">
                    <span className="text-[var(--text-secondary)] flex items-center gap-1">
                      <Thermometer className="h-3.5 w-3.5" /> Temp
                    </span>
                    <p className="font-mono font-bold mt-1">
                      {live?.weather.temperature_c ?? "—"} °C
                    </p>
                  </div>
                  <div className="subtle-panel rounded-xl p-2.5">
                    <span className="text-[var(--text-secondary)] flex items-center gap-1">
                      <Droplets className="h-3.5 w-3.5" /> Humidity
                    </span>
                    <p className="font-mono font-bold mt-1">
                      {live?.weather.humidity_pct ?? "—"}%
                    </p>
                  </div>
                  <div className="subtle-panel rounded-xl p-2.5">
                    <span className="text-[var(--text-secondary)] flex items-center gap-1">
                      <Wind className="h-3.5 w-3.5" /> Wind
                    </span>
                    <p className="font-mono font-bold mt-1">
                      {live?.weather.wind_speed_kmh ?? "—"} km/h
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>
                  Station: <strong className="text-[var(--text-primary)]">{live?.station_name}</strong>
                </span>
                <span>Updated {formatUtcTime(live?.observed_at)}</span>
              </div>
            </Card>

            {/* 6 Criteria Pollutants */}
            <Card className="lg:col-span-7">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-bold text-base">6 Criteria Pollutants</h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Measured concentrations vs WHO 2021 air quality benchmarks
                  </p>
                </div>
                <Link href="/live" className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 hover:underline">
                  Full Telemetry <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {(live?.sub_indices || []).map((item) => (
                  <div key={item.pollutant} className="subtle-panel rounded-xl p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">{item.pollutant}</span>
                      {item.exceeds_who !== null && (
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                            item.exceeds_who
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                              : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          }`}
                        >
                          {item.exceeds_who ? "> WHO" : "Within WHO"}
                        </span>
                      )}
                    </div>
                    <p className="text-xl font-bold font-mono">
                      {item.concentration ?? "—"}
                      <span className="text-[11px] font-normal text-[var(--text-secondary)] ml-1">
                        {item.unit}
                      </span>
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Sub-Index: <strong className="font-mono">{item.sub_index ?? "—"}</strong>
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Pillar 2 & 3: WHY + WHAT NEXT */}
          <div className="grid lg:grid-cols-12 gap-5">
            {/* Why Is It Happening */}
            <Card className="lg:col-span-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                  <BrainCircuit className="h-4 w-4" />
                  2. Why Is It Happening?
                </span>
                <Link href="/intelligence" className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">
                  Deep Dive
                </Link>
              </div>
              <p className="text-sm font-medium">{intel?.summary_headline}</p>

              <div className="space-y-2.5">
                {(intel?.inferred_contributors || []).slice(0, 3).map((src) => (
                  <div key={src.source_name} className="subtle-panel rounded-xl p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{src.source_name}</span>
                      <Badge className="bg-emerald-50 text-emerald-800 ring-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-700 capitalize">
                        {src.likelihood} likelihood
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">
                      {src.supporting_signals[0]}
                    </p>
                  </div>
                ))}
              </div>
            </Card>

            {/* AirCast AI 24h Forecast Preview */}
            <Card className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4" />
                    3. What Might Happen Next (AirCast AI — 24h)
                  </span>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {aircast?.evaluation
                      ? `${aircast.evaluation.selected_model} · MAE ${aircast.evaluation.mae} ug/m3 (vs Baseline ${aircast.evaluation.baseline_mae})`
                      : aircast?.message}
                  </p>
                </div>
                <Link href="/aircast">
                  <Button variant="secondary" className="text-xs px-3 py-1.5">
                    48h / 72h &amp; Metrics
                  </Button>
                </Link>
              </div>

              {aircast?.status === "ready" && aircast.forecasts.length > 0 ? (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={aircast.forecasts}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis
                        dataKey="horizon_hours"
                        tickFormatter={(v) => `+${v}h`}
                        tick={{ fontSize: 11 }}
                      />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(val) => [`${val} AQI`, "Predicted AQI"]}
                        labelFormatter={(l) => `Forecast +${l} hours`}
                      />
                      <Area
                        type="monotone"
                        dataKey="upper_bound_aqi"
                        stroke="transparent"
                        fill="#10b981"
                        fillOpacity={0.14}
                      />
                      <Area
                        type="monotone"
                        dataKey="predicted_aqi"
                        stroke="#059669"
                        strokeWidth={2.5}
                        fill="#10b981"
                        fillOpacity={0.25}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="subtle-panel rounded-xl p-6 text-sm text-[var(--text-secondary)]">
                  {aircast?.message || "AirCast forecast unavailable."}
                </div>
              )}
            </Card>
          </div>

          {/* Pillar 4: WHAT SHOULD I DO */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4" />
                  4. What Should I Do? (Personal Air Guardian · Group: {sensitivity})
                </span>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Overall exposure risk: <strong>{guardian?.overall_risk_level}</strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link href="/cleanair">
                  <Button variant="secondary" className="text-xs px-3 py-1.5">
                    <Compass className="h-3.5 w-3.5" /> CleanAir Finder
                  </Button>
                </Link>
                <Link href="/guardian">
                  <Button className="text-xs px-3 py-1.5">
                    <Activity className="h-3.5 w-3.5" /> Full Guidance
                  </Button>
                </Link>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(guardian?.activities || []).map((act) => (
                <div key={act.activity} className="subtle-panel rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm">{act.activity}</span>
                    <span className="text-[11px] font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                      {act.status.replace("_", " ")}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {act.guidance}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </AppShell>
  );
}
