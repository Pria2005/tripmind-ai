/**
 * Place discovery service.
 *  - Google mode : Places API (New) text search, real provider place ids (never invented).
 *  - Curated mode: built-in gazetteer (demo / offline fallback).
 */
import { ApiError } from "./api";
import { ACCOMMODATION_TIERS } from "./constants";
import { DESTINATIONS, findDestination, type DestinationProfile } from "./data/destinations";
import { features } from "./env";
import { fromINR, roundMoney } from "./format";
import { geocodeAddress, placesTextSearch, type GooglePlace } from "./google-maps";
import { findIndiaPlace } from "./data/india-places";
import { osmDiscover, osmGeocode, osmStays, OsmRegionError } from "./osm";
import { haversineMeters, type LatLng } from "./geo";
import { log } from "./logger";
import { BASE_COST_INR, BEST_TIME, DURATION } from "./place-defaults";
import { normalizeName } from "./sanitize";
import type {
  ActivityCategory,
  DestinationInfo,
  PlaceCandidate,
  StaySuggestion,
  TripRequest,
} from "@/types/trip";

export interface ResolvedDestination {
  info: DestinationInfo;
  profile: DestinationProfile | null;
}

export function curatedDestinationNames(): string[] {
  return DESTINATIONS.map((d) => d.name);
}

export async function resolveDestination(name: string): Promise<ResolvedDestination> {
  const profile = findDestination(name);
  if (profile) {
    return {
      profile,
      info: {
        name: profile.name,
        region: profile.region,
        country: profile.country,
        latitude: profile.latitude,
        longitude: profile.longitude,
        placeId: null,
        slug: profile.slug,
      },
    };
  }
  if (features().google) {
    try {
      const g = await geocodeAddress(name);
      if (g) {
        return {
          profile: null,
          info: {
            name: g.name,
            region: g.region,
            country: g.country,
            latitude: g.latitude,
            longitude: g.longitude,
            placeId: g.placeId,
            slug: null,
          },
        };
      }
    } catch (e) {
      log.warn("places", "Geocoding failed", { error: e instanceof Error ? e.message : String(e) });
      throw new ApiError(502, "GEOCODE_FAILED", "We couldn't look up that destination right now. Please try again shortly.");
    }
    throw new ApiError(422, "DESTINATION_NOT_FOUND", `We couldn't find "${name}". Try a city or region name.`);
  }
  // Built-in gazetteer of popular Indian destinations (works offline for coordinates).
  const india = findIndiaPlace(name);
  if (india) {
    return {
      profile: null,
      info: { name: india.name, region: india.state, country: "India", latitude: india.latitude, longitude: india.longitude, placeId: null, slug: null },
    };
  }
  // Any other place in India: OpenStreetMap Nominatim (keyless).
  if (features().osm) {
    try {
      const g = await osmGeocode(name);
      if (g) {
        return { profile: null, info: { name: g.name, region: g.region, country: g.country, latitude: g.latitude, longitude: g.longitude, placeId: null, slug: null } };
      }
    } catch (e) {
      if (e instanceof OsmRegionError) {
        throw new ApiError(422, "DESTINATION_TOO_BROAD", `${e.message}. Please pick a city or town in it, for example a well-known place to visit.`);
      }
      const reason = e instanceof Error ? e.message : String(e);
      log.warn("places", "OSM geocoding failed", { error: reason });
      throw new ApiError(502, "GEOCODE_FAILED", `We couldn't look up that destination (${reason}). Check your internet connection and try again.`);
    }
    throw new ApiError(422, "DESTINATION_NOT_FOUND", `We couldn't find "${name}" in India. Try the name of a city or town, e.g. "Udaipur".`);
  }
  throw new ApiError(
    422,
    "DESTINATION_UNSUPPORTED",
    `OpenStreetMap lookup is disabled. Curated guides exist for ${curatedDestinationNames().join(", ")}; enable OSM (remove OSM_ENABLED=false) or add GOOGLE_MAPS_API_KEY to plan anywhere in India.`
  );
}

