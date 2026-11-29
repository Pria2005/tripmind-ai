import { json } from "@/lib/api";
import { DESTINATIONS } from "@/lib/data/destinations";
import { config, features } from "@/lib/env";
import { ragStatus } from "@/lib/rag";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/status — which integrations are live, plus the PUBLIC client config
 * (Supabase URL + anon key and the browser-restricted Maps key are designed to be public).
 * No secret is ever returned here.
 */
export async function GET() {
  const f = features();
  return json({
    features: f,
    mode: f.openai && f.google && f.supabase ? "full" : f.openai || f.google || f.supabase ? "partial" : "demo",
    rag: ragStatus(),
    supabase: f.supabase ? { url: config.supabaseUrl, anonKey: config.supabaseAnonKey } : null,
    googleMapsBrowserKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY || null,
    curatedDestinations: DESTINATIONS.map((d) => ({ slug: d.slug, name: d.name, region: d.region, tagline: d.tagline })),
  });
}
