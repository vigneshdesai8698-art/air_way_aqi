"use client";

import React from "react";
import { BarChart3, BrainCircuit, CheckCircle2, Info, Leaf } from "lucide-react";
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

export default function IntelligencePage() {
  const { location, standard } = useAirAware();
  const { data: bundle, loading, error, reload } = useAsyncResource(async () => {
    const [intelRes, analyticsRes] = await Promise.all([
      airApi.getIntelligence(location.lat, location.lon, location.name, standard),
      airApi.getAnalytics(location.lat, location.lon, location.name, standard),
    ]);
    return { intel: intelRes, analytics: analyticsRes };
  }, [location.lat, location.lon, location.name, standard]);

  const intel = bundle?.intel || null;
  const analytics = bundle?.analytics || null;

  return (
    <AppShell
      title="Explainable Pollution Intelligence & Analytics"
      subtitle="Distinguishing measured atmospheric facts from inferred pollution contributors + 14-day historical trends"
    >
      {error && <ErrorState message={error} onRetry={reload} />}

      {loading ? (
        <div className="space-y-4">
          <SkeletonCard rows={4} />
          <SkeletonCard rows={5} />
        </div>
      ) : intel ? (
        <>
          {/* Headline */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <BrainCircuit className="h-6 w-6 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-lg font-bold">{intel.summary_headline}</h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    {intel.evidence_disclaimer}
                  </p>
                </div>
              </div>
              <DataFreshnessBadge mode={intel.data_mode} />
            </div>
          </Card>

          {/* Facts vs Inferred Grid */}
          <div className="grid lg:grid-cols-12 gap-5">
            {/* Measured Facts */}
            <Card className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-base">Measured Telemetry Facts</h3>
                <Badge className="bg-emerald-50 text-emerald-800 ring-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-700">
                  Direct Observations
                </Badge>
              </div>
              <div className="space-y-2.5">
                {intel.measured_facts.map((fact) => (
                  <div key={fact.metric} className="subtle-panel rounded-xl p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">{fact.metric}</span>
                      <span className="font-mono text-sm font-bold">{fact.observed_value}</span>
                    </div>
                    <div className="flex items-center justify-between mt-1 text-[11px] text-[var(--text-secondary)]">
                      <span>{fact.threshold_reference}</span>
                      <span className="uppercase font-semibold">
                        {fact.status.replace("_", " ")}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Inferred Contributors */}
            <Card className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-base">Inferred Pollution Contributors</h3>
                <Badge className="bg-amber-50 text-amber-800 ring-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-700">
                  Evidence-Weighted Hypotheses
                </Badge>
              </div>

              <div className="space-y-3">
                {intel.inferred_contributors.map((c) => (
                  <div key={c.source_name} className="subtle-panel rounded-xl p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-bold text-sm">{c.source_name}</h4>
                      <Badge className="bg-emerald-50 text-emerald-900 ring-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-700 capitalize">
                        {c.likelihood} likelihood
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">{c.confidence_note}</p>
                    <ul className="space-y-1 text-xs">
                      {c.supporting_signals.map((sig, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{sig}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-300 pt-1">
                      Mitigation note: {c.mitigation_context}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* 14-Day Historical Environmental Analytics */}
          {analytics && analytics.daily_trends.length > 0 && (
            <Card>
              <div className="flex items-center gap-2 mb-3">
                <BarChart3 className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                <h3 className="font-bold text-base">14-Day Historical Pollutant &amp; Wind Trend</h3>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={analytics.daily_trends}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="pm25" name="PM2.5 (ug/m3)" stroke="#059669" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="pm10" name="PM10 (ug/m3)" stroke="#0284c7" strokeWidth={2} />
                    <Line type="monotone" dataKey="no2" name="NO2 (ug/m3)" stroke="#d97706" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          {/* Insights & Sustainability */}
          <div className="grid md:grid-cols-2 gap-5">
            <Card className="space-y-2.5">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Info className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                Environmental Insights
              </h3>
              <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
                {intel.environmental_insights.map((ins, i) => (
                  <li key={i} className="subtle-panel rounded-lg p-2.5">{ins}</li>
                ))}
              </ul>
            </Card>
            <Card className="space-y-2.5">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Leaf className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                Sustainability Suggestions
              </h3>
              <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
                {intel.sustainability_suggestions.map((sug, i) => (
                  <li key={i} className="subtle-panel rounded-lg p-2.5">{sug}</li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      ) : null}
    </AppShell>
  );
}
