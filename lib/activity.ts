import { uid } from "./api";
import { fromINR, roundMoney } from "./format";
import type { Activity, ActivityCategory, Currency, PlaceCandidate, TimeSlot, TripRequest } from "@/types/trip";

export const HOURS_NOTE = "Hours and prices are estimates — confirm before you go.";

export function slotFromBestTime(c: Pick<PlaceCandidate, "bestTime" | "category">): TimeSlot {
  if (c.category === "nightlife") return "night";
  switch (c.bestTime) {
    case "morning":
      return "morning";
    case "evening":
      return "evening";
    case "afternoon":
      return "afternoon";
    default:
      return c.category === "food" ? "lunch" : "afternoon";
  }
}

export function groupCost(costPerPersonINR: number, travelers: number, currency: Currency): number {
  return roundMoney(fromINR(costPerPersonINR * travelers, currency), currency);
}

export function activityFromCandidate(
  c: PlaceCandidate,
  req: Pick<TripRequest, "travelers" | "currency">,
  over?: {
    slot?: TimeSlot;
    startTime?: string;
    durationMinutes?: number;
    costPerPersonINR?: number;
    description?: string;
    tip?: string;
    category?: ActivityCategory;
  }
): Activity {
  return {
    id: uid("act"),
    name: c.name,
    category: over?.category ?? c.category,
    startTime: over?.startTime ?? "09:00",
    durationMinutes: over?.durationMinutes ?? c.typicalDurationMinutes,
    estimatedCost: groupCost(over?.costPerPersonINR ?? c.costPerPersonINR, req.travelers, req.currency),
    description: over?.description || c.description,
    tip: over?.tip ?? c.tip,
    placeId: c.placeId,
    placeSource: c.source,
    address: c.address,
    latitude: c.latitude,
    longitude: c.longitude,
    rating: c.rating ?? null,
    ratingCount: c.ratingCount ?? null,
    mapsUrl: c.mapsUrl,
    hoursNote: HOURS_NOTE,
    slot: over?.slot ?? slotFromBestTime(c),
  };
}

const TIER_MEAL_FACTOR: Record<TripRequest["accommodation"], number> = { budget: 0.8, comfort: 1, boutique: 1.5, luxury: 2.2 };

/** A flexible meal stop not tied to one venue, placed next to the day's other stops. */
export function genericMeal(
  kind: "lunch" | "dinner" | "cafe",
  near: { latitude: number; longitude: number } | null,
  req: Pick<TripRequest, "travelers" | "currency" | "foodPreference" | "accommodation">,
  destName: string
): Activity {
  const pref = req.foodPreference === "any" ? "" : `${req.foodPreference} `;
  const base = kind === "cafe" ? 260 : kind === "lunch" ? 380 : 480;
  const names = {
    lunch: `Lunch at a well-reviewed local ${pref}restaurant`,
    dinner: `Dinner at a local ${pref}restaurant`,
    cafe: `Café break — local coffee and snacks`,
  };
  return {
    id: uid("act"),
    name: names[kind],
    category: kind === "cafe" ? "cafe" : "food",
    startTime: kind === "lunch" ? "13:00" : kind === "dinner" ? "20:00" : "16:00",
    durationMinutes: kind === "cafe" ? 45 : 70,
    estimatedCost: groupCost(base * TIER_MEAL_FACTOR[req.accommodation], req.travelers, req.currency),
    description: `Pick a highly rated ${pref}spot near your last stop in ${destName}; ask your host for a local recommendation.`,
    placeId: null,
    placeSource: "unmatched",
    latitude: near?.latitude ?? null,
    longitude: near?.longitude ?? null,
    hoursNote: HOURS_NOTE,
    slot: kind === "lunch" ? "lunch" : kind === "dinner" ? "night" : "afternoon",
    generic: true,
  };
}
