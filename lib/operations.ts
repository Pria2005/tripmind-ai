/**
 * Trip edit operations. The assistant (LLM or rule-based) only *describes* edits; this module applies
 * them deterministically, then the trip is recalculated and re-validated. Unaffected items are preserved.
 */
import { z } from "zod";
import { activityFromCandidate, groupCost, HOURS_NOTE } from "./activity";
import { uid } from "./api";
import { TRAVEL_STYLES, ACCOMMODATION_TIERS } from "./constants";
import { toINR } from "./engine-heuristic";
import { formatMoney } from "./format";
import { centroid, haversineMeters, hasCoords, type LatLng } from "./geo";
import { discoverStays, matchPlaceByName, nameSimilarity } from "./places";
import { normalizeName } from "./sanitize";
import { poolFor, profileFor, recalculateTrip, regenerateDays } from "./trip-builder";
import { sightsOf } from "./itinerary-validator";
import type { Activity, PlaceCandidate, Trip, TripOperation } from "@/types/trip";

const category = z.enum(["nature", "culture", "history", "adventure", "food", "cafe", "shopping", "wellness", "nightlife", "viewpoint", "leisure", "transit"]);
const num = z.coerce.number();

export const operationSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("remove_activity"), activityId: z.string().optional(), name: z.string().max(160).optional() }),
  z.object({
    type: z.literal("add_activity"),
    dayNumber: num.int().min(1),
    position: num.int().min(1).optional(),
    candidateId: z.string().nullish().transform((v) => v ?? undefined),
    name: z.string().max(160).optional(),
    category: category.optional(),
    durationMinutes: num.min(10).max(720).optional(),
    estimatedCostPerPerson: num.min(0).optional(),
    description: z.string().max(400).optional(),
  }),
  z.object({
    type: z.literal("replace_activity"),
    activityId: z.string().optional(),
    name: z.string().max(160).optional(),
    candidateId: z.string().nullish().transform((v) => v ?? undefined),
    withName: z.string().max(160).optional(),
    withCategory: category.optional(),
    cheaper: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("move_activity"),
    activityId: z.string().optional(),
    name: z.string().max(160).optional(),
    toDay: num.int().min(1),
    toIndex: num.int().min(1).optional(),
  }),
  z.object({ type: z.literal("regenerate_day"), dayNumber: num.int().min(1), focus: z.string().max(200).optional() }),
  z.object({ type: z.literal("regenerate_trip"), focus: z.string().max(200).optional() }),
  z.object({
    type: z.literal("update_preferences"),
    budget: num.min(500).optional(),
    travelStyle: z.enum(["relaxed", "balanced", "packed"]).optional(),
    addInterests: z.array(z.string().max(30)).max(8).optional(),
    removeInterests: z.array(z.string().max(30)).max(8).optional(),
    transport: z.enum(["cab", "self-drive", "public", "walk"]).optional(),
    accommodation: z.enum(["budget", "comfort", "boutique", "luxury"]).optional(),
  }),
]);

export function parseOperations(raw: unknown[]): { ops: TripOperation[]; rejected: number } {
  const ops: TripOperation[] = [];
  let rejected = 0;
  for (const r of raw) {
    const p = operationSchema.safeParse(r);
    if (p.success) ops.push(p.data as TripOperation);
    else rejected++;
  }
  return { ops, rejected };
}

/* ───────────── lookups ───────────── */

export function findActivity(trip: Trip, ref: { activityId?: string; name?: string }): { dayIndex: number; index: number; activity: Activity } | null {
  if (ref.activityId) {
    for (let di = 0; di < trip.days.length; di++) {
      const i = trip.days[di].activities.findIndex((a) => a.id === ref.activityId);
      if (i >= 0) return { dayIndex: di, index: i, activity: trip.days[di].activities[i] };
    }
  }
  if (ref.name) {
    const q = normalizeName(ref.name);
    let best: { dayIndex: number; index: number; activity: Activity; s: number } | null = null;
    trip.days.forEach((d, di) =>
      d.activities.forEach((a, i) => {
        const n = normalizeName(a.name);
        const s = n.includes(q) || q.includes(n) ? 0.95 : nameSimilarity(ref.name!, a.name);
        if (s >= 0.4 && (!best || s > best.s)) best = { dayIndex: di, index: i, activity: a, s };
      })
    );
    if (best) {
      const b = best as { dayIndex: number; index: number; activity: Activity };
      return { dayIndex: b.dayIndex, index: b.index, activity: b.activity };
    }
  }
  return null;
}

