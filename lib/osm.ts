/**
 * OpenStreetMap provider (no API key): Nominatim for geocoding, Overpass for places around a hub.
 * Used to plan a trip to ANY place in India when Google Places isn't configured.
 *
 * Be a good citizen: identify the app (User-Agent), cache results, keep radii small, avoid retries storms.
 * For heavy production traffic use Google (set GOOGLE_MAPS_API_KEY) or self-host Overpass/Nominatim.
 */
import { haversineMeters, type LatLng } from "./geo";
import { log } from "./logger";
import { BASE_COST_INR, BEST_TIME, DURATION } from "./place-defaults";
import { normalizeName } from "./sanitize";
import type { AccommodationTier, ActivityCategory, PlaceCandidate, StaySuggestion } from "@/types/trip";

const UA = "TripMindAI/1.0 (self-hosted trip planner; contact: set OSM_CONTACT_EMAIL)";
const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

const cache = new Map<string, { exp: number; value: unknown }>();
function cached<T>(key: string): T | undefined {
  const h = cache.get(key);
  if (!h || h.exp < Date.now()) return undefined;
  return h.value as T;
}
function remember(key: string, value: unknown, ttlMs = 30 * 60_000) {
  if (cache.size > 200) cache.clear();
  cache.set(key, { exp: Date.now() + ttlMs, value });
}

async function fetchJson<T>(url: string, init: RequestInit, timeoutMs: number): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/* ───────────────────────── geocoding ───────────────────────── */

export class OsmRegionError extends Error {}

export interface OsmGeocode {
  name: string;
  region?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

export async function osmGeocode(query: string): Promise<OsmGeocode | null> {
  const key = `geo:${query.toLowerCase()}`;
  const hit = cached<OsmGeocode | null>(key);
  if (hit !== undefined) return hit;
  const email = process.env.OSM_CONTACT_EMAIL;
  const url = `${NOMINATIM}?format=jsonv2&addressdetails=1&limit=1&countrycodes=in&q=${encodeURIComponent(query)}${email ? `&email=${encodeURIComponent(email)}` : ""}`;
  const rows = await fetchJson<
    { lat: string; lon: string; name?: string; display_name: string; addresstype?: string; address?: Record<string, string> }[]
  >(url, { headers: { "User-Agent": UA, "Accept-Language": "en" } }, 8000);
  const r = rows[0];
  if (r && ["state", "country", "region", "state_district"].includes(r.addresstype ?? "")) {
    throw new OsmRegionError(`"${r.name ?? query}" is a whole ${r.addresstype?.replace("_", " ")}`);
  }
  const out: OsmGeocode | null = r
    ? {
        name: r.name || r.display_name.split(",")[0].trim(),
        region: r.address?.state,
        country: r.address?.country ?? "India",
        latitude: Number(r.lat),
        longitude: Number(r.lon),
      }
    : null;
  remember(key, out, 24 * 60 * 60_000);
  return out;
}

/* ───────────────────────── Overpass ───────────────────────── */

export interface OverpassElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Try each public Overpass mirror, retrying briefly on rate-limit/overload. Throws with a readable reason. */
async function overpass(query: string): Promise<OverpassElement[]> {
  const reasons: string[] = [];
  for (const endpoint of OVERPASS) {
    const host = new URL(endpoint).host;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const json = await fetchJson<{ elements: OverpassElement[] }>(
          endpoint,
          {
            method: "POST",
            headers: { "User-Agent": UA, "Accept": "application/json", "Content-Type": "application/x-www-form-urlencoded" },
            body: `data=${encodeURIComponent(query)}`,
          },
          14_000
        );
        return json.elements ?? [];
      } catch (e) {
        const msg = e instanceof Error ? (e.name === "AbortError" ? "timed out" : e.message) : "failed";
        const cause = e instanceof Error && (e as Error & { cause?: { code?: string } }).cause?.code;
        reasons.push(`${host}: ${msg}${cause ? ` (${cause})` : ""}`);
        const busy = /HTTP (429|502|503|504)/.test(msg);
        if (busy && attempt === 0) await sleep(1500);
        else break;
      }
    }
  }
  log.warn("osm", "Overpass failed", { reasons });
  throw new Error(reasons.join("; "));
}

