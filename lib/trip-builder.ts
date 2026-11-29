/**
 * Trip pipeline (PRD §10):
 *   validate -> resolve destination -> RAG retrieval -> place discovery -> plan (LLM or built-in)
 *   -> map to verified places -> route estimates -> schedule -> budget -> validate & self-correct -> trip
 */
import { activityFromCandidate, genericMeal, HOURS_NOTE } from "./activity";
import { ApiError, uid } from "./api";
import { computeBudget } from "./budget";
import { findDestination, type DestinationProfile } from "./data/destinations";
import { planHeuristic } from "./engine-heuristic";
import { planWithLLM } from "./engine-llm";
import { config, features } from "./env";
import { addDays, toMinutes } from "./format";
import { centroid, hasCoords } from "./geo";
import { applyCorrections, buildReport, validateTrip } from "./itinerary-validator";
import { log } from "./logger";
import {
  discoverCandidates,
  discoverStays,
  matchPlaceByName,
  nameSimilarity,
  resolveDestination,
} from "./places";
import type { PlanContext, PlanResult } from "./plan-types";
import { chunksForDestination, retrieveForTrip, toKnowledgeRef, type RetrievedChunk } from "./rag";
import { computeAllLegs } from "./routes";
import { deriveSlot, reflowDay } from "./schedule";
import { cleanText, normalizeName } from "./sanitize";
import { fromMinutes } from "./format";
import { fetchWeather } from "./weather";
import { toINR } from "./engine-heuristic";
import { groupCost } from "./activity";
import { LOCAL_MODEL } from "./embeddings";
import type {
  Activity,
  DestinationInfo,
  GenerationProgress,
  KnowledgeRef,
  PlaceCandidate,
  Trip,
  TripDay,
  TripRequest,
} from "@/types/trip";

type Progress = (p: GenerationProgress) => void;

const MEAL_NAME = /^(lunch|dinner|breakfast|caf[eé] break|brunch)\b/i;

/* ───────────────────────── plan → days ───────────────────────── */

async function planToDays(plan: PlanResult, ctx: PlanContext, warnings: string[]): Promise<TripDay[]> {
  const { request, destination, profile, candidates } = ctx;
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const days: TripDay[] = [];

  for (const pd of plan.days) {
    const acts: Activity[] = [];
    for (const la of pd.activities) {
      const isMealCat = la.category === "food" || la.category === "cafe";
      let cand = la.candidateId ? byId.get(la.candidateId) : undefined;
      if (!cand && !(isMealCat && MEAL_NAME.test(la.name))) {
        cand = (await matchPlaceByName(la.name, destination, profile, candidates)) ?? undefined;
      }
      const costINR = toINR(Number.isFinite(la.estimatedCostPerPerson) ? la.estimatedCostPerPerson : 0, request.currency);
      const slot = deriveSlot({ category: la.category, startTime: la.startTime });
      const duration = Math.min(600, Math.max(15, Math.round(la.durationMinutes)));

      if (cand) {
        acts.push(
          activityFromCandidate(cand, request, {
            slot,
            startTime: la.startTime,
            durationMinutes: duration,
            costPerPersonINR: costINR,
            description: la.description || cand.description,
            tip: la.tip ?? cand.tip,
            category: la.category,
          })
        );
      } else if (isMealCat) {
        const near = centroid(acts.filter(hasCoords).map((a) => ({ latitude: a.latitude, longitude: a.longitude }))) ?? destination;
        const g = genericMeal(la.category === "cafe" ? "cafe" : slot === "lunch" ? "lunch" : "dinner", near, request, destination.name);
        g.name = cleanText(la.name, 120) || g.name;
        g.description = la.description || g.description;
        g.durationMinutes = duration;
        g.startTime = la.startTime;
        g.estimatedCost = groupCost(costINR, request.travelers, request.currency);
        g.slot = slot;
        acts.push(g);
      } else {
        // The model suggested something we could not match to a provider record. Keep it, flag it, never invent an id.
        acts.push({
          id: uid("act"),
          name: cleanText(la.name, 120),
          category: la.category,
          startTime: la.startTime,
          durationMinutes: duration,
          estimatedCost: groupCost(costINR, request.travelers, request.currency),
          description: la.description,
          tip: la.tip ?? undefined,
          placeId: null,
          placeSource: "unmatched",
          latitude: null,
          longitude: null,
          hoursNote: HOURS_NOTE,
          slot,
        });
      }
    }
    days.push({
      dayNumber: pd.dayNumber,
      date: addDays(request.startDate, pd.dayNumber - 1),
      title: cleanText(pd.title, 120),
      summary: pd.summary ? cleanText(pd.summary, 300) : undefined,
      activities: acts,
      legs: [],
    });
  }

  // Days the engine could not fill (e.g. thin curated data on a long trip): leave a light, honest placeholder.
  for (const n of ctx.dayNumbers) {
    if (!days.find((d) => d.dayNumber === n)) {
      warnings.push(`Not enough places to fill day ${n} — it's left open for free exploring.`);
      days.push({
        dayNumber: n,
        date: addDays(request.startDate, n - 1),
        title: "A free day to wander",
        summary: "Slow down, revisit a favourite, or ask the assistant to suggest something.",
        activities: [
          genericMeal("lunch", destination, request, destination.name),
          genericMeal("dinner", destination, request, destination.name),
        ],
        legs: [],
      });
    }
  }
  return days.sort((a, b) => a.dayNumber - b.dayNumber);
}

