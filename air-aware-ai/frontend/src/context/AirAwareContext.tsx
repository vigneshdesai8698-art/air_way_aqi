"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { airApi } from "@/lib/api";
import type { AQIStandard, SelectedLocation, SensitivityGroup, UserProfile } from "@/lib/types";

export const PRESET_LOCATIONS: SelectedLocation[] = [
  { name: "New Delhi", lat: 28.6139, lon: 77.209 },
  { name: "Bengaluru", lat: 12.9716, lon: 77.5946 },
  { name: "Mumbai", lat: 19.076, lon: 72.8777 },
  { name: "London", lat: 51.5074, lon: -0.1278 },
  { name: "Zurich", lat: 47.3769, lon: 8.5417 },
];

interface AirAwareContextValue {
  location: SelectedLocation;
  setLocation: (loc: SelectedLocation) => void;
  standard: AQIStandard;
  setStandard: (std: AQIStandard) => void;
  sensitivity: SensitivityGroup;
  setSensitivity: (grp: SensitivityGroup) => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
  token: string | null;
  user: UserProfile | null;
  setAuth: (token: string | null, user: UserProfile | null) => void;
  logout: () => void;
  detectGpsLocation: () => Promise<void>;
  geoStatus: string | null;
}

const AirAwareContext = createContext<AirAwareContextValue | undefined>(undefined);

export function AirAwareProvider({ children }: { children: React.ReactNode }) {
  const [location, setLocationState] = useState<SelectedLocation>(PRESET_LOCATIONS[0]);
  const [standard, setStandardState] = useState<AQIStandard>("us_epa");
  const [sensitivity, setSensitivityState] = useState<SensitivityGroup>("general");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const savedLoc = localStorage.getItem("airaware_location");
        if (savedLoc) setLocationState(JSON.parse(savedLoc));

        const savedStd = localStorage.getItem("airaware_standard") as AQIStandard | null;
        if (savedStd === "us_epa" || savedStd === "india_cpcb") setStandardState(savedStd);

        const savedSens = localStorage.getItem("airaware_sensitivity") as SensitivityGroup | null;
        if (savedSens) setSensitivityState(savedSens);

        const savedTheme = localStorage.getItem("airaware_theme") as "light" | "dark" | null;
        const initialTheme =
          savedTheme ||
          (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
        setTheme(initialTheme);
        document.documentElement.classList.toggle("dark", initialTheme === "dark");

        const savedToken = localStorage.getItem("airaware_token");
        if (savedToken) {
          setToken(savedToken);
          airApi
            .getProfile(savedToken)
            .then((res) => {
              if (cancelled) return;
              setUser(res.user);
              setStandardState(res.user.aqi_standard);
              setSensitivityState(res.user.sensitivity_group);
            })
            .catch(() => {
              localStorage.removeItem("airaware_token");
              if (!cancelled) setToken(null);
            });
        }
      } catch {
        // ignore storage errors
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setLocation = useCallback((loc: SelectedLocation) => {
    setLocationState(loc);
    try {
      localStorage.setItem("airaware_location", JSON.stringify(loc));
    } catch {
      // ignore
    }
  }, []);

  const setStandard = useCallback((std: AQIStandard) => {
    setStandardState(std);
    try {
      localStorage.setItem("airaware_standard", std);
    } catch {
      // ignore
    }
  }, []);

  const setSensitivity = useCallback((grp: SensitivityGroup) => {
    setSensitivityState(grp);
    try {
      localStorage.setItem("airaware_sensitivity", grp);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "light" ? "dark" : "light";
      document.documentElement.classList.toggle("dark", next === "dark");
      try {
        localStorage.setItem("airaware_theme", next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const setAuth = useCallback((newToken: string | null, newUser: UserProfile | null) => {
    setToken(newToken);
    setUser(newUser);
    try {
      if (newToken) localStorage.setItem("airaware_token", newToken);
      else localStorage.removeItem("airaware_token");
    } catch {
      // ignore
    }
  }, []);

  const logout = useCallback(() => {
    setAuth(null, null);
  }, [setAuth]);

  const detectGpsLocation = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoStatus("Geolocation is not supported by your browser. Please search manually.");
      return;
    }
    setGeoStatus("Detecting your coordinates...");
    await new Promise<void>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = Number(pos.coords.latitude.toFixed(4));
          const lon = Number(pos.coords.longitude.toFixed(4));
          setLocation({ name: `GPS (${lat.toFixed(2)}, ${lon.toFixed(2)})`, lat, lon });
          setGeoStatus("Location updated from browser GPS.");
          resolve();
        },
        (err) => {
          if (err.code === 1 || err.code === err.PERMISSION_DENIED) {
            setGeoStatus("Location permission denied. Use the search bar to pick any city.");
          } else {
            setGeoStatus("Unable to detect GPS coordinates right now. Try manual search.");
          }
          resolve();
        },
        { timeout: 8000 }
      );
    });
  }, [setLocation]);

  return (
    <AirAwareContext.Provider
      value={{
        location,
        setLocation,
        standard,
        setStandard,
        sensitivity,
        setSensitivity,
        theme,
        toggleTheme,
        token,
        user,
        setAuth,
        logout,
        detectGpsLocation,
        geoStatus,
      }}
    >
      {children}
    </AirAwareContext.Provider>
  );
}

export function useAirAware(): AirAwareContextValue {
  const ctx = useContext(AirAwareContext);
  if (!ctx) {
    throw new Error("useAirAware must be used within AirAwareProvider");
  }
  return ctx;
}
