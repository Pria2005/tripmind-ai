import type { ActivityCategory, PlaceCandidate } from "@/types/trip";

/** Typical visit length, per-person cost (INR) and best time of day per category. Used when a provider has no better data. */
export const DURATION: Record<ActivityCategory, number> = {
  food: 75,
  cafe: 50,
  nature: 105,
  culture: 75,
  history: 90,
  viewpoint: 50,
  adventure: 180,
  wellness: 90,
  shopping: 90,
  nightlife: 120,
  leisure: 90,
  transit: 30,
};

export const BASE_COST_INR: Record<ActivityCategory, number> = {
  food: 450,
  cafe: 280,
  nature: 60,
  culture: 80,
  history: 200,
  viewpoint: 30,
  adventure: 1200,
  wellness: 1500,
  shopping: 500,
  nightlife: 1000,
  leisure: 100,
  transit: 0,
};

export const BEST_TIME: Record<ActivityCategory, PlaceCandidate["bestTime"]> = {
  food: "any",
  cafe: "any",
  nature: "morning",
  culture: "afternoon",
  history: "morning",
  viewpoint: "evening",
  adventure: "morning",
  wellness: "evening",
  shopping: "evening",
  nightlife: "evening",
  leisure: "afternoon",
  transit: "any",
};

