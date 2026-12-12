"use client";

import React, { useState } from "react";
import { AlertCircle, Cpu, Sparkles, TrendingUp } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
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

export default function AirCastPage() {
  const { location, standard } = useAirAware();
  const [horizon, setHorizon] = useState<24 | 48 | 72>(72);
  const { data, loading, error, reload } = useAsyncResource(
    () => airApi.getAirCast(location.lat, location.lon, location.name, horizon, standard),
    [location.lat, location.lon, location.name, horizon, standard]
  );

  return (
    <AppShell
      title="AirCast AI — ML Pollution Forecasting"
      subtitle="Chronologically split XGBoost & Random Forest models benchmarked against Persistence Baseline"
    >
      {error && <ErrorState message={error} onRetry={reload} />}

      {/* Horizon Selector */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
          <span className="font-semibold text-sm">Forecast Horizon</span>
        </div>

        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
          {([24, 48, 72] as const).map((h) => (
            <button
              key={h}
              onClick={() => setHorizon(h)}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                horizon === h
                  ? "bg-emerald-800 text-white dark:bg-emerald-600"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              {h} Hours
            </button>
          ))}
        </div>
      </Card>

      {loading ? (
        <div className="space-y-4">
          <SkeletonCard rows={6} />
          <div className="grid md:grid-cols-2 gap-4">
            <SkeletonCard rows={4} />
            <SkeletonCard rows={4} />
          </div>
        </div>
      ) : data?.status !== "ready" ? (
        <Card className="border-amber-300 dark:border-amber-700">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-base">Forecast Unavailable</h3>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                {data?.message || "Insufficient historical measurements to train AirCast AI safely."}
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-2">
                Observed hourly history: {data?.observed_history_hours ?? 0} hours. AirCast AI
                refuses to fabricate predictions when data is insufficient.
              </p>
            </div>
          </div>
        </Card>
      ) : (
        <>
          {/* Forecast Chart with Uncertainty Band */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-bold text-lg">
                  {horizon}-Hour AQI Forecast for {data.location_name}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Shaded band indicates empirical 10th–90th percentile holdout residual uncertainty
                </p>
              </div>
              <DataFreshnessBadge mode={data.data_mode} />
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.forecasts}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis
                    dataKey="horizon_hours"
                    tickFormatter={(v) => `+${v}h`}
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(val, name) => [
                      `${val} AQI`,
                      name === "predicted_aqi"
                        ? "Forecast AQI"
                        : name === "upper_bound_aqi"
                        ? "Upper Uncertainty"
                        : "Lower Uncertainty",
                    ]}
                    labelFormatter={(l) => `Horizon: +${l} hours`}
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
                    dataKey="lower_bound_aqi"
                    stroke="transparent"
                    fill="#ffffff"
                    fillOpacity={0.0}
                  />
                  <Area
                    type="monotone"
                    dataKey="predicted_aqi"
                    stroke="#059669"
                    strokeWidth={2.5}
                    fill="#10b981"
                    fillOpacity={0.24}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Key Drivers */}
            <div className="mt-4 pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Top Forecast Drivers:
              </span>
              {data.key_drivers.map((drv) => (
                <Badge
                  key={drv}
                  className="bg-emerald-50 text-emerald-900 ring-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-700"
                >
                  {drv}
                </Badge>
              ))}
            </div>
          </Card>

          {/* Actual Model Evaluation Report */}
          {data.evaluation && (
            <div className="grid lg:grid-cols-12 gap-5">
              <Card className="lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                    <h3 className="font-bold text-base">Model Evaluation &amp; Leakage Prevention</h3>
                  </div>
                  <Badge className="bg-emerald-50 text-emerald-900 ring-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-700">
                    {data.evaluation.selected_model}
                  </Badge>
                </div>

                <p className="text-xs text-[var(--text-secondary)]">
                  Split: <strong>{data.evaluation.split_strategy}</strong> · Train:{" "}
                  <strong className="font-mono">{data.evaluation.train_rows}h</strong> · Test:{" "}
                  <strong className="font-mono">{data.evaluation.test_rows}h</strong>
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="subtle-panel rounded-xl p-3">
                    <p className="text-[11px] text-[var(--text-secondary)]">Model MAE</p>
                    <p className="text-xl font-bold font-mono">{data.evaluation.mae}</p>
                    <p className="text-[10px] text-[var(--text-secondary)]">ug/m3 PM2.5</p>
                  </div>
                  <div className="subtle-panel rounded-xl p-3">
                    <p className="text-[11px] text-[var(--text-secondary)]">Model RMSE</p>
                    <p className="text-xl font-bold font-mono">{data.evaluation.rmse}</p>
                    <p className="text-[10px] text-[var(--text-secondary)]">ug/m3 PM2.5</p>
                  </div>
                  <div className="subtle-panel rounded-xl p-3">
                    <p className="text-[11px] text-[var(--text-secondary)]">Baseline MAE</p>
                    <p className="text-xl font-bold font-mono">{data.evaluation.baseline_mae}</p>
                    <p className="text-[10px] text-[var(--text-secondary)]">Persistence (t-1h)</p>
                  </div>
                  <div className="subtle-panel rounded-xl p-3">
                    <p className="text-[11px] text-[var(--text-secondary)]">R² Score</p>
                    <p className="text-xl font-bold font-mono">{data.evaluation.r2_score ?? "—"}</p>
                    <p className="text-[10px] text-[var(--text-secondary)]">Holdout test</p>
                  </div>
                </div>

                <div className="overflow-x-auto pt-1">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        <th className="py-2 pr-3">Candidate Model</th>
                        <th className="py-2 pr-3">MAE (ug/m3)</th>
                        <th className="py-2 pr-3">RMSE (ug/m3)</th>
                        <th className="py-2">R²</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {data.evaluation.candidate_models.map((m) => (
                        <tr key={m.model}>
                          <td className="py-2 pr-3 font-semibold">{m.model}</td>
                          <td className="py-2 pr-3 font-mono">{m.mae_pm25}</td>
                          <td className="py-2 pr-3 font-mono">{m.rmse_pm25}</td>
                          <td className="py-2 font-mono">{m.r2}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Feature Importances */}
              <Card className="lg:col-span-5">
                <div className="flex items-center gap-2 mb-3">
                  <TrendingUp className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                  <h3 className="font-bold text-base">Feature Importance</h3>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={data.evaluation.feature_importances}
                      margin={{ left: 20, right: 10 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis type="number" tick={{ fontSize: 10 }} />
                      <YAxis
                        type="category"
                        dataKey="feature"
                        width={115}
                        tick={{ fontSize: 10 }}
                      />
                      <Tooltip />
                      <Bar dataKey="importance" fill="#059669" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}
