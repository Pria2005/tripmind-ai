/**
 * Core domain types for TripMind AI.
 * These are shared by the API layer, the planner services and the UI.
 */

export type Currency = "INR" | "USD" | "EUR" | "GBP" | "AED" | "SGD" | "THB" | "AUD";

export type TravelStyle = "relaxed" | "balanced" | "packed";
export type TransportMode = "cab" | "self-drive" | "public" | "walk";
export type AccommodationTier = "budget" | "comfort" | "boutique" | "luxury";
export type FoodPreference = "any" | "vegetarian" | "vegan" | "non-vegetarian" | "seafood";

export type ActivityCategory =
  | "nature"
  | "culture"
  | "history"
  | "adventure"
  | "food"
  | "cafe"
  | "shopping"
  | "wellness"
  | "nightlife"
  | "viewpoint"
  | "leisure"
  | "transit";

/** Where a place record came from. "unmatched" = the model suggested it but no provider record was found. */
export type PlaceSource = "google" | "osm" | "curated" | "unmatched";

export interface TripRequest {
  destination: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  travelers: number;
  budget: number; // total trip budget for the whole group, in `currency`
  currency: Currency;
  interests: string[];
  travelStyle: TravelStyle;
  foodPreference: FoodPreference;
  transport: TransportMode;
  accommodation: AccommodationTier;
  notes?: string;
}

export interface DestinationInfo {
  name: string;
  region?: string;
  country?: string;
  latitude: number;
  longitude: number;
  placeId?: string | null;
  /** curated slug when the destination exists in the built-in knowledge base */
  slug?: string | null;
}

export interface Activity {
  id: string;
  name: string;
  category: ActivityCategory;
  startTime: string; // HH:mm (24h)
  durationMinutes: number;
  /** Estimated cost for the whole travelling group, in trip currency. */
  estimatedCost: number;
  description: string;
  tip?: string;
  /** Verified provider (Google) place id. Never fabricated; null when not matched. */
  placeId: string | null;
  placeSource: PlaceSource;
  address?: string;
  latitude: number | null;
  longitude: number | null;
  rating?: number | null;
  ratingCount?: number | null;
  mapsUrl?: string;
  /** Short note shown in the UI because hours/prices are never presented as verified. */
  hoursNote?: string;
  /** titles of knowledge docs that grounded this activity */
  groundedIn?: string[];
  /** Time-of-day slot. Used by the scheduler so that reordering keeps lunch at lunchtime, sunsets at dusk, etc. */
  slot?: TimeSlot;
  /** True for flexible "pick a good local spot" meal stops that are not tied to one venue. */
  generic?: boolean;
}

export type TimeSlot = "morning" | "lunch" | "afternoon" | "evening" | "night";

export interface RouteLeg {
  fromId: string;
  toId: string;
  distanceMeters: number;
  durationMinutes: number;
  mode: TransportMode;
  /** "google" = Routes API result, "estimate" = local straight-line estimate */
  source: "google" | "estimate";
}

export interface TripDay {
  dayNumber: number;
  date: string; // YYYY-MM-DD
  title: string;
  summary?: string;
  activities: Activity[];
  /** legs[i] connects activities[i] -> activities[i+1] */
  legs: RouteLeg[];
}

export interface BudgetBreakdown {
  currency: Currency;
  accommodation: number;
  food: number;
  transport: number;
  activities: number;
  misc: number;
  total: number;
  budget: number;
  /** budget - total (negative = over budget) */
  difference: number;
  status: "within" | "tight" | "over";
  isEstimate: true;
  assumptions: string[];
}

export interface StaySuggestion {
  id: string;
  name: string;
  area?: string;
  tier: AccommodationTier;
  pricePerNight: number; // estimated per room, trip currency
  latitude: number | null;
  longitude: number | null;
  placeId: string | null;
  placeSource: PlaceSource;
  rating?: number | null;
  note?: string;
  mapsUrl?: string;
}

export interface KnowledgeRef {
  id: string;
  title: string;
  source: string;
  snippet: string;
  score?: number;
}

export interface WeatherDay {
  date: string;
  minC: number;
  maxC: number;
  rainChance: number | null;
  summary: string;
}

