export {};
/**
 * Offline test: every curated destination must plan a full trip with no network at all.
 * Run: npx tsx scripts/test-offline.ts
 */
globalThis.fetch = (async (url: string | URL | Request) => {
  throw new Error("network call attempted: " + String(url));
}) as typeof fetch;

async function main() {
  const { generateTrip } = await import("../lib/trip-builder");
  const { DESTINATIONS, findDestination } = await import("../lib/data/destinations");
  let failed = 0;
  const check = (c: boolean, m: string) => { if (!c) { failed++; console.error("  ✖", m); } };

  console.log(`Curated destinations: ${DESTINATIONS.length}`);
  check(DESTINATIONS.length === 15, "exactly 15 curated destinations");
  const slugs = new Set(DESTINATIONS.map((d) => d.slug));
  check(slugs.size === DESTINATIONS.length, "unique slugs");

  for (const d of DESTINATIONS) {
    const ids = d.places.map((p) => p.id);
    check(new Set(ids).size === ids.length, `${d.name}: duplicate place ids`);
    check(d.places.length >= 14, `${d.name}: only ${d.places.length} places`);
    check(d.stays.length === 3, `${d.name}: needs 3 stays`);
    for (const q of [d.name, d.slug, ...d.aliases.slice(0, 2)]) {
      check(findDestination(q)?.slug === d.slug, `${d.name}: "${q}" resolves to ${findDestination(q)?.slug}`);
    }
    try {
      const trip = await generateTrip({
        destination: d.name, startDate: "2027-01-10", endDate: "2027-01-13", travelers: 2, budget: 40000,
        currency: "INR", interests: ["culture", "food", "nature"], travelStyle: "balanced",
        foodPreference: "any", transport: "cab", accommodation: "comfort",
      } as never);
      const acts = trip.days.flatMap((x) => x.activities);
      const actIds = acts.filter((a) => a.placeId).map((a) => a.placeId);
      check(trip.days.length === 4, `${d.name}: ${trip.days.length} days`);
      check(trip.days.every((x) => x.activities.length >= 2), `${d.name}: a day has <2 stops`);
      check(new Set(actIds).size === actIds.length, `${d.name}: repeated stop`);
      check(trip.meta.placesProvider !== "osm", `${d.name}: fell through to OSM`);
      console.log(`  ✔ ${d.name.padEnd(28)} ${acts.length} stops, ${trip.budget.status}, ₹${trip.budget.total}`);
    } catch (e) {
      failed++;
      console.error(`  ✖ ${d.name}: ${(e as Error).message}`);
    }
  }
  if (failed) { console.error(`\n${failed} check(s) failed`); process.exit(1); }
  console.log("\nAll 15 destinations plan offline ✔");
}
main();
