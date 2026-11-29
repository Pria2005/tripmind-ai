import { CURRENCIES } from "./constants";
import type { Currency } from "@/types/trip";

export function currencySymbol(code: Currency): string {
  return CURRENCIES.find((c) => c.code === code)?.symbol ?? "";
}

/** Convert an INR amount to the target currency using the static approximate rates. */
export function fromINR(amountINR: number, currency: Currency): number {
  const rate = CURRENCIES.find((c) => c.code === currency)?.perINR ?? 1;
  return amountINR * rate;
}

export function roundMoney(n: number, currency: Currency): number {
  if (currency === "INR") return n < 1000 ? Math.round(n / 10) * 10 : Math.round(n / 50) * 50;
  if (currency === "THB") return Math.round(n / 5) * 5;
  return n < 100 ? Math.round(n) : Math.round(n / 5) * 5;
}

export function formatMoney(amount: number, currency: Currency, opts?: { compact?: boolean }): string {
  const sym = currencySymbol(currency);
  const n = Math.round(amount);
  if (opts?.compact && Math.abs(n) >= 100_000 && currency === "INR") {
    return `${sym}${(n / 100_000).toFixed(1)}L`;
  }
  if (opts?.compact && Math.abs(n) >= 10_000) {
    return `${sym}${(n / 1000).toFixed(1)}k`;
  }
  const locale = currency === "INR" ? "en-IN" : "en-US";
  return `${sym}${n.toLocaleString(locale)}`;
}

export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  const km = meters / 1000;
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function fromMinutes(total: number): string {
  const t = Math.max(0, Math.min(23 * 60 + 59, Math.round(total)));
  const h = Math.floor(t / 60);
  const m = t % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatClock(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function formatDateLong(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

export function formatDateRange(start: string, end: string): string {
  const a = new Date(`${start}T00:00:00Z`);
  const b = new Date(`${end}T00:00:00Z`);
  const sameMonth = a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === b.getUTCFullYear();
  const optsA: Intl.DateTimeFormatOptions = { day: "numeric", month: sameMonth ? undefined : "short", timeZone: "UTC" };
  const optsB: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" };
  return `${a.toLocaleDateString("en-GB", optsA)} – ${b.toLocaleDateString("en-GB", optsB)}`;
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}
