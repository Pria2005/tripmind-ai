/**
 * Sliding-window in-memory rate limiter.
 * Good for a single server instance and local dev. On serverless (Vercel) each instance has its own
 * window — swap the Map for Upstash Redis / Vercel KV when you need a global limit.
 */
const hits = new Map<string, number[]>();

export interface RateResult {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
}

export function rateLimit(key: string, limit: number, windowMs = 60_000): RateResult {
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) {
    hits.set(key, arr);
    return { ok: false, remaining: 0, retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - arr[0])) / 1000)) };
  }
  arr.push(now);
  hits.set(key, arr);
  if (hits.size > 5000) {
    // opportunistic cleanup
    hits.forEach((v, k) => {
      if (!v.length || now - v[v.length - 1] > windowMs) hits.delete(k);
    });
  }
  return { ok: true, remaining: limit - arr.length, retryAfterSec: 0 };
}
