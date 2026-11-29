import type { RouteLeg, TransportMode } from "@/types/trip";

export interface LatLng {
  latitude: number;
  longitude: number;
}

const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;

export function haversineMeters(a: LatLng, b: LatLng): number {
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Rough average door-to-door speeds in km/h, including winding roads and stops. */
const SPEED_KMH: Record<TransportMode, number> = {
  cab: 30,
  "self-drive": 30,
  public: 20,
  walk: 4.5,
};

/**
 * Local straight-line fallback estimate.
 * Road distance is approximated as 1.35x the straight-line distance; durations add a small fixed overhead.
 */
export function estimateLeg(a: LatLng, b: LatLng, mode: TransportMode, fromId: string, toId: string): RouteLeg {
  const straight = haversineMeters(a, b);
  const road = mode === "walk" ? straight * 1.2 : straight * 1.35;
  const kmh = SPEED_KMH[mode];
  let minutes = (road / 1000 / kmh) * 60;
  minutes += mode === "public" ? 8 : mode === "walk" ? 0 : 3;
  // A walking leg longer than ~2.5 km isn't realistic; assume a short auto/cab ride instead.
  if (mode === "walk" && road > 2500) {
    minutes = (road / 1000 / 25) * 60 + 5;
  }
  return {
    fromId,
    toId,
    distanceMeters: Math.round(road),
    durationMinutes: Math.max(1, Math.round(minutes)),
    mode,
    source: "estimate",
  };
}

export function centroid(points: LatLng[]): LatLng | null {
  if (!points.length) return null;
  return {
    latitude: points.reduce((s, p) => s + p.latitude, 0) / points.length,
    longitude: points.reduce((s, p) => s + p.longitude, 0) / points.length,
  };
}

export function hasCoords<T extends { latitude: number | null; longitude: number | null }>(
  p: T
): p is T & { latitude: number; longitude: number } {
  return typeof p.latitude === "number" && typeof p.longitude === "number";
}
