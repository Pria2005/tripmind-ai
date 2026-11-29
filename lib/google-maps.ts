/**
 * Thin, defensive wrappers around Google Maps Platform REST APIs (server-side only):
 *  - Places API (New)  : places:searchText
 *  - Routes API        : directions/v2:computeRoutes
 *  - Geocoding API     : geocode/json
 *
 * Every call has a timeout, bounded retries with backoff for 429/5xx, and a short in-memory cache
 * (request de-duplication only — provider terms limit long-term caching of content).
 */
import { config } from "./env";
import { log } from "./logger";
import type { LatLng } from "./geo";
import type { TransportMode } from "@/types/trip";

export class GoogleApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const CACHE_TTL_MS = 20 * 60 * 1000;
const cache = new Map<string, { exp: number; value: unknown }>();

function cacheGet<T>(key: string): T | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (hit.exp < Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return hit.value as T;
}
function cacheSet(key: string, value: unknown) {
  if (cache.size > 800) cache.clear();
  cache.set(key, { exp: Date.now() + CACHE_TTL_MS, value });
}

async function gFetch<T>(url: string, init: RequestInit, opts?: { timeoutMs?: number; retries?: number }): Promise<T> {
  const timeoutMs = opts?.timeoutMs ?? 8000;
  const retries = opts?.retries ?? 2;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: ctrl.signal, cache: "no-store" });
      clearTimeout(timer);
      if (res.ok) return (await res.json()) as T;
      const retryable = res.status === 429 || res.status >= 500;
      const body = await res.text().catch(() => "");
      lastErr = new GoogleApiError(res.status, `Google API ${res.status}: ${body.slice(0, 160)}`);
      if (!retryable) break;
    } catch (e) {
      clearTimeout(timer);
      lastErr = e instanceof GoogleApiError ? e : new GoogleApiError(0, e instanceof Error ? e.message : "network error");
    }
    if (attempt < retries) await new Promise((r) => setTimeout(r, 350 * 2 ** attempt));
  }
  log.warn("google", "Request failed", { error: lastErr instanceof Error ? lastErr.message : String(lastErr) });
  throw lastErr instanceof Error ? lastErr : new GoogleApiError(0, "Google request failed");
}

/* ───────────────── Places (New) ───────────────── */

export interface GooglePlace {
  id: string;
  name: string;
  address?: string;
  latitude: number;
  longitude: number;
  rating?: number;
  ratingCount?: number;
  priceLevel?: number; // 0..4
  types: string[];
  primaryType?: string;
  mapsUrl?: string;
  summary?: string;
}

const PRICE_LEVELS: Record<string, number> = {
  PRICE_LEVEL_FREE: 0,
  PRICE_LEVEL_INEXPENSIVE: 1,
  PRICE_LEVEL_MODERATE: 2,
  PRICE_LEVEL_EXPENSIVE: 3,
  PRICE_LEVEL_VERY_EXPENSIVE: 4,
};

interface RawPlace {
  id: string;
  displayName?: { text: string };
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
  types?: string[];
  primaryType?: string;
  googleMapsUri?: string;
  editorialSummary?: { text: string };
}

