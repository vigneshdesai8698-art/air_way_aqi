"use client";

import React, { useState } from "react";
import { Camera, Lock, MessageSquarePlus, ShieldAlert } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Button, Card, ErrorState, SkeletonCard } from "@/components/ui/Primitives";
import { useAirAware } from "@/context/AirAwareContext";
import { API_BASE, airApi } from "@/lib/api";
import { useAsyncResource } from "@/lib/useAsyncResource";
import { formatUtcTime } from "@/lib/utils";

const CATEGORIES = [
  { id: "smoke", label: "Smoke" },
  { id: "construction_dust", label: "Construction Dust" },
  { id: "waste_burning", label: "Waste Burning" },
  { id: "visible_pollution", label: "Visible Pollution" },
  { id: "other", label: "Other Concern" },
];

export default function CommunityReportsPage() {
  const { location, token } = useAirAware();
  const [filterCat, setFilterCat] = useState<string>("");
  const [category, setCategory] = useState("smoke");
  const [description, setDescription] = useState("");
  const [customLabel, setCustomLabel] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formMsg, setFormMsg] = useState<string | null>(null);

  const locationLabel = customLabel ?? location.name;

  const { data, loading, error, reload } = useAsyncResource(
    () => airApi.getReports(filterCat || undefined),
    [filterCat]
  );
  const reports = data?.reports || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    if (description.trim().length < 8) {
      setFormMsg("Please provide at least 8 characters describing what you observed.");
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("category", category);
      fd.append("description", description.trim());
      fd.append("latitude", String(location.lat));
      fd.append("longitude", String(location.lon));
      fd.append("location_label", locationLabel.trim() || location.name);
      if (imageFile) fd.append("image", imageFile);

      await airApi.createReport(fd, token);
      setDescription("");
      setImageFile(null);
      setFormMsg("Report submitted! Marked as 'unverified' until reviewed.");
      reload();
    } catch (err) {
      setFormMsg(err instanceof Error ? err.message : "Could not submit report.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Citizen Pollution Reporting"
      subtitle="Privacy-first local environmental observations (approximate coordinates only, unverified until reviewed)"
    >
      {error && <ErrorState message={error} onRetry={reload} />}

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Submit Form */}
        <Card className="lg:col-span-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center gap-2">
              <MessageSquarePlus className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
              <h2 className="font-bold text-base">Submit Environmental Report</h2>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Approximate Area / Landmark</label>
              <input
                type="text"
                required
                value={locationLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Observation Details</label>
              <textarea
                rows={4}
                required
                minLength={8}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe visible smoke, construction dust, or odor..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Optional Photo (PNG/JPEG/WEBP, max 5MB)</label>
              <label className="flex items-center gap-2 rounded-xl border border-dashed border-[var(--border-subtle)] p-3 text-xs cursor-pointer hover:bg-[var(--bg-subtle)]">
                <Camera className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                <span>{imageFile ? imageFile.name : "Choose an image file..."}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
            </div>

            <div className="subtle-panel rounded-xl p-3 text-[11px] text-[var(--text-secondary)] flex items-start gap-2">
              <Lock className="h-3.5 w-3.5 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                Privacy protection: exact GPS coordinates are rounded (~1.1 km) before storage. All
                submissions remain marked <strong>unverified</strong> until reviewed.
              </span>
            </div>

            {formMsg && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{formMsg}</p>
            )}

            <Button type="submit" disabled={submitting} className="w-full">
              {submitting ? "Submitting..." : "Submit Report"}
            </Button>
          </form>
        </Card>

        {/* Community Feed */}
        <div className="lg:col-span-7 space-y-4">
          <Card className="p-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-sm">Recent Community Reports</h3>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setFilterCat("")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  filterCat === ""
                    ? "bg-emerald-800 text-white dark:bg-emerald-600"
                    : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                All
              </button>
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setFilterCat(c.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    filterCat === c.id
                      ? "bg-emerald-800 text-white dark:bg-emerald-600"
                      : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </Card>

          {loading ? (
            <SkeletonCard rows={5} />
          ) : reports.length === 0 ? (
            <Card className="text-center py-10 text-sm text-[var(--text-secondary)]">
              <ShieldAlert className="h-8 w-8 mx-auto mb-2 opacity-60" />
              No community reports match this filter yet. Be the first to log an observation.
            </Card>
          ) : (
            <div className="space-y-3">
              {reports.map((rep) => (
                <Card key={rep.id} className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge className="bg-emerald-50 text-emerald-900 ring-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-700 capitalize">
                        {rep.category.replace("_", " ")}
                      </Badge>
                      <Badge className="bg-amber-50 text-amber-800 ring-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-700 uppercase">
                        {rep.status}
                      </Badge>
                    </div>
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      {formatUtcTime(rep.created_at)}
                    </span>
                  </div>

                  <p className="text-sm">{rep.description}</p>

                  {rep.image_url && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={`${API_BASE}${rep.image_url}`}
                      alt="Citizen pollution report evidence"
                      className="rounded-xl max-h-56 object-cover border border-[var(--border-subtle)]"
                    />
                  )}

                  <p className="text-xs text-[var(--text-secondary)] font-mono">
                    Area: {rep.location_label} (~{rep.approx_latitude}, {rep.approx_longitude})
                  </p>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
