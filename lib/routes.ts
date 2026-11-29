/**
 * Route & travel-time service. Uses the Google Routes API when configured, otherwise a local
 * straight-line estimate. Always returns a leg (never throws), labelled with its source.
 */
import { features } from "./env";
import { estimateLeg, hasCoords } from "./geo";
import { computeRoute } from "./google-maps";
import { log } from "./logger";
import type { Activity, RouteLeg, TransportMode, TripDay } from "@/types/trip";

const MAX_GOOGLE_LEGS_PER_CALL = 40;

export async function legBetween(
  a: { id: string; latitude: number; longitude: number },
  b: { id: string; latitude: number; longitude: number },
  mode: TransportMode,
  budget: { googleCalls: number }
): Promise<RouteLeg> {
  if (features().google && budget.googleCalls < MAX_GOOGLE_LEGS_PER_CALL) {
    budget.googleCalls++;
    try {
      const r = await computeRoute(a, b, mode);
      if (r) {
        return {
          fromId: a.id,
          toId: b.id,
          distanceMeters: r.distanceMeters,
          durationMinutes: Math.max(1, Math.round(r.durationSeconds / 60)),
          mode,
          source: "google",
        };
      }
    } catch (e) {
      log.warn("routes", "Routes API failed, using estimate", { error: e instanceof Error ? e.message : String(e) });
    }
  }
  return estimateLeg(a, b, mode, a.id, b.id);
}

export async function computeDayLegs(
  activities: Activity[],
  mode: TransportMode,
  budget: { googleCalls: number }
): Promise<RouteLeg[]> {
  const jobs: Promise<RouteLeg>[] = [];
  for (let i = 0; i < activities.length - 1; i++) {
    const a = activities[i];
    const b = activities[i + 1];
    if (hasCoords(a) && hasCoords(b)) {
      jobs.push(legBetween({ id: a.id, latitude: a.latitude, longitude: a.longitude }, { id: b.id, latitude: b.latitude, longitude: b.longitude }, mode, budget));
    } else {
      jobs.push(
        Promise.resolve<RouteLeg>({ fromId: a.id, toId: b.id, distanceMeters: 0, durationMinutes: 10, mode, source: "estimate" })
      );
    }
  }
  return Promise.all(jobs);
}

export async function computeAllLegs(days: TripDay[], mode: TransportMode): Promise<TripDay[]> {
  const budget = { googleCalls: 0 };
  const out: TripDay[] = [];
  for (const d of days) {
    out.push({ ...d, legs: await computeDayLegs(d.activities, mode, budget) });
  }
  return out;
}

export function usesGoogleRoutes(days: TripDay[]): boolean {
  return days.some((d) => d.legs.some((l) => l.source === "google"));
}