/* ───────────────────────── grounding, tips, sources ───────────────────────── */

const GENERIC_WORDS = new Set(["fort", "falls", "temple", "beach", "market", "lake", "view", "viewpoint", "walk", "tour", "visit", "museum", "park", "the", "and", "of", "at", "in", "a", "local", "garden"]);

export function attachGrounding(days: TripDay[], chunks: { documentTitle: string; topic: string; text: string }[]): void {
  if (!chunks.length) return;
  const lowered = chunks.map((c) => ({ label: `${c.documentTitle} — ${c.topic}`, text: c.text.toLowerCase() }));
  for (const d of days) {
    for (const a of d.activities) {
      if (a.generic) continue;
      const tokens = normalizeName(a.name)
        .split(" ")
        .filter((t) => t.length > 3 && !GENERIC_WORDS.has(t));
      if (!tokens.length) continue;
      const hits = lowered.filter((c) => tokens.some((t) => c.text.includes(t))).map((c) => c.label);
      a.groundedIn = Array.from(new Set(hits)).slice(0, 2);
    }
  }
}

const TIP_TOPICS = ["Getting around", "Peaceful and photography tips", "Peaceful options", "Safety", "Family and accessibility", "Family and safety", "Food and cafés", "Food", "Photography tips"];

function firstSentence(t: string): string {
  const s = t.replace(/\s+/g, " ").trim();
  const m = s.match(/^.+?[.!?](\s|$)/);
  return (m ? m[0] : s).trim().slice(0, 260);
}

function buildTips(chunks: RetrievedChunk[], req: TripRequest): string[] {
  const tips: string[] = [];
  const seen = new Set<string>();
  for (const topic of TIP_TOPICS) {
    const c = chunks.find((x) => x.topic.toLowerCase() === topic.toLowerCase());
    if (c) {
      const s = firstSentence(c.text);
      if (s && !seen.has(s)) {
        tips.push(s);
        seen.add(s);
      }
    }
    if (tips.length >= 4) break;
  }
  if (req.travelStyle === "packed") tips.push("Start early — a packed pace works best when the first stop is before 9 am.");
  if (req.travelStyle === "relaxed") tips.push("Treat the afternoons as flexible; the plan leaves room for long meals and lingering.");
  tips.push("Confirm opening hours, ticket prices and any permits close to your travel dates — they change.");
  return tips.slice(0, 7);
}

function bestTimeFrom(chunks: RetrievedChunk[], profile: DestinationProfile | null): string | undefined {
  if (profile?.bestTimeNote) return profile.bestTimeNote;
  const c = chunks.find((x) => /best time/i.test(x.topic));
  return c ? firstSentence(c.text) : undefined;
}

/* ───────────────────────── settle: legs → schedule → budget → validate → correct ───────────────────────── */

