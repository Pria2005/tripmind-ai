export {};
/**
 * Offline test for the OpenStreetMap provider: mocks Nominatim/Overpass and plans a trip to a
 * destination that has no curated guide. Run: npx tsx scripts/test-osm.ts
 */
const hub = { lat: 24.5854, lon: 73.7125 };
const jitter = (i: number, k: number) => ({ lat: hub.lat + Math.sin(i * 1.7 + k) * 0.05, lon: hub.lon + Math.cos(i * 2.3 + k) * 0.05 });

const sights = [
  ["City Palace", { tourism: "attraction", historic: "palace", wikidata: "Q1", wikipedia: "en:City Palace, Udaipur" }],
  ["Lake Pichola", { tourism: "attraction", wikidata: "Q2" }],
  ["Jagdish Temple", { amenity: "place_of_worship", religion: "hindu", wikidata: "Q3" }],
  ["Saheliyon Ki Bari", { leisure: "garden", wikidata: "Q4" }],
  ["Sajjangarh Monsoon Palace", { historic: "palace", wikidata: "Q5", tourism: "viewpoint" }],
  ["Fateh Sagar Lake Viewpoint", { tourism: "viewpoint" }],
  ["Bagore Ki Haveli Museum", { tourism: "museum", website: "https://x.y" }],
  ["Eklingji Temple", { amenity: "place_of_worship", religion: "hindu", wikidata: "Q6" }],
  ["Gulab Bagh", { leisure: "park" }],
  ["Hathi Pol Bazaar", { amenity: "marketplace" }],
  ["Ahar Cenotaphs", { historic: "tomb", wikidata: "Q7" }],
  ["Small shrine", { amenity: "place_of_worship" }],
  ["Kumbhalgarh Fort", { historic: "fort", wikidata: "Q8" }],
].map(([name, tags], i) => ({ type: "way", id: 100 + i, center: { lat: jitter(i, 1).lat, lon: jitter(i, 1).lon }, tags: { name, ...(tags as object) } }));
const food = Array.from({ length: 24 }, (_, i) => ({
  type: "node", id: 500 + i, lat: hub.lat + Math.sin(i) * 0.02, lon: hub.lon + Math.cos(i) * 0.02,
  tags: { name: `${["Ambrai", "Natraj", "Millets of Mewar", "Jheel's", "Cafe Edelweiss", "Sunset Terrace"][i % 6]} ${i < 6 ? "" : i}`.trim(), amenity: i % 3 === 0 ? "cafe" : "restaurant", cuisine: "indian", "diet:vegetarian": i % 2 ? "yes" : "no" },
}));
const stays = Array.from({ length: 8 }, (_, i) => ({ type: "node", id: 900 + i, lat: hub.lat + i * 0.003, lon: hub.lon, tags: { name: ["Lake Palace Resort", "Backpacker Hostel", "Haveli Heritage Stay", "Comfort Inn", "Zostel", "Taj Lake", "Homestay Pichola", "Hotel Raj"][i], tourism: ["resort", "hostel", "hotel", "hotel", "hostel", "hotel", "guest_house", "hotel"][i], stars: i === 5 ? "5" : "" } }));

let calls = 0;
globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
  const u = String(url);
  calls++;
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  if (u.includes("nominatim")) return ok([{ lat: String(hub.lat), lon: String(hub.lon), name: "Udaipur", display_name: "Udaipur, Rajasthan, India", address: { state: "Rajasthan", country: "India" } }]);
  if (u.includes("overpass")) {
    const q = decodeURIComponent(String(init?.body));
    if (q.includes("restaurant|cafe")) return ok({ elements: food });
    if (q.includes("guest_house")) return ok({ elements: stays });
    return ok({ elements: sights });
  }
  throw new Error("unexpected network call: " + u);
}) as typeof fetch;

async function main() {
  const { generateTrip } = await import("../lib/trip-builder");
  const { findIndiaPlace } = await import("../lib/data/india-places");
  const assert = (c: boolean, m: string) => { if (!c) { console.error("✖", m); process.exit(1); } else console.log("✔", m); };

  assert(findIndiaPlace("Bangalore")?.name === "Bengaluru", "alias: Bangalore → Bengaluru");
  assert(findIndiaPlace("udaipur, rajasthan")?.name === "Udaipur", "'Udaipur, Rajasthan' resolves");
  assert(findIndiaPlace("Zzzz") === null, "unknown name → null");

  const req = { destination: "Jodhpur", startDate: "2027-01-10", endDate: "2027-01-12", travelers: 2, budget: 30000, currency: "INR" as const, interests: ["history", "food"], travelStyle: "balanced" as const, foodPreference: "vegetarian" as const, transport: "cab" as const, accommodation: "comfort" as const };
  const trip = await generateTrip(req);
  const acts = trip.days.flatMap((d) => d.activities);
  console.log("title:", trip.title, "| provider:", trip.meta.placesProvider, "| acts:", acts.length, "| budget:", trip.budget.total, trip.budget.status);
  acts.forEach((a) => console.log("  ", a.startTime, a.name, `[${a.category}/${a.placeSource}]`));
  assert(trip.meta.placesProvider === "osm", "provider is osm");
  assert(trip.days.length === 3 && trip.days.every((d) => d.activities.length >= 2), "3 days, each with stops");
  assert(acts.some((a) => a.name === "City Palace"), "includes City Palace");
  assert(!acts.some((a) => a.name === "Small shrine"), "drops unnotable shrine");
  assert(acts.every((a) => a.placeSource === "osm" || a.generic || a.placeSource === "unmatched"), "no fabricated google ids");
  assert(acts.every((a) => a.placeId === null), "place ids are null for OSM");
  assert(trip.stays.length > 0 && trip.stays.every((s) => s.placeSource === "osm"), "OSM stays present");
  const names = acts.map((a) => a.name);
  assert(new Set(names).size === names.length, "no duplicate stops");
  const guideTitles = trip.sources.map((s) => s.title.toLowerCase());
  assert(!guideTitles.some((t) => /jaipur|coorg|goa|munnar|manali|pondicherry/.test(t)), "no unrelated curated guide used as a source (" + guideTitles.join("; ") + ")");
  const before = calls;
  await generateTrip({ ...req, startDate: "2027-02-01", endDate: "2027-02-02" });
  assert(calls - before <= 3, "second trip reuses cached OSM results (extra calls: " + (calls - before) + ")");
  const { handleChat } = await import("../lib/chat");
  const r = await handleChat("Add a sunset viewpoint to the last day", trip, []);
  console.log("chat:", r.reply, r.changes);
  assert(r.changes.length > 0, "assistant can edit an OSM-based trip");
  console.log("all OSM checks passed");
}
main().catch((e) => { console.error(e); process.exit(1); });
