import { enforceRateLimit, errorResponse, json, parseJson } from "@/lib/api";
import { routesRequestSchema } from "@/lib/schemas";
import { legBetween } from "@/lib/routes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * POST /api/routes { mode, points:[{id,latitude,longitude}…] }
 * Returns a leg between each consecutive pair. Estimates vary with traffic, mode and provider availability.
 */
export async function POST(req: Request) {
  try {
    enforceRateLimit(req, "routes", 40);
    const { mode, points } = await parseJson(req, routesRequestSchema);
    const budget = { googleCalls: 0 };
    const legs = await Promise.all(points.slice(0, -1).map((p, i) => legBetween(p, points[i + 1], mode, budget)));
    const totals = legs.reduce((s, l) => ({ distanceMeters: s.distanceMeters + l.distanceMeters, durationMinutes: s.durationMinutes + l.durationMinutes }), { distanceMeters: 0, durationMinutes: 0 });
    return json({ legs, totals, disclaimer: "Estimates only; real travel times vary with traffic, road conditions and mode." });
  } catch (e) {
    return errorResponse(e, "routes");
  }
}