export async function settleTrip(trip: Trip, pool: PlaceCandidate[], onProgress?: Progress, protect?: Set<string>): Promise<Trip> {
  const revisions: string[] = [...trip.validation.revisions];
  let issues = trip.validation.issues;
  for (let pass = 0; pass < 4; pass++) {
    onProgress?.({ stage: "routing", message: "Estimating travel times between stops…" });
    trip.days = await computeAllLegs(trip.days, trip.request.transport);
    trip.days = trip.days.map((d) => reflowDay(d, trip.request.transport, trip.request.travelStyle));
    trip.budget = computeBudget(trip.days, trip.request, trip.destination.slug);
    onProgress?.({ stage: "validating-plan", message: "Checking schedule, budget and travel time…" });
    issues = validateTrip(trip, { googleEnabled: features().google });
    const fixable = issues.some(
      (i) =>
        ["DUPLICATE_ACTIVITY", "OVERLOADED_DAY", "EMPTY_DAY", "BUDGET_OVERRUN", "LATE_NIGHT"].includes(i.code) ||
        (i.code === "EXCESSIVE_TRAVEL" && !i.activityId)
    );
    if (!fixable || pass === 3) break;
    const r = applyCorrections(trip, issues, pool, protect);
    if (!r.length) break;
    revisions.push(...r);
  }
  trip.validation = buildReport(issues, revisions);
  if (trip.stays.length && trip.stays[0].tier !== trip.request.accommodation) {
    trip.stays = await discoverStays(trip.destination, profileFor(trip.destination), trip.request);
  }
  trip.updatedAt = new Date().toISOString();
  return trip;
}

/** Re-run legs, schedule, budget and validation on an edited trip (no model call). */
export async function recalculateTrip(trip: Trip, opts?: { selfCorrect?: boolean; protect?: Set<string>; pool?: PlaceCandidate[] }): Promise<Trip> {
  const copy: Trip = structuredClone(trip);
  copy.validation = { ...copy.validation, revisions: [] };
  if (opts?.selfCorrect === false) {
    copy.days = await computeAllLegs(copy.days, copy.request.transport);
    copy.days = copy.days.map((d) => reflowDay(d, copy.request.transport, copy.request.travelStyle));
    copy.budget = computeBudget(copy.days, copy.request, copy.destination.slug);
    copy.validation = buildReport(validateTrip(copy, { googleEnabled: features().google }), []);
    copy.updatedAt = new Date().toISOString();
    return copy;
  }
  const pool = opts?.pool ?? (await poolFor(copy));
  const done = await settleTrip(copy, pool, undefined, opts?.protect);
  const key = done.destination.slug ?? null;
  attachGrounding(done.days, chunksForDestination(key));
  return done;
}

/* ───────────────────────── shared context helpers ───────────────────────── */

export function profileFor(dest: DestinationInfo): DestinationProfile | null {
  return findDestination(dest.slug ?? dest.name);
}

export async function poolFor(trip: Pick<Trip, "request" | "destination">): Promise<PlaceCandidate[]> {
  try {
    const { candidates } = await discoverCandidates(trip.destination, profileFor(trip.destination), trip.request);
    return candidates;
  } catch {
    return profileFor(trip.destination)?.places ?? [];
  }
}

async function runPlanner(ctx: PlanContext, warnings: string[]): Promise<{ plan: PlanResult; engine: "openai" | "demo" }> {
  if (features().openai) {
    try {
      return { plan: await planWithLLM(ctx), engine: "openai" };
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : "The AI planner failed.";
      log.warn("planner", "LLM planning failed; using built-in planner", { error: e instanceof Error ? e.message : String(e) });
      warnings.push(`${msg} Used the built-in planner instead.`);
    }
  }
  return { plan: planHeuristic(ctx), engine: "demo" };
}

/* ───────────────────────── generate ───────────────────────── */

