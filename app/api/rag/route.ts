/**
 * Alias kept for the folder layout in the PRD (§19). The canonical endpoint is POST /api/rag/retrieve.
 */
import { POST as retrievePost } from "./retrieve/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = retrievePost;
