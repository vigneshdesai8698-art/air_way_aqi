import "@testing-library/jest-dom/vitest";
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { DataFreshnessBadge, ErrorState } from "@/components/ui/Primitives";
import { formatUtcTime, getAqiBadgeStyle } from "@/lib/utils";
import { AirAwareProvider } from "@/context/AirAwareContext";
import LandingPage from "@/app/page";

describe("AirAware UI Utilities & Components", () => {
  it("renders DataFreshnessBadge accurately for live, stale, and unavailable states", () => {
    const { rerender } = render(<DataFreshnessBadge mode="live" />);
    expect(screen.getByText("Live Telemetry")).toBeInTheDocument();

    rerender(<DataFreshnessBadge mode="cached_stale" staleAgeSeconds={600} />);
    expect(screen.getByText("Cached Stale (10m old)")).toBeInTheDocument();

    rerender(<DataFreshnessBadge mode="unavailable" />);
    expect(screen.getByText("Data Unavailable")).toBeInTheDocument();
  });

  it("invokes retry callback on ErrorState button click", () => {
    const onRetry = vi.fn();
    render(<ErrorState message="Upstream timeout" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("maps AQI thresholds to proper badge styles", () => {
    expect(getAqiBadgeStyle(30).dot).toContain("emerald");
    expect(getAqiBadgeStyle(85).dot).toContain("amber");
    expect(getAqiBadgeStyle(175).dot).toContain("red");
    expect(getAqiBadgeStyle(null).dot).toContain("slate");
  });

  it("formats UTC timestamps safely", () => {
    expect(formatUtcTime(null)).toBe("Unknown");
    expect(formatUtcTime("2026-12-12T10:30")).not.toBe("Unknown");
  });

  it("renders LandingPage with tagline and primary CTAs", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          location_name: "New Delhi",
          data_mode: "live",
          aqi: 95,
          category: "Moderate",
          pollutants: { pm25: 32, pm10: 65, co: 300, no2: 20, so2: 10, o3: 40 },
          weather: { wind_speed_kmh: 9 },
        }),
      })
    );

    render(
      <AirAwareProvider>
        <LandingPage />
      </AirAwareProvider>
    );

    expect(screen.getByText(/Breathe Smarter\. Live Healthier\./i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open Live Dashboard/i })).toBeInTheDocument();
  });
});
