import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number, opts: { compact?: boolean } = {}) {
  if (opts.compact && Math.abs(value) >= 1000) {
    return "$" + (value / 1000).toFixed(value % 1000 === 0 ? 0 : 1) + "k";
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatNumber(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}

/** A short, plausible confirmation code. */
export function confirmationCode() {
  return "LUM-" + Math.random().toString(36).slice(2, 6).toUpperCase();
}

export function classNamesForStatus(status: string) {
  const map: Record<string, string> = {
    Booked: "bg-sage/15 text-sage",
    Confirmed: "bg-sage/15 text-sage",
    "In progress": "bg-champagne/20 text-champagne-dark",
    "Awaiting reply": "bg-rose/40 text-plum",
    "No-show saved": "bg-plum/10 text-plum",
    Revived: "bg-champagne/20 text-champagne-dark",
    Active: "bg-sage/15 text-sage",
  };
  return map[status] ?? "bg-line text-muted";
}
