/**
 * Rule-based assistant used when no LLM key is configured. It understands the common trip-editing
 * requests in plain English, answers questions from retrieved guide text, and returns the same
 * { reply, operations, suggestions } shape as the LLM assistant — so the rest of the pipeline is identical.
 */
import { tokenize } from "./embeddings";
import { findActivity } from "./operations";
import { formatDuration, formatMoney } from "./format";
import { haversineMeters, hasCoords } from "./geo";
import { nameSimilarity } from "./places";
import { normalizeName } from "./sanitize";
import type { RetrievedChunk } from "./rag";
import type { ActivityCategory, PlaceCandidate, Trip, TripOperation } from "@/types/trip";

export interface AssistantOutput {
  reply: string;
  operations: TripOperation[];
  suggestions: string[];
}

const NUM_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const ORD: Record<string, number> = { first: 1, "1st": 1, second: 2, "2nd": 2, third: 3, "3rd": 3, fourth: 4, "4th": 4, fifth: 5, "5th": 5, last: -1 };

function dayFrom(text: string, trip: Trip): number | null {
  if (/\blast day\b/.test(text)) return trip.days.length;
  if (/\bfirst day\b/.test(text)) return 1;
  const d = text.match(/\bday\s*(\d+)\b/) ?? text.match(/\bday\s+(one|two|three|four|five|six|seven|eight|nine|ten)\b/);
  if (!d) return null;
  const n = /\d/.test(d[1]) ? Number(d[1]) : NUM_WORDS[d[1]];
  return n >= 1 && n <= trip.days.length ? n : null;
}

const STEERS: { re: RegExp; category?: ActivityCategory; tags?: string[] }[] = [
  { re: /(sunset|sunrise|viewpoint|view point|scenic|lookout|photograph|photo)/, category: "viewpoint", tags: ["photography"] },
  { re: /(waterfall|falls|cascade)/, tags: ["waterfalls"] },
  { re: /(cafe|café|coffee|tea)/, category: "cafe", tags: ["cafes"] },
  { re: /(food|restaurant|meal|lunch|dinner|eat|thali|seafood)/, category: "food", tags: ["food"] },
  { re: /(temple|spiritual|monastery|church|shrine|pray)/, tags: ["spirituality", "culture"] },
  { re: /(history|historic|fort|palace|heritage)/, category: "history", tags: ["history"] },
  { re: /(market|shopping|shop|bazaar|souvenir)/, category: "shopping", tags: ["shopping"] },
  { re: /(adventure|trek|hike|rafting|paraglid|thrill|activity)/, category: "adventure", tags: ["adventure"] },
  { re: /(spa|massage|yoga|wellness|ayurved)/, category: "wellness", tags: ["wellness"] },
  { re: /(beach|sea|coast)/, tags: ["beaches"] },
  { re: /(nightlife|bar|music|club|party)/, category: "nightlife", tags: ["nightlife"] },
  { re: /(nature|park|lake|forest|garden|walk|hills?)/, category: "nature", tags: ["nature"] },
  { re: /(calm|quiet|peaceful|relax|serene|slow)/, tags: ["peaceful"] },
  { re: /(museum|culture|craft|art\b)/, category: "culture", tags: ["culture"] },
];

function steerFrom(text: string): { category?: ActivityCategory; tags: string[] } {
  const tags: string[] = [];
  let category: ActivityCategory | undefined;
  for (const s of STEERS) {
    if (s.re.test(text)) {
      if (s.category && !category) category = s.category;
      tags.push(...(s.tags ?? []));
    }
  }
  return { category, tags: Array.from(new Set(tags)) };
}

