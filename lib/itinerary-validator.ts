/**
 * Itinerary validation & self-correction (FR-13).
 *
 *  validateTrip      – pure checks; returns issues (budget, unmatched places, duplicates, excessive
 *                      travel, schedule conflicts, overloaded/empty days, late nights, far places).
 *  applyCorrections  – deterministic fixes for what can be fixed; returns human-readable revisions
 *                      that are shown to the user ("we swapped X for Y because…").
 */
import { activityFromCandidate } from "./activity";
import { ACCOMMODATION_TIERS, TRAVEL_STYLES } from "./constants";
import { formatMoney, fromINR, roundMoney, toMinutes } from "./format";
import { centroid, haversineMeters, hasCoords } from "./geo";
import { nameSimilarity } from "./places";
import { normalizeName } from "./sanitize";
import { dayEndMinutes, dayTravelMinutes } from "./schedule";
import type { Activity, PlaceCandidate, Trip, TripDay, ValidationIssue, ValidationReport } from "@/types/trip";

type Validatable = Pick<Trip, "days" | "budget" | "request" | "destination">;

const isMeal = (a: Activity) => a.category === "food" || a.category === "cafe";
export const sightsOf = (d: TripDay) => d.activities.filter((a) => !isMeal(a));

export function maxSightsPerDay(trip: Pick<Trip, "request">): number {
  const base = TRAVEL_STYLES.find((s) => s.id === trip.request.travelStyle)?.maxPerDay ?? 4;
  // style counts "stops" including a lunch; sights alone are one fewer
  return Math.max(2, base - 1 + (trip.request.travelStyle === "packed" ? 1 : 0));
}

