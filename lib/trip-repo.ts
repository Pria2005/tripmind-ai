/**
 * Trip persistence (FR-12).
 *  - SupabaseRepo : normalised tables (trips, trip_days, itinerary_items, places, trip_chat_messages)
 *                   plus a full `plan` JSON snapshot for lossless reloads.
 *  - FileRepo     : ./data/trips.json for guest/local mode.
 * Every query is scoped to the verified user id.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { ApiError } from "./api";
import { config, features } from "./env";
import { log } from "./logger";
import { getSupabaseAdmin } from "./supabase";
import type { ChatMessage, Trip } from "@/types/trip";

export interface TripSummary {
  id: string;
  title: string;
  destination: string;
  startDate: string;
  endDate: string;
  travelers: number;
  budget: number;
  currency: string;
  total: number;
  status: Trip["status"];
  stops: number;
  updatedAt: string;
}

export interface TripRepo {
  list(userId: string): Promise<TripSummary[]>;
  get(userId: string, id: string): Promise<{ trip: Trip; messages: ChatMessage[] } | null>;
  upsert(userId: string, trip: Trip): Promise<Trip>;
  remove(userId: string, id: string): Promise<boolean>;
  appendChat(userId: string, tripId: string, messages: ChatMessage[]): Promise<void>;
}

export function summarize(t: Trip): TripSummary {
  return {
    id: t.id,
    title: t.title,
    destination: t.destination.name,
    startDate: t.request.startDate,
    endDate: t.request.endDate,
    travelers: t.request.travelers,
    budget: t.request.budget,
    currency: t.request.currency,
    total: t.budget.total,
    status: t.status,
    stops: t.days.reduce((s, d) => s + d.activities.filter((a) => a.category !== "food" && a.category !== "cafe").length, 0),
    updatedAt: t.updatedAt,
  };
}

/* ───────────────────────── file repo ───────────────────────── */

interface FileShape {
  trips: Record<string, Record<string, Trip>>;
  chats: Record<string, Record<string, ChatMessage[]>>;
}

const FILE = path.join(process.cwd(), "data", "trips.json");
let queue: Promise<unknown> = Promise.resolve();

async function readFileDb(): Promise<FileShape> {
  try {
    const raw = await fs.readFile(FILE, "utf8");
    const j = JSON.parse(raw) as Partial<FileShape>;
    return { trips: j.trips ?? {}, chats: j.chats ?? {} };
  } catch {
    return { trips: {}, chats: {} };
  }
}

