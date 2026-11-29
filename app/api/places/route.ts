import { enforceRateLimit, errorResponse, json, parseQuery } from "@/lib/api";
import { placesQuerySchema } from "@/lib/schemas";
import { searchPlaces } from "@/lib/places";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/places?q=waterfalls&near=Coorg[&category=nature][&lat=..&lng=..] */
export async function GET(req: Request) {
  try {
    enforceRateLimit(req, "places", 60);
    const q = parseQuery(new URL(req.url), placesQuerySchema);
    const { places, provider } = await searchPlaces(q);
    return json({ provider, places });
  } catch (e) {
    return errorResponse(e, "places");
  }
}