/* ─────────────── similarity helpers ─────────────── */

export function nameSimilarity(a: string, b: string): number {
  const ta = new Set(normalizeName(a).split(" ").filter((w) => w.length > 2));
  const tb = new Set(normalizeName(b).split(" ").filter((w) => w.length > 2));
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  ta.forEach((t) => {
    if (tb.has(t)) inter++;
  });
  const jaccard = inter / (ta.size + tb.size - inter);
  const containment = inter / Math.min(ta.size, tb.size);
  return Math.max(jaccard, containment * 0.85);
}

/* ─────────────── Google → candidate mapping ─────────────── */

function categoryFromTypes(types: string[], hint?: ActivityCategory): ActivityCategory {
  const has = (...t: string[]) => t.some((x) => types.includes(x));
  if (has("restaurant", "meal_takeaway", "meal_delivery", "food_court")) return "food";
  if (has("cafe", "coffee_shop", "bakery", "tea_house")) return "cafe";
  if (has("night_club", "bar", "pub")) return "nightlife";
  if (has("spa", "yoga_studio", "wellness_center", "massage")) return "wellness";
  if (has("shopping_mall", "market", "store", "clothing_store", "jewelry_store", "book_store")) return "shopping";
  if (has("hiking_area", "national_park", "park", "natural_feature", "botanical_garden", "wildlife_park", "zoo")) return "nature";
  if (has("amusement_park", "adventure_sports_activity", "water_park", "ski_resort", "campground")) return "adventure";
  if (has("beach", "marina")) return "leisure";
  if (has("historical_landmark", "historical_place", "castle", "fort", "monument")) return "history";
  if (has("museum", "art_gallery", "hindu_temple", "church", "mosque", "buddhist_temple", "place_of_worship", "cultural_landmark", "performing_arts_theater"))
    return "culture";
  if (has("observation_deck", "scenic_spot")) return "viewpoint";
  return hint ?? "leisure";
}

function priceFactor(level?: number | null): number {
  if (level == null) return 1;
  return [0.2, 0.6, 1, 1.9, 3][Math.max(0, Math.min(4, level))];
}

function fromGoogle(p: GooglePlace, hub: LatLng, hintCategory: ActivityCategory, hintTags: string[]): PlaceCandidate {
  const category = categoryFromTypes(p.types, hintCategory);
  const distKm = haversineMeters(hub, p) / 1000;
  const baseCost = BASE_COST_INR[category];
  const isMeal = category === "food" || category === "cafe";
  return {
    id: `g:${p.id}`,
    placeId: p.id,
    source: "google",
    name: p.name,
    category,
    address: p.address,
    latitude: p.latitude,
    longitude: p.longitude,
    rating: p.rating ?? null,
    ratingCount: p.ratingCount ?? null,
    priceLevel: p.priceLevel ?? null,
    tags: Array.from(new Set([...hintTags, category])),
    typicalDurationMinutes: DURATION[category],
    costPerPersonINR: Math.round(isMeal ? baseCost * priceFactor(p.priceLevel) : baseCost),
    description: p.summary || `${p.primaryType ? p.primaryType.replace(/_/g, " ") + " in " : ""}${p.address?.split(",").slice(-3, -1).join(",").trim() || "the area"}.`,
    bestTime: BEST_TIME[category],
    mapsUrl: p.mapsUrl,
    farAway: distKm > 25,
  };
}

