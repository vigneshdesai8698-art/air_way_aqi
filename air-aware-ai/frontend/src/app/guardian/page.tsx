"use client";

import React from "react";
import { HeartPulse, Home, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Card, ErrorState, SkeletonCard } from "@/components/ui/Primitives";
import { useAirAware } from "@/context/AirAwareContext";
import { airApi } from "@/lib/api";
import type { SensitivityGroup } from "@/lib/types";
import { useAsyncResource } from "@/lib/useAsyncResource";

const GROUPS: Array<{ id: SensitivityGroup; label: string }> = [
  { id: "general", label: "General Adult" },
  { id: "asthma", label: "Asthma / Respiratory" },
  { id: "cardiovascular", label: "Cardiovascular" },
  { id: "elderly", label: "Older Adults" },
  { id: "children", label: "Children & Teens" },
];

export default function PersonalGuardianPage() {
  const { location, standard, sensitivity, setSensitivity } = useAirAware();
  const { data, loading, error, reload } = useAsyncResource(
    () => airApi.getGuardian(location.lat, location.lon, location.name, standard, sensitivity),
    [location.lat, location.lon, location.name, standard, sensitivity]
  );

  return (
    <AppShell
      title="Personal Air Guardian"
      subtitle="Activity-level environmental exposure recommendations tailored to your sensitivity profile"
    >
      {error && <ErrorState message={error} onRetry={reload} />}

      {/* Profile Group Selector */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <HeartPulse className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
          <span className="text-sm font-semibold">Sensitivity Profile</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {GROUPS.map((g) => (
            <button
              key={g.id}
              onClick={() => setSensitivity(g.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                sensitivity === g.id
                  ? "bg-emerald-800 text-white dark:bg-emerald-600"
                  : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </Card>

      {loading ? (
        <SkeletonCard rows={6} />
      ) : data ? (
        <>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">
                  {data.location_name} — Exposure Risk: {data.overall_risk_level}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Current AQI: <strong className="font-mono">{data.aqi ?? "—"}</strong> ({data.category})
                </p>
              </div>
              <Badge className="bg-emerald-50 text-emerald-900 ring-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-700 capitalize">
                Profile: {data.sensitivity_group}
              </Badge>
            </div>
          </Card>

          {/* Activity Cards */}
          <div className="grid sm:grid-cols-2 gap-4">
            {data.activities.map((act) => (
              <Card key={act.activity} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-base">{act.activity}</h3>
                  <Badge
                    className={
                      act.status === "recommended"
                        ? "bg-emerald-50 text-emerald-800 ring-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-700"
                        : act.status === "caution"
                        ? "bg-amber-50 text-amber-800 ring-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-700"
                        : "bg-red-50 text-red-800 ring-red-300 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-700"
                    }
                  >
                    {act.status.replace("_", " ").toUpperCase()}
                  </Badge>
                </div>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {act.guidance}
                </p>
                <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                  Suggested window: {act.best_window}
                </p>
              </Card>
            ))}
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <Card className="space-y-2.5">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                Sensitive-Group Precautions
              </h3>
              <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
                {data.sensitive_group_precautions.map((p, i) => (
                  <li key={i} className="subtle-panel rounded-lg p-3">{p}</li>
                ))}
              </ul>
            </Card>
            <Card className="space-y-2.5">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Home className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                Indoor Air Quality Actions
              </h3>
              <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
                {data.indoor_suggestions.map((s, i) => (
                  <li key={i} className="subtle-panel rounded-lg p-3">{s}</li>
                ))}
              </ul>
            </Card>
          </div>

          <p className="text-xs text-[var(--text-secondary)] px-1">{data.medical_disclaimer}</p>
        </>
      ) : null}
    </AppShell>
  );
}
