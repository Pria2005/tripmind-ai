import { NextResponse } from "next/server";
import type { ZodTypeAny, z } from "zod";
import { config } from "./env";
import { log } from "./logger";
import { rateLimit } from "./rate-limit";

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function json<T>(data: T, init?: number | ResponseInit) {
  const responseInit = typeof init === "number" ? { status: init } : init;
  return NextResponse.json(data, {
    ...responseInit,
    headers: { "Cache-Control": "no-store", ...(responseInit?.headers ?? {}) },
  });
}

export function errorResponse(err: unknown, scope: string) {
  if (err instanceof ApiError) {
    return json({ error: { code: err.code, message: err.message } }, err.status);
  }
  log.error(scope, "Unhandled error", { error: err instanceof Error ? err.message : String(err) });
  return json(
    { error: { code: "INTERNAL", message: "Something went wrong on our side. Please try again in a moment." } },
    500
  );
}

export function clientKey(req: Request, suffix = ""): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = fwd || req.headers.get("x-real-ip") || "local";
  return `${ip}:${suffix}`;
}

export function enforceRateLimit(req: Request, bucket: string, limit = config.rateLimitPerMinute) {
  const r = rateLimit(clientKey(req, bucket), limit);
  if (!r.ok) {
    throw new ApiError(429, "RATE_LIMITED", `You're going a little fast. Try again in ${r.retryAfterSec}s.`);
  }
}

export async function parseJson<S extends ZodTypeAny>(req: Request, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    const text = await req.text();
    if (text.length > 400_000) throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Request body is too large.");
    raw = JSON.parse(text);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(400, "BAD_JSON", "Request body must be valid JSON.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const where = first?.path?.length ? `${first.path.join(".")}: ` : "";
    throw new ApiError(400, "VALIDATION", `${where}${first?.message ?? "Invalid request"}`);
  }
  return parsed.data;
}

export function parseQuery<S extends ZodTypeAny>(url: URL, schema: S): z.infer<S> {
  const obj: Record<string, string> = {};
  url.searchParams.forEach((v, k) => {
    obj[k] = v;
  });
  const parsed = schema.safeParse(obj);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new ApiError(400, "VALIDATION", `${first?.path?.join(".") ?? "query"}: ${first?.message ?? "Invalid query"}`);
  }
  return parsed.data;
}

export function uid(prefix = "id"): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}