const INTEREST_QUERIES: Record<string, { q: (d: string) => string; cat: ActivityCategory; tags: string[] }> = {
  nature: { q: (d) => `nature parks and scenic spots near ${d}`, cat: "nature", tags: ["nature"] },
  waterfalls: { q: (d) => `waterfalls near ${d}`, cat: "nature", tags: ["nature", "waterfalls"] },
  photography: { q: (d) => `best photography viewpoints in ${d}`, cat: "viewpoint", tags: ["photography"] },
  history: { q: (d) => `historical forts and monuments in ${d}`, cat: "history", tags: ["history"] },
  culture: { q: (d) => `temples museums and cultural sites in ${d}`, cat: "culture", tags: ["culture"] },
  adventure: { q: (d) => `adventure activities and treks near ${d}`, cat: "adventure", tags: ["adventure"] },
  beaches: { q: (d) => `best beaches near ${d}`, cat: "leisure", tags: ["beaches"] },
  wellness: { q: (d) => `spas and yoga in ${d}`, cat: "wellness", tags: ["wellness"] },
  shopping: { q: (d) => `local markets and shopping in ${d}`, cat: "shopping", tags: ["shopping"] },
  nightlife: { q: (d) => `nightlife and live music in ${d}`, cat: "nightlife", tags: ["nightlife"] },
  spirituality: { q: (d) => `monasteries and spiritual places in ${d}`, cat: "culture", tags: ["spirituality", "culture"] },
  peaceful: { q: (d) => `quiet peaceful places near ${d}`, cat: "nature", tags: ["peaceful", "nature"] },
  food: { q: (d) => `famous local food in ${d}`, cat: "food", tags: ["food"] },
  cafes: { q: (d) => `best cafes in ${d}`, cat: "cafe", tags: ["cafes"] },
};

function restaurantQuery(dest: string, pref: TripRequest["foodPreference"]): string {
  switch (pref) {
    case "vegetarian":
      return `best vegetarian restaurants in ${dest}`;
    case "vegan":
      return `vegan friendly restaurants in ${dest}`;
    case "seafood":
      return `best seafood restaurants in ${dest}`;
    case "non-vegetarian":
      return `best non vegetarian restaurants in ${dest}`;
    default:
      return `best local restaurants in ${dest}`;
  }
}

/* ─────────────── discovery ─────────────── */

const candidateCache = new Map<string, { exp: number; value: PlaceCandidate[] }>();

export async function discoverCandidates(
  dest: DestinationInfo,
  profile: DestinationProfile | null,
  req: Pick<TripRequest, "interests" | "foodPreference">
): Promise<{ candidates: PlaceCandidate[]; provider: "google" | "osm" | "curated"; warnings: string[] }> {
  const warnings: string[] = [];

  if (features().google) {
    const key = `${dest.name}|${[...req.interests].sort().join(",")}|${req.foodPreference}`;
    const cached = candidateCache.get(key);
    if (cached && cached.exp > Date.now()) return { candidates: cached.value, provider: "google", warnings };

    const hub = { latitude: dest.latitude, longitude: dest.longitude };
    const name = dest.name;
    const jobs: { q: string; cat: ActivityCategory; tags: string[]; max: number }[] = [
      { q: `top tourist attractions in ${name}`, cat: "culture", tags: [], max: 12 },
      { q: restaurantQuery(name, req.foodPreference), cat: "food", tags: ["food"], max: 10 },
      { q: `best cafes in ${name}`, cat: "cafe", tags: ["cafes"], max: 8 },
      ...req.interests
        .filter((i) => INTEREST_QUERIES[i] && i !== "cafes")
        .slice(0, 6)
        .map((i) => ({ q: INTEREST_QUERIES[i].q(name), cat: INTEREST_QUERIES[i].cat, tags: INTEREST_QUERIES[i].tags, max: 8 })),
    ];
    const results = await Promise.allSettled(
      jobs.map((j) => placesTextSearch(j.q, { center: hub, radiusM: 45_000, max: j.max }).then((r) => ({ job: j, places: r })))
    );
    const map = new Map<string, PlaceCandidate>();
    let failures = 0;
    results.forEach((r) => {
      if (r.status === "rejected") {
        failures++;
        return;
      }
      r.value.places.forEach((p) => {
        if (p.types.includes("lodging")) return;
        if (p.rating && p.rating < 3.6 && (p.ratingCount ?? 0) > 20) return;
        const cand = fromGoogle(p, hub, r.value.job.cat, r.value.job.tags);
        const prev = map.get(cand.id);
        if (prev) prev.tags = Array.from(new Set([...prev.tags, ...cand.tags]));
        else map.set(cand.id, cand);
      });
    });
    if (failures === jobs.length) {
      warnings.push("Google Places was unreachable; using curated place data where available.");
    } else {
      const candidates = Array.from(map.values());
      if (failures) warnings.push("Some Google Places lookups failed; results may be less varied.");
      if (candidates.length >= 6) {
        candidateCache.set(key, { exp: Date.now() + 20 * 60_000, value: candidates });
        return { candidates, provider: "google", warnings };
      }
      warnings.push("Google returned few places for this destination.");
    }
  }

  if (profile) return { candidates: profile.places, provider: "curated", warnings };

  if (features().osm) {
    try {
      const hub = { latitude: dest.latitude, longitude: dest.longitude };
      const candidates = await osmDiscover(hub, dest.name, { vegOnly: req.foodPreference === "vegetarian" || req.foodPreference === "vegan" });
      const sights = candidates.filter((c) => c.category !== "food" && c.category !== "cafe").length;
      if (sights >= 4) {
        warnings.push("Places come from OpenStreetMap, so ratings, prices and opening hours are not available. Treat them as estimates.");
        return { candidates, provider: "osm", warnings };
      }
      warnings.push("OpenStreetMap has few mapped attractions for this destination.");
    } catch (e) {
      log.warn("places", "OSM discovery failed", { error: e instanceof Error ? e.message : String(e) });
      const reason = e instanceof Error ? e.message : String(e);
      throw new ApiError(502, "NO_PLACES", `We couldn't reach the OpenStreetMap place service (${reason}). The public server may be busy — wait a minute and try again, or check your internet connection.`);
    }
  }
  throw new ApiError(
    502,
    "NO_PLACES",
    "We couldn't find enough places for this destination. Try a larger nearby town, or add GOOGLE_MAPS_API_KEY for richer coverage."
  );
}

