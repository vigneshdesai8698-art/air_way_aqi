"use client";

import React from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/AppShell";
import {
  Badge,
  Card,
  DataFreshnessBadge,
  ErrorState,
  SkeletonCard,
} from "@/components/ui/Primitives";
import { useAirAware } from "@/context/AirAwareContext";
import { airApi } from "@/lib/api";
import { useAsyncResource } from "@/lib/useAsyncResource";
import { formatUtcTime, getAqiBadgeStyle } from "@/lib/utils";

export default function LiveMonitorPage() {
  const { location, standard } = useAirAware();
  const { data, loading, error, reload } = useAsyncResource(
    () => airApi.getLive(location.lat, location.lon, location.name, standard),
    [location.lat, location.lon, location.name, standard]
  );

  const badge = getAqiBadgeStyle(data?.aqi);

  return (
    <AppShell
      title="Live AQI Monitoring"
      subtitle="Real-time pollutant sub-indices, dual regional standards (US EPA 2024 & India CPCB), and 24h telemetry"
    >
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading ? (
        <div className="space-y-4">
          <SkeletonCard rows={4} />
          <SkeletonCard rows={5} />
        </div>
      ) : data ? (
        <>
          {/* Summary Strip */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-xl font-bold">{data.location_name}</h2>
                  <DataFreshnessBadge
                    mode={data.data_mode}
                    staleAgeSeconds={data.stale_age_seconds}
                  />
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Station: {data.station_name} ({data.station_id}) · Provider: {data.provider} ·
                  Observed: {formatUtcTime(data.observed_at)}
                </p>
              </div>

              <div className="flex items-center gap-5">
                <div className="text-right">
                  <p className="text-[11px] uppercase text-[var(--text-secondary)]">US EPA AQI</p>
                  <p className="text-2xl font-bold font-mono">{data.aqi_us ?? "—"}</p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] uppercase text-[var(--text-secondary)]">India CPCB</p>
                  <p className="text-2xl font-bold font-mono">{data.aqi_india ?? "—"}</p>
                </div>
                <Badge className={`${badge.bg} ${badge.text} ${badge.ring} px-3.5 py-1.5 text-sm`}>
                  {data.category}
                </Badge>
              </div>
            </div>
          </Card>

          {/* 24-Hour Pollutant Chart */}
          <Card>
            <h3 className="font-bold text-base mb-1">24-Hour Observed Pollutant Trajectory</h3>
            <p className="text-xs text-[var(--text-secondary)] mb-4">
              Hourly measured concentrations in ug/m3 from {data.provider}
            </p>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.hourly_history}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis
                    dataKey="time"
                    tickFormatter={(v) => String(v).slice(11, 16)}
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="pm25" name="PM2.5" stroke="#059669" strokeWidth={2.5} dot={false} />
                  <Line type="monotone" dataKey="pm10" name="PM10" stroke="#0284c7" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="no2" name="NO2" stroke="#d97706" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="o3" name="O3" stroke="#7c3aed" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Sub-Index Breakdown Table */}
          <Card>
            <h3 className="font-bold text-base mb-3">Pollutant Sub-Index &amp; WHO Guideline Comparison</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                    <th className="py-2.5 pr-4">Pollutant</th>
                    <th className="py-2.5 pr-4">Measured Concentration</th>
                    <th className="py-2.5 pr-4">Computed Sub-Index</th>
                    <th className="py-2.5 pr-4">WHO 2021 Guideline</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.sub_indices.map((row) => (
                    <tr key={row.pollutant}>
                      <td className="py-3 pr-4 font-semibold">{row.pollutant}</td>
                      <td className="py-3 pr-4 font-mono">
                        {row.concentration ?? "—"} {row.unit}
                      </td>
                      <td className="py-3 pr-4 font-mono font-bold">{row.sub_index ?? "—"}</td>
                      <td className="py-3 pr-4 font-mono text-[var(--text-secondary)]">
                        {row.who_guideline} {row.unit}
                      </td>
                      <td className="py-3">
                        {row.exceeds_who === null ? (
                          <span className="text-xs text-[var(--text-secondary)]">Unavailable</span>
                        ) : row.exceeds_who ? (
                          <Badge className="bg-amber-50 text-amber-800 ring-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-700">
                            Exceeds WHO 2021
                          </Badge>
                        ) : (
                          <Badge className="bg-emerald-50 text-emerald-800 ring-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-700">
                            Within Guideline
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : null}
    </AppShell>
  );
}
