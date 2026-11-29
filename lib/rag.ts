/**
 * RAG service.
 *
 * Pipeline (PRD §7.3): curated markdown guides -> clean/normalise -> chunk by section + attach metadata
 * -> embed -> store (Supabase pgvector, or in-memory index for demo mode) -> retrieve by semantic
 * similarity with metadata filter -> light hybrid rerank (keyword + topic boost) -> context for the LLM,
 * keeping source references.
 */
import fs from "node:fs";
import path from "node:path";
import { cosine, embedLocal, embedRemote, LOCAL_MODEL, tokenize } from "./embeddings";
import { config, features } from "./env";
import { log } from "./logger";
import { getSupabaseAdmin } from "./supabase";
import type { KnowledgeRef, TripRequest } from "@/types/trip";

export interface KnowledgeChunk {
  id: string;
  documentTitle: string;
  source: string;
  destination: string;
  topic: string;
  text: string;
  metadata: Record<string, string>;
}

export interface RetrievedChunk extends KnowledgeChunk {
  score: number;
}

export interface RetrieveResult {
  chunks: RetrievedChunk[];
  mode: "supabase-pgvector" | "local-index";
  embeddingModel: string;
}

const GUIDES_DIR = path.join(process.cwd(), "knowledge", "travel-guides");

/* ─────────────── loading & chunking ─────────────── */

function parseFrontmatter(raw: string): { meta: Record<string, string>; body: string } {
  const m = raw.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);
  if (!m) return { meta: {}, body: raw };
  const meta: Record<string, string> = {};
  m[1].split("\n").forEach((line) => {
    const i = line.indexOf(":");
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  });
  return { meta, body: m[2] };
}