function usedSet(trip: Trip): Set<string> {
  const s = new Set<string>();
  trip.days.forEach((d) =>
    d.activities.forEach((a) => {
      if (a.placeId) s.add(a.placeId);
      s.add(normalizeName(a.name));
    })
  );
  return s;
}

const isUsed = (used: Set<string>, c: PlaceCandidate) => used.has(c.placeId ?? "") || used.has(normalizeName(c.name));

function dayCenter(trip: Trip, dayIndex: number): LatLng {
  const pts = trip.days[dayIndex].activities.filter(hasCoords).map((a) => ({ latitude: a.latitude, longitude: a.longitude }));
  return centroid(pts) ?? trip.destination;
}

/** Insert before the dinner/night block when no explicit position is given. */
function defaultInsertIndex(acts: Activity[], slot: Activity["slot"]): number {
  if (slot === "night") return acts.length;
  const lastNight = acts.map((a) => a.slot).lastIndexOf("night");
  return lastNight >= 0 && acts[lastNight].category === "food" ? lastNight : acts.length;
}

function pickReplacement(
  pool: PlaceCandidate[],
  trip: Trip,
  target: Activity,
  dayIndex: number,
  opts: { category?: Activity["category"]; cheaper?: boolean; steer?: string[] }
): PlaceCandidate | null {
  const used = usedSet(trip);
  const center = dayCenter(trip, dayIndex);
  const targetCostINR = toINR(target.estimatedCost / Math.max(1, trip.request.travelers), trip.request.currency);
  const want = opts.category ?? target.category;
  return (
    pool
      .filter((c) => !isUsed(used, c) && (!opts.cheaper || c.costPerPersonINR < targetCostINR * 0.75))
      .map((c) => {
        let s = 0;
        if (c.category === want) s += 3;
        (opts.steer ?? []).forEach((t) => {
          if (c.tags.includes(t) || c.category === t) s += 2.5;
        });
        trip.request.interests.forEach((i) => c.tags.includes(i) && (s += 1));
        s += ((c.rating ?? 4) - 4) * 1.2;
        const dist = haversineMeters(center, c) / 1000;
        s -= Math.min(6, dist * 0.12);
        if (c.farAway && !(hasCoords(target) && haversineMeters(trip.destination, target) / 1000 > 25)) s -= 1.5;
        return { c, s };
      })
      .filter((x) => x.s > 0.5)
      .sort((a, b) => b.s - a.s)[0]?.c ?? null
  );
}

/* ───────────── apply ───────────── */

export interface OpsResult {
  trip: Trip;
  changes: string[];
  notes: string[];
}