async function writeFileDb(db: FileShape): Promise<void> {
  try {
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    const tmp = `${FILE}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(db, null, 2), "utf8");
    await fs.rename(tmp, FILE);
  } catch (e) {
    log.error("repo", "Could not write local trip store", { error: e instanceof Error ? e.message : String(e) });
    throw new ApiError(500, "STORE_WRITE", "Couldn't save to local storage (is the filesystem read-only?). Configure Supabase for hosted deployments.");
  }
}

function serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn);
  queue = next.catch(() => undefined);
  return next;
}

const fileRepo: TripRepo = {
  list: (userId) =>
    serial(async () => {
      const db = await readFileDb();
      return Object.values(db.trips[userId] ?? {})
        .map(summarize)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }),
  get: (userId, id) =>
    serial(async () => {
      const db = await readFileDb();
      const trip = db.trips[userId]?.[id];
      return trip ? { trip, messages: db.chats[userId]?.[id] ?? [] } : null;
    }),
  upsert: (userId, trip) =>
    serial(async () => {
      const db = await readFileDb();
      db.trips[userId] = db.trips[userId] ?? {};
      const prev = db.trips[userId][trip.id];
      const saved: Trip = { ...trip, createdAt: prev?.createdAt ?? trip.createdAt, updatedAt: new Date().toISOString() };
      db.trips[userId][trip.id] = saved;
      await writeFileDb(db);
      return saved;
    }),
  remove: (userId, tripId) =>
    serial(async () => {
      const db = await readFileDb();
      if (!db.trips[userId]?.[tripId]) return false;
      delete db.trips[userId][tripId];
      if (db.chats[userId]) delete db.chats[userId][tripId];
      await writeFileDb(db);
      return true;
    }),
  appendChat: (userId, tripId, messages) =>
    serial(async () => {
      const db = await readFileDb();
      if (!db.trips[userId]?.[tripId]) return;
      db.chats[userId] = db.chats[userId] ?? {};
      const cutoff = Date.now() - config.chatRetentionDays * 86_400_000;
      const all = [...(db.chats[userId][tripId] ?? []), ...messages].filter((m) => Date.parse(m.createdAt) >= cutoff);
      db.chats[userId][tripId] = all.slice(-100);
      await writeFileDb(db);
    }),
};

/* ───────────────────────── supabase repo ───────────────────────── */

const supabaseRepo: TripRepo = {
  async list(userId) {
    const sb = getSupabaseAdmin()!;
    const { data, error } = await sb
      .from("trips")
      .select("plan, updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(200);
    if (error) throw dbError(error);
    return (data ?? []).map((r: { plan: Trip; updated_at: string }) => ({ ...summarize(r.plan), updatedAt: r.updated_at }));
  },

  async get(userId, tripId) {
    const sb = getSupabaseAdmin()!;
    const { data, error } = await sb.from("trips").select("plan, updated_at").eq("user_id", userId).eq("id", tripId).maybeSingle();
    if (error) throw dbError(error);
    if (!data) return null;
    const { data: msgs } = await sb
      .from("trip_chat_messages")
      .select("id, role, message, created_at")
      .eq("trip_id", tripId)
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(100);
    return {
      trip: { ...(data.plan as Trip), updatedAt: data.updated_at },
      messages: (msgs ?? []).map((m: { id: string; role: "user" | "assistant"; message: string; created_at: string }) => ({
        id: m.id,
        role: m.role,
        content: m.message,
        createdAt: m.created_at,
      })),
    };
  },

  async upsert(userId, trip) {
    const sb = getSupabaseAdmin()!;
    const now = new Date().toISOString();
    const saved: Trip = { ...trip, updatedAt: now };

    // Ownership guard: never let one user overwrite another user's trip id.
    const { data: existing, error: e0 } = await sb.from("trips").select("user_id").eq("id", trip.id).maybeSingle();
    if (e0) throw dbError(e0);
    if (existing && existing.user_id !== userId) throw new ApiError(403, "FORBIDDEN", "You don't have access to that trip.");

    const { error: e1 } = await sb.from("trips").upsert({
      id: trip.id,
      user_id: userId,
      title: trip.title,
      destination: trip.destination.name,
      start_date: trip.request.startDate,
      end_date: trip.request.endDate,
      traveler_count: trip.request.travelers,
      budget: trip.request.budget,
      currency: trip.request.currency,
      travel_style: trip.request.travelStyle,
      interests: trip.request.interests,
      status: trip.status,
      total_estimate: trip.budget.total,
      plan: saved,
      updated_at: now,
    });
    if (e1) throw dbError(e1);

    // Normalised projection (replace-all for this trip).
    await sb.from("trip_days").delete().eq("trip_id", trip.id);
    const dayRows = trip.days.map((d) => ({ id: `${trip.id}:d${d.dayNumber}`, trip_id: trip.id, day_number: d.dayNumber, date: d.date, title: d.title, notes: d.summary ?? null }));
    if (dayRows.length) {
      const { error } = await sb.from("trip_days").insert(dayRows);
      if (error) throw dbError(error);
    }

    const placeRows = new Map<string, Record<string, unknown>>();
    const itemRows = trip.days.flatMap((d) =>
      d.activities.map((a, i) => {
        if (a.placeId) {
          placeRows.set(a.placeId, {
            provider_place_id: a.placeId,
            name: a.name,
            address: a.address ?? null,
            category: a.category,
            latitude: a.latitude,
            longitude: a.longitude,
            rating: a.rating ?? null,
            provider_metadata: { source: a.placeSource },
          });
        }
        return {
          id: a.id,
          trip_day_id: `${trip.id}:d${d.dayNumber}`,
          provider_place_id: a.placeId,
          name: a.name,
          category: a.category,
          start_time: a.startTime,
          duration_minutes: a.durationMinutes,
          estimated_cost: a.estimatedCost,
          description: a.description,
          latitude: a.latitude,
          longitude: a.longitude,
          sequence_order: i,
        };
      })
    );
    if (placeRows.size) await sb.from("places").upsert(Array.from(placeRows.values()), { onConflict: "provider_place_id" });
    if (itemRows.length) {
      const { error } = await sb.from("itinerary_items").insert(itemRows);
      if (error) throw dbError(error);
    }
    return saved;
  },

  async remove(userId, tripId) {
    const sb = getSupabaseAdmin()!;
    const { data, error } = await sb.from("trips").delete().eq("id", tripId).eq("user_id", userId).select("id");
    if (error) throw dbError(error);
    return (data ?? []).length > 0;
  },

  async appendChat(userId, tripId, messages) {
    const sb = getSupabaseAdmin()!;
    const { data: owns } = await sb.from("trips").select("id").eq("id", tripId).eq("user_id", userId).maybeSingle();
    if (!owns) return;
    const rows = messages.map((m) => ({ trip_id: tripId, user_id: userId, role: m.role, message: m.content.slice(0, 4000), created_at: m.createdAt }));
    if (rows.length) await sb.from("trip_chat_messages").insert(rows);
    // retention: drop messages older than the configured window
    const cutoff = new Date(Date.now() - config.chatRetentionDays * 86_400_000).toISOString();
    await sb.from("trip_chat_messages").delete().eq("trip_id", tripId).lt("created_at", cutoff);
  },
};

function dbError(e: { message: string }): ApiError {
  log.error("repo", "Database error", { error: e.message });
  return new ApiError(502, "DB_ERROR", "We couldn't reach the trip database. Please try again.");
}

export function getRepo(): TripRepo {
  return features().supabase ? supabaseRepo : fileRepo;
}