function cleanBody(s: string): string {
  return s.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Split long sections on paragraph boundaries so each chunk stays embedding-friendly (~900 chars). */
function splitLong(text: string, max = 900): string[] {
  if (text.length <= max) return [text];
  const paras = text.split(/\n\n+/);
  const out: string[] = [];
  let cur = "";
  for (const p of paras) {
    if ((cur + "\n\n" + p).length > max && cur) {
      out.push(cur.trim());
      cur = p;
    } else cur = cur ? `${cur}\n\n${p}` : p;
  }
  if (cur) out.push(cur.trim());
  return out.flatMap((c) => (c.length > max * 1.6 ? c.match(new RegExp(`.{1,${max}}(\\s|$)`, "g")) ?? [c] : [c]));
}

export function loadKnowledgeChunks(): KnowledgeChunk[] {
  if (!fs.existsSync(GUIDES_DIR)) return [];
  const files = fs.readdirSync(GUIDES_DIR).filter((f) => f.endsWith(".md"));
  const chunks: KnowledgeChunk[] = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(GUIDES_DIR, file), "utf8");
    const { meta, body } = parseFrontmatter(raw);
    const destination = (meta.destination || file.replace(/\.md$/, "")).toLowerCase();
    const title = meta.title || destination;
    const source = meta.source || "TripMind curated guide";
    const sections = cleanBody(body).split(/\n(?=## )/);
    sections.forEach((section, si) => {
      const lines = section.split("\n");
      const heading = lines[0].startsWith("## ") ? lines[0].slice(3).trim() : "Overview";
      const content = (lines[0].startsWith("## ") ? lines.slice(1) : lines).join("\n").trim();
      if (!content) return;
      splitLong(content).forEach((piece, pi) => {
        chunks.push({
          id: `${destination}:${si}:${pi}`,
          documentTitle: title,
          source,
          destination,
          topic: heading,
          text: piece,
          metadata: { destination, topic: heading, file },
        });
      });
    });
  }
  return chunks;
}

/* ─────────────── in-memory local index ─────────────── */

interface LocalIndex {
  chunks: KnowledgeChunk[];
  vectors: number[][];
}
const g = globalThis as unknown as { __tripmindIndex?: LocalIndex };

function getLocalIndex(): LocalIndex {
  if (!g.__tripmindIndex) {
    const chunks = loadKnowledgeChunks();
    // Embed topic + text so heading words ("Getting around", "Budget notes") influence similarity.
    const vectors = embedLocal(chunks.map((c) => `${c.topic}. ${c.topic}. ${c.text}`)).vectors;
    g.__tripmindIndex = { chunks, vectors };
    log.info("rag", `Local knowledge index built (${chunks.length} chunks)`);
  }
  return g.__tripmindIndex;
}

/* ─────────────── retrieval ─────────────── */

function destinationKey(d?: string | null): string | undefined {
  return d ? d.toLowerCase().trim() : undefined;
}

/** Keyword overlap + topic boost to rerank semantic hits (cheap hybrid retrieval). */
function rerank(query: string, hits: RetrievedChunk[]): RetrievedChunk[] {
  const qTokens = new Set(tokenize(query));
  return hits
    .map((h) => {
      const t = tokenize(`${h.topic} ${h.text}`);
      const overlap = t.length ? t.filter((x) => qTokens.has(x)).length / Math.sqrt(t.length) : 0;
      const topicTokens = tokenize(h.topic);
      const topicBoost = topicTokens.some((x) => qTokens.has(x)) ? 0.08 : 0;
      return { ...h, score: h.score + Math.min(0.25, overlap * 0.12) + topicBoost };
    })
    .sort((a, b) => b.score - a.score);
}

async function retrieveFromSupabase(query: string, destination: string | undefined, topK: number): Promise<RetrieveResult | null> {
  const sb = getSupabaseAdmin();
  if (!sb || !features().openai) return null;
  try {
    const { vectors, model } = await embedRemote([query]);
    const { data, error } = await sb.rpc("match_knowledge_chunks", {
      query_embedding: vectors[0],
      match_count: topK * 2,
      filter_destination: destination ?? null,
    });
    if (error || !Array.isArray(data) || data.length === 0) return null;
    const chunks: RetrievedChunk[] = data.map(
      (r: {
        id: string;
        chunk_text: string;
        similarity: number;
        metadata: Record<string, string>;
        document_title: string;
        document_source: string;
        destination: string;
      }) => ({
        id: r.id,
        documentTitle: r.document_title,
        source: r.document_source,
        destination: r.destination,
        topic: r.metadata?.topic ?? "Guide",
        text: r.chunk_text,
        metadata: r.metadata ?? {},
        score: r.similarity,
      })
    );
    return { chunks: rerank(query, chunks).slice(0, topK), mode: "supabase-pgvector", embeddingModel: model };
  } catch (e) {
    log.warn("rag", "pgvector retrieval failed, using local index", { error: e instanceof Error ? e.message : String(e) });
    return null;
  }
}

export async function retrieve(query: string, opts?: { destination?: string | null; topK?: number }): Promise<RetrieveResult> {
  const topK = opts?.topK ?? 5;
  const dest = destinationKey(opts?.destination);

  const remote = await retrieveFromSupabase(query, dest, topK);
  if (remote) return remote;

  const idx = getLocalIndex();
  const qv = embedLocal([query]).vectors[0];
  let hits: RetrievedChunk[] = idx.chunks.map((c, i) => ({ ...c, score: cosine(qv, idx.vectors[i]) }));
  if (dest) hits = hits.filter((h) => h.destination === dest || dest.includes(h.destination) || h.destination.includes(dest));
  hits = rerank(query, hits).filter((h) => h.score > 0.05);
  return { chunks: hits.slice(0, topK), mode: "local-index", embeddingModel: LOCAL_MODEL };
}

/** Retrieve a diverse context set for a trip request (one query per interest + essentials). */
export async function retrieveForTrip(
  req: TripRequest,
  destinationSlug: string | null
): Promise<{ chunks: RetrievedChunk[]; mode: RetrieveResult["mode"]; embeddingModel: string }> {
  const dest = destinationSlug ?? req.destination;
  const queries = [
    `${req.destination} best time to visit weather season`,
    `${req.destination} getting around transport`,
    `${req.destination} budget costs per day`,
    `${req.destination} ${req.foodPreference === "any" ? "local food" : req.foodPreference + " food"} cafes`,
    ...req.interests.slice(0, 5).map((i) => `${req.destination} ${i}`),
  ];
  if (req.notes) queries.push(`${req.destination} ${req.notes.slice(0, 120)}`);

  const results = await Promise.all(queries.map((q) => retrieve(q, { destination: dest, topK: 3 })));
  const seen = new Map<string, RetrievedChunk>();
  let mode: RetrieveResult["mode"] = "local-index";
  let model = LOCAL_MODEL;
  results.forEach((r) => {
    mode = r.mode;
    model = r.embeddingModel;
    r.chunks.forEach((c) => {
      const prev = seen.get(c.id);
      if (!prev || c.score > prev.score) seen.set(c.id, c);
    });
  });
  const chunks = Array.from(seen.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
  return { chunks, mode, embeddingModel: model };
}

export function toKnowledgeRef(c: RetrievedChunk): KnowledgeRef {
  const snippet = c.text.replace(/\s+/g, " ").trim();
  return {
    id: c.id,
    title: `${c.documentTitle} — ${c.topic}`,
    source: c.source,
    snippet: snippet.length > 320 ? `${snippet.slice(0, 317)}…` : snippet,
    score: Math.round(c.score * 1000) / 1000,
  };
}

/** All locally-loaded guide chunks for a destination slug (used for grounding labels and tips). */
export function chunksForDestination(slug: string | null | undefined): KnowledgeChunk[] {
  if (!slug) return [];
  const key = slug.toLowerCase();
  return getLocalIndex().chunks.filter((c) => c.destination === key);
}

export function ragStatus() {
  return {
    configuredStore: features().supabase && features().openai ? "supabase-pgvector (falls back to local-index if empty)" : "local-index",
    embeddingModel: features().openai ? config.embeddingModel : LOCAL_MODEL,
  };
}
