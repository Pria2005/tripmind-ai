/**
 * Built-in planning engine (used when no LLM key is configured, and as the safety net when the model
 * fails). It is deterministic: scores candidates against the traveller's interests, budget and notes,
 * clusters them geographically per day, then orders each day by time-of-day slot and proximity.
 */
import { ACCOMMODATION_TIERS, CURRENCIES } from "./constants";
import { fromINR, fromMinutes } from "./format";
import { haversineMeters, centroid, type LatLng } from "./geo";
import { tokenize } from "./embeddings";
import { normalizeName } from "./sanitize";
import { slotFromBestTime } from "./activity";
import { slotFloor } from "./schedule";
import type { PlanContext, PlanResult } from "./plan-types";
import type { PlaceCandidate, TimeSlot } from "@/types/trip";

const SIGHTS_PER_DAY = { relaxed: 2, balanced: 3, packed: 4 } as const;
const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

export function toINR(amount: number, currency: PlanContext["request"]["currency"]): number {
  const rate = CURRENCIES.find((c) => c.code === currency)?.perINR ?? 1;
  return amount / rate;
}

const isMealCat = (c: PlaceCandidate) => c.category === "food" || c.category === "cafe";

const THEME_TITLES: Record<string, string> = {
  waterfalls: "Waterfalls and green trails",
  nature: "Into the green",
  history: "Forts and old stories",
  culture: "Temples and traditions",
  adventure: "Up and out",
  beaches: "Salt air, slow hours",
  photography: "Chasing good light",
  shopping: "Bazaars and flavours",
  food: "A taste of the place",
  cafes: "Coffee and slow mornings",
  wellness: "Slow and restorative",
  nightlife: "Music and late lights",
  spirituality: "Quiet, sacred places",
  peaceful: "Unhurried and quiet",
};

/** Per-person, per-day INR the traveller can afford for activities (rough, for scoring only). */
export function activityAllowancePerPersonINR(ctx: PlanContext): number {
  const { request, profile } = ctx;
  const tier = ACCOMMODATION_TIERS.find((t) => t.id === request.accommodation)!;
  const days = Math.max(1, ctx.dayNumbers.length);
  const nights = Math.max(0, daysTotal(ctx) - 1);
  const rooms = Math.max(1, Math.ceil(request.travelers / 2));
  const acc = tier.nightlyINR * (profile?.priceMultiplier ?? 1) * nights * rooms;
  const trans = daysTotal(ctx) * (request.transport === "cab" ? 2000 : request.transport === "self-drive" ? 1600 : 150 * request.travelers);
  const budgetINR = toINR(request.budget, request.currency);
  const left = budgetINR - acc - trans;
  if (left <= 0) return 80;
  return Math.max(80, (left * 0.4) / (daysTotal(ctx) * request.travelers)) * (days > 0 ? 1 : 1);
}

