/**
 * Shared types + row builder for the curated destination data files.
 */
import type { AccommodationTier, ActivityCategory, PlaceCandidate } from "@/types/trip";

export interface StayArea {
  id: string;
  name: string;
  area: string;
  tier: AccommodationTier;
  latitude: number;
  longitude: number;
  note: string;
}

export interface DestinationProfile {
  slug: string;
  name: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
  aliases: string[];
  /** multiplier on the generic nightly accommodation rate (hill-station peak vs. metro etc.) */
  priceMultiplier: number;
  bestTimeNote: string;
  tagline: string;
  places: PlaceCandidate[];
  stays: StayArea[];
}

export type Time = "m" | "a" | "e" | "x";
// id, name, category, lat, lng, tags, durationMin, costPerPersonINR, bestTime, description, tip?, far?
export type Row = [string, string, ActivityCategory, number, number, string, number, number, Time, string, string?, boolean?];

const TIME: Record<Time, PlaceCandidate["bestTime"]> = { m: "morning", a: "afternoon", e: "evening", x: "any" };

export function build(slug: string, rows: Row[]): PlaceCandidate[] {
  return rows.map(([id, name, category, latitude, longitude, tags, dur, cost, time, description, tip, far]) => ({
    id: `c:${slug}-${id}`,
    placeId: null,
    source: "curated" as const,
    name,
    category,
    latitude,
    longitude,
    tags: tags.split(" "),
    typicalDurationMinutes: dur,
    costPerPersonINR: cost,
    bestTime: TIME[time],
    description,
    tip,
    farAway: far || false,
  }));
}