const around = (r: number, c: LatLng) => `(around:${r},${c.latitude},${c.longitude})`;

function sightsQuery(hub: LatLng, radius: number): string {
  const a = around(radius, hub);
  return `[out:json][timeout:12];(
nwr["tourism"~"^(attraction|viewpoint|museum|gallery|zoo|theme_park|aquarium)$"]["name"]${a};
nwr["historic"~"^(fort|castle|monument|memorial|archaeological_site|ruins|palace|temple|tomb)$"]["name"]${a};
nwr["natural"~"^(waterfall|beach|peak|hot_spring|cave_entrance)$"]["name"]${a};
nwr["waterway"="waterfall"]["name"]${a};
nwr["leisure"~"^(park|nature_reserve|garden)$"]["name"]${a};
nwr["amenity"="place_of_worship"]["name"]["wikidata"]${a};
nwr["amenity"="marketplace"]["name"]${a};
nwr["shop"="mall"]["name"]${a};
);out center tags 450;`;
}

function foodQuery(hub: LatLng, radius: number): string {
  const a = around(radius, hub);
  return `[out:json][timeout:12];(
nwr["amenity"~"^(restaurant|cafe)$"]["name"]${a};
);out center tags 500;`;
}

function stayQuery(hub: LatLng, radius: number): string {
  const a = around(radius, hub);
  return `[out:json][timeout:12];(
nwr["tourism"~"^(hotel|guest_house|hostel|resort|motel|apartment)$"]["name"]${a};
);out center tags 300;`;
}

/* ───────────────────────── mapping ───────────────────────── */

const LATIN = /[A-Za-z]/;
function displayName(t: Record<string, string>): string | null {
  const en = t["name:en"];
  if (en) return en.trim();
  const n = t.name?.trim();
  if (!n) return null;
  // Prefer a readable Latin name: skip entries named only in another script when there's no English name.
  return LATIN.test(n) ? n : null;
}

function pointOf(e: OverpassElement): LatLng | null {
  const lat = e.lat ?? e.center?.lat;
  const lon = e.lon ?? e.center?.lon;
  return typeof lat === "number" && typeof lon === "number" ? { latitude: lat, longitude: lon } : null;
}

interface Classified {
  category: ActivityCategory;
  tags: string[];
  label: string;
}

function classify(t: Record<string, string>): Classified | null {
  if (t.amenity === "restaurant") return { category: "food", tags: ["food"], label: "Restaurant" };
  if (t.amenity === "cafe") return { category: "cafe", tags: ["cafes"], label: "Café" };
  if (t.natural === "waterfall" || t.waterway === "waterfall") return { category: "nature", tags: ["nature", "waterfalls"], label: "Waterfall" };
  if (t.natural === "beach") return { category: "leisure", tags: ["beaches"], label: "Beach" };
  if (t.natural === "peak") return { category: "nature", tags: ["nature", "adventure", "photography"], label: "Peak" };
  if (t.natural === "hot_spring") return { category: "wellness", tags: ["wellness", "nature"], label: "Hot spring" };
  if (t.natural === "cave_entrance") return { category: "adventure", tags: ["adventure", "nature"], label: "Cave" };
  if (t.tourism === "viewpoint") return { category: "viewpoint", tags: ["photography", "nature", "peaceful"], label: "Viewpoint" };
  if (t.tourism === "museum" || t.tourism === "gallery") return { category: "culture", tags: ["culture", "history"], label: t.tourism === "museum" ? "Museum" : "Gallery" };
  if (t.tourism === "zoo" || t.tourism === "aquarium") return { category: "nature", tags: ["nature"], label: t.tourism === "zoo" ? "Zoo" : "Aquarium" };
  if (t.tourism === "theme_park") return { category: "adventure", tags: ["adventure"], label: "Theme park" };
  if (t.historic) {
    const label = { fort: "Fort", castle: "Castle", palace: "Palace", monument: "Monument", memorial: "Memorial", ruins: "Ruins", archaeological_site: "Archaeological site", temple: "Temple", tomb: "Tomb" }[t.historic] ?? "Historic site";
    return { category: "history", tags: ["history", "culture", "photography"], label };
  }
  if (t.amenity === "place_of_worship") {
    const rel = t.religion ?? "";
    const label = rel === "hindu" ? "Hindu temple" : rel === "muslim" ? "Mosque" : rel === "buddhist" ? "Buddhist monastery" : rel === "sikh" ? "Gurdwara" : rel === "christian" ? "Church" : "Place of worship";
    return { category: "culture", tags: ["culture", "spirituality"], label };
  }
  if (t.leisure === "park" || t.leisure === "garden") return { category: "nature", tags: ["nature", "peaceful"], label: t.leisure === "garden" ? "Garden" : "Park" };
  if (t.leisure === "nature_reserve") return { category: "nature", tags: ["nature", "adventure", "peaceful"], label: "Nature reserve" };
  if (t.amenity === "marketplace") return { category: "shopping", tags: ["shopping", "food", "culture"], label: "Market" };
  if (t.shop === "mall") return { category: "shopping", tags: ["shopping"], label: "Shopping mall" };
  if (t.tourism === "attraction") return { category: "culture", tags: ["culture"], label: "Attraction" };
  return null;
}

