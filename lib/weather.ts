/**
 * Optional weather forecast via Open-Meteo (free, no API key). Only covers ~16 days ahead, so for
 * later trips we return an empty list and the UI falls back to the seasonal note from the guide.
 */
import { log } from "./logger";
import type { WeatherDay } from "@/types/trip";

const CODES: Record<number, string> = {
  0: "Clear",
  1: "Mostly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Fog",
  51: "Light drizzle",
  53: "Drizzle",
  55: "Heavy drizzle",
  61: "Light rain",
  63: "Rain",
  65: "Heavy rain",
  80: "Showers",
  81: "Showers",
  82: "Heavy showers",
  95: "Thunderstorms",
  96: "Thunderstorms",
  99: "Thunderstorms",
};

export async function fetchWeather(lat: number, lng: number, start: string, end: string): Promise<WeatherDay[]> {
  const now = Date.now();
  const s = Date.parse(`${start}T00:00:00Z`);
  if (s - now > 15 * 86_400_000 || Date.parse(`${end}T00:00:00Z`) < now - 86_400_000) return [];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}` +
      `&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto` +
      `&start_date=${start}&end_date=${end}`;
    const res = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
    if (!res.ok) return [];
    const j = (await res.json()) as {
      daily?: {
        time: string[];
        weathercode: number[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
        precipitation_probability_max: (number | null)[];
      };
    };
    const d = j.daily;
    if (!d?.time) return [];
    return d.time.map((date, i) => ({
      date,
      minC: Math.round(d.temperature_2m_min[i]),
      maxC: Math.round(d.temperature_2m_max[i]),
      rainChance: d.precipitation_probability_max?.[i] ?? null,
      summary: CODES[d.weathercode[i]] ?? "Mixed conditions",
    }));
  } catch (e) {
    log.warn("weather", "Forecast unavailable", { error: e instanceof Error ? e.message : String(e) });
    return [];
  } finally {
    clearTimeout(timer);
  }
}
