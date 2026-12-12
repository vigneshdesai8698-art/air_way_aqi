import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatUtcTime(iso: string | null | undefined): string {
  if (!iso) return "Unknown";
  const dt = new Date(iso.endsWith("Z") || iso.includes("+") ? iso : `${iso}Z`);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getAqiBadgeStyle(aqi: number | null | undefined): {
  bg: string;
  text: string;
  ring: string;
  dot: string;
} {
  if (aqi === null || aqi === undefined) {
    return {
      bg: "bg-slate-100 dark:bg-slate-800",
      text: "text-slate-600 dark:text-slate-300",
      ring: "ring-slate-300 dark:ring-slate-700",
      dot: "bg-slate-400",
    };
  }
  if (aqi <= 50) {
    return {
      bg: "bg-emerald-50 dark:bg-emerald-950/60",
      text: "text-emerald-800 dark:text-emerald-300",
      ring: "ring-emerald-300 dark:ring-emerald-700",
      dot: "bg-emerald-500",
    };
  }
  if (aqi <= 100) {
    return {
      bg: "bg-amber-50 dark:bg-amber-950/50",
      text: "text-amber-800 dark:text-amber-300",
      ring: "ring-amber-300 dark:ring-amber-700",
      dot: "bg-amber-500",
    };
  }
  if (aqi <= 150) {
    return {
      bg: "bg-orange-50 dark:bg-orange-950/50",
      text: "text-orange-800 dark:text-orange-300",
      ring: "ring-orange-300 dark:ring-orange-700",
      dot: "bg-orange-500",
    };
  }
  if (aqi <= 200) {
    return {
      bg: "bg-red-50 dark:bg-red-950/50",
      text: "text-red-800 dark:text-red-300",
      ring: "ring-red-300 dark:ring-red-700",
      dot: "bg-red-500",
    };
  }
  return {
    bg: "bg-purple-50 dark:bg-purple-950/50",
    text: "text-purple-800 dark:text-purple-300",
    ring: "ring-purple-300 dark:ring-purple-700",
    dot: "bg-purple-500",
  };
}