/* ─────────────── lodging ─────────────── */

export async function discoverStays(
  dest: DestinationInfo,
  profile: DestinationProfile | null,
  req: Pick<TripRequest, "accommodation" | "currency">
): Promise<StaySuggestion[]> {
  const tier = ACCOMMODATION_TIERS.find((t) => t.id === req.accommodation)!;
  const mult = profile?.priceMultiplier ?? 1;
  const nightly = (t: number) => roundMoney(fromINR(t * mult, req.currency), req.currency);

  if (features().google) {
    try {
      const word =
        req.accommodation === "budget"
          ? "budget hotels and homestays"
          : req.accommodation === "comfort"
            ? "good value hotels"
            : req.accommodation === "boutique"
              ? "boutique hotels and resorts"
              : "luxury hotels and resorts";
      const places = await placesTextSearch(`${word} in ${dest.name}`, {
        center: { latitude: dest.latitude, longitude: dest.longitude },
        max: 6,
      });
      const stays = places
        .filter((p) => p.rating == null || p.rating >= 3.8)
        .slice(0, 4)
        .map<StaySuggestion>((p) => ({
          id: `g:${p.id}`,
          name: p.name,
          area: p.address?.split(",").slice(0, 2).join(",").trim(),
          tier: req.accommodation,
          pricePerNight: nightly(tier.nightlyINR),
          latitude: p.latitude,
          longitude: p.longitude,
          placeId: p.id,
          placeSource: "google",
          rating: p.rating ?? null,
          note: "Nightly price is a typical estimate for this tier, not a live rate.",
          mapsUrl: p.mapsUrl,
        }));
      if (stays.length) return stays;
    } catch (e) {
      log.warn("places", "Stay discovery failed", { error: e instanceof Error ? e.message : String(e) });
    }
  }

  if (!profile && features().osm) {
    try {
      const stays = await osmStays({ latitude: dest.latitude, longitude: dest.longitude }, req.accommodation, nightly(tier.nightlyINR));
      if (stays.length) return stays;
    } catch (e) {
      log.warn("places", "OSM stay discovery failed", { error: e instanceof Error ? e.message : String(e) });
    }
  }

  if (profile) {
    const order = ["budget", "comfort", "boutique", "luxury"];
    return profile.stays
      .slice()
      .sort((a, b) => Math.abs(order.indexOf(a.tier) - order.indexOf(req.accommodation)) - Math.abs(order.indexOf(b.tier) - order.indexOf(req.accommodation)))
      .map((s) => {
        const t = ACCOMMODATION_TIERS.find((x) => x.id === s.tier)!;
        return {
          id: s.id,
          name: s.name,
          area: s.area,
          tier: s.tier,
          pricePerNight: nightly(t.nightlyINR),
          latitude: s.latitude,
          longitude: s.longitude,
          placeId: null,
          placeSource: "curated" as const,
          note: `${s.note} Typical price estimate; check current rates.`,
        };
      });
  }
  return [];
}

