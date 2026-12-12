"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bell,
  BrainCircuit,
  Compass,
  Map as MapIcon,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Wind,
} from "lucide-react";
import { useAirAware } from "@/context/AirAwareContext";
import { airApi } from "@/lib/api";
import type { LiveAirQualityResponse } from "@/lib/types";
import { Badge, Button, Card, DataFreshnessBadge } from "@/components/ui/Primitives";
import { getAqiBadgeStyle } from "@/lib/utils";

export default function LandingPage() {
  const { location, standard, theme, toggleTheme } = useAirAware();
  const [preview, setPreview] = useState<LiveAirQualityResponse | null>(null);

  useEffect(() => {
    airApi
      .getLive(location.lat, location.lon, location.name, standard)
      .then(setPreview)
      .catch(() => setPreview(null));
  }, [location.lat, location.lon, location.name, standard]);

  const badgeStyle = getAqiBadgeStyle(preview?.aqi);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-800 text-white dark:bg-emerald-600">
              <Wind className="h-5 w-5" />
            </div>
            <div>
              <span className="font-bold text-base tracking-tight">AirAware AI</span>
              <span className="hidden sm:inline-block ml-2 text-xs text-[var(--text-secondary)]">
                Breathe Smarter. Live Healthier.
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--text-secondary)]">
            <Link href="/dashboard" className="hover:text-[var(--text-primary)]">
              Dashboard
            </Link>
            <Link href="/aircast" className="hover:text-[var(--text-primary)]">
              AirCast AI
            </Link>
            <Link href="/intelligence" className="hover:text-[var(--text-primary)]">
              Explainable Engine
            </Link>
            <Link href="/map" className="hover:text-[var(--text-primary)]">
              Pollution Map
            </Link>
            <Link href="/methodology" className="hover:text-[var(--text-primary)]">
              Methodology
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="rounded-xl border border-[var(--border-subtle)] p-2 hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-700" />
              )}
            </button>
            <Link href="/dashboard">
              <Button>
                Launch App
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <Badge className="bg-emerald-50 text-emerald-900 ring-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-700">
              <Sparkles className="h-3.5 w-3.5" />
              Explainable Climate-Tech Intelligence Platform
            </Badge>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]">
              Know what you breathe.{" "}
              <span className="text-emerald-700 dark:text-emerald-400">
                Understand why.
              </span>{" "}
              Forecast what comes next.
            </h1>

            <p className="text-base sm:text-lg text-[var(--text-secondary)] max-w-2xl leading-relaxed">
              AirAware AI unifies real-time atmospheric telemetry, genuine XGBoost &amp; Random
              Forest forecasting (AirCast AI), evidence-backed contributor diagnostics, and
              personalized activity guidance in one transparent platform.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link href="/dashboard">
                <Button className="px-6 py-3 text-base">
                  Open Live Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/aircast">
                <Button variant="secondary" className="px-6 py-3 text-base">
                  Explore AirCast AI Forecast
                </Button>
              </Link>
              <Link href="/cleanair">
                <Button variant="ghost" className="px-4 py-3 text-base">
                  Find Cleaner Air Nearby
                </Button>
              </Link>
            </div>
          </div>

          {/* Live Atmospheric Preview Card */}
          <div className="lg:col-span-5">
            <Card className="p-6 border-emerald-200/80 dark:border-emerald-800/60 shadow-lg">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-[var(--border-subtle)]">
                <div>
                  <p className="text-xs uppercase tracking-wider font-semibold text-[var(--text-secondary)]">
                    Live Telemetry Snapshot
                  </p>
                  <p className="text-base font-bold mt-0.5">
                    {preview?.location_name || location.name}
                  </p>
                </div>
                <DataFreshnessBadge
                  mode={preview?.data_mode || "live"}
                  staleAgeSeconds={preview?.stale_age_seconds}
                />
              </div>

              <div className="py-5 flex items-center justify-between">
                <div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {standard === "india_cpcb" ? "India CPCB NAQI" : "US EPA AQI (2024)"}
                  </p>
                  <p className="text-5xl font-extrabold font-mono tracking-tight mt-1">
                    {preview?.aqi ?? "—"}
                  </p>
                </div>
                <Badge className={`${badgeStyle.bg} ${badgeStyle.text} ${badgeStyle.ring} px-3.5 py-1.5 text-sm`}>
                  <span className={`h-2.5 w-2.5 rounded-full ${badgeStyle.dot}`} />
                  {preview?.category || "Loading..."}
                </Badge>
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-2">
                <div className="subtle-panel rounded-xl p-3">
                  <p className="text-[11px] text-[var(--text-secondary)]">PM2.5</p>
                  <p className="text-sm font-bold font-mono">
                    {preview?.pollutants.pm25 ?? "—"} <span className="text-[10px] font-normal">ug/m3</span>
                  </p>
                </div>
                <div className="subtle-panel rounded-xl p-3">
                  <p className="text-[11px] text-[var(--text-secondary)]">PM10</p>
                  <p className="text-sm font-bold font-mono">
                    {preview?.pollutants.pm10 ?? "—"} <span className="text-[10px] font-normal">ug/m3</span>
                  </p>
                </div>
                <div className="subtle-panel rounded-xl p-3">
                  <p className="text-[11px] text-[var(--text-secondary)]">Wind</p>
                  <p className="text-sm font-bold font-mono">
                    {preview?.weather.wind_speed_kmh ?? "—"} <span className="text-[10px] font-normal">km/h</span>
                  </p>
                </div>
              </div>

              <p className="mt-4 text-xs text-[var(--text-secondary)]">
                Source: {preview?.provider || "Open-Meteo CAMS & Weather"} · Dominant:{" "}
                <span className="font-semibold text-[var(--text-primary)]">
                  {preview?.dominant_pollutant || "PM2.5"}
                </span>
              </p>
            </Card>
          </div>
        </div>
      </section>

      {/* 4 Core Questions Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16">
        <div className="mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Built around the four questions that matter
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Every module answers a clear environmental decision without fabricated readings.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              q: "1. What is happening?",
              title: "Real-Time AQI & Map",
              desc: "Live 6-pollutant telemetry (PM2.5, PM10, NO2, SO2, O3, CO) using documented US EPA 2024 & India CPCB formulas.",
              href: "/live",
              icon: Activity,
            },
            {
              q: "2. Why is it happening?",
              title: "Explainable Intelligence",
              desc: "Separates measured pollutant/weather facts from inferred traffic, dust, burning, or stagnation drivers.",
              href: "/intelligence",
              icon: BrainCircuit,
            },
            {
              q: "3. What might happen next?",
              title: "AirCast AI (24–72h)",
              desc: "Chronologically split XGBoost & Random Forest models benchmarked against Persistence Baseline with MAE/RMSE.",
              href: "/aircast",
              icon: Sparkles,
            },
            {
              q: "4. What should I do?",
              title: "Guardian & CleanAir",
              desc: "Activity-specific guidance (walking, jogging, cycling) plus nearby cleaner-air comparisons and smart alerts.",
              href: "/guardian",
              icon: ShieldCheck,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} className="group">
                <Card className="h-full hover:border-emerald-500/60 hover:-translate-y-0.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 mb-4">
                    <Icon className="h-5 w-5" />
                  </div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    {item.q}
                  </p>
                  <h3 className="text-lg font-bold mt-1 group-hover:text-emerald-700 dark:group-hover:text-emerald-400">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] mt-2 leading-relaxed">
                    {item.desc}
                  </p>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Feature Matrix */}
      <section className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 grid md:grid-cols-3 gap-6">
          <Link href="/map" className="flex items-start gap-3.5 p-4 rounded-2xl hover:bg-[var(--bg-subtle)] transition-colors">
            <MapIcon className="h-6 w-6 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold">Interactive Leaflet Pollution Map</h4>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                Filter monitoring hubs by PM2.5, PM10, NO2, O3, or AQI with hotspot overlays.
              </p>
            </div>
          </Link>
          <Link href="/cleanair" className="flex items-start gap-3.5 p-4 rounded-2xl hover:bg-[var(--bg-subtle)] transition-colors">
            <Compass className="h-6 w-6 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold">CleanAir Finder</h4>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                Compare nearby neighborhoods by distance and verified live readings.
              </p>
            </div>
          </Link>
          <Link href="/alerts" className="flex items-start gap-3.5 p-4 rounded-2xl hover:bg-[var(--bg-subtle)] transition-colors">
            <Bell className="h-6 w-6 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold">Smart Threshold &amp; Forecast Alerts</h4>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                Custom AQI thresholds, 3-hour spike detection, and community reporting.
              </p>
            </div>
          </Link>
        </div>
      </section>
    </div>
  );
}