/** Rough "how notable is this place" score from the tags OSM mappers add to important places. */
function importance(t: Record<string, string>, distKm: number): number {
  let s = 0;
  if (t.wikidata) s += 3;
  if (t.wikipedia) s += 2;
  if (t.tourism === "attraction") s += 1.2;
  if (t.heritage || t["heritage:operator"] || t["whc:inscription_date"]) s += 2.5;
  if (t.website || t["contact:website"]) s += 0.6;
  if (t.opening_hours) s += 0.4;
  if (t.description || t["description:en"]) s += 0.4;
  if (t.image || t.wikimedia_commons) s += 0.5;
  if (t.stars) s += 0.3;
  if (t["diet:vegetarian"] || t.cuisine) s += 0.3;
  return s - distKm * 0.06;
}

function mapsLink(name: string, p: LatLng): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${p.latitude.toFixed(5)},${p.longitude.toFixed(5)}`)}`;
}

function describe(c: Classified, t: Record<string, string>, hubName: string): string {
  const own = (t["description:en"] || t.description || "").trim();
  if (own && own.length > 25) return own.length > 220 ? `${own.slice(0, 217).trimEnd()}…` : own;
  const cuisine = t.cuisine ? ` serving ${t.cuisine.split(";").slice(0, 3).map((x) => x.replace(/_/g, " ")).join(", ")}` : "";
  const where = t["addr:suburb"] || t["addr:city"] || hubName;
  return `${c.label}${cuisine} in ${where}. Listed on OpenStreetMap — check hours and entry details locally.`;
}

export function mapOverpass(elements: OverpassElement[], hub: LatLng, hubName: string, opts?: { vegOnly?: boolean }): PlaceCandidate[] {
  const best = new Map<string, { cand: PlaceCandidate; score: number }>();
  for (const e of elements) {
    const t = e.tags ?? {};
    const name = displayName(t);
    const p = pointOf(e);
    if (!name || !p || name.length < 3) continue;
    const cls = classify(t);
    if (!cls) continue;
    if (/^(unnamed|no name)/i.test(name)) continue;
    const distKm = haversineMeters(hub, p) / 1000;
    const isMeal = cls.category === "food" || cls.category === "cafe";
    // Skip tiny local shrines that carry no notability signal.
    if (t.amenity === "place_of_worship" && !t.wikidata) continue;
    let score = importance(t, distKm);
    const veg = t["diet:vegetarian"] === "yes" || t["diet:vegetarian"] === "only" || t["diet:vegan"] === "yes" || /vegetarian/i.test(t.cuisine ?? "");
    if (opts?.vegOnly && isMeal && veg) score += 2;
    const base = BASE_COST_INR[cls.category];
    const cost = cls.category === "history" && /fort|palace|castle/i.test(cls.label) ? 200 : base;
    const key = `${normalizeName(name)}|${cls.category}`;
    const prev = best.get(key);
    const cand: PlaceCandidate = {
      id: `o:${e.type[0]}${e.id}`,
      placeId: null,
      source: "osm",
      name,
      category: cls.category,
      address: [t["addr:street"], t["addr:suburb"] || t["addr:city"]].filter(Boolean).join(", ") || undefined,
      latitude: p.latitude,
      longitude: p.longitude,
      rating: null,
      ratingCount: null,
      priceLevel: null,
      tags: Array.from(new Set([...cls.tags, ...(veg ? ["vegetarian"] : [])])),
      typicalDurationMinutes: DURATION[cls.category],
      costPerPersonINR: cost,
      description: describe(cls, t, hubName),
      bestTime: BEST_TIME[cls.category],
      mapsUrl: mapsLink(name, p),
      farAway: distKm > 25,
    };
    if (!prev || score > prev.score) best.set(key, { cand, score });
  }
  const all = Array.from(best.values());
  const take = (cats: ActivityCategory[], n: number) =>
    all
      .filter((x) => cats.includes(x.cand.category))
      .sort((a, b) => b.score - a.score)
      .slice(0, n)
      .map((x) => x.cand);
  return [
    ...take(["food"], 18),
    ...take(["cafe"], 10),
    ...take(["nature", "history", "culture", "viewpoint", "leisure", "adventure", "wellness", "shopping"], 60),
  ];
}