function stripFiller(t: string): string {
  return t
    .replace(/\b(please|the|my|our|a|an|activity|stop|place|visit|trip|itinerary|plan|from|out of|on|in|for|to|at|of)\b/g, " ")
    .replace(/\bday\s*(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/g, " ")
    .replace(/\b(first|second|third|fourth|last)\b/g, " ")
    .replace(/[?.!,]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function refFrom(text: string, trip: Trip): { activityId?: string; name?: string } | null {
  const ord = text.match(/\b(first|second|third|fourth|fifth|last|1st|2nd|3rd|4th|5th)\s+(?:activity|stop|place|sight|thing|item)(?:\s+(?:on|of|in)\s+(?:day\s*(\d+|one|two|three|four|five)))?/);
  if (ord) {
    const n = ORD[ord[1]];
    const dayWord = ord[2];
    const day = dayWord ? (/\d/.test(dayWord) ? Number(dayWord) : NUM_WORDS[dayWord]) : dayFrom(text, trip) ?? 1;
    const d = trip.days.find((x) => x.dayNumber === day);
    if (d) {
      const a = n === -1 ? d.activities[d.activities.length - 1] : d.activities[n - 1];
      if (a) return { activityId: a.id };
    }
  }
  const name = stripFiller(text);
  if (name.length >= 3) {
    const hit = findActivity(trip, { name });
    if (hit) return { activityId: hit.activity.id };
  }
  return null;
}

function parseAmount(raw: string, suffix?: string): number {
  let n = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(n)) return NaN;
  const s = (suffix ?? "").toLowerCase();
  if (s === "k") n *= 1000;
  else if (s === "l" || s === "lakh" || s === "lac") n *= 100_000;
  return n;
}

function pickByQuery(pool: PlaceCandidate[], trip: Trip, steer: ReturnType<typeof steerFrom>, nameQuery: string, dayNumber: number): PlaceCandidate | null {
  const used = new Set<string>();
  trip.days.forEach((d) => d.activities.forEach((a) => (a.placeId && used.add(a.placeId), used.add(normalizeName(a.name)))));
  const nameHit = nameQuery.length > 2 ? pool.map((c) => ({ c, s: nameSimilarity(nameQuery, c.name) })).sort((a, b) => b.s - a.s)[0] : undefined;
  if (nameHit && nameHit.s >= 0.55 && !used.has(nameHit.c.placeId ?? "") && !used.has(normalizeName(nameHit.c.name))) return nameHit.c;

  const day = trip.days.find((d) => d.dayNumber === dayNumber) ?? trip.days[0];
  const pts = day.activities.filter(hasCoords);
  const hub = pts.length
    ? { latitude: pts.reduce((s, p) => s + p.latitude, 0) / pts.length, longitude: pts.reduce((s, p) => s + p.longitude, 0) / pts.length }
    : trip.destination;
  return (
    pool
      .filter((c) => !used.has(c.placeId ?? "") && !used.has(normalizeName(c.name)))
      .map((c) => {
        let s = 0;
        if (steer.category && c.category === steer.category) s += 3;
        steer.tags.forEach((t) => c.tags.includes(t) && (s += 2));
        trip.request.interests.forEach((i) => c.tags.includes(i) && (s += 0.4));
        s += ((c.rating ?? 4) - 4) * 1.2;
        s -= Math.min(3, (haversineMeters(hub, c) / 1000) * 0.1);
        if (c.farAway) s -= 0.5;
        return { c, s };
      })
      .filter((x) => x.s > 1)
      .sort((a, b) => b.s - a.s)[0]?.c ?? null
  );
}

function bestSentences(chunks: RetrievedChunk[], query: string, n = 2): { text: string; source: string } | null {
  const q = new Set(tokenize(query));
  // The retriever already ranked chunks (semantic + keyword + topic boost): trust the top hit.
  const top = chunks[0];
  if (!top) return null;
  const sentences = top.text.replace(/\s+/g, " ").match(/[^.!?]+[.!?]+/g) ?? [top.text];
  const scored = sentences.map((s, i) => ({ s: s.trim(), i, score: tokenize(s).filter((t) => q.has(t)).length }));
  const hasOverlap = scored.some((x) => x.score > 0);
  const picked = (hasOverlap ? scored.sort((a, b) => b.score - a.score || a.i - b.i) : scored).slice(0, n).sort((a, b) => a.i - b.i);
  return { text: picked.map((x) => x.s).join(" "), source: `${top.documentTitle} — ${top.topic}` };
}

const DEFAULT_SUGGESTIONS = [
  "Make this trip cheaper",
  "Switch to a relaxed pace",
  "Add a sunset viewpoint to the last day",
  "Replace the second activity on day 1 with something calmer",
  "What's the best time to visit?",
  "How do I get around?",
];

function pickSuggestions(seed: string, n = 3): string[] {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const arr = DEFAULT_SUGGESTIONS.slice();
  const out: string[] = [];
  while (out.length < n && arr.length) out.push(arr.splice((h = (h * 1103515245 + 12345) >>> 0) % arr.length, 1)[0]);
  return out;
}

const LOWER_TIER: Record<Trip["request"]["accommodation"], Trip["request"]["accommodation"]> = {
  luxury: "boutique",
  boutique: "comfort",
  comfort: "budget",
  budget: "budget",
};

export function demoAssistant(args: { message: string; trip: Trip; pool: PlaceCandidate[]; knowledge: RetrievedChunk[] }): AssistantOutput {
  const { trip, pool, knowledge } = args;
  const text = args.message.toLowerCase().replace(/\s+/g, " ").trim();
  const ops: TripOperation[] = [];
  const cur = trip.request.currency;

  /* 1 ── regenerate */
  const regen = text.match(/\b(regenerate|redo|rebuild|re-?plan|start over|new plan|fresh plan|redesign)\b/);
  if (regen) {
    const day = dayFrom(text, trip);
    const focus = text.replace(/\b(regenerate|redo|rebuild|re-?plan|start over|new plan|fresh plan|redesign|the|whole|entire|trip|itinerary|day\s*\d+|please)\b/g, " ").replace(/\s+/g, " ").trim() || undefined;
    if (day) {
      ops.push({ type: "regenerate_day", dayNumber: day, focus });
      return { reply: `Sure — I'll rebuild day ${day}${focus ? ` with a focus on "${focus}"` : ""} and keep the other days as they are.`, operations: ops, suggestions: pickSuggestions(text) };
    }
    ops.push({ type: "regenerate_trip", focus });
    return { reply: `Okay — I'll rebuild the whole itinerary${focus ? ` with a focus on "${focus}"` : ""}.`, operations: ops, suggestions: pickSuggestions(text) };
  }

  /* 2 ── budget changes */
  const bud = text.match(/\bbudget\b.*?(?:to|of|is|at|=|:)\s*(?:rs\.?|₹|inr|\$|€|£)?\s*([\d,]+(?:\.\d+)?)\s*(k|l|lakh|lac)?/);
  const inc = text.match(/\b(increase|raise|add|bump|extend)\b.*\bbudget\b.*?(?:by)\s*(?:rs\.?|₹|inr|\$)?\s*([\d,]+(?:\.\d+)?)\s*(k|l|lakh|lac)?/);
  if (inc) {
    const amt = parseAmount(inc[2], inc[3]);
    if (amt > 0) {
      ops.push({ type: "update_preferences", budget: trip.request.budget + amt });
      return { reply: `Done — your budget goes up by ${formatMoney(amt, cur)} to ${formatMoney(trip.request.budget + amt, cur)}. I'll re-check the plan against it.`, operations: ops, suggestions: pickSuggestions(text) };
    }
  }
  if (bud) {
    const amt = parseAmount(bud[1], bud[2]);
    if (amt >= 500) {
      ops.push({ type: "update_preferences", budget: Math.round(amt) });
      return { reply: `Got it — I'll set your budget to ${formatMoney(amt, cur)} and re-validate the plan against it.`, operations: ops, suggestions: pickSuggestions(text) };
    }
  }

  /* 3 ── cheaper */
  if (/(cheap|cheaper|reduce (?:the )?cost|save money|lower (?:the )?cost|too expensive|cut costs?|over budget|less expensive|economical)/.test(text)) {
    if (trip.request.accommodation !== "budget") ops.push({ type: "update_preferences", accommodation: LOWER_TIER[trip.request.accommodation] });
    const pricey = trip.days
      .flatMap((d) => d.activities)
      .filter((a) => a.category !== "food" && a.category !== "cafe" && a.estimatedCost > 0)
      .sort((a, b) => b.estimatedCost - a.estimatedCost)
      .slice(0, 2);
    pricey.forEach((a) => ops.push({ type: "replace_activity", activityId: a.id, cheaper: true }));
    if (!ops.length) return { reply: "This plan is already about as lean as it gets — the remaining costs are meals and basics. I can still raise your budget or drop a paid activity if you'd like.", operations: [], suggestions: pickSuggestions(text) };
    return {
      reply: `I'll trim costs by ${trip.request.accommodation !== "budget" ? "stepping the stay down a tier and " : ""}swapping the priciest ${pricey.length > 1 ? "activities" : "activity"} for similar, cheaper options.`,
      operations: ops,
      suggestions: pickSuggestions(text),
    };
  }

  /* 4 ── pace */
  const relaxed = /(relax|slow(?:er)?|chill|lighter|easy|less packed|fewer (?:stops|activities)|take it easy|calmer pace)/.test(text) && /(pace|trip|plan|itinerary|schedule|make|switch|change|more|bit|a little)/.test(text) && !/(replace|swap|add|remove)/.test(text);
  const packed = /(more packed|packed|busier|more stops|see more|faster pace|more activities|add more)/.test(text) && /(pace|trip|plan|itinerary|schedule|make|switch|change)/.test(text) && !/(replace|swap|remove)/.test(text);
  if (relaxed && trip.request.travelStyle !== "relaxed") {
    ops.push({ type: "update_preferences", travelStyle: "relaxed" });
    return { reply: "Switching to a relaxed pace — I'll thin out the busiest days and leave more room for long meals and lingering.", operations: ops, suggestions: pickSuggestions(text) };
  }
  if (packed && trip.request.travelStyle !== "packed") {
    ops.push({ type: "update_preferences", travelStyle: "packed" });
    return { reply: "Going for a fuller pace — I'll add a stop to lighter days, keeping places close together.", operations: ops, suggestions: pickSuggestions(text) };
  }

  /* 5 ── move */
  const mv = text.match(/\bmove\s+(.+?)\s+to\s+day\s*(\d+)/);
  if (mv) {
    const ref = refFrom(mv[1], trip);
    const toDay = Number(mv[2]);
    if (ref && toDay >= 1 && toDay <= trip.days.length) {
      const a = findActivity(trip, ref)!;
      ops.push({ type: "move_activity", activityId: ref.activityId, toDay });
      return { reply: `Moving "${a.activity.name}" to day ${toDay} and re-timing both days.`, operations: ops, suggestions: pickSuggestions(text) };
    }
    return { reply: "I couldn't tell which activity to move — try using its name, like “Move Abbey Falls to day 2”.", operations: [], suggestions: pickSuggestions(text) };
  }

  /* 6 ── replace / swap */
  const rep = text.match(/\b(replace|swap|substitute|change)\s+(.+?)\s+(?:with|for|by|to)\s+(.+)$/);
  const repAuto = text.match(/\b(replace|swap|substitute|change)\s+(.+)$/);
  if (rep || (repAuto && /(replace|swap|substitute)/.test(repAuto[1]))) {
    const targetText = (rep ? rep[2] : repAuto![2]).replace(/\s+(with|for)\b.*$/, "");
    const ref = refFrom(targetText, trip);
    if (!ref) return { reply: "I couldn't tell which activity you want to replace. Use its name or say “the second activity on day 1”.", operations: [], suggestions: pickSuggestions(text) };
    const withText = rep ? rep[3] : "";
    const steer = steerFrom(withText || text);
    const nameGuess = stripFiller(withText);
    const cheaper = /(cheap|cheaper|budget|affordable)/.test(text);
    const hit = pool.map((c) => ({ c, s: nameSimilarity(nameGuess, c.name) })).sort((a, b) => b.s - a.s)[0];
    const withPlace = hit && hit.s >= 0.55 ? hit.c : null;
    ops.push({
      type: "replace_activity",
      activityId: ref.activityId,
      candidateId: withPlace?.id,
      withName: !withPlace && nameGuess.length > 2 && !steer.tags.length && !steer.category ? nameGuess : undefined,
      withCategory: steer.category,
    });
    if (cheaper && ops[0].type === "replace_activity") (ops[0] as { withName?: string }).withName = undefined;
    const target = findActivity(trip, ref)!.activity;
    return {
      reply: withPlace
        ? `Swapping "${target.name}" for "${withPlace.name}".`
        : `I'll swap out "${target.name}" for ${steer.tags.length || steer.category ? `something ${steer.tags.includes("peaceful") ? "calmer" : "that fits "+(steer.category ?? steer.tags[0])}` : "a better fit nearby"}.`,
      operations: ops,
      suggestions: pickSuggestions(text),
    };
  }

  /* 7 ── remove */
  const rm = text.match(/\b(remove|delete|drop|skip|cancel|take out|get rid of)\s+(.+)$/);
  if (rm) {
    const ref = refFrom(rm[2], trip);
    if (ref) {
      const a = findActivity(trip, ref)!.activity;
      ops.push({ type: "remove_activity", activityId: ref.activityId });
      return { reply: `Removing "${a.name}" and re-timing the day.`, operations: ops, suggestions: pickSuggestions(text) };
    }
    return { reply: "I couldn't find that in your itinerary. Try the activity's name, e.g. “Remove Madikeri Fort”.", operations: [], suggestions: pickSuggestions(text) };
  }

  /* 8 ── add */
  const add = text.match(/\b(add|include|put in|insert|squeeze in|throw in)\s+(.+)$/);
  if (add) {
    const day = dayFrom(add[2], trip) ?? trip.days.slice().sort((a, b) => a.activities.length - b.activities.length)[0].dayNumber;
    const phrase = add[2].replace(/\b(to|on|for|in|into)\s+(?:the\s+)?(?:day\s*\w+|last day|first day)\b.*$/, "").trim();
    const steer = steerFrom(phrase);
    const cand = pickByQuery(pool, trip, steer, stripFiller(phrase), day);
    if (cand) {
      ops.push({ type: "add_activity", dayNumber: day, candidateId: cand.id });
      return { reply: `Adding "${cand.name}" to day ${day}.`, operations: ops, suggestions: pickSuggestions(text) };
    }
    return { reply: "I couldn't find a matching place that isn't already in your plan. Try describing it differently, like “add a waterfall” or “add a café on day 2”.", operations: [], suggestions: pickSuggestions(text) };
  }

  /* 9 ── questions about the trip itself */
  if (/(how much|total cost|what.*(cost|budget)|over budget|within budget|expens)/.test(text) && /\?|how much|total|what/.test(text)) {
    const b = trip.budget;
    return {
      reply: `Your estimated total is ${formatMoney(b.total, cur)} against a ${formatMoney(b.budget, cur)} budget (${b.status === "over" ? `${formatMoney(Math.abs(b.difference), cur)} over` : `${formatMoney(b.difference, cur)} to spare`}). Rough split — stay ${formatMoney(b.accommodation, cur)}, food ${formatMoney(b.food, cur)}, local transport ${formatMoney(b.transport, cur)}, activities ${formatMoney(b.activities, cur)}, misc ${formatMoney(b.misc, cur)}. These are estimates, not live prices.`,
      operations: [],
      suggestions: ["Make this trip cheaper", "Switch to a relaxed pace", "Increase the budget by 3000"],
    };
  }
  const dayQ = text.match(/\b(?:what(?:'s| is)?|show|tell me|summar\w+)\b.*\bday\s*(\d+)\b/);
  if (dayQ) {
    const d = trip.days.find((x) => x.dayNumber === Number(dayQ[1]));
    if (d) {
      return {
        reply: `Day ${d.dayNumber} — ${d.title}: ${d.activities.map((a) => `${a.startTime} ${a.name} (${formatDuration(a.durationMinutes)})`).join("; ")}.`,
        operations: [],
        suggestions: [`Regenerate day ${d.dayNumber}`, "Make this trip cheaper"],
      };
    }
  }
  if (/\b(weather|rain|temperature|forecast|hot|cold|monsoon)\b/.test(text)) {
    if (trip.weather.length) {
      const w = trip.weather.map((d) => `${d.date.slice(5)}: ${d.summary}, ${d.minC}–${d.maxC}°C${d.rainChance != null ? `, ${d.rainChance}% rain` : ""}`).join(" · ");
      return { reply: `Forecast for your dates — ${w}.`, operations: [], suggestions: pickSuggestions(text) };
    }
    if (trip.bestTimeNote) return { reply: `A live forecast isn't available for those dates yet. Seasonally: ${trip.bestTimeNote}`, operations: [], suggestions: pickSuggestions(text) };
  }
  if (/\b(pack|packing|bring|carry|wear)\b/.test(text)) {
    return {
      reply: `Pack light layers, comfortable walking shoes, a reusable water bottle, sunscreen and a power bank. ${trip.bestTimeNote ? `Seasonally: ${trip.bestTimeNote}` : ""} Check the forecast a few days before you leave.`,
      operations: [],
      suggestions: pickSuggestions(text),
    };
  }

  /* 10 ── knowledge Q&A (RAG) */
  const looksLikeQuestion = /\?|^(what|where|when|how|why|which|is|are|can|should|do|does|tell|suggest|recommend|any|who)\b/.test(text);
  if (looksLikeQuestion || knowledge.length) {
    const ans = bestSentences(knowledge, text);
    if (ans && ans.text) {
      return { reply: `${ans.text}\n\n(From: ${ans.source}. Treat prices and hours as estimates.)`, operations: [], suggestions: pickSuggestions(text) };
    }
  }

  return {
    reply: "I can swap, add, remove or move activities, rebuild a day, adjust your budget or pace, and answer questions about the destination. Try “Replace the second activity on day 1 with something calmer” or “Add a waterfall to day 2”.",
    operations: [],
    suggestions: pickSuggestions(text),
  };
}
