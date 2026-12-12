"use client";

import React, { useEffect, useState } from "react";
import { BookOpen, Cpu, Database, Shield } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Card, SkeletonCard } from "@/components/ui/Primitives";
import { airApi } from "@/lib/api";

export default function MethodologyPage() {
  const [data, setData] = useState<{
    providers: Array<{
      name: string;
      status: string;
      auth_required: boolean;
      configured: boolean;
      coverage: string;
      rate_limit: string;
    }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    airApi
      .getMethodology()
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell
      title="Data Sources & Scientific Methodology"
      subtitle="Transparent API adapter status, US EPA 2024 & India CPCB formulas, and AirCast ML validation"
    >
      {loading ? (
        <SkeletonCard rows={6} />
      ) : (
        <>
          {/* Live Data Providers */}
          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
              <h2 className="font-bold text-base">Integrated Atmospheric Data Providers</h2>
            </div>

            <div className="grid md:grid-cols-2 gap-3.5">
              {(data?.providers || []).map((p) => (
                <div key={p.name} className="subtle-panel rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-sm">{p.name}</h3>
                    <Badge
                      className={
                        p.status === "active"
                          ? "bg-emerald-50 text-emerald-800 ring-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-700"
                          : "bg-amber-50 text-amber-800 ring-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-700"
                      }
                    >
                      {p.status === "active" ? "Active Live" : "Awaiting Optional Key"}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{p.coverage}</p>
                  <p className="text-[11px] font-mono text-[var(--text-secondary)]">
                    Rate limit: {p.rate_limit}
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <div className="grid md:grid-cols-2 gap-5">
            <Card className="space-y-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                <h3 className="font-bold text-base">AQI Calculation Standards</h3>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                AirAware AI computes pollutant sub-indices directly from measured concentrations in
                ug/m³ rather than trusting opaque upstream scores:
              </p>
              <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
                <li className="subtle-panel rounded-lg p-3">
                  <strong>US EPA AQI (2024 Updated Rule):</strong> Uses the updated 9.0 ug/m³ Good
                  threshold for PM2.5 alongside EPA linear breakpoints for PM10, NO₂ (ppb), SO₂
                  (ppb), O₃ (ppm), and CO (ppm).
                </li>
                <li className="subtle-panel rounded-lg p-3">
                  <strong>India CPCB NAQI:</strong> Uses Central Pollution Control Board linear
                  sub-index bands for PM2.5, PM10, NO₂, SO₂, O₃, and CO (mg/m³).
                </li>
              </ul>
            </Card>

            <Card className="space-y-3">
              <div className="flex items-center gap-2">
                <Cpu className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                <h3 className="font-bold text-base">AirCast AI ML Architecture</h3>
              </div>
              <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
                <li className="subtle-panel rounded-lg p-3">
                  <strong>Leakage Prevention:</strong> Strict 80/20 chronological split without
                  shuffling; rolling windows are shifted by 1 hour so target observations never leak
                  into predictors.
                </li>
                <li className="subtle-panel rounded-lg p-3">
                  <strong>Benchmarking:</strong> Evaluates XGBoost Regressor and Random Forest
                  Regressor against a Persistence Baseline (t-1h) using MAE, RMSE, and R².
                </li>
                <li className="subtle-panel rounded-lg p-3">
                  <strong>Uncertainty &amp; Honesty:</strong> Empirical 10th–90th percentile test
                  residuals scale uncertainty bands across 24–72h horizons; insufficient history
                  displays an explicit unavailable state.
                </li>
              </ul>
            </Card>
          </div>

          <Card className="space-y-2">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
              <h3 className="font-bold text-base">Data Integrity &amp; Privacy Guarantees</h3>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Live telemetry, stale cached readings, and unavailable states are visibly badged on
              every card. Citizen pollution reports coarsen coordinates to 2 decimal places (~1.1 km)
              and default to unverified until reviewed. Personal Air Guardian provides environmental
              planning guidance only and never medical diagnoses.
            </p>
          </Card>
        </>
      )}
    </AppShell>
  );
}
