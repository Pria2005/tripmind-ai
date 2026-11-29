import { z } from "zod";
import { ApiError, enforceRateLimit, errorResponse, json, parseJson } from "@/lib/api";
import { requireIdentity } from "@/lib/auth";
import { cleanText } from "@/lib/sanitize";
import { tripSchema } from "@/lib/schemas";
import { getRepo } from "@/lib/trip-repo";
import type { Trip } from "@/types/trip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ID = /^[A-Za-z0-9_:-]{3,80}$/;

function checkId(id: string) {
  if (!ID.test(id)) throw new ApiError(400, "VALIDATION", "Invalid trip id.");
}

/** GET /api/trips/:id */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    checkId(params.id);
    const who = await requireIdentity(req);
    const found = await getRepo().get(who.userId, params.id);
    if (!found) throw new ApiError(404, "NOT_FOUND", "We couldn't find that trip.");
    return json(found);
  } catch (e) {
    return errorResponse(e, "trips:get");
  }
}

const patchSchema = z.object({
  trip: tripSchema.optional(),
  status: z.enum(["draft", "saved"]).optional(),
  title: z.string().max(160).optional(),
});

/** PATCH /api/trips/:id — replace the plan, or change status/title. */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    checkId(params.id);
    enforceRateLimit(req, "trips-write", 60);
    const who = await requireIdentity(req);
    const body = await parseJson(req, patchSchema);
    const repo = getRepo();
    const existing = await repo.get(who.userId, params.id);
    if (!existing) throw new ApiError(404, "NOT_FOUND", "We couldn't find that trip.");

    let next: Trip = existing.trip;
    if (body.trip) {
      if (body.trip.id !== params.id) throw new ApiError(400, "VALIDATION", "Trip id does not match the URL.");
      next = { ...(body.trip as unknown as Trip), status: existing.trip.status };
    }
    if (body.status) next = { ...next, status: body.status };
    if (body.title) next = { ...next, title: cleanText(body.title, 160) };
    const saved = await repo.upsert(who.userId, next);
    return json({ trip: saved });
  } catch (e) {
    return errorResponse(e, "trips:patch");
  }
}

/** DELETE /api/trips/:id — permanently deletes the trip and its chat history. */
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    checkId(params.id);
    const who = await requireIdentity(req);
    const ok = await getRepo().remove(who.userId, params.id);
    if (!ok) throw new ApiError(404, "NOT_FOUND", "We couldn't find that trip.");
    return json({ deleted: true });
  } catch (e) {
    return errorResponse(e, "trips:delete");
  }
}