export function validateTrip(trip: Validatable, ctx?: { googleEnabled?: boolean }): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const maxSights = maxSightsPerDay(trip);
  const seen = new Map<string, { dayNumber: number; activity: Activity }>();

  for (const day of trip.days) {
    const sights = sightsOf(day);

    if (sights.length === 0) {
      issues.push({ code: "EMPTY_DAY", severity: "warning", dayNumber: day.dayNumber, message: `Day ${day.dayNumber} has no sightseeing planned.` });
    }
    if (sights.length > maxSights + 1) {
      issues.push({
        code: "OVERLOADED_DAY",
        severity: "warning",
        dayNumber: day.dayNumber,
        message: `Day ${day.dayNumber} has ${sights.length} sights, which is a lot for a ${trip.request.travelStyle} pace.`,
      });
    }

    const travel = dayTravelMinutes(day);
    if (travel > 240) {
      issues.push({
        code: "EXCESSIVE_TRAVEL",
        severity: "warning",
        dayNumber: day.dayNumber,
        message: `Day ${day.dayNumber} involves about ${Math.round(travel / 60 * 10) / 10} hours of local travel.`,
      });
    }
    day.legs.forEach((l) => {
      if (l.durationMinutes > 100) {
        const to = day.activities.find((a) => a.id === l.toId);
        issues.push({
          code: "EXCESSIVE_TRAVEL",
          severity: "warning",
          dayNumber: day.dayNumber,
          activityId: to?.id,
          message: `The drive to "${to?.name ?? "the next stop"}" on day ${day.dayNumber} is about ${Math.round(l.durationMinutes)} minutes.`,
        });
      }
    });

    // schedule conflicts
    for (let i = 0; i < day.activities.length - 1; i++) {
      const a = day.activities[i];
      const b = day.activities[i + 1];
      const leg = day.legs.find((l) => l.fromId === a.id && l.toId === b.id);
      const need = toMinutes(a.startTime) + a.durationMinutes + (leg?.durationMinutes ?? 0);
      if (toMinutes(b.startTime) < need - 2) {
        issues.push({
          code: "SCHEDULE_CONFLICT",
          severity: "error",
          dayNumber: day.dayNumber,
          activityId: b.id,
          message: `"${b.name}" starts before you can get there from "${a.name}" on day ${day.dayNumber}.`,
        });
      }
    }

    const end = dayEndMinutes(day);
    if (end > 22 * 60 + 30) {
      issues.push({ code: "LATE_NIGHT", severity: "warning", dayNumber: day.dayNumber, message: `Day ${day.dayNumber} runs until about ${String(Math.floor(end / 60) % 24).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}.` });
    }
    const first = day.activities[0];
    if (first && toMinutes(first.startTime) < 6 * 60 + 30) {
      issues.push({ code: "EARLY_START", severity: "info", dayNumber: day.dayNumber, activityId: first.id, message: `Day ${day.dayNumber} starts very early (${first.startTime}).` });
    }

    for (const a of day.activities) {
      if (a.placeSource === "unmatched" && !a.generic) {
        issues.push({
          code: "UNMATCHED_PLACE",
          severity: "warning",
          dayNumber: day.dayNumber,
          activityId: a.id,
          message: ctx?.googleEnabled
            ? `"${a.name}" couldn't be matched to a verified Google Place — double-check it exists.`
            : `"${a.name}" isn't in our place data — double-check it exists.`,
        });
      }
      if (hasCoords(a)) {
        const dKm = haversineMeters(trip.destination, a) / 1000;
        if (dKm > 120) {
          issues.push({
            code: "FAR_FROM_DESTINATION",
            severity: "warning",
            dayNumber: day.dayNumber,
            activityId: a.id,
            message: `"${a.name}" is about ${Math.round(dKm)} km from ${trip.destination.name}.`,
          });
        }
      }
      if (!a.generic) {
        const key = a.placeId ?? normalizeName(a.name);
        const prior = seen.get(key);
        let dup = prior && prior.activity.id !== a.id;
        if (!dup) {
          for (const [, v] of seen) {
            if (v.activity.id !== a.id && !a.generic && nameSimilarity(v.activity.name, a.name) >= 0.92) {
              dup = true;
              break;
            }
          }
        }
        if (dup) {
          issues.push({
            code: "DUPLICATE_ACTIVITY",
            severity: "warning",
            dayNumber: day.dayNumber,
            activityId: a.id,
            message: `"${a.name}" appears more than once in the trip.`,
          });
        } else {
          seen.set(key, { dayNumber: day.dayNumber, activity: a });
        }
      }
    }
  }

  const b = trip.budget;
  if (b.status === "over") {
    const parts: [string, number][] = [["stay", b.accommodation], ["food", b.food], ["local transport", b.transport], ["activities", b.activities]];
    const biggest = parts.sort((x, y) => y[1] - x[1])[0];
    issues.push({
      code: "BUDGET_OVERRUN",
      severity: "error",
      message: `Estimated total ${formatMoney(b.total, b.currency)} is ${formatMoney(Math.abs(b.difference), b.currency)} over your ${formatMoney(b.budget, b.currency)} budget. The biggest cost is ${biggest[0]} (${formatMoney(biggest[1], b.currency)}) — try a lower stay tier, a shorter trip, fewer paid activities or a higher budget.`,
    });
  } else if (b.status === "tight") {
    issues.push({
      code: "BUDGET_TIGHT",
      severity: "warning",
      message: `Estimated total ${formatMoney(b.total, b.currency)} uses most of your ${formatMoney(b.budget, b.currency)} budget — little room for surprises.`,
    });
  }

  issues.push({
    code: "UNVERIFIED_DETAILS",
    severity: "info",
    message: "Opening hours, ticket prices and availability are estimates and aren't verified. Confirm before you travel.",
  });

  return issues;
}

export function buildReport(issues: ValidationIssue[], revisions: string[]): ValidationReport {
  return {
    passed: !issues.some((i) => i.severity === "error"),
    issues,
    revisions,
    checkedAt: new Date().toISOString(),
  };
}

/* ───────────────────────── corrections ───────────────────────── */

