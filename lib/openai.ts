import OpenAI from "openai";
import type { ZodTypeAny, z } from "zod";
import { ApiError } from "./api";
import { config, features } from "./env";
import { log } from "./logger";

let client: OpenAI | null = null;

export function getOpenAI(): OpenAI | null {
  if (!features().openai) return null;
  if (!client) {
    client = new OpenAI({ apiKey: config.openaiKey, timeout: 60_000, maxRetries: 1 });
  }
  return client;
}

export type ChatMsg = { role: "system" | "user" | "assistant"; content: string };

function stripFences(s: string): string {
  const t = s.trim();
  const m = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return m ? m[1] : t;
}

export function mapOpenAIError(e: unknown): ApiError {
  const status = (e as { status?: number })?.status;
  if (status === 401) return new ApiError(503, "LLM_AUTH", "The AI provider rejected the API key. Check OPENAI_API_KEY.");
  if (status === 429)
    return new ApiError(503, "LLM_RATE_LIMIT", "The AI provider is rate-limiting requests right now. Please retry shortly.");
  const name = (e as { name?: string })?.name;
  if (name === "APIConnectionTimeoutError" || (e as Error)?.message?.toLowerCase().includes("timed out"))
    return new ApiError(504, "LLM_TIMEOUT", "The AI took too long to respond. Please try again.");
  return new ApiError(502, "LLM_ERROR", "The AI provider returned an error. Please try again.");
}

/**
 * Call the model asking for a JSON object, validate it with zod, and retry once with the validation
 * error fed back to the model ("self-repair") before giving up.
 */
export async function llmJson<S extends ZodTypeAny>(
  schema: S,
  messages: ChatMsg[],
  opts?: { temperature?: number; maxTokens?: number }
): Promise<z.infer<S>> {
  const openai = getOpenAI();
  if (!openai) throw new ApiError(503, "LLM_DISABLED", "No LLM is configured.");

  const convo: ChatMsg[] = [...messages];
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await openai.chat.completions.create({
        model: config.openaiModel,
        messages: convo,
        response_format: { type: "json_object" },
        temperature: opts?.temperature ?? 0.4,
        max_tokens: opts?.maxTokens ?? 4096,
      });
      const content = res.choices[0]?.message?.content ?? "";
      let parsed: unknown;
      try {
        parsed = JSON.parse(stripFences(content));
      } catch {
        lastError = "The response was not valid JSON.";
        convo.push({ role: "assistant", content: content.slice(0, 2000) });
        convo.push({ role: "user", content: `${lastError} Return ONLY a valid JSON object matching the requested shape.` });
        continue;
      }
      const result = schema.safeParse(parsed);
      if (result.success) return result.data;
      lastError = result.error.issues
        .slice(0, 5)
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ");
      log.warn("llm", "Model output failed schema validation", { attempt, issues: lastError });
      convo.push({ role: "assistant", content: content.slice(0, 2000) });
      convo.push({
        role: "user",
        content: `Your JSON did not match the schema (${lastError}). Fix those problems and return ONLY the corrected JSON object.`,
      });
    } catch (e) {
      throw mapOpenAIError(e);
    }
  }
  throw new ApiError(502, "LLM_INVALID_OUTPUT", "The AI returned an itinerary we couldn't read. Please try again.");
}
