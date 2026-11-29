import { enforceRateLimit, errorResponse, json, parseJson } from "@/lib/api";
import { ragRequestSchema } from "@/lib/schemas";
import { retrieve, toKnowledgeRef } from "@/lib/rag";
import { findDestination } from "@/lib/data/destinations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/rag/retrieve { query, destination?, topK? }
 * Testing / internal endpoint: returns the retrieved knowledge chunks with scores and source references.
 */
export async function POST(req: Request) {
  try {
    enforceRateLimit(req, "rag", 60);
    const body = await parseJson(req, ragRequestSchema);
    const dest = body.destination ? (findDestination(body.destination)?.slug ?? body.destination) : undefined;
    const result = await retrieve(body.query, { destination: dest, topK: body.topK });
    return json({
      mode: result.mode,
      embeddingModel: result.embeddingModel,
      results: result.chunks.map((c) => ({ ...toKnowledgeRef(c), destination: c.destination, topic: c.topic, text: c.text })),
    });
  } catch (e) {
    return errorResponse(e, "rag");
  }
}