/* ─────────────── search & matching ─────────────── */

export async function searchPlaces(opts: {
  q: string;
  near?: string;
  lat?: number;
  lng?: number;
  category?: string;
}): Promise<{ places: PlaceCandidate[]; provider: "google" | "curated" }> {
  const q = opts.q.trim();
  if (features().google) {
    try {
      let center: LatLng | undefined;
      if (typeof opts.lat === "number" && typeof opts.lng === "number") center = { latitude: opts.lat, longitude: opts.lng };
      else if (opts.near) {
        const d = await resolveDestination(opts.near).catch(() => null);
        if (d) center = { latitude: d.info.latitude, longitude: d.info.longitude };
      }
      const query = opts.near && !q.toLowerCase().includes(opts.near.toLowerCase()) ? `${q} in ${opts.near}` : q;
      const res = await placesTextSearch(query, { center, max: 10 });
      const hub = center ?? { latitude: res[0]?.latitude ?? 0, longitude: res[0]?.longitude ?? 0 };
      return { places: res.map((p) => fromGoogle(p, hub, "leisure", [])), provider: "google" };
    } catch (e) {
      log.warn("places", "Search failed, falling back to curated", { error: e instanceof Error ? e.message : String(e) });
    }
  }
  const profile = opts.near ? findDestination(opts.near) : null;
  const pool = profile ? profile.places : DESTINATIONS.flatMap((d) => d.places);
  const nq = normalizeName(q);
  const scored = pool
    .map((p) => {
      const hay = `${p.name} ${p.tags.join(" ")} ${p.category} ${p.description}`;
      const score = Math.max(nameSimilarity(q, hay) * 0.5, nameSimilarity(q, p.name), nq && normalizeName(hay).includes(nq) ? 0.7 : 0);
      return { p, score };
    })
    .filter((x) => x.score > 0.18 && (!opts.category || x.p.category === opts.category))
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map((x) => x.p);
  return { places: scored, provider: "curated" };
}

/** Try to match a model-suggested place name to a provider record. Never invents ids. */
export async function matchPlaceByName(
  name: string,
  dest: DestinationInfo,
  profile: DestinationProfile | null,
  pool: PlaceCandidate[]
): Promise<PlaceCandidate | null> {
  const local = pool
    .map((p) => ({ p, s: nameSimilarity(name, p.name) }))
    .sort((a, b) => b.s - a.s)[0];
  if (local && local.s >= 0.6) return local.p;

  if (features().google) {
    try {
      const hub = { latitude: dest.latitude, longitude: dest.longitude };
      const res = await placesTextSearch(`${name} ${dest.name}`, { center: hub, max: 3 });
      const best = res
        .map((p) => ({ p, s: nameSimilarity(name, p.name), d: haversineMeters(hub, p) / 1000 }))
        .filter((x) => x.s >= 0.5 && x.d < 90)
        .sort((a, b) => b.s - a.s)[0];
      if (best) return fromGoogle(best.p, hub, "leisure", []);
    } catch {
      /* ignore — falls through to unmatched */
    }
  }
  if (profile) {
    const c = profile.places.map((p) => ({ p, s: nameSimilarity(name, p.name) })).sort((a, b) => b.s - a.s)[0];
    if (c && c.s >= 0.6) return c.p;
  }
  return null;
}
