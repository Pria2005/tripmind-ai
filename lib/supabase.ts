import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config, features } from "./env";

let admin: SupabaseClient | null = null;

/** Service-role client. Server only — bypasses RLS, so every query must filter by the verified user id. */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (!features().supabase) return null;
  if (!admin) {
    admin = createClient(config.supabaseUrl, config.supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return admin;
}