function usedKeys(trip: Pick<Trip, "days">): Set<string> {
  const s = new Set<string>();
  trip.days.forEach((d) =>
    d.activities.forEach((a) => {
      if (a.placeId) s.add(a.placeId);
      s.add(normalizeName(a.name));
    })
  );
  return s;
}

function removeActivity(day: TripDay, id: string) {
  day.activities = day.activities.filter((a) => a.id !== id);
  day.legs = [];
}

/**
 * Apply fixes in place. Returns the list of revisions made (empty if nothing could be fixed).
 * The caller must recompute legs/schedule/budget afterwards and re-validate.
 */
export function applyCorrections(trip: Trip, issues: ValidationIssue[], pool: PlaceCandidate[], protect: Set<string> = new Set()): string[] {
  const rev: string[] = [];
  const req = trip.request;
  const maxSights = maxSightsPerDay(trip);

  // 1. duplicates
  for (const issue of issues.filter((i) => i.code === "DUPLICATE_ACTIVITY" && i.activityId)) {
    const day = trip.days.find((d) => d.dayNumber === issue.dayNumber);
    const act = day?.activities.find((a) => a.id === issue.activityId);
    if (day && act) {
      removeActivity(day, act.id);
      rev.push(`Removed a duplicate visit to "${act.name}" on day ${day.dayNumber}.`);
    }
  }

  // 2. overloaded days -> move to a lighter day, else drop the least essential stop
  for (const day of trip.days) {
    let guard = 0;
    while (sightsOf(day).length > maxSights + 1 && guard++ < 4) {
      const candidates = sightsOf(day).filter((a) => !protect.has(a.id));
      const removable =
        candidates.filter((a) => a.slot !== "evening" && a.slot !== "night").reverse()[0] ?? candidates.slice(-1)[0];
      if (!removable) break;
      const lighter = trip.days.find((d) => d !== day && sightsOf(d).length < maxSights);
      removeActivity(day, removable.id);
      if (lighter) {
        lighter.activities.push(removable);
        lighter.legs = [];
        rev.push(`Moved "${removable.name}" from day ${day.dayNumber} to day ${lighter.dayNumber} to balance the schedule.`);
      } else {
        rev.push(`Dropped "${removable.name}" from day ${day.dayNumber} — the day was overloaded for a ${req.travelStyle} pace.`);
      }
    }
  }

  // 3. excessive travel -> remove the stop that sits furthest from the rest of the day
  for (const issue of issues.filter((i) => i.code === "EXCESSIVE_TRAVEL" && !i.activityId)) {
    const day = trip.days.find((d) => d.dayNumber === issue.dayNumber);
    if (!day) continue;
    const sights = sightsOf(day).filter(hasCoords).filter((a) => !protect.has(a.id));
    if (sights.length < 3) continue;
    const c = centroid(sights)!;
    const far = sights.map((a) => ({ a, d: haversineMeters(c, a as { latitude: number; longitude: number }) })).sort((x, y) => y.d - x.d)[0];
    removeActivity(day, far.a.id);
    rev.push(`Dropped "${far.a.name}" from day ${day.dayNumber} to cut a long stretch of travel.`);
  }

  // 4. late nights
  for (const issue of issues.filter((i) => i.code === "LATE_NIGHT")) {
    const day = trip.days.find((d) => d.dayNumber === issue.dayNumber);
    if (!day || day.activities.length < 3) continue;
    const last = [...day.activities].reverse().find((a) => !isMeal(a) && a.slot !== "night" && !protect.has(a.id));
    if (last && dayEndMinutes(day) > 23 * 60) {
      removeActivity(day, last.id);
      rev.push(`Removed "${last.name}" from day ${day.dayNumber} so the day doesn't run past midnight.`);
    }
  }

  // 5. empty days -> add the best unused nearby candidate
  for (const issue of issues.filter((i) => i.code === "EMPTY_DAY")) {
    const day = trip.days.find((d) => d.dayNumber === issue.dayNumber);
    if (!day) continue;
    const used = usedKeys(trip);
    const cand = pool
      .filter((c) => !isMealCat(c.category) && !used.has(c.placeId ?? "") && !used.has(normalizeName(c.name)) && !c.farAway)
      .sort((a, b) => (b.rating ?? 4) - (a.rating ?? 4))[0];
    if (cand) {
      day.activities.push(activityFromCandidate(cand, req));
      day.legs = [];
      rev.push(`Added "${cand.name}" to day ${day.dayNumber}, which had nothing planned.`);
    }
  }

  // 6. budget overrun
  //    a) big overshoot -> step the lodging tier down (the dominant lever), explain it, re-evaluate next pass
  //    b) otherwise swap pricey stops for cheaper, similar ones; drop only as a last resort
  if (trip.budget.status === "over") {
    const order: Trip["request"]["accommodation"][] = ["budget", "comfort", "boutique", "luxury"];
    const tierIdx = order.indexOf(req.accommodation);
    const overBy = -trip.budget.difference;
    if (tierIdx > 0 && overBy > trip.budget.budget * 0.1) {
      const from = req.accommodation;
      const to = order[tierIdx - 1];
      const factor = (t: Trip["request"]["accommodation"]) => ({ budget: 0.8, comfort: 1, boutique: 1.5, luxury: 2.2 })[t];
      trip.days.forEach((d) =>
        d.activities.forEach((a) => {
          if (a.generic) a.estimatedCost = roundMoney((a.estimatedCost * factor(to)) / factor(from), req.currency);
        })
      );
      req.accommodation = to;
      const label = (t: string) => ACCOMMODATION_TIERS.find((x) => x.id === t)?.label ?? t;
      rev.push(`Stepped your stay down from ${label(from)} to ${label(to)} to move closer to your ${formatMoney(trip.budget.budget, req.currency)} budget.`);
      return rev;
    }

    let swaps = 0;
    const used = usedKeys(trip);
    while (swaps < 2) {
      const all = trip.days.flatMap((d) => d.activities.map((a) => ({ d, a })));
      const priciest = all.filter(({ a }) => !isMeal(a) && a.estimatedCost > 0 && !protect.has(a.id)).sort((x, y) => y.a.estimatedCost - x.a.estimatedCost)[0];
      if (!priciest || priciest.a.estimatedCost < Math.max(300, overBy * 0.12)) break;
      const { d, a } = priciest;
      const conv = (inr: number) => roundMoney(fromINR(inr * req.travelers, req.currency), req.currency);
      const repl = pool
        .filter(
          (c) =>
            !isMealCat(c.category) &&
            !used.has(c.placeId ?? "") &&
            !used.has(normalizeName(c.name)) &&
            conv(c.costPerPersonINR) <= a.estimatedCost * 0.6 &&
            (!c.farAway || (hasCoords(a) && haversineMeters(trip.destination, a) / 1000 > 25))
        )
        .sort((x, y) => Number(y.category === a.category) - Number(x.category === a.category) || (y.rating ?? 4) - (x.rating ?? 4))[0];
      if (repl) {
        const idx = d.activities.findIndex((x) => x.id === a.id);
        const next = activityFromCandidate(repl, req, { slot: a.slot, startTime: a.startTime });
        d.activities[idx] = next;
        d.legs = [];
        used.add(normalizeName(repl.name));
        if (repl.placeId) used.add(repl.placeId);
        rev.push(`Swapped "${a.name}" (${formatMoney(a.estimatedCost, req.currency)}) for "${repl.name}" (${formatMoney(next.estimatedCost, req.currency)}) to get closer to your budget.`);
        swaps++;
      } else if (sightsOf(d).length > 2) {
        removeActivity(d, a.id);
        rev.push(`Dropped "${a.name}" (${formatMoney(a.estimatedCost, req.currency)}) from day ${d.dayNumber} to reduce costs.`);
        swaps++;
      } else break;
    }
  }

  return rev;
}

function isMealCat(c: string) {
  return c === "food" || c === "cafe";
}
