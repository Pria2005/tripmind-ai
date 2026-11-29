/**
 * Embeds the markdown guides in /knowledge and upserts them into Supabase (pgvector).
 *
 *   npm run ingest
 *
 * Requires OPENAI_API_KEY, NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local,
 * and supabase/schema.sql applied. Safe to re-run: chunk ids are deterministic, so rows are upserted.
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  const [{ features }, { loadKnowledgeChunks }, { embedRemote }, { getSupabaseAdmin }] = await Promise.all([
    import("../lib/env"),
    import("../lib/rag"),
    import("../lib/embeddings"),
    import("../lib/supabase"),
  ]);

  const f = features();
  if (!f.openai || !f.supabase) {
    console.error("✖ Ingestion needs both OPENAI_API_KEY and Supabase keys (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY).");
    console.error("  Without them TripMind uses the built-in local index automatically — no ingestion required.");
    process.exit(1);
  }

  const sb = getSupabaseAdmin()!;
  const chunks = loadKnowledgeChunks();
  if (!chunks.length) {
    console.error("✖ No guides found in /knowledge/travel-guides.");
    process.exit(1);
  }
  console.log(`Embedding ${chunks.length} chunks…`);
  const { vectors, model } = await embedRemote(chunks.map((c) => `${c.documentTitle} — ${c.topic}\n${c.text}`));
  if (vectors[0]?.length !== 1536) {
    console.error(`✖ Embedding dimension is ${vectors[0]?.length}, but supabase/schema.sql expects vector(1536). Use text-embedding-3-small or edit the schema.`);
    process.exit(1);
  }

  const docs = new Map<string, { id: string; destination: string; title: string; source: string }>();
  for (const c of chunks) docs.set(c.destination, { id: c.destination, destination: c.destination, title: c.documentTitle, source: c.source });
  const d = await sb.from("knowledge_documents").upsert(Array.from(docs.values()), { onConflict: "id" });
  if (d.error) throw d.error;

  const rows = chunks.map((c, i) => ({
    id: c.id,
    document_id: c.destination,
    destination: c.destination,
    chunk_text: c.text,
    metadata: c.metadata,
    embedding: vectors[i] as unknown as string,
  }));
  for (let i = 0; i < rows.length; i += 50) {
    const { error } = await sb.from("knowledge_chunks").upsert(rows.slice(i, i + 50), { onConflict: "id" });
    if (error) throw error;
    process.stdout.write(`  upserted ${Math.min(i + 50, rows.length)}/${rows.length}\r`);
  }
  console.log(`\n✔ Ingested ${rows.length} chunks from ${docs.size} guides (model: ${model}).`);
}

main().catch((e) => {
  console.error("✖ Ingestion failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