export async function placesTextSearch(
  query: string,
  opts?: { center?: LatLng; radiusM?: number; max?: number; includedType?: string }
): Promise<GooglePlace[]> {
  const key = `ts:${query}:${opts?.center?.latitude?.toFixed(2)}:${opts?.center?.longitude?.toFixed(2)}:${opts?.max}:${opts?.includedType}`;
  const hit = cacheGet<GooglePlace[]>(key);
  if (hit) return hit;

  const body: Record<string, unknown> = {
    textQuery: query,
    maxResultCount: Math.min(opts?.max ?? 10, 20),
    languageCode: "en",
  };
  if (opts?.includedType) body.includedType = opts.includedType;
  if (opts?.center) {
    body.locationBias = {
      circle: {
        center: { latitude: opts.center.latitude, longitude: opts.center.longitude },
        radius: Math.min(opts.radiusM ?? 40_000, 50_000),
      },
    };
  }
  const data = await gFetch<{ places?: RawPlace[] }>("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": config.googleKey,
      "X-Goog-FieldMask":
        "places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.priceLevel,places.types,places.primaryType,places.googleMapsUri,places.editorialSummary",
    },
    body: JSON.stringify(body),
  });
  const out: GooglePlace[] = (data.places ?? [])
    .filter((p) => p.id && p.location && p.displayName?.text)
    .map((p) => ({
      id: p.id,
      name: p.displayName!.text,
      address: p.formattedAddress,
      latitude: p.location!.latitude,
      longitude: p.location!.longitude,
      rating: p.rating,
      ratingCount: p.userRatingCount,
      priceLevel: p.priceLevel ? PRICE_LEVELS[p.priceLevel] : undefined,
      types: p.types ?? [],
      primaryType: p.primaryType,
      mapsUrl: p.googleMapsUri,
      summary: p.editorialSummary?.text,
    }));
  cacheSet(key, out);
  return out;
}

/* ───────────────── Geocoding ───────────────── */

export interface GeocodeResult {
  name: string;
  latitude: number;
  longitude: number;
  placeId: string;
  country?: string;
  region?: string;
}

export async function geocodeAddress(address: string): Promise<GeocodeResult | null> {
  const key = `geo:${address.toLowerCase()}`;
  const hit = cacheGet<GeocodeResult | null>(key);
  if (hit !== undefined) return hit;
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${config.googleKey}`;
  const data = await gFetch<{
    status: string;
    results: {
      formatted_address: string;
      place_id: string;
      geometry: { location: { lat: number; lng: number } };
      address_components: { long_name: string; types: string[] }[];
    }[];
  }>(url, { method: "GET" });
  if (data.status !== "OK" || !data.results.length) {
    cacheSet(key, null);
    return null;
  }
  const r = data.results[0];
  const comp = (t: string) => r.address_components.find((c) => c.types.includes(t))?.long_name;
  const out: GeocodeResult = {
    name: r.formatted_address.split(",")[0] || address,
    latitude: r.geometry.location.lat,
    longitude: r.geometry.location.lng,
    placeId: r.place_id,
    country: comp("country"),
    region: comp("administrative_area_level_1"),
  };
  cacheSet(key, out);
  return out;
}

/* ───────────────── Routes ───────────────── */

const TRAVEL_MODE: Record<TransportMode, string> = {
  cab: "DRIVE",
  "self-drive": "DRIVE",
  public: "TRANSIT",
  walk: "WALK",
};

export interface GoogleRoute {
  distanceMeters: number;
  durationSeconds: number;
}

export async function computeRoute(a: LatLng, b: LatLng, mode: TransportMode): Promise<GoogleRoute | null> {
  const key = `rt:${a.latitude.toFixed(4)},${a.longitude.toFixed(4)}:${b.latitude.toFixed(4)},${b.longitude.toFixed(4)}:${mode}`;
  const hit = cacheGet<GoogleRoute | null>(key);
  if (hit !== undefined) return hit;

  const body: Record<string, unknown> = {
    origin: { location: { latLng: { latitude: a.latitude, longitude: a.longitude } } },
    destination: { location: { latLng: { latitude: b.latitude, longitude: b.longitude } } },
    travelMode: TRAVEL_MODE[mode],
    units: "METRIC",
  };
  const data = await gFetch<{ routes?: { distanceMeters?: number; duration?: string }[] }>(
    "https://routes.googleapis.com/directions/v2:computeRoutes",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": config.googleKey,
        "X-Goog-FieldMask": "routes.duration,routes.distanceMeters",
      },
      body: JSON.stringify(body),
    },
    { timeoutMs: 7000, retries: 1 }
  );
  const r = data.routes?.[0];
  const out: GoogleRoute | null =
    r && typeof r.distanceMeters === "number" && r.duration
      ? { distanceMeters: r.distanceMeters, durationSeconds: parseInt(r.duration.replace("s", ""), 10) || 0 }
      : null;
  cacheSet(key, out);
  return out;
}
