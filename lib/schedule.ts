/**
 * Day scheduling. Activities carry a time-of-day "slot"; the scheduler lays them out in order,
 * adding travel time between stops and never starting an activity before its slot's earliest time.
 * This keeps lunch at lunchtime and sunsets at dusk even after the user reorders things.
 */
import { estimateLeg, hasCoords } from "./geo";
import { fromMinutes, toMinutes } from "./format";
import type { Activity, RouteLeg, TimeSlot, TransportMode, TravelStyle, TripDay } from "@/types/trip";

const SLOT_FLOOR: Record<TimeSlot, number> = {
  morning: 9 * 60,
  lunch: 12 * 60 + 30,
  afternoon: 14 * 60,
  evening: 17 * 60,
  night: 19 * 60 + 30,
};

const DAY_START: Record<TravelStyle, number> = {
  relaxed: 9 * 60 + 30,
  balanced: 9 * 60,
  packed: 8 * 60 + 30,
};

const BUFFER: Record<TravelStyle, number> = { relaxed: 20, balanced: 10, packed: 5 };

export function deriveSlot(a: Pick<Activity, "category" | "startTime">): TimeSlot {
  const h = toMinutes(a.startTime) / 60;
  if (a.category === "nightlife") return "night";
  if (a.category === "food") {
    if (h < 11.5) return "morning";
    if (h < 15.5) return "lunch";
    if (h < 18) return "evening";
    return "night";
  }
  if (a.category === "cafe") {
    if (h < 11.5) return "morning";
    return h < 17 ? "afternoon" : "evening";
  }
  // Sightseeing: daytime stops before 2pm are unconstrained ("morning" = day start floor).
  if (h < 14) return "morning";
  return h < 17 ? "afternoon" : "evening";
}

export function slotFloor(slot: TimeSlot, style: TravelStyle): number {
  return slot === "morning" ? DAY_START[style] : SLOT_FLOOR[slot];
}

function snap5(n: number): number {
  return Math.ceil(n / 5) * 5;
}

/** Re-time one day. `legs` must be aligned with activities (legs[i]: i -> i+1); missing legs are estimated. */
export function reflowDay(day: TripDay, mode: TransportMode, style: TravelStyle): TripDay {
  const acts = day.activities;
  const legs: RouteLeg[] = [];
  for (let i = 0; i < acts.length - 1; i++) {
    const a = acts[i];
    const b = acts[i + 1];
    const found = day.legs.find((l) => l.fromId === a.id && l.toId === b.id);
    if (found) legs.push(found);
    else if (hasCoords(a) && hasCoords(b)) legs.push(estimateLeg(a, b, mode, a.id, b.id));
    else legs.push({ fromId: a.id, toId: b.id, distanceMeters: 0, durationMinutes: 10, mode, source: "estimate" });
  }

  let cursor = 0;
  const timed = acts.map((a, i) => {
    const slot = a.slot ?? deriveSlot(a);
    const floor = slotFloor(slot, style);
    let start: number;
    if (i === 0) start = floor;
    else start = Math.max(cursor + legs[i - 1].durationMinutes + BUFFER[style], floor);
    start = snap5(start);
    cursor = start + a.durationMinutes;
    return { ...a, slot, startTime: fromMinutes(start) };
  });
  return { ...day, activities: timed, legs };
}

export function dayEndMinutes(day: TripDay): number {
  const last = day.activities[day.activities.length - 1];
  return last ? toMinutes(last.startTime) + last.durationMinutes : 0;
}

export function dayTravelMinutes(day: TripDay): number {
  return day.legs.reduce((s, l) => s + l.durationMinutes, 0);
}