/* ───────────────────────── public API ───────────────────────── */

export async function osmDiscover(hub: LatLng, hubName: string, opts?: { vegOnly?: boolean }): Promise<PlaceCandidate[]> {
  const key = `places:${hub.latitude.toFixed(2)},${hub.longitude.toFixed(2)}:${opts?.vegOnly ? "v" : "a"}`;
  const hit = cached<PlaceCandidate[]>(key);
  if (hit) return hit;
  // Sights: wide net so day-trip places show up (flagged farAway). Food: close to the hub.
  // Sequential on purpose: public Overpass servers allow few concurrent requests per IP.
  const sights = await overpass(sightsQuery(hub, 15_000));
  const food = await overpass(foodQuery(hub, 4_000)).catch((e) => {
    log.warn("osm", "Food lookup failed; continuing with sights only", { error: e instanceof Error ? e.message : String(e) });
    return [] as OverpassElement[];
  });
  const out = mapOverpass([...sights, ...food], hub, hubName, opts);
  log.info("osm", "Discovered places", { hub: hubName, count: out.length });
  if (out.length) remember(key, out);
  return out;
}

function tierOf(t: Record<string, string>): AccommodationTier {
  const stars = Number(t.stars);
  const name = (t.name ?? "").toLowerCase();
  if (t.tourism === "hostel" || t.tourism === "guest_house" || /homestay|hostel|lodge|dorm/.test(name)) return "budget";
  if (stars >= 5 || /palace|taj|oberoi|leela|itc |hyatt|marriott|ritz|four seasons/.test(name)) return "luxury";
  if (stars === 4 || t.tourism === "resort" || /resort|heritage|haveli|villa|boutique|estate/.test(name)) return "boutique";
  return "comfort";
}

export async function osmStays(hub: LatLng, tier: AccommodationTier, nightly: number): Promise<StaySuggestion[]> {
  const elements = await overpass(stayQuery(hub, 8_000));
  const rows = elements
    .map((e) => ({ e, name: displayName(e.tags ?? {}), p: pointOf(e) }))
    .filter((x): x is { e: OverpassElement; name: string; p: LatLng } => Boolean(x.name && x.p))
    .map((x) => ({ ...x, tier: tierOf(x.e.tags ?? {}), score: importance(x.e.tags ?? {}, haversineMeters(hub, x.p) / 1000) }));
  const order: AccommodationTier[] = ["budget", "comfort", "boutique", "luxury"];
  const distance = (t: AccommodationTier) => Math.abs(order.indexOf(t) - order.indexOf(tier));
  const picked = rows.sort((a, b) => distance(a.tier) - distance(b.tier) || b.score - a.score).slice(0, 4);
  return picked.map((x) => ({
    id: `o:${x.e.type[0]}${x.e.id}`,
    name: x.name,
    area: x.e.tags?.["addr:suburb"] || x.e.tags?.["addr:city"],
    tier,
    pricePerNight: nightly,
    latitude: x.p.latitude,
    longitude: x.p.longitude,
    placeId: null,
    placeSource: "osm" as const,
    note: "Listed on OpenStreetMap. Nightly price is a typical estimate for this tier, not a live rate.",
    mapsUrl: mapsLink(x.name, x.p),
  }));
}
