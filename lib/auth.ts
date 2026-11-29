/**
 * Request identity.
 *  - Supabase mode : verify the bearer access token with Supabase Auth -> real user id.
 *  - Local mode    : anonymous guest id sent by the browser (x-guest-id). Fine for a single-machine demo,
 *                    NOT a security boundary — use Supabase for anything shared or deployed.
 */
import { ApiError } from "./api";
import { features } from "./env";
import { getSupabaseAdmin } from "./supabase";

export interface Identity {
  userId: string;
  kind: "user" | "guest";
}

const GUEST_ID = /^[A-Za-z0-9_-]{8,64}$/;

export async function requireIdentity(req: Request): Promise<Identity> {
  if (features().supabase) {
    const header = req.headers.get("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) throw new ApiError(401, "UNAUTHENTICATED", "Please sign in to save and view your trips.");
    const sb = getSupabaseAdmin()!;
    const { data, error } = await sb.auth.getUser(token);
    if (error || !data.user) throw new ApiError(401, "UNAUTHENTICATED", "Your session has expired. Please sign in again.");
    return { userId: data.user.id, kind: "user" };
  }
  const gid = req.headers.get("x-guest-id") ?? "";
  if (!GUEST_ID.test(gid)) throw new ApiError(401, "UNAUTHENTICATED", "Missing guest session. Reload the page and try again.");
  return { userId: `guest_${gid}`, kind: "guest" };
}
