import { z } from "zod";
import { MAX_TRAVELERS, MAX_TRIP_DAYS } from "./constants";
import { cleanText } from "./sanitize";

const currency = z.enum(["INR", "USD", "EUR", "GBP", "AED", "SGD", "THB", "AUD"]);
const category = z.enum([
  "nature",
  "culture",
  "history",
  "adventure",
  "food",
  "cafe",
  "shopping",
  "wellness",
  "nightlife",
  "viewpoint",
  "leisure",
  "transit",
]);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the YYYY-MM-DD date format");
const timeStr = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm");

export function daysBetween(start: string, end: string): number {
  const a = Date.parse(`${start}T00:00:00Z`);
  const b = Date.parse(`${end}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000) + 1;
}

export const tripRequestSchema = z
  .object({
    destination: z.string().min(2, "Where are you going?").max(80).transform((s) => cleanText(s, 80)),
    startDate: dateStr,
    endDate: dateStr,
    travelers: z.coerce.number().int().min(1).max(MAX_TRAVELERS),
    budget: z.coerce.number().min(500, "Budget looks too low").max(100_000_000),
    currency: currency.default("INR"),
    interests: z.array(z.string().max(30)).max(14).default([]),
    travelStyle: z.enum(["relaxed", "balanced", "packed"]).default("balanced"),
    foodPreference: z.enum(["any", "vegetarian", "vegan", "non-vegetarian", "seafood"]).default("any"),
    transport: z.enum(["cab", "self-drive", "public", "walk"]).default("cab"),
    accommodation: z.enum(["budget", "comfort", "boutique", "luxury"]).default("comfort"),
    notes: z
      .string()
      .max(600)
      .optional()
      .transform((s) => (s ? cleanText(s, 600) : undefined)),
  })
  .superRefine((v, ctx) => {
    const n = daysBetween(v.startDate, v.endDate);
    if (Number.isNaN(n) || n < 1) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "End date must be on or after the start date" });
    } else if (n > MAX_TRIP_DAYS) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: `Trips are limited to ${MAX_TRIP_DAYS} days` });
    }
  });

/* ───────────── Itinerary pieces (used to validate trips sent back by the client) ───────────── */

export const activitySchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(160),
  category,
  startTime: timeStr,
  durationMinutes: z.number().int().min(5).max(1440),
  estimatedCost: z.number().min(0).max(100_000_000),
  description: z.string().max(1200).default(""),
  tip: z.string().max(400).optional(),
  placeId: z.string().max(300).nullable().default(null),
  placeSource: z.enum(["google", "osm", "curated", "unmatched"]).default("unmatched"),
  address: z.string().max(300).optional(),
  latitude: z.number().min(-90).max(90).nullable().default(null),
  longitude: z.number().min(-180).max(180).nullable().default(null),
  rating: z.number().min(0).max(5).nullable().optional(),
  ratingCount: z.number().nullable().optional(),
  mapsUrl: z.string().max(500).optional(),
  hoursNote: z.string().max(200).optional(),
  groundedIn: z.array(z.string().max(200)).max(8).optional(),
  slot: z.enum(["morning", "lunch", "afternoon", "evening", "night"]).optional(),
  generic: z.boolean().optional(),
});

const legSchema = z.object({
  fromId: z.string(),
  toId: z.string(),
  distanceMeters: z.number().min(0),
  durationMinutes: z.number().min(0),
  mode: z.enum(["cab", "self-drive", "public", "walk"]),
  source: z.enum(["google", "estimate"]),
});

const daySchema = z.object({
  dayNumber: z.number().int().min(1).max(MAX_TRIP_DAYS),
  date: dateStr,
  title: z.string().max(160),
  summary: z.string().max(800).optional(),
  activities: z.array(activitySchema).max(14),
  legs: z.array(legSchema).max(14).default([]),
});

const staySchema = z.object({
  id: z.string(),
  name: z.string().max(200),
  area: z.string().max(200).optional(),
  tier: z.enum(["budget", "comfort", "boutique", "luxury"]),
  pricePerNight: z.number().min(0),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  placeId: z.string().nullable(),
  placeSource: z.enum(["google", "osm", "curated", "unmatched"]),
  rating: z.number().nullable().optional(),
  note: z.string().max(400).optional(),
  mapsUrl: z.string().max(500).optional(),
});

const budgetSchema = z.object({
  currency,
  accommodation: z.number(),
  food: z.number(),
  transport: z.number(),
  activities: z.number(),
  misc: z.number(),
  total: z.number(),
  budget: z.number(),
  difference: z.number(),
  status: z.enum(["within", "tight", "over"]),
  isEstimate: z.literal(true),
  assumptions: z.array(z.string().max(300)).max(20),
});

const issueSchema = z.object({
  code: z.string().max(40),
  severity: z.enum(["error", "warning", "info"]),
  message: z.string().max(500),
  dayNumber: z.number().optional(),
  activityId: z.string().optional(),
});

export const tripSchema = z.object({
  id: z.string().min(1).max(80),
  status: z.enum(["draft", "saved"]),
  title: z.string().max(200),
  request: z.any().transform((v, ctx) => {
    const r = tripRequestSchema.safeParse(v);
    if (!r.success) {
      ctx.addIssue({ code: "custom", message: "Invalid trip request" });
      return z.NEVER;
    }
    return r.data;
  }),
  destination: z.object({
    name: z.string().max(200),
    region: z.string().max(200).optional(),
    country: z.string().max(200).optional(),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    placeId: z.string().nullable().optional(),
    slug: z.string().nullable().optional(),
  }),
  overview: z.string().max(4000),
  bestTimeNote: z.string().max(1000).optional(),
  days: z.array(daySchema).min(1).max(MAX_TRIP_DAYS),
  stays: z.array(staySchema).max(8).default([]),
  budget: budgetSchema,
  tips: z.array(z.string().max(500)).max(20).default([]),
  sources: z
    .array(
      z.object({
        id: z.string(),
        title: z.string().max(200),
        source: z.string().max(300),
        snippet: z.string().max(800),
        score: z.number().optional(),
      })
    )
    .max(30)
    .default([]),
  weather: z
    .array(
      z.object({
        date: z.string(),
        minC: z.number(),
        maxC: z.number(),
        rainChance: z.number().nullable(),
        summary: z.string().max(120),
      })
    )
    .max(20)
    .default([]),
  validation: z.object({
    passed: z.boolean(),
    issues: z.array(issueSchema).max(60),
    revisions: z.array(z.string().max(500)).max(40),
    checkedAt: z.string(),
  }),
  meta: z.object({
    engine: z.enum(["openai", "demo"]),
    model: z.string().optional(),
    placesProvider: z.enum(["google", "osm", "curated"]),
    routesProvider: z.enum(["google", "estimate"]),
    ragMode: z.enum(["supabase-pgvector", "local-index"]),
    embeddingModel: z.string(),
    latencyMs: z.number(),
    generatedAt: z.string(),
    warnings: z.array(z.string().max(300)).max(20),
  }),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/* ───────────── LLM output (itinerary generation) ───────────── */

export const llmActivitySchema = z.object({
  candidateId: z.string().nullable().optional(),
  name: z.string().min(1).max(160),
  category,
  startTime: timeStr,
  durationMinutes: z.coerce.number().int().min(10).max(720),
  estimatedCostPerPerson: z.coerce.number().min(0).max(1_000_000),
  description: z.string().max(600),
  tip: z.string().max(300).nullable().optional(),
});

export const llmItinerarySchema = z.object({
  title: z.string().max(160),
  overview: z.string().max(1500),
  bestTimeNote: z.string().max(600).nullable().optional(),
  tips: z.array(z.string().max(300)).max(10).default([]),
  days: z
    .array(
      z.object({
        dayNumber: z.coerce.number().int().min(1),
        title: z.string().max(120),
        summary: z.string().max(400).nullable().optional(),
        activities: z.array(llmActivitySchema).min(1).max(8),
      })
    )
    .min(1)
    .max(MAX_TRIP_DAYS),
});
export type LlmItinerary = z.infer<typeof llmItinerarySchema>;

/* ───────────── Chat ───────────── */

export const chatRequestSchema = z.object({
  message: z.string().min(1).max(1000).transform((s) => cleanText(s, 1000)),
  trip: tripSchema,
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000),
      })
    )
    .max(20)
    .default([]),
});

export const llmChatSchema = z.object({
  reply: z.string().max(2500),
  operations: z.array(z.record(z.any())).max(8).default([]),
  suggestions: z.array(z.string().max(120)).max(4).default([]),
});

export const placesQuerySchema = z.object({
  q: z.string().min(2).max(120).transform((s) => cleanText(s, 120)),
  near: z.string().max(80).optional(),
  category: z.string().max(30).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
});

export const routesRequestSchema = z.object({
  mode: z.enum(["cab", "self-drive", "public", "walk"]).default("cab"),
  points: z
    .array(
      z.object({
        id: z.string().max(80),
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
      })
    )
    .min(2)
    .max(14),
});

export const ragRequestSchema = z.object({
  query: z.string().min(2).max(300).transform((s) => cleanText(s, 300)),
  destination: z.string().max(80).optional(),
  topK: z.coerce.number().int().min(1).max(12).default(5),
});
