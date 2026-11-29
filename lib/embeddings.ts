/**
 * Embedding service.
 *  - With OPENAI_API_KEY: OpenAI embeddings (1536-dim for text-embedding-3-small) for pgvector.
 *  - Without a key: a deterministic local "hashing" embedding so semantic-ish retrieval still works
 *    offline (used by the in-memory index in demo mode).
 */
import { config, features } from "./env";
import { getOpenAI } from "./openai";

export const LOCAL_DIM = 512;
export const LOCAL_MODEL = "tripmind-local-hash-512";

const STOP = new Set(
  "a an and are as at be but by for from has have i in is it its of on or our so that the their them then there these they this to us was we were what when where which who will with you your can do does how should would could about into over than also any some more most very just get got want like need".split(
    " "
  )
);

/** Small synonym map so "falls" matches "waterfall", "coffee" matches "cafe", etc. */
const SYNONYMS: Record<string, string[]> = {
  waterfall: ["falls", "cascade"],
  falls: ["waterfall", "cascade"],
  cafe: ["coffee", "tea"],
  coffee: ["cafe", "filter"],
  food: ["cuisine", "restaurant", "meal", "eat"],
  eat: ["food", "meal", "restaurant"],
  cheap: ["budget", "affordable", "cost"],
  budget: ["cost", "price", "cheap", "rupee"],
  cost: ["price", "budget", "rupee"],
  price: ["cost", "budget"],
  transport: ["cab", "bus", "taxi", "getting", "around"],
  taxi: ["cab", "transport"],
  quiet: ["peaceful", "calm"],
  peaceful: ["quiet", "calm"],
  calm: ["quiet", "peaceful"],
  photo: ["photography", "light", "sunset"],
  photography: ["photo", "light"],
  sunset: ["dusk", "viewpoint", "evening"],
  season: ["best", "time", "weather", "month"],
  weather: ["season", "rain", "monsoon", "climate"],
  rain: ["monsoon", "weather"],
  temple: ["spiritual", "shrine"],
  trek: ["hike", "trail", "adventure"],
  hike: ["trek", "trail"],
  kid: ["family", "children"],
  family: ["kid", "children", "accessibility"],
  night: ["nightlife", "evening"],
};

function stem(w: string): string {
  if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 4 && w.endsWith("es")) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  if (w.length > 4 && w.endsWith("ed")) return w.slice(0, -2);
  return w;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map(stem);
}

function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function localEmbed(text: string): number[] {
  const tokens = tokenize(text);
  const vec = new Array<number>(LOCAL_DIM).fill(0);
  const counts = new Map<string, number>();
  const bump = (t: string, w: number) => counts.set(t, (counts.get(t) ?? 0) + w);

  tokens.forEach((t, i) => {
    bump(t, 1);
    (SYNONYMS[t] ?? []).forEach((s) => bump(stem(s), 0.45));
    if (i < tokens.length - 1) bump(`${t}_${tokens[i + 1]}`, 0.7); // bigrams
  });

  counts.forEach((count, term) => {
    const h = fnv1a(term);
    const idx = h % LOCAL_DIM;
    const sign = (h >>> 16) & 1 ? 1 : -1;
    vec[idx] += sign * (1 + Math.log(count));
  });

  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => v / norm);
}

export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) dot += a[i] * b[i];
  return dot; // vectors are L2-normalised
}

export interface EmbedResult {
  vectors: number[][];
  model: string;
}

/** Remote (OpenAI) embeddings. Throws when no key is configured. */
export async function embedRemote(texts: string[]): Promise<EmbedResult> {
  const client = getOpenAI();
  if (!client) throw new Error("OpenAI is not configured");
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 96) {
    const batch = texts.slice(i, i + 96).map((t) => t.slice(0, 7000));
    const res = await client.embeddings.create({ model: config.embeddingModel, input: batch });
    res.data.forEach((d) => out.push(d.embedding));
  }
  return { vectors: out, model: config.embeddingModel };
}

export function embedLocal(texts: string[]): EmbedResult {
  return { vectors: texts.map(localEmbed), model: LOCAL_MODEL };
}

export async function embedTexts(texts: string[], opts?: { preferRemote?: boolean }): Promise<EmbedResult> {
  if ((opts?.preferRemote ?? true) && features().openai) {
    try {
      return await embedRemote(texts);
    } catch {
      /* fall through to local */
    }
  }
  return embedLocal(texts);
}
