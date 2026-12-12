"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Bell,
  BookOpen,
  BrainCircuit,
  Compass,
  LayoutDashboard,
  MapPin,
  Map as MapIcon,
  Menu,
  MessageSquarePlus,
  Moon,
  Navigation,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Wind,
  X,
} from "lucide-react";
import { PRESET_LOCATIONS, useAirAware } from "@/context/AirAwareContext";
import { airApi } from "@/lib/api";
import type { GeocodeResult } from "@/lib/types";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview Dashboard", icon: LayoutDashboard },
  { href: "/live", label: "Live AQI Monitor", icon: Activity },
  { href: "/map", label: "Pollution Map", icon: MapIcon },
  { href: "/aircast", label: "AirCast AI Forecast", icon: Sparkles },
  { href: "/intelligence", label: "Why Is Air Polluted?", icon: BrainCircuit },
  { href: "/cleanair", label: "CleanAir Finder", icon: Compass },
  { href: "/guardian", label: "Personal Air Guardian", icon: ShieldCheck },
  { href: "/community", label: "Community Reports", icon: MessageSquarePlus },
  { href: "/alerts", label: "Smart Alerts", icon: Bell },
  { href: "/settings", label: "Profile & Settings", icon: Settings },
  { href: "/methodology", label: "Data & Methodology", icon: BookOpen },
];

export function AppShell({
  children,
  title,
  subtitle,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}) {
  const pathname = usePathname();
  const {
    location,
    setLocation,
    standard,
    setStandard,
    theme,
    toggleTheme,
    user,
    detectGpsLocation,
    geoStatus,
  } = useAirAware();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await airApi.geocode(q);
        setSearchResults(res.results || []);
        setDropdownOpen(true);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <Link href="/" className="flex items-center gap-2.5 px-2 py-1">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-800 text-white shadow-sm dark:bg-emerald-600">
            <Wind className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight">AirAware AI</p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Breathe Smarter. Live Healthier.
            </p>
          </div>
        </Link>

        <nav aria-label="Primary Navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-emerald-800 text-white shadow-xs dark:bg-emerald-600"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="subtle-panel rounded-xl p-3 text-xs space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold">Active Station</span>
          <span className="text-emerald-700 dark:text-emerald-400 font-mono">
            {location.lat.toFixed(2)}, {location.lon.toFixed(2)}
          </span>
        </div>
        <p className="text-[var(--text-secondary)] truncate">{location.name}</p>
        <p className="text-[11px] text-[var(--text-secondary)]">
          {user ? `Signed in: ${user.full_name}` : "Guest Session (Read + Alerts)"}
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] sticky top-0 h-screen overflow-y-auto">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 bg-[var(--bg-surface)] h-full overflow-y-auto border-r border-[var(--border-subtle)]">
            <button
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-1.5 hover:bg-[var(--bg-subtle)]"
            >
              <X className="h-5 w-5" />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                aria-label="Open navigation menu"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden rounded-xl p-2 border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)]"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight truncate">{title}</h1>
                {subtitle && (
                  <p className="text-xs text-[var(--text-secondary)] truncate">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Location Search */}
              <div ref={searchBoxRef} className="relative">
                <div className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm">
                  <Search className="h-4 w-4 text-[var(--text-secondary)] mr-2 shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchQuery(val);
                      if (val.trim().length < 2) {
                        setSearchResults([]);
                        setDropdownOpen(false);
                      }
                    }}
                    onFocus={() => searchResults.length > 0 && setDropdownOpen(true)}
                    placeholder="Search city..."
                    aria-label="Search city location"
                    className="w-32 sm:w-44 bg-transparent outline-none text-sm placeholder:text-[var(--text-secondary)]"
                  />
                </div>
                {dropdownOpen && (searchResults.length > 0 || searching) && (
                  <div className="absolute right-0 mt-1.5 w-72 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg p-1.5 z-50">
                    {searching && (
                      <p className="px-3 py-2 text-xs text-[var(--text-secondary)]">Searching...</p>
                    )}
                    {searchResults.map((res, idx) => (
                      <button
                        key={`${res.latitude}-${res.longitude}-${idx}`}
                        onClick={() => {
                          setLocation({
                            name: res.display_name || res.name,
                            lat: res.latitude,
                            lon: res.longitude,
                          });
                          setSearchQuery("");
                          setDropdownOpen(false);
                        }}
                        className="w-full text-left flex items-center gap-2 rounded-lg px-3 py-2 text-xs hover:bg-[var(--bg-subtle)] cursor-pointer"
                      >
                        <MapPin className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">{res.display_name || res.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* GPS Button */}
              <button
                onClick={detectGpsLocation}
                title="Detect my current location"
                aria-label="Detect my location"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <Navigation className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                <span className="hidden sm:inline">My Location</span>
              </button>

              {/* Standard Switcher */}
              <div
                role="group"
                aria-label="AQI Standard"
                className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-xs"
              >
                <button
                  onClick={() => setStandard("us_epa")}
                  className={cn(
                    "rounded-lg px-2.5 py-1 font-medium cursor-pointer transition-colors",
                    standard === "us_epa"
                      ? "bg-emerald-800 text-white dark:bg-emerald-600"
                      : "text-[var(--text-secondary)]"
                  )}
                >
                  US EPA
                </button>
                <button
                  onClick={() => setStandard("india_cpcb")}
                  className={cn(
                    "rounded-lg px-2.5 py-1 font-medium cursor-pointer transition-colors",
                    standard === "india_cpcb"
                      ? "bg-emerald-800 text-white dark:bg-emerald-600"
                      : "text-[var(--text-secondary)]"
                  )}
                >
                  India CPCB
                </button>
              </div>

              {/* Theme Toggle */}
              <button
                onClick={toggleTheme}
                aria-label="Toggle color theme"
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2 hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                {theme === "dark" ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-slate-700" />
                )}
              </button>
            </div>
          </div>

          {/* Quick City Pills + GPS notice */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-[var(--text-secondary)] mr-1">
                Quick hubs:
              </span>
              {PRESET_LOCATIONS.map((hub) => {
                const isSelected = location.name === hub.name;
                return (
                  <button
                    key={hub.name}
                    onClick={() => setLocation(hub)}
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer",
                      isSelected
                        ? "bg-emerald-700 text-white"
                        : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    {hub.name}
                  </button>
                );
              })}
            </div>
            {geoStatus && (
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                {geoStatus}
              </span>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
