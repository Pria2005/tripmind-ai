/**
 * Runtime feature detection. Every external service is optional: when a key is missing
 * the app degrades to a clearly-labelled fallback instead of failing.
 */
export interface Features {
  openai: boolean;
  google: boolean;
  googleBrowserMap: boolean;
  supabase: boolean;
  /** Keyless OpenStreetMap fallback for places anywhere in India (on unless OSM_ENABLED=false). */
  osm: boolean;
}

export function features(): Features {
  return {
    openai: Boolean(process.env.OPENAI_API_KEY),
    google: Boolean(process.env.GOOGLE_MAPS_API_KEY),
    googleBrowserMap: Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY),
    supabase: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
        process.env.SUPABASE_SERVICE_ROLE_KEY
    ),
    osm: process.env.OSM_ENABLED !== "false",
  };
}

export const config = {
  get openaiKey() {
    return process.env.OPENAI_API_KEY || "";
  },
  get openaiModel() {
    return process.env.OPENAI_MODEL || "gpt-4o-mini";
  },
  get embeddingModel() {
    return process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small";
  },
  get googleKey() {
    return process.env.GOOGLE_MAPS_API_KEY || "";
  },
  get supabaseUrl() {
    return process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  },
  get supabaseAnonKey() {
    return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  },
  get supabaseServiceKey() {
    return process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  },
  get rateLimitPerMinute() {
    const n = Number(process.env.RATE_LIMIT_PER_MINUTE);
    return Number.isFinite(n) && n > 0 ? n : 12;
  },
  get chatRetentionDays() {
    const n = Number(process.env.CHAT_RETENTION_DAYS);
    return Number.isFinite(n) && n > 0 ? n : 30;
  },
};
