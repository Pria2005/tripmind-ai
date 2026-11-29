import { randomUUID } from "node:crypto";
import { enforceRateLimit, errorResponse, json, parseJson } from "@/lib/api";
import { requireIdentity } from "@/lib/auth";
import { handleChat } from "@/lib/chat";
import { log } from "@/lib/logger";
import { chatRequestSchema } from "@/lib/schemas";
import { getRepo } from "@/lib/trip-repo";
import type { ChatMessage, Trip } from "@/types/trip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/chat { message, trip, history }
 * Answers questions and applies natural-language edits. Returns the updated trip plus a summary of
 * what changed. The client decides whether to persist the result (saved trips are auto-updated).
 */
export async function POST(req: Request) {
  try {
    enforceRateLimit(req, "chat");
    const body = await parseJson(req, chatRequestSchema);
    const trip = body.trip as unknown as Trip;
    const result = await handleChat(body.message, trip, body.history);

    // Persist the conversation only for saved trips owned by the caller (best effort).
    if (trip.status === "saved") {
      try {
        const who = await requireIdentity(req);
        const now = new Date().toISOString();
        const msgs: ChatMessage[] = [
          { id: randomUUID(), role: "user", content: body.message, createdAt: now },
          { id: randomUUID(), role: "assistant", content: result.reply, createdAt: new Date().toISOString(), changes: result.changes },
        ];
        await getRepo().appendChat(who.userId, trip.id, msgs);
      } catch (e) {
        log.warn("chat", "Skipped chat persistence", { error: e instanceof Error ? e.message : String(e) });
      }
    }
    return json(result);
  } catch (e) {
    return errorResponse(e, "chat");
  }
}
