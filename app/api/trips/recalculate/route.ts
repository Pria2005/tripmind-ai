import { z } from "zod";
import { enforceRateLimit, errorResponse, json, parseJson } from "@/lib/api";
import { tripSchema } from "@/lib/schemas";
import { recalculateTrip } from "@/lib/trip-builder";
import type { Trip } from "@/types/trip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * POST /api/trips/recalculate — re-run travel times, schedule, budget and validation after a manual
 * edit in the UI (reorder / remove). No model call is made.
 */
export async function POST(req: Request) {
  try {
    enforceRateLimit(req, "recalc", 40);
    const { trip, selfCorrect } = await parseJson(req, z.object({ trip: tripSchema, selfCorrect: z.boolean().optional() }));
    const out = await recalculateTrip(trip as unknown as Trip, { selfCorrect: selfCorrect ?? false });
    return json({ trip: out });
  } catch (e) {
    return errorResponse(e, "recalculate");
  }
}
