"use client";

import React, { useState } from "react";
import { Bell, Check, Play, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Button, Card, ErrorState, SkeletonCard } from "@/components/ui/Primitives";
import { useAirAware } from "@/context/AirAwareContext";
import { airApi } from "@/lib/api";
import { useAsyncResource } from "@/lib/useAsyncResource";
import { formatUtcTime } from "@/lib/utils";

export default function AlertsPage() {
  const { location, token } = useAirAware();
  const [threshold, setThreshold] = useState(120);
  const [notifySpike, setNotifySpike] = useState(true);
  const [notifyForecast, setNotifyForecast] = useState(true);
  const [channelEmail, setChannelEmail] = useState(false);
  const [evalMessage, setEvalMessage] = useState<string | null>(null);

  const { data: bundle, loading, error, setError, reload } = useAsyncResource(async () => {
    const [rulesRes, eventsRes] = await Promise.all([
      airApi.getAlertRules(token),
      airApi.getAlertEvents(token),
    ]);
    return { rules: rulesRes.rules, events: eventsRes.events };
  }, [token]);

  const rules = bundle?.rules || [];
  const events = bundle?.events || [];

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setEvalMessage(null);
    try {
      await airApi.createAlertRule(
        {
          location_name: location.name,
          latitude: location.lat,
          longitude: location.lon,
          aqi_threshold: threshold,
          pollutant_trigger: "aqi",
          notify_spike: notifySpike,
          notify_forecast: notifyForecast,
          channel_email: channelEmail,
          channel_in_app: true,
        },
        token
      );
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save alert rule.");
    }
  };

  const handleEvaluate = async () => {
    setEvalMessage(null);
    try {
      const res = await airApi.evaluateAlerts(undefined, token);
      setEvalMessage(
        res.triggered_count > 0
          ? `Evaluated active rules: ${res.triggered_count} alert(s) triggered.`
          : "Evaluated active rules: current readings are below your thresholds."
      );
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Alert evaluation failed.");
    }
  };

  return (
    <AppShell
      title="Smart Alerts & Notifications"
      subtitle="Configure custom AQI thresholds, sudden 3-hour spike detection, and AirCast forecast warnings"
    >
      {error && <ErrorState message={error} onRetry={reload} />}

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Create Rule */}
        <Card className="lg:col-span-5 space-y-4">
          <form onSubmit={handleCreateRule} className="space-y-4">
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
              <h2 className="font-bold text-base">New Alert Rule ({location.name})</h2>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-semibold mb-1">
                <span>AQI Threshold</span>
                <span className="font-mono text-emerald-700 dark:text-emerald-400">{threshold} AQI</span>
              </div>
              <input
                type="range"
                min={25}
                max={400}
                step={5}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="w-full accent-emerald-700"
              />
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifySpike}
                  onChange={(e) => setNotifySpike(e.target.checked)}
                />
                <span>Alert on rapid 3-hour PM2.5 spike (+20 ug/m3)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyForecast}
                  onChange={(e) => setNotifyForecast(e.target.checked)}
                />
                <span>Alert on AirCast AI forecast threshold breach</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={channelEmail}
                  onChange={(e) => setChannelEmail(e.target.checked)}
                />
                <span>Enable webhook/email dispatch (when configured)</span>
              </label>
            </div>

            <Button type="submit" className="w-full">
              Create Alert Rule
            </Button>
          </form>

          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
            <Button variant="secondary" className="w-full" onClick={handleEvaluate}>
              <Play className="h-4 w-4" />
              Evaluate Rules Against Live AQI Now
            </Button>
            {evalMessage && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {evalMessage}
              </p>
            )}
          </div>
        </Card>

        {/* Rules + History */}
        <div className="lg:col-span-7 space-y-5">
          {loading ? (
            <SkeletonCard rows={5} />
          ) : (
            <>
              <Card className="space-y-3">
                <h3 className="font-bold text-base">Active Rules ({rules.length})</h3>
                {rules.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">
                    No alert rules created yet. Add one on the left for {location.name}.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {rules.map((r) => (
                      <div
                        key={r.id}
                        className="subtle-panel rounded-xl p-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-bold">
                            {r.location_name} — Threshold &ge; {r.aqi_threshold} AQI
                          </p>
                          <p className="text-[var(--text-secondary)]">
                            Spike: {r.notify_spike ? "On" : "Off"} · Forecast:{" "}
                            {r.notify_forecast ? "On" : "Off"}
                          </p>
                        </div>
                        <button
                          aria-label="Delete rule"
                          onClick={async () => {
                            await airApi.deleteAlertRule(r.id, token);
                            reload();
                          }}
                          className="rounded-lg p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card className="space-y-3">
                <h3 className="font-bold text-base">Alert Trigger History ({events.length})</h3>
                {events.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">
                    No alerts triggered yet. Click &ldquo;Evaluate Rules Against Live AQI Now&rdquo;
                    to check active thresholds.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {events.map((ev) => (
                      <div
                        key={ev.id}
                        className="subtle-panel rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Badge className="bg-amber-50 text-amber-800 ring-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-700 uppercase">
                              {ev.trigger_type.replace("_", " ")}
                            </Badge>
                            <span className="text-[var(--text-secondary)]">
                              {formatUtcTime(ev.triggered_at)}
                            </span>
                          </div>
                          <p className="font-medium text-sm">{ev.message}</p>
                        </div>

                        {!ev.acknowledged ? (
                          <Button
                            variant="secondary"
                            className="text-xs px-2.5 py-1"
                            onClick={async () => {
                              await airApi.acknowledgeAlert(ev.id, token);
                              reload();
                            }}
                          >
                            <Check className="h-3.5 w-3.5" /> Acknowledge
                          </Button>
                        ) : (
                          <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                            Acknowledged
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
