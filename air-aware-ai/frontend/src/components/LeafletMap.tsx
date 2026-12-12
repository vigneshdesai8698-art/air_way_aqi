"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { MapStation } from "@/lib/types";

type MetricFilter = "aqi" | "pm25" | "pm10" | "no2" | "o3";

export default function LeafletMap({
  stations,
  selectedStationId,
  metric,
  showHotspots,
  center,
  onSelectStation,
}: {
  stations: MapStation[];
  selectedStationId?: string | null;
  metric: MetricFilter;
  showHotspots: boolean;
  center: [number, number];
  onSelectStation: (station: MapStation) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const initialCenterRef = useRef(center);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: initialCenterRef.current,
      zoom: 4,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mapRef.current) {
      mapRef.current.setView(center, mapRef.current.getZoom(), { animate: true });
    }
  }, [center]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    stations.forEach((st) => {
      const value =
        metric === "aqi"
          ? st.aqi
          : metric === "pm25"
          ? st.pm25
          : metric === "pm10"
          ? st.pm10
          : metric === "no2"
          ? st.no2
          : st.o3;

      const radius = st.station_id === selectedStationId ? 14 : 10;

      if (showHotspots && (st.aqi ?? 0) >= 80) {
        L.circle([st.latitude, st.longitude], {
          radius: Math.min(85000, Math.max(20000, (st.aqi ?? 50) * 350)),
          color: st.color_hex,
          fillColor: st.color_hex,
          fillOpacity: 0.16,
          weight: 1,
          opacity: 0.35,
        }).addTo(group);
      }

      const marker = L.circleMarker([st.latitude, st.longitude], {
        radius,
        color: st.station_id === selectedStationId ? "#111815" : "#ffffff",
        weight: st.station_id === selectedStationId ? 3 : 2,
        fillColor: st.color_hex,
        fillOpacity: 0.9,
      });

      const unit = metric === "aqi" ? "AQI" : "ug/m3";
      marker.bindPopup(
        `<div style="font-family:sans-serif;min-width:170px">
          <strong>${st.station_name}</strong><br/>
          <span style="color:#475569;font-size:12px">${st.city}, ${st.country}</span><br/>
          <div style="margin-top:6px;font-size:13px">
            <strong>${metric.toUpperCase()}:</strong> ${value ?? "N/A"} ${unit}<br/>
            <span>Category: ${st.category}</span><br/>
            <span style="font-size:11px;color:#64748b">Source: ${st.provider} (${st.data_mode})</span>
          </div>
        </div>`
      );
      marker.on("click", () => onSelectStation(st));
      marker.addTo(group);
    });
  }, [stations, selectedStationId, metric, showHotspots, onSelectStation]);

  return (
    <div
      ref={containerRef}
      className="h-[460px] sm:h-[540px] w-full rounded-2xl overflow-hidden border border-[var(--border-subtle)]"
    />
  );
}