export type IssueSeverity = "error" | "warning" | "info";

export type IssueCode =
  | "BUDGET_OVERRUN"
  | "BUDGET_TIGHT"
  | "UNMATCHED_PLACE"
  | "DUPLICATE_ACTIVITY"
  | "EXCESSIVE_TRAVEL"
  | "SCHEDULE_CONFLICT"
  | "OVERLOADED_DAY"
  | "EMPTY_DAY"
  | "LATE_NIGHT"
  | "EARLY_START"
  | "FAR_FROM_DESTINATION"
  | "UNVERIFIED_DETAILS";

export interface ValidationIssue {
  code: IssueCode;
  severity: IssueSeverity;
  message: string;
  dayNumber?: number;
  activityId?: string;
}

export interface ValidationReport {
  passed: boolean;
  issues: ValidationIssue[];
  /** Human-readable list of automatic corrections applied by the self-correction loop. */
  revisions: string[];
  checkedAt: string;
}

export interface TripMeta {
  engine: "openai" | "demo";
  model?: string;
  placesProvider: "google" | "osm" | "curated";
  routesProvider: "google" | "estimate";
  ragMode: "supabase-pgvector" | "local-index";
  embeddingModel: string;
  latencyMs: number;
  generatedAt: string;
  warnings: string[];
}

export interface Trip {
  id: string;
  status: "draft" | "saved";
  title: string;
  request: TripRequest;
  destination: DestinationInfo;
  overview: string;
  bestTimeNote?: string;
  days: TripDay[];
  stays: StaySuggestion[];
  budget: BudgetBreakdown;
  tips: string[];
  sources: KnowledgeRef[];
  weather: WeatherDay[];
  validation: ValidationReport;
  meta: TripMeta;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  /** summaries of itinerary edits that this assistant turn applied */
  changes?: string[];
  suggestions?: string[];
}

/** A discovered place that the planner may put in an itinerary. */
export interface PlaceCandidate {
  id: string; // internal candidate key, e.g. "g:ChIJ..." or "c:coorg-abbey-falls"
  placeId: string | null; // verified Google place id or null
  source: Exclude<PlaceSource, "unmatched">;
  name: string;
  category: ActivityCategory;
  address?: string;
  latitude: number;
  longitude: number;
  rating?: number | null;
  ratingCount?: number | null;
  /** 0 (free) .. 4 (very expensive) when known */
  priceLevel?: number | null;
  tags: string[];
  typicalDurationMinutes: number;
  /** per person, in INR (converted to trip currency by the planner) */
  costPerPersonINR: number;
  description: string;
  bestTime: "morning" | "afternoon" | "evening" | "any";
  tip?: string;
  mapsUrl?: string;
  /** marks places that are far from the destination hub (day-trip distance) */
  farAway?: boolean;
}

/** Edits the assistant (or the UI) can apply to a trip. Applied by deterministic code, then validated. */
export type TripOperation =
  | { type: "remove_activity"; activityId?: string; name?: string }
  | {
      type: "add_activity";
      dayNumber: number;
      position?: number;
      candidateId?: string;
      name?: string;
      category?: ActivityCategory;
      durationMinutes?: number;
      estimatedCostPerPerson?: number;
      description?: string;
    }
  | {
      type: "replace_activity";
      activityId?: string;
      name?: string;
      candidateId?: string;
      withName?: string;
      withCategory?: ActivityCategory;
      /** pick a replacement that costs noticeably less */
      cheaper?: boolean;
    }
  | { type: "move_activity"; activityId?: string; name?: string; toDay: number; toIndex?: number }
  | { type: "regenerate_day"; dayNumber: number; focus?: string }
  | { type: "regenerate_trip"; focus?: string }
  | {
      type: "update_preferences";
      budget?: number;
      travelStyle?: TravelStyle;
      addInterests?: string[];
      removeInterests?: string[];
      transport?: TransportMode;
      accommodation?: AccommodationTier;
    };

export interface GenerationProgress {
  stage:
    | "validating"
    | "geocoding"
    | "retrieving"
    | "discovering"
    | "planning"
    | "routing"
    | "validating-plan"
    | "finalizing";
  message: string;
}
