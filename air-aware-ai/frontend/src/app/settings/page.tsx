"use client";

import React, { useState } from "react";
import { LogOut, Moon, Sun, UserCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button, Card } from "@/components/ui/Primitives";
import { useAirAware } from "@/context/AirAwareContext";
import { airApi } from "@/lib/api";
import type { AQIStandard, SensitivityGroup } from "@/lib/types";

export default function SettingsPage() {
  const {
    user,
    token,
    setAuth,
    logout,
    standard,
    setStandard,
    sensitivity,
    setSensitivity,
    theme,
    toggleTheme,
    location,
  } = useAirAware();

  const [authMode, setAuthMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setBusy(true);
    try {
      if (authMode === "register") {
        const res = await airApi.register({
          email,
          full_name: fullName,
          password,
          aqi_standard: standard,
          sensitivity_group: sensitivity,
        });
        setAuth(res.access_token, res.user);
        setStatusMsg("Account created and signed in!");
      } else {
        const res = await airApi.login({ email, password });
        setAuth(res.access_token, res.user);
        setStandard(res.user.aqi_standard);
        setSensitivity(res.user.sensitivity_group);
        setStatusMsg("Signed in successfully!");
      }
      setPassword("");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleSavePrefs = async () => {
    if (!token) {
      setStatusMsg("Preferences saved locally in your browser.");
      return;
    }
    setBusy(true);
    try {
      const res = await airApi.updateProfile(
        {
          aqi_standard: standard,
          sensitivity_group: sensitivity,
          saved_locations: [location],
        },
        token
      );
      setAuth(token, res.user);
      setStatusMsg("Profile preferences synced to database.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not sync preferences.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell
      title="User Profile & Preferences"
      subtitle="Manage authentication, regional AQI standard, sensitivity group, and theme"
    >
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Account Card */}
        <Card className="lg:col-span-6 space-y-4">
          {user ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <UserCheck className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                  <div>
                    <h2 className="font-bold text-base">{user.full_name}</h2>
                    <p className="text-xs text-[var(--text-secondary)]">{user.email}</p>
                  </div>
                </div>
                <Button variant="secondary" onClick={logout}>
                  <LogOut className="h-4 w-4" /> Sign Out
                </Button>
              </div>
              <div className="subtle-panel rounded-xl p-3 text-xs space-y-1">
                <p>Account ID: <span className="font-mono">{user.id}</span></p>
                <p>Preferred Standard: <strong>{user.aqi_standard}</strong></p>
                <p>Sensitivity Profile: <strong className="capitalize">{user.sensitivity_group}</strong></p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleAuth} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-base">
                  {authMode === "register" ? "Create AirAware Account" : "Sign In"}
                </h2>
                <button
                  type="button"
                  onClick={() => setAuthMode(authMode === "register" ? "login" : "register")}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 cursor-pointer hover:underline"
                >
                  {authMode === "register" ? "Have an account? Sign In" : "Need an account? Register"}
                </button>
              </div>

              {authMode === "register" && (
                <div>
                  <label className="block text-xs font-semibold mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Aarav Sharma"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Password (min 8 chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
                />
              </div>

              <Button type="submit" disabled={busy} className="w-full">
                {busy ? "Please wait..." : authMode === "register" ? "Create Account" : "Sign In"}
              </Button>
            </form>
          )}
        </Card>

        {/* Preferences Card */}
        <Card className="lg:col-span-6 space-y-4">
          <h2 className="font-bold text-base">Environmental &amp; UI Preferences</h2>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Default AQI Standard</label>
            <select
              value={standard}
              onChange={(e) => setStandard(e.target.value as AQIStandard)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
            >
              <option value="us_epa">US EPA AQI (2024 Final PM2.5 Rule)</option>
              <option value="india_cpcb">India CPCB National Air Quality Index (NAQI)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Personal Sensitivity Profile</label>
            <select
              value={sensitivity}
              onChange={(e) => setSensitivity(e.target.value as SensitivityGroup)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
            >
              <option value="general">General Adult</option>
              <option value="asthma">Asthma / Respiratory Sensitivity</option>
              <option value="cardiovascular">Cardiovascular Sensitivity</option>
              <option value="elderly">Older Adults</option>
              <option value="children">Children &amp; Teens</option>
            </select>
          </div>

          <div className="flex items-center justify-between subtle-panel rounded-xl p-3">
            <div>
              <p className="text-sm font-semibold">Color Theme</p>
              <p className="text-xs text-[var(--text-secondary)]">
                Switch between light crisp surface and dark charcoal mode
              </p>
            </div>
            <Button variant="secondary" onClick={toggleTheme}>
              {theme === "dark" ? (
                <>
                  <Sun className="h-4 w-4" /> Light Mode
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4" /> Dark Mode
                </>
              )}
            </Button>
          </div>

          {statusMsg && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {statusMsg}
            </p>
          )}

          <Button onClick={handleSavePrefs} disabled={busy} className="w-full">
            Save Preferences
          </Button>
        </Card>
      </div>
    </AppShell>
  );
}
