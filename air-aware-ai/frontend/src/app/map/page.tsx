"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Layers, MapPin, Search } from "lucide-react";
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
import type { MapStation } from "@/lib/types";
import { useAsyncResource } from "@/lib/useAsyncResource";
import { formatUtcTime, getAqiBadgeStyle } from "@/lib/utils";

const LeafletMap = dynamic(() => import("@/components/LeafletMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[460px] sm:h-[540px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] animate-pulse flex items-center justify-center text-sm text-[var(--text-secondary)]">
      Loading interactive OpenStreetMap layer...
    </div>
  ),
});

type MetricFilter = "aqi" | "pm25" | "pm10" | "no2" | "o3";

export default function PollutionMapPage() {
  const { location, setLocation, standard } = useAirAware();
  const [selectedStation, setSelected] = useState<MapStation | null>(null);
  const [metric, setMetric] = useState<MetricFilter>("aqi");
  const [showHotspots, setShowHotspots] = useState(true);
  const [filterText, setFilterText] = useState("");

  const { data, loading, error, reload } = useAsyncResource(
    () => airApi.getMapStations(standard),
    [standard]
  );

  const stations = useMemo(() => data?.stations || [], [data]);
  const selected = selectedStation || stations[0] || null;

  const filteredStations = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return stations;
    return stations.filter(
      (s) =>
        s.city.toLowerCase().includes(q) ||
        s.station_name.toLowerCase().includes(q) ||
        s.country.toLowerCase().includes(q)
    );
  }, [stations, filterText]);

  const mapCenter: [number, number] = selected
    ? [selected.latitude, selected.longitude]
    : [location.lat, location.lon];

  return (
    <AppShell
      title="Interactive Pollution Map"
      subtitle="Color-coded monitoring hubs, pollutant layer filters, hotspot intensity zones, and station comparison"
    >
      {error && <ErrorState message={error} onRetry={reload} />}

      {/* Controls Bar */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(["aqi", "pm25", "pm10", "no2", "o3"] as MetricFilter[]).map((m) => (
              <button
                key={m}
                onClick={() => setMetric(m)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold uppercase cursor-pointer transition-colors ${
                  metric === m
                    ? "bg-emerald-800 text-white dark:bg-emerald-600"
                    : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                {m === "pm25" ? "PM2.5" : m.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs">
              <Search className="h-3.5 w-3.5 text-[var(--text-secondary)] mr-2" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter stations..."
                className="bg-transparent outline-none w-36"
              />
            </div>

            <button
              onClick={() => setShowHotspots((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                showHotspots
                  ? "border-emerald-600 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200"
                  : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Hotspot Rings {showHotspots ? "On" : "Off"}
            </button>
          </div>
        </div>
      </Card>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Map */}
        <div className="lg:col-span-8">
          {loading ? (
            <SkeletonCard rows={8} />
          ) : (
            <LeafletMap
              stations={filteredStations}
              selectedStationId={selected?.station_id}
              metric={metric}
              showHotspots={showHotspots}
              center={mapCenter}
              onSelectStation={(st) => setSelected(st)}
            />
          )}
        </div>

        {/* Station Inspector & Area Ranking */}
        <div className="lg:col-span-4 space-y-4">
          {selected && (
            <Card>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs uppercase font-semibold text-emerald-700 dark:text-emerald-400">
                    Selected Station
                  </p>
                  <h3 className="text-lg font-bold mt-0.5">{selected.station_name}</h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {selected.city}, {selected.country}
                  </p>
                </div>
                <DataFreshnessBadge mode={selected.data_mode} />
              </div>

              <div className="my-4 flex items-center justify-between">
                <span className="text-4xl font-extrabold font-mono">{selected.aqi ?? "—"}</span>
                <Badge
                  className={`${getAqiBadgeStyle(selected.aqi).bg} ${getAqiBadgeStyle(selected.aqi).text} ${getAqiBadgeStyle(selected.aqi).ring}`}
                >
                  {selected.category}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="subtle-panel rounded-lg p-2.5">
                  PM2.5: <strong className="font-mono">{selected.pm25 ?? "—"}</strong> ug/m3
                </div>
                <div className="subtle-panel rounded-lg p-2.5">
                  PM10: <strong className="font-mono">{selected.pm10 ?? "—"}</strong> ug/m3
                </div>
                <div className="subtle-panel rounded-lg p-2.5">
                  NO2: <strong className="font-mono">{selected.no2 ?? "—"}</strong> ug/m3
                </div>
                <div className="subtle-panel rounded-lg p-2.5">
                  O3: <strong className="font-mono">{selected.o3 ?? "—"}</strong> ug/m3
                </div>
              </div>

              <p className="text-[11px] text-[var(--text-secondary)] mt-3">
                Updated: {formatUtcTime(selected.observed_at)}
              </p>

              <Button
                className="w-full mt-3"
                onClick={() =>
                  setLocation({
                    name: selected.city,
                    lat: selected.latitude,
                    lon: selected.longitude,
                  })
                }
              >
                <MapPin className="h-4 w-4" /> Set as Active Location
              </Button>
            </Card>
          )}

          {/* Area-wise Comparison List */}
          <Card className="max-h-72 overflow-y-auto">
            <h3 className="font-bold text-sm mb-3">Area-Wise Live Comparison</h3>
            <div className="space-y-2">
              {[...filteredStations]
                .sort((a, b) => (b.aqi ?? -1) - (a.aqi ?? -1))
                .map((st) => (
                  <button
                    key={st.station_id}
                    onClick={() => setSelected(st)}
                    className={`w-full text-left flex items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors cursor-pointer ${
                      selected?.station_id === st.station_id
                        ? "bg-emerald-50 ring-1 ring-emerald-400 dark:bg-emerald-950/60"
                        : "hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <div>
                      <p className="font-semibold">{st.city}</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">{st.country}</p>
                    </div>
                    <span className="font-mono font-bold text-sm">{st.aqi ?? "—"}</span>
                  </button>
                ))}
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