export async function applyOperations(input: Trip, ops: TripOperation[], extraPool: PlaceCandidate[] = []): Promise<OpsResult> {
  let trip: Trip = structuredClone(input);
  const changes: string[] = [];
  const notes: string[] = [];
  const protect = new Set<string>();
  const basePool = await poolFor(trip);
  const pool = [...extraPool, ...basePool.filter((b) => !extraPool.some((e) => e.id === b.id))];
  const profile = profileFor(trip.destination);
  const req = () => trip.request;

  for (const op of ops) {
    switch (op.type) {
      case "remove_activity": {
        const hit = findActivity(trip, op);
        if (!hit) {
          notes.push(`I couldn't find "${op.name ?? "that activity"}" in the plan.`);
          break;
        }
        trip.days[hit.dayIndex].activities.splice(hit.index, 1);
        trip.days[hit.dayIndex].legs = [];
        changes.push(`Removed "${hit.activity.name}" from day ${trip.days[hit.dayIndex].dayNumber}.`);
        break;
      }

      case "add_activity": {
        const di = trip.days.findIndex((d) => d.dayNumber === op.dayNumber);
        if (di < 0) {
          notes.push(`There's no day ${op.dayNumber} in this trip.`);
          break;
        }
        let cand: PlaceCandidate | null | undefined = op.candidateId ? pool.find((c) => c.id === op.candidateId) : undefined;
        if (!cand && op.name) cand = await matchPlaceByName(op.name, trip.destination, profile, pool);
        let act: Activity;
        if (cand) {
          act = activityFromCandidate(cand, req(), {
            category: op.category,
            durationMinutes: op.durationMinutes,
            costPerPersonINR: op.estimatedCostPerPerson != null ? toINR(op.estimatedCostPerPerson, req().currency) : undefined,
            description: op.description,
          });
        } else if (op.name) {
          const near = dayCenter(trip, di);
          const cat = op.category ?? "leisure";
          act = {
            id: uid("act"),
            name: op.name,
            category: cat,
            startTime: "15:00",
            durationMinutes: op.durationMinutes ?? 75,
            estimatedCost: groupCost(toINR(op.estimatedCostPerPerson ?? 0, req().currency), req().travelers, req().currency),
            description: op.description ?? "Added from your request.",
            placeId: null,
            placeSource: "unmatched",
            latitude: near.latitude,
            longitude: near.longitude,
            hoursNote: HOURS_NOTE,
            slot: "afternoon",
          };
          notes.push(`"${op.name}" couldn't be matched to a verified place, so I placed it near the rest of day ${op.dayNumber}. Please double-check it.`);
        } else {
          notes.push("I didn't have enough detail to add that.");
          break;
        }
        const idx = op.position ? Math.min(Math.max(0, op.position - 1), trip.days[di].activities.length) : defaultInsertIndex(trip.days[di].activities, act.slot);
        trip.days[di].activities.splice(idx, 0, act);
        trip.days[di].legs = [];
        protect.add(act.id);
        changes.push(`Added "${act.name}" to day ${op.dayNumber}.`);
        break;
      }

      case "replace_activity": {
        const hit = findActivity(trip, op);
        if (!hit) {
          notes.push(`I couldn't find "${op.name ?? "that activity"}" to replace.`);
          break;
        }
        let cand: PlaceCandidate | null | undefined = op.candidateId ? pool.find((c) => c.id === op.candidateId) : undefined;
        if (!cand && op.withName) cand = await matchPlaceByName(op.withName, trip.destination, profile, pool);
        if (!cand) {
          cand = pickReplacement(pool, trip, hit.activity, hit.dayIndex, { category: op.withCategory, cheaper: op.cheaper, steer: op.withName ? [op.withName.toLowerCase()] : [] });
        }
        if (!cand) {
          notes.push(op.cheaper ? `I couldn't find a noticeably cheaper alternative to "${hit.activity.name}" that fits nearby.` : `I couldn't find a good replacement for "${hit.activity.name}".`);
          break;
        }
        const next = activityFromCandidate(cand, req(), { slot: hit.activity.slot, startTime: hit.activity.startTime });
        trip.days[hit.dayIndex].activities[hit.index] = next;
        trip.days[hit.dayIndex].legs = [];
        protect.add(next.id);
        changes.push(`Replaced "${hit.activity.name}" with "${next.name}" on day ${trip.days[hit.dayIndex].dayNumber}.`);
        break;
      }

      case "move_activity": {
        const hit = findActivity(trip, op);
        const to = trip.days.findIndex((d) => d.dayNumber === op.toDay);
        if (!hit || to < 0) {
          notes.push(`I couldn't move that — check the activity name and day number.`);
          break;
        }
        const [act] = trip.days[hit.dayIndex].activities.splice(hit.index, 1);
        trip.days[hit.dayIndex].legs = [];
        const idx = op.toIndex ? Math.min(Math.max(0, op.toIndex - 1), trip.days[to].activities.length) : defaultInsertIndex(trip.days[to].activities, act.slot);
        trip.days[to].activities.splice(idx, 0, act);
        trip.days[to].legs = [];
        protect.add(act.id);
        changes.push(`Moved "${act.name}" to day ${op.toDay}.`);
        break;
      }

      case "regenerate_day": {
        if (!trip.days.some((d) => d.dayNumber === op.dayNumber)) {
          notes.push(`There's no day ${op.dayNumber} in this trip.`);
          break;
        }
        trip = await regenerateDays(trip, [op.dayNumber], op.focus);
        notes.push(...trip.validation.revisions);
        changes.push(`Rebuilt day ${op.dayNumber}${op.focus ? ` (${op.focus})` : ""} with fresh places, keeping the other days.`);
        break;
      }

      case "regenerate_trip": {
        trip = await regenerateDays(trip, trip.days.map((d) => d.dayNumber), op.focus);
        notes.push(...trip.validation.revisions);
        changes.push(`Rebuilt the whole itinerary${op.focus ? ` (${op.focus})` : ""}.`);
        break;
      }

      case "update_preferences": {
        if (op.budget && op.budget !== trip.request.budget) {
          changes.push(`Budget changed from ${formatMoney(trip.request.budget, trip.request.currency)} to ${formatMoney(op.budget, trip.request.currency)}.`);
          trip.request.budget = Math.round(op.budget);
          }
        if (op.travelStyle && op.travelStyle !== trip.request.travelStyle) {
          const before = trip.request.travelStyle;
          trip.request.travelStyle = op.travelStyle;
          const cap = TRAVEL_STYLES.find((s) => s.id === op.travelStyle)!.maxPerDay - 1;
          const used = usedSet(trip);
          trip.days.forEach((d, di) => {
            const sights = sightsOf(d);
            if (sights.length > cap) {
              const removable = sights.filter((a) => !protect.has(a.id) && a.slot !== "evening").reverse().slice(0, sights.length - cap);
              removable.forEach((r) => (d.activities = d.activities.filter((a) => a.id !== r.id)));
              if (removable.length) changes.push(`Trimmed day ${d.dayNumber} to ${cap} sights for a ${op.travelStyle} pace.`);
            } else if (sights.length < cap && op.travelStyle === "packed") {
              const add = pickReplacement(pool.filter((c) => c.category !== "food" && c.category !== "cafe"), trip, sights[0] ?? d.activities[0], di, {});
              if (add && !isUsed(used, add)) {
                const act = activityFromCandidate(add, trip.request);
                d.activities.splice(defaultInsertIndex(d.activities, act.slot), 0, act);
                used.add(normalizeName(add.name));
                changes.push(`Added "${add.name}" to day ${d.dayNumber} for a faster pace.`);
              }
            }
            d.legs = [];
          });
          changes.push(`Pace changed from ${before} to ${op.travelStyle}.`);
          }
        if (op.addInterests?.length || op.removeInterests?.length) {
          const set = new Set(trip.request.interests);
          op.addInterests?.forEach((i) => set.add(i));
          op.removeInterests?.forEach((i) => set.delete(i));
          trip.request.interests = Array.from(set).slice(0, 14);
          changes.push("Updated your interests.");
        }
        if (op.transport && op.transport !== trip.request.transport) {
          trip.request.transport = op.transport;
          trip.days.forEach((d) => (d.legs = []));
          changes.push(`Local transport set to ${op.transport}.`);
          }
        if (op.accommodation && op.accommodation !== trip.request.accommodation) {
          const label = ACCOMMODATION_TIERS.find((t) => t.id === op.accommodation)?.label ?? op.accommodation;
          trip.request.accommodation = op.accommodation;
          trip.stays = await discoverStays(trip.destination, profile, trip.request);
          changes.push(`Accommodation tier changed to ${label.toLowerCase()}.`);
          }
        break;
      }
    }
  }

  trip = await recalculateTrip(trip, { protect, pool });
  // recalculateTrip resets revisions first, so what's left are the automatic corrections just made.
  notes.push(...trip.validation.revisions.filter((r) => !notes.includes(r)));
  trip.updatedAt = new Date().toISOString();
  return { trip, changes, notes };
}
