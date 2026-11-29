import { z } from "zod";
import { enforceRateLimit, errorResponse, json, parseJson } from "@/lib/api";
import { requireIdentity } from "@/lib/auth";
import { tripSchema } from "@/lib/schemas";
import { getRepo } from "@/lib/trip-repo";
import type { Trip } from "@/types/trip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/trips — list the signed-in user's saved trips. */
export async function GET(req: Request) {
  try {
    const who = await requireIdentity(req);
    const trips = await getRepo().list(who.userId);
    return json({ trips, mode: who.kind });
  } catch (e) {
    return errorResponse(e, "trips:list");
  }
}

/** POST /api/trips — save a trip (creates or replaces by id, owned by the caller). */
export async function POST(req: Request) {
  try {
    enforceRateLimit(req, "trips-write", 60);
    const who = await requireIdentity(req);
    const { trip } = await parseJson(req, z.object({ trip: tripSchema }));
    const toSave = { ...(trip as unknown as Trip), status: "saved" as const };
    const saved = await getRepo().upsert(who.userId, toSave);
    return json({ trip: saved }, 201);
  } catch (e) {
    return errorResponse(e, "trips:save");
  }
}