function daysTotal(ctx: PlanContext): number {
  const a = Date.parse(`${ctx.request.startDate}T00:00:00Z`);
  const b = Date.parse(`${ctx.request.endDate}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000) + 1;
}

export function scoreCandidate(c: PlaceCandidate, ctx: PlanContext, allowanceINR: number): number {
  const interests = new Set(ctx.request.interests);
  let score = 0;
  c.tags.forEach((t) => {
    if (interests.has(t)) score += 2;
  });
  if (c.category === "food" && interests.has("food")) score += 1.5;
  if (c.category === "cafe" && interests.has("cafes")) score += 1.5;
  if (c.category === "viewpoint" && interests.has("photography")) score += 1;
  if (interests.size === 0) score += 1;
  if (c.rating) score += (c.rating - 4) * 1.5;
  if (c.farAway) score -= 0.8;
  if (!isMealCat(c)) {
    if (c.costPerPersonINR > allowanceINR) score -= 3;
    else if (c.costPerPersonINR > allowanceINR * 0.6) score -= 1.2;
  }
  if (ctx.request.travelStyle === "relaxed" && c.category === "adventure" && !interests.has("adventure")) score -= 1;
  if (ctx.request.travelStyle === "relaxed" && (c.typicalDurationMinutes ?? 0) > 240) score -= 1.2;

  const steer = tokenize(`${ctx.request.notes ?? ""} ${ctx.focus ?? ""}`);
  if (steer.length) {
    const hay = new Set(tokenize(`${c.name} ${c.tags.join(" ")} ${c.category} ${c.description}`));
    let hits = 0;
    steer.forEach((t) => {
      if (hay.has(t)) hits++;
    });
    score += Math.min(3, hits * 1.2);
    if (/\b(calm|quiet|peaceful|slow|relax)/i.test(`${ctx.request.notes ?? ""} ${ctx.focus ?? ""}`) && c.tags.includes("peaceful")) score += 1.5;
    if (/\b(cheap|budget|afford|save)/i.test(ctx.focus ?? "") ) score -= c.costPerPersonINR / 800;
  }
  return score;
}

export function rankedCandidates(ctx: PlanContext): { c: PlaceCandidate; score: number }[] {
  const allowance = activityAllowancePerPersonINR(ctx);
  return ctx.candidates.map((c) => ({ c, score: scoreCandidate(c, ctx, allowance) })).sort((a, b) => b.score - a.score);
}

function distKm(a: LatLng, b: LatLng) {
  return haversineMeters(a, b) / 1000;
}

function nearestOrder<T extends LatLng>(items: T[], from: LatLng | null): T[] {
  const left = items.slice();
  const out: T[] = [];
  let cur = from;
  while (left.length) {
    let bi = 0;
    if (cur) {
      let bd = Infinity;
      left.forEach((it, i) => {
        const d = distKm(cur!, it);
        if (d < bd) {
          bd = d;
          bi = i;
        }
      });
    }
    const [next] = left.splice(bi, 1);
    out.push(next);
    cur = next;
  }
  return out;
}

const keyOf = (c: PlaceCandidate) => c.placeId ?? normalizeName(c.name);

function shortName(n: string): string {
  return n.split(/[,(—–-]/)[0].trim();
}

export function dayTitleFor(items: PlaceCandidate[], interests: string[]): string {
  const counts = new Map<string, number>();
  items.forEach((c) =>
    c.tags.forEach((t) => {
      if (THEME_TITLES[t]) counts.set(t, (counts.get(t) ?? 0) + (interests.includes(t) ? 2 : 1));
    })
  );
  const top = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
  const lead = items[0] ? shortName(items[0].name) : "the area";
  return top ? `${THEME_TITLES[top]} — ${lead}` : `Around ${lead}`;
}

export function planHeuristic(ctx: PlanContext): PlanResult {
  const { request } = ctx;
  const style = request.travelStyle;
  const nSights = SIGHTS_PER_DAY[style];
  const ranked = rankedCandidates(ctx);
  const used = new Set<string>(ctx.exclude ?? []);
  const isUsed = (c: PlaceCandidate) => used.has(keyOf(c)) || used.has(c.id) || used.has(normalizeName(c.name));
  const markUsed = (c: PlaceCandidate) => {
    used.add(keyOf(c));
    used.add(c.id);
    used.add(normalizeName(c.name));
  };

  const sights = ranked.filter((r) => !isMealCat(r.c));
  const meals = ranked.filter((r) => r.c.category === "food");
  const cafes = ranked.filter((r) => r.c.category === "cafe");

  const days: PlanResult["days"] = [];
  const cur = request.currency;
  const perPerson = (c: PlaceCandidate) => Math.round(fromINR(c.costPerPersonINR, cur));

  for (const dayNumber of ctx.dayNumbers) {
    const free = sights.filter((r) => !isUsed(r.c));
    if (!free.length) break;
    const anchor = free[0].c;
    markUsed(anchor);
    const chosen: PlaceCandidate[] = [anchor];

    const nearEnough = (c: PlaceCandidate, limit: number) => distKm(anchor, c) <= limit;
    let pool = free.slice(1).filter((r) => !isUsed(r.c) && nearEnough(r.c, anchor.farAway ? 20 : 18) && !r.c.farAway);
    if (anchor.farAway) pool = free.slice(1).filter((r) => !isUsed(r.c) && nearEnough(r.c, 20));
    if (pool.length < nSights - 1) pool = free.slice(1).filter((r) => !isUsed(r.c) && nearEnough(r.c, 32));
    pool
      .map((r) => ({ r, adj: r.score - distKm(anchor, r.c) * 0.07 }))
      .sort((a, b) => b.adj - a.adj)
      .slice(0, nSights - 1)
      .forEach(({ r }) => {
        chosen.push(r.c);
        markUsed(r.c);
      });
    // if the cluster was thin, fill from the global ranking so the day isn't empty
    if (chosen.length < Math.min(nSights, 2)) {
      for (const r of free.slice(1)) {
        if (chosen.length >= Math.min(nSights, 2)) break;
        if (!isUsed(r.c)) {
          chosen.push(r.c);
          markUsed(r.c);
        }
      }
    }

    // order: bestTime blocks, then nearest-neighbour inside each block
    const rank = (c: PlaceCandidate) => (c.bestTime === "morning" ? 0 : c.bestTime === "any" ? 1 : c.bestTime === "afternoon" ? 2 : 3);
    const blocks: PlaceCandidate[][] = [[], [], [], []];
    chosen.forEach((c) => blocks[rank(c)].push(c));
    let from: LatLng | null = ctx.destination;
    const ordered: PlaceCandidate[] = [];
    blocks.forEach((b) => {
      const o = nearestOrder(b, from);
      ordered.push(...o);
      if (o.length) from = o[o.length - 1];
    });

    const center = centroid(ordered) ?? ctx.destination;
    const pickMeal = (list: { c: PlaceCandidate; score: number }[]) =>
      list
        .filter((r) => !isUsed(r.c) && distKm(center, r.c) < 15)
        .map((r) => ({ r, adj: r.score - distKm(center, r.c) * 0.12 }))
        .sort((a, b) => b.adj - a.adj)[0]?.r.c;

    const activities: PlanResult["days"][number]["activities"] = [];
    const push = (c: PlaceCandidate, slot: TimeSlot, desc?: string) => {
      activities.push({
        candidateId: c.id,
        name: c.name,
        category: c.category,
        startTime: fromMinutes(slotFloor(slot, style)),
        durationMinutes: c.typicalDurationMinutes,
        estimatedCostPerPerson: perPerson(c),
        description: desc || c.description,
        tip: c.tip ?? null,
      });
    };

    // morning sights
    const morning = ordered.filter((c) => rank(c) <= 1);
    const later = ordered.filter((c) => rank(c) >= 2);
    // make sure the day opens in the morning even when everything is "any/afternoon"
    if (!morning.length && later.length) morning.push(later.shift()!);

    morning.forEach((c) => push(c, "morning"));

    // lunch
    const lunch = pickMeal(meals);
    if (lunch) {
      markUsed(lunch);
      push(lunch, "lunch");
    } else {
      activities.push({
        candidateId: null,
        name: `Lunch at a well-reviewed local ${request.foodPreference === "any" ? "" : request.foodPreference + " "}restaurant`.replace("  ", " "),
        category: "food",
        startTime: "13:00",
        durationMinutes: 70,
        estimatedCostPerPerson: Math.round(fromINR(380, cur)),
        description: `Pick a highly rated spot near your last stop; ask your host for a local recommendation.`,
        tip: null,
      });
    }

    // afternoon sights, optional cafe, evening sights
    const afternoon = later.filter((c) => rank(c) === 2);
    const evening = later.filter((c) => rank(c) === 3);
    afternoon.forEach((c) => push(c, "afternoon"));

    if (style !== "packed" || ctx.request.interests.includes("cafes")) {
      const cafe = pickMeal(cafes);
      if (cafe && (ctx.request.interests.includes("cafes") || style === "relaxed")) {
        markUsed(cafe);
        push(cafe, "afternoon");
      }
    }
    evening.forEach((c) => push(c, c.category === "nightlife" ? "night" : "evening"));

    // dinner
    const dinner = pickMeal(meals);
    if (dinner) {
      markUsed(dinner);
      push(dinner, "night");
    } else {
      activities.push({
        candidateId: null,
        name: `Dinner at a local ${request.foodPreference === "any" ? "" : request.foodPreference + " "}restaurant`.replace("  ", " "),
        category: "food",
        startTime: "20:00",
        durationMinutes: 70,
        estimatedCostPerPerson: Math.round(fromINR(480, cur)),
        description: "Choose a place near where you're staying and try a regional dish.",
        tip: null,
      });
    }

    days.push({
      dayNumber,
      title: dayTitleFor(ordered, request.interests),
      summary: `Anchored around ${shortName(anchor.name)}${evening.length ? ", finishing with a golden-hour stop" : ""}.`,
      activities,
    });
  }

  const nDays = daysTotal(ctx);
  const adj = style === "relaxed" ? "unhurried" : style === "packed" ? "action-packed" : "well-paced";
  const interestText = request.interests.length ? request.interests.slice(0, 4).join(", ") : "the highlights";
  const destShort = shortName(ctx.destination.name);
  return {
    title: `${WORDS[Math.min(nDays, 10)]} ${adj} days in ${destShort}`,
    overview: `${ctx.profile?.tagline ? ctx.profile.tagline + ". " : ""}This ${style} ${nDays}-day plan for ${request.travelers} ${request.travelers === 1 ? "traveller" : "travellers"} leans into ${interestText}, groups nearby places together to keep travel short, and keeps meals and slower moments in the day.`,
    bestTimeNote: ctx.profile?.bestTimeNote ?? null,
    tips: [],
    days,
  };
}
