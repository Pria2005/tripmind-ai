/**
 * AI evaluation harness (PRD §7.5, §15).
 *
 *   npm run eval
 *
 * Runs benchmark trip requests through the real pipeline and reports: success, validation pass,
 * place validity, budget adherence, schedule feasibility, route totals and latency — plus a
 * retrieval-relevance check over test queries. Works offline (demo engine) and with live keys.
 */
import { loadEnvConfig } from "@next/env";
import { features } from "../lib/env";
import { retrieve } from "../lib/rag";
import { generateTrip } from "../lib/trip-builder";
import { handleChat } from "../lib/chat";
import { addDays, todayISO } from "../lib/format";
import { tripRequestSchema } from "../lib/schemas";
import type { Trip } from "../types/trip";

loadEnvConfig(process.cwd());

const start = addDays(todayISO(), 30);
const mk = (o: Record<string, unknown>, days: number): Record<string, unknown> => ({ startDate: start, endDate: addDays(start, days - 1), ...o });

const CASES = [
  mk({ destination: "Coorg", travelers: 2, budget: 12000, interests: ["nature", "waterfalls", "cafes", "photography"], travelStyle: "relaxed", notes: "peaceful places" }, 3),
  mk({ destination: "Goa", travelers: 4, budget: 60000, interests: ["beaches", "nightlife", "food"], travelStyle: "packed", accommodation: "comfort" }, 4),
  mk({ destination: "Jaipur", travelers: 2, budget: 20000, interests: ["history", "shopping", "food"], travelStyle: "balanced" }, 2),
  mk({ destination: "Munnar", travelers: 2, budget: 15000, interests: ["nature", "peaceful", "photography"], travelStyle: "relaxed", foodPreference: "vegetarian", accommodation: "budget" }, 3),
  mk({ destination: "Manali", travelers: 3, budget: 40000, interests: ["adventure", "nature", "cafes"], travelStyle: "balanced" }, 5),
  mk({ destination: "Pondicherry", travelers: 1, budget: 8000, interests: ["culture", "cafes", "beaches"], travelStyle: "relaxed", accommodation: "budget" }, 2),
];

const RETRIEVAL_TESTS: { q: string; dest: string; expectTopic: RegExp }[] = [
  { q: "best time to visit Coorg waterfalls", dest: "coorg", expectTopic: /best time|waterfalls/i },
  { q: "how to get around Goa", dest: "goa", expectTopic: /getting around/i },
  { q: "Jaipur bazaar shopping and handicrafts", dest: "jaipur", expectTopic: /markets|craft/i },
  { q: "is Eravikulam park closed", dest: "munnar", expectTopic: /nature|best time|viewpoints/i },
  { q: "altitude sickness and warm clothes", dest: "manali", expectTopic: /safety|altitude/i },
  { q: "French cafes and bakery breakfast", dest: "pondicherry", expectTopic: /food|caf/i },
];

function pct(n: number, d: number) {
  return d ? Math.round((n / d) * 100) : 100;
}

async function main() {
  const f = features();
  console.log(`\nTripMind evaluation — openai:${f.openai} google:${f.google} supabase:${f.supabase}\n`);

  console.log("── Retrieval relevance ──");
  let hits = 0;
  for (const t of RETRIEVAL_TESTS) {
    const r = await retrieve(t.q, { destination: t.dest, topK: 3 });
    const ok = r.chunks.some((c) => t.expectTopic.test(c.topic) || t.expectTopic.test(c.text.slice(0, 200)));
    if (ok) hits++;
    console.log(`${ok ? "PASS" : "FAIL"}  [${r.mode}] "${t.q}" → ${r.chunks.map((c) => c.topic).join(" | ") || "(none)"}`);
  }
  console.log(`Retrieval hit-rate: ${pct(hits, RETRIEVAL_TESTS.length)}% (${hits}/${RETRIEVAL_TESTS.length})\n`);

  console.log("── Itinerary generation ──");
  const rows: Record<string, string | number>[] = [];
  const trips: Trip[] = [];
  let ok = 0;
  for (const c of CASES) {
    const parsed = tripRequestSchema.safeParse(c);
    if (!parsed.success) {
      rows.push({ trip: String(c.destination), result: `invalid request: ${parsed.error.issues[0].message}` });
      continue;
    }
    const t0 = Date.now();
    try {
      const trip = await generateTrip(parsed.data);
      ok++;
      trips.push(trip);
      const acts = trip.days.flatMap((d) => d.activities).filter((a) => !a.generic);
      const matched = acts.filter((a) => a.placeSource !== "unmatched").length;
      const conflicts = trip.validation.issues.filter((i) => i.code === "SCHEDULE_CONFLICT").length;
      const errors = trip.validation.issues.filter((i) => i.severity === "error").length;
      const warns = trip.validation.issues.filter((i) => i.severity === "warning").length;
      rows.push({
        trip: `${trip.destination.name.split(" ")[0]} ${trip.days.length}d`,
        engine: trip.meta.engine,
        ms: Date.now() - t0,
        stops: acts.length,
        "place-valid%": pct(matched, acts.length),
        budget: `${Math.round(trip.budget.total)}/${trip.budget.budget}`,
        status: trip.budget.status,
        conflicts,
        errors,
        warns,
        revisions: trip.validation.revisions.length,
      });
    } catch (e) {
      rows.push({ trip: String(c.destination), result: `FAILED: ${e instanceof Error ? e.message : e}` });
    }
  }
  console.table(rows);
  console.log(`Generation success rate: ${pct(ok, CASES.length)}%`);

  if (trips[0]) {
    console.log("\n── Assistant edit check (first trip) ──");
    const prompts = ["Replace the second activity on day 1 with something calmer", "Make this trip cheaper", "Add a sunset viewpoint to the last day", "What is the best time to visit?"];
    let current = trips[0];
    for (const p of prompts) {
      const res = await handleChat(p, current, []);
      current = res.trip;
      console.log(`> ${p}\n  reply: ${res.reply.slice(0, 140).replace(/\n/g, " ")}\n  changes: ${res.changes.join(" | ") || "(none)"}\n  total: ${Math.round(current.budget.total)} (${current.budget.status}) issues(err): ${current.validation.issues.filter((i) => i.severity === "error").length}`);
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
