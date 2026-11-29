/**
 * Browser-side API helper. Adds the identity headers (Supabase bearer token or anonymous guest id)
 * and turns error payloads into typed errors the UI can show.
 */
import type { GenerationProgress, Trip, TripRequest } from "@/types/trip";

export class ClientApiError extends Error {
  code: string;
  status: number;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type HeaderProvider = () => Promise<Record<string, string>>;
let headerProvider: HeaderProvider = async () => ({});

export function setAuthHeaderProvider(fn: HeaderProvider) {
  headerProvider = fn;
}

async function parseError(res: Response): Promise<ClientApiError> {
  try {
    const j = await res.json();
    return new ClientApiError(res.status, j?.error?.code ?? "ERROR", j?.error?.message ?? "Request failed");
  } catch {
    return new ClientApiError(res.status, "ERROR", "Request failed. Please try again.");
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const auth = await headerProvider();
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { "Content-Type": "application/json", ...auth, ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ClientApiError(0, "NETWORK", "Can't reach the server. Check your connection and try again.");
  }
  if (!res.ok) throw await parseError(res);
  return (await res.json()) as T;
}

/** Streams progress from POST /api/trips/generate (NDJSON) and resolves with the finished trip. */
export async function generateTripStream(request: TripRequest, onProgress: (p: GenerationProgress) => void, signal?: AbortSignal): Promise<Trip> {
  const auth = await headerProvider();
  let res: Response;
  try {
    res = await fetch("/api/trips/generate", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", Accept: "application/x-ndjson", ...auth },
      body: JSON.stringify(request),
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ClientApiError(0, "NETWORK", "Can't reach the server. Check your connection and try again.");
  }
  if (!res.ok || !res.body) throw await parseError(res);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let trip: Trip | null = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line) continue;
      const evt = JSON.parse(line);
      if (evt.type === "progress") onProgress({ stage: evt.stage, message: evt.message });
      else if (evt.type === "result") trip = evt.trip as Trip;
      else if (evt.type === "error") throw new ClientApiError(500, evt.error?.code ?? "ERROR", evt.error?.message ?? "Trip generation failed");
    }
  }
  if (!trip) throw new ClientApiError(500, "EMPTY", "The server finished without returning a trip. Please try again.");
  return trip;
}
