import { ApiError, enforceRateLimit, errorResponse, json, parseJson } from "@/lib/api";
import { log } from "@/lib/logger";
import { tripRequestSchema } from "@/lib/schemas";
import { generateTrip } from "@/lib/trip-builder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function errorPayload(err: unknown) {
  if (err instanceof ApiError) return { code: err.code, message: err.message };
  log.error("generate", "Unhandled error", { error: err instanceof Error ? err.message : String(err) });
  return { code: "INTERNAL", message: "Something went wrong while building your trip. Please try again." };
}

/**
 * POST /api/trips/generate
 * - default: returns { trip }
 * - with `Accept: application/x-ndjson` (or ?stream=1): streams progress events then the result,
 *   one JSON object per line: {type:"progress"|"result"|"error", ...}
 */
export async function POST(req: Request) {
  try {
    enforceRateLimit(req, "generate");
    const body = await parseJson(req, tripRequestSchema);
    const wantsStream = req.headers.get("accept")?.includes("application/x-ndjson") || new URL(req.url).searchParams.get("stream") === "1";

    if (!wantsStream) {
      const trip = await generateTrip(body);
      return json({ trip });
    }

    const enc = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (o: unknown) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
        try {
          const trip = await generateTrip(body, (p) => send({ type: "progress", ...p }));
          send({ type: "result", trip });
        } catch (e) {
          send({ type: "error", error: errorPayload(e) });
        } finally {
          controller.close();
        }
      },
    });
    return new Response(stream, {
      headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
    });
  } catch (e) {
    return errorResponse(e, "generate");
  }
}
