"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Clock, RefreshCw } from "lucide-react";
import type { DataMode } from "@/lib/types";
import { cn } from "@/lib/utils";

export function Card({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "surface-card rounded-2xl p-5 shadow-xs transition-all duration-200",
        className
      )}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        className
      )}
    >
      {children}
    </span>
  );
}

export function Button({
  children,
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  const styles: Record<string, string> = {
    primary:
      "bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 shadow-xs",
    secondary:
      "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-200 dark:ring-emerald-800 dark:hover:bg-emerald-900/60",
    ghost:
      "bg-transparent text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-emerald-950/40",
    danger:
      "bg-red-600 text-white hover:bg-red-700",
  };
  return (
    <button
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer",
        styles[variant],
        className
      )}
    >
      {children}
    </button>
  );
}

export function DataFreshnessBadge({
  mode,
  staleAgeSeconds,
}: {
  mode: DataMode;
  staleAgeSeconds?: number | null;
}) {
  if (mode === "live") {
    return (
      <Badge className="bg-emerald-50 text-emerald-800 ring-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-700">
        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
        Live Telemetry
      </Badge>
    );
  }
  if (mode === "cached_stale") {
    const mins = staleAgeSeconds ? Math.round(staleAgeSeconds / 60) : 0;
    return (
      <Badge className="bg-amber-50 text-amber-800 ring-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-700">
        <Clock className="h-3.5 w-3.5" />
        Cached Stale ({mins}m old)
      </Badge>
    );
  }
  return (
    <Badge className="bg-slate-100 text-slate-700 ring-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600">
      <AlertTriangle className="h-3.5 w-3.5" />
      Data Unavailable
    </Badge>
  );
}

export function SkeletonCard({ rows = 3 }: { rows?: number }) {
  return (
    <div className="surface-card rounded-2xl p-5 animate-pulse space-y-3">
      <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-emerald-950" />
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-3 rounded bg-slate-200/80 dark:bg-emerald-950/70"
          style={{ width: `${88 - i * 14}%` }}
        />
      ))}
    </div>
  );
}

export function ErrorState({
  title = "Unable to load atmospheric data",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Card className="border-amber-300/80 dark:border-amber-800/70">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-semibold text-sm">{title}</h3>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">{message}</p>
          </div>
        </div>
        {onRetry && (
          <Button variant="secondary" onClick={onRetry}>
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        )}
      </div>
    </Card>
  );
}

export function VerifiedCheck({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
      <CheckCircle2 className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}
