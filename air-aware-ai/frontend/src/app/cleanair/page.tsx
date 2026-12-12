"use client";

import React from "react";
import { CheckCircle2, Compass, MapPin } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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

export default function CleanAirFinderPage() {
  const { location, setLocation, standard } = useAirAware();
  const { data, loading, error, reload } = useAsyncResource(
    () => airApi.getCleanAir(location.lat, location.lon, location.name, standard),
    [location.lat, location.lon, location.name, standard]
  );

  return (
    <AppShell
      title="CleanAir Finder"
      subtitle="Compare nearby and regional monitoring zones using strictly verified, recent telemetry"
    >
      {error && <ErrorState message={error} onRetry={reload} />}

      {loading ? (
        <div className="space-y-4">
          <SkeletonCard rows={4} />
          <SkeletonCard rows={5} />
        </div>
      ) : data ? (
        <>
          {/* Cleanest Recommendation Spotlight */}
          <Card className="border-emerald-300/80 dark:border-emerald-700/70">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                  <Compass className="h-4 w-4" />
                  Cleanest Verified Alternative
                </span>
                <h2 className="text-xl font-bold">{data.recommendation_summary}</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Reference: <strong>{data.reference_location}</strong> (AQI{" "}
                  <span className="font-mono font-bold">{data.reference_aqi ?? "—"}</span>)
                </p>
              </div>

              {data.cleanest_location && (
                <Button
                  onClick={() =>
                    setLocation({
                      name: data.cleanest_location!.location_name,
                      lat: data.cleanest_location!.latitude,
                      lon: data.cleanest_location!.longitude,
                    })
                  }
                >
                  <MapPin className="h-4 w-4" />
                  Switch to {data.cleanest_location.location_name}
                </Button>
              )}
            </div>
          </Card>

          {/* Interactive Comparison Bar Chart */}
          <Card>
            <h3 className="font-bold text-base mb-1">AQI Comparison Across Locations</h3>
            <p className="text-xs text-[var(--text-secondary)] mb-4">
              Lower AQI indicates cleaner ambient air quality
            </p>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.comparisons}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="location_name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="aqi" name="AQI" radius={[8, 8, 0, 0]}>
                    {data.comparisons.map((c) => (
                      <Cell key={c.location_name} fill={c.color_hex || "#10b981"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Detailed Location Cards */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.comparisons.map((loc) => {
              const style = getAqiBadgeStyle(loc.aqi);
              return (
                <Card key={loc.location_name} className="flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-base">{loc.location_name}</h4>
                        <p className="text-xs text-[var(--text-secondary)] font-mono">
                          {loc.distance_km} km away
                        </p>
                      </div>
                      <DataFreshnessBadge mode={loc.data_mode} />
                    </div>

                    <div className="my-3 flex items-center justify-between">
                      <span className="text-3xl font-extrabold font-mono">{loc.aqi ?? "—"}</span>
                      <Badge className={`${style.bg} ${style.text} ${style.ring}`}>
                        {loc.category}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="subtle-panel rounded-lg p-2">
                        PM2.5: <strong className="font-mono">{loc.pm25 ?? "—"}</strong>
                      </div>
                      <div className="subtle-panel rounded-lg p-2">
                        PM10: <strong className="font-mono">{loc.pm10 ?? "—"}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      {loc.reliable_for_recommendation ? "Verified recent" : "Excluded"}
                    </span>
                    <span>{formatUtcTime(loc.observed_at)}</span>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      ) : null}
    </AppShell>
  );
}