export async function generateTrip(request: TripRequest, onProgress?: Progress): Promise<Trip> {
  const t0 = Date.now();
  const warnings: string[] = [];
  const nDays = Math.round((Date.parse(`${request.endDate}T00:00:00Z`) - Date.parse(`${request.startDate}T00:00:00Z`)) / 86_400_000) + 1;

  onProgress?.({ stage: "geocoding", message: `Locating ${request.destination}…` });
  const { info: destination, profile } = await resolveDestination(request.destination);

  onProgress?.({ stage: "retrieving", message: "Reading destination guides (RAG)…" });
  const knowledge = await retrieveForTrip(request, destination.slug ?? null);
  if (!knowledge.chunks.length) warnings.push(`No curated guide for ${destination.name} yet — recommendations rely on place data${features().openai ? " and the AI's general knowledge" : ""}.`);

  onProgress?.({ stage: "discovering", message: features().google ? "Finding real places with Google Places…" : request.destination && features().osm ? "Finding real places on the map…" : "Selecting places from the curated gazetteer…" });
  const discovered = await discoverCandidates(destination, profile, request);
  warnings.push(...discovered.warnings);
  const stays = await discoverStays(destination, profile, request);

  onProgress?.({ stage: "planning", message: features().openai ? "Drafting your itinerary with AI…" : "Building your itinerary…" });
  const ctx: PlanContext = {
    request,
    destination,
    profile,
    candidates: discovered.candidates,
    knowledge: knowledge.chunks,
    dayNumbers: Array.from({ length: nDays }, (_, i) => i + 1),
  };
  const { plan, engine } = await runPlanner(ctx, warnings);
  const days = await planToDays(plan, ctx, warnings);

  const now = new Date().toISOString();
  const trip: Trip = {
    id: uid("trip"),
    status: "draft",
    title: cleanText(plan.title, 120) || `${nDays} days in ${destination.name}`,
    request,
    destination,
    overview: cleanText(plan.overview, 1200),
    bestTimeNote: plan.bestTimeNote ? cleanText(plan.bestTimeNote, 600) : bestTimeFrom(knowledge.chunks, profile),
    days,
    stays,
    budget: computeBudget(days, request, destination.slug),
    tips: plan.tips?.length ? plan.tips.map((t) => cleanText(t, 300)).slice(0, 7) : buildTips(knowledge.chunks, request),
    sources: [],
    weather: [],
    validation: { passed: true, issues: [], revisions: [], checkedAt: now },
    meta: {
      engine,
      model: engine === "openai" ? config.openaiModel : undefined,
      placesProvider: discovered.provider,
      routesProvider: "estimate",
      ragMode: knowledge.mode,
      embeddingModel: knowledge.embeddingModel || LOCAL_MODEL,
      latencyMs: 0,
      generatedAt: now,
      warnings,
    },
    createdAt: now,
    updatedAt: now,
  };

  await settleTrip(trip, discovered.candidates, onProgress);

  onProgress?.({ stage: "finalizing", message: "Adding finishing touches…" });
  const used = new Set<string>();
  const sources: KnowledgeRef[] = [];
  knowledge.chunks.forEach((c) => {
    if (!used.has(c.id) && sources.length < 8) {
      used.add(c.id);
      sources.push(toKnowledgeRef(c));
    }
  });
  trip.sources = sources;
  attachGrounding(trip.days, knowledge.chunks.length ? knowledge.chunks : chunksForDestination(destination.slug));
  trip.weather = await fetchWeather(destination.latitude, destination.longitude, request.startDate, request.endDate);
  trip.meta.routesProvider = trip.days.some((d) => d.legs.some((l) => l.source === "google")) ? "google" : "estimate";
  trip.meta.latencyMs = Date.now() - t0;
  return trip;
}

/* ───────────────────────── regenerate day(s) ───────────────────────── */

export async function regenerateDays(trip: Trip, dayNumbers: number[], focus?: string): Promise<Trip> {
  const copy: Trip = structuredClone(trip);
  const warnings: string[] = [];
  const profile = profileFor(copy.destination);
  const pool = await poolFor(copy);
  const knowledge = await retrieveForTrip(copy.request, copy.destination.slug ?? null);

  const exclude = new Set<string>();
  copy.days
    .filter((d) => !dayNumbers.includes(d.dayNumber))
    .forEach((d) =>
      d.activities.forEach((a) => {
        if (a.placeId) exclude.add(a.placeId);
        exclude.add(normalizeName(a.name));
      })
    );

  const ctx: PlanContext = {
    request: copy.request,
    destination: copy.destination,
    profile,
    candidates: pool,
    knowledge: knowledge.chunks,
    dayNumbers,
    exclude,
    focus,
  };
  const { plan } = await runPlanner(ctx, warnings);
  const fresh = await planToDays(plan, ctx, warnings);
  copy.days = copy.days.map((d) => fresh.find((f) => f.dayNumber === d.dayNumber) ?? d);
  copy.validation = { ...copy.validation, revisions: [] };
  const settled = await settleTrip(copy, pool);
  attachGrounding(settled.days, chunksForDestination(settled.destination.slug));
  settled.meta.warnings = Array.from(new Set([...settled.meta.warnings, ...warnings]));
  return settled;
}

/* helpers re-exported for ops */
export { nameSimilarity, toMinutes, fromMinutes };
