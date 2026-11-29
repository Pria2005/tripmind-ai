/**
 * localStorage helpers: draft trips (unsaved), chat history and the anonymous guest id.
 * All access is wrapped — storage can be unavailable (private mode, quota, SSR).
 */
import type { ChatMessage, Trip } from "@/types/trip";

const P = "tripmind:";

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return typeof window === "undefined" ? fallback : fn();
  } catch {
    return fallback;
  }
}

export function getGuestId(): string {
  return safe(() => {
    let id = localStorage.getItem(`${P}guest`);
    if (!id) {
      const bytes = crypto.getRandomValues(new Uint8Array(12));
      id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(`${P}guest`, id);
    }
    return id;
  }, "server-render-guest");
}

export function saveDraft(trip: Trip): void {
  safe(() => localStorage.setItem(`${P}trip:${trip.id}`, JSON.stringify(trip)), undefined);
}

export function loadDraft(id: string): Trip | null {
  return safe(() => {
    const raw = localStorage.getItem(`${P}trip:${id}`);
    return raw ? (JSON.parse(raw) as Trip) : null;
  }, null);
}

export function removeDraft(id: string): void {
  safe(() => {
    localStorage.removeItem(`${P}trip:${id}`);
    localStorage.removeItem(`${P}chat:${id}`);
  }, undefined);
}

export function listDrafts(): Trip[] {
  return safe(() => {
    const out: Trip[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(`${P}trip:`)) {
        try {
          const t = JSON.parse(localStorage.getItem(k) || "null") as Trip | null;
          if (t && t.status === "draft") out.push(t);
        } catch {
          /* skip corrupt entry */
        }
      }
    }
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, []);
}

export function saveChat(id: string, messages: ChatMessage[]): void {
  safe(() => localStorage.setItem(`${P}chat:${id}`, JSON.stringify(messages.slice(-40))), undefined);
}

export function loadChat(id: string): ChatMessage[] {
  return safe(() => JSON.parse(localStorage.getItem(`${P}chat:${id}`) || "[]") as ChatMessage[], []);
}

export function saveLastRequest(req: unknown): void {
  safe(() => localStorage.setItem(`${P}last-request`, JSON.stringify(req)), undefined);
}

export function loadLastRequest<T>(): T | null {
  return safe(() => {
    const raw = localStorage.getItem(`${P}last-request`);
    return raw ? (JSON.parse(raw) as T) : null;
  }, null);
}
