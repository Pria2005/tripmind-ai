/**
 * Budget estimation (FR-08). Every figure is an ESTIMATE built from transparent assumptions that are
 * returned with the result and shown to the user.
 */
import { ACCOMMODATION_TIERS } from "./constants";
import { findDestination } from "./data/destinations";
import { formatMoney, fromINR, roundMoney } from "./format";
import type { BudgetBreakdown, TransportMode, TripDay, TripRequest } from "@/types/trip";

const MEAL_BASELINE_INR: Record<TripRequest["accommodation"], number> = {
  budget: 450,
  comfort: 700,
  boutique: 1100,
  luxury: 1900,
};

interface TransportCostModel {
  perKm: number;
  dayMin: number;
  perVehicle: boolean;
}
const TRANSPORT: Record<TransportMode, TransportCostModel> = {
  cab: { perKm: 14, dayMin: 1800, perVehicle: true },
  "self-drive": { perKm: 8, dayMin: 1200, perVehicle: true },
  public: { perKm: 3, dayMin: 80, perVehicle: false },
  walk: { perKm: 0, dayMin: 0, perVehicle: false },
};

export function nightsFor(days: TripDay[]): number {
  return Math.max(0, days.length - 1);
}

export function computeBudget(days: TripDay[], req: TripRequest, destinationSlug?: string | null): BudgetBreakdown {
  const mult = (destinationSlug && findDestination(destinationSlug)?.priceMultiplier) || 1;
  const tier = ACCOMMODATION_TIERS.find((t) => t.id === req.accommodation)!;
  const nights = nightsFor(days);
  const rooms = Math.max(1, Math.ceil(req.travelers / 2));
  const conv = (inr: number) => fromINR(inr, req.currency);

  const accommodation = conv(tier.nightlyINR * mult * nights * rooms);

  // Food: planned meals/cafés + an allowance for the meals and snacks that aren't in the itinerary.
  const plannedFood = days.flatMap((d) => d.activities).filter((a) => a.category === "food" || a.category === "cafe").reduce((s, a) => s + a.estimatedCost, 0);
  const baseline = conv(MEAL_BASELINE_INR[req.accommodation] * req.travelers * days.length);
  const food = plannedFood + baseline * 0.45;

  // Transport: local travel only
  const model = TRANSPORT[req.transport];
  const vehicles = Math.max(1, Math.ceil(req.travelers / 4));
  let transportINR = 0;
  for (const d of days) {
    const km = d.legs.reduce((s, l) => s + l.distanceMeters, 0) / 1000;
    if (req.transport === "walk") {
      const autoKm = d.legs.filter((l) => l.distanceMeters > 2000).reduce((s, l) => s + l.distanceMeters / 1000, 0);
      transportINR += autoKm * 18 * vehicles;
    } else if (model.perVehicle) {
      const perDay = req.transport === "cab" ? Math.max(model.dayMin, km * model.perKm) : model.dayMin + km * model.perKm;
      transportINR += perDay * vehicles;
    } else {
      transportINR += (Math.max(model.dayMin, km * model.perKm * 1.4)) * req.travelers;
    }
  }
  const transport = conv(transportINR);

  const activities = days
    .flatMap((d) => d.activities)
    .filter((a) => a.category !== "food" && a.category !== "cafe")
    .reduce((s, a) => s + a.estimatedCost, 0);

  const subtotal = accommodation + food + transport + activities;
  const misc = subtotal * 0.06;

  const r = (n: number) => roundMoney(n, req.currency);
  const parts = {
    accommodation: r(accommodation),
    food: r(food),
    transport: r(transport),
    activities: r(activities),
    misc: r(misc),
  };
  const total = parts.accommodation + parts.food + parts.transport + parts.activities + parts.misc;
  const ratio = total / Math.max(1, req.budget);
  const status: BudgetBreakdown["status"] = ratio > 1 ? "over" : ratio > 0.92 ? "tight" : "within";

  const assumptions = [
    `${nights} night${nights === 1 ? "" : "s"} × ${rooms} room${rooms === 1 ? "" : "s"} at about ${formatMoney(
      r(conv(tier.nightlyINR * mult)),
      req.currency
    )} per room per night (${tier.label.toLowerCase()} tier).`,
    "Food = planned meals and cafés plus an allowance for other meals and snacks.",
    `Transport covers local travel only (${req.transport === "cab" ? "cab with driver, day rate or per-km, whichever is higher" : req.transport === "self-drive" ? "rental plus fuel" : req.transport === "public" ? "local buses and autos" : "occasional autos for longer legs"}). Getting to and from ${"the destination"} is not included.`,
    "Activities include entry fees and guided experiences at typical prices.",
    "Miscellaneous adds 6% for tips, small purchases and surprises.",
    req.currency === "INR" ? "All amounts are estimates, not live prices." : "All amounts are estimates, converted from INR at approximate fixed rates.",
  ];

  return {
    currency: req.currency,
    ...parts,
    total,
    budget: req.budget,
    difference: req.budget - total,
    status,
    isEstimate: true,
    assumptions,
  };
}
