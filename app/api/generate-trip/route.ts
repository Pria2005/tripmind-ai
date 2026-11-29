/**
 * Alias kept for the folder layout in the PRD (§19). The canonical endpoint is POST /api/trips/generate.
 */
import { POST as generate } from "../trips/generate/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = generate;
