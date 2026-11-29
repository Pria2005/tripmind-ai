/**
 * Minimal structured logger. Never logs request bodies, trip contents, tokens or keys.
 */
const SECRET_PATTERNS = [/sk-[A-Za-z0-9_-]{10,}/g, /AIza[0-9A-Za-z_-]{20,}/g, /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g];

function redact(value: unknown): unknown {
  if (typeof value === "string") {
    return SECRET_PATTERNS.reduce((acc, re) => acc.replace(re, "[redacted]"), value).slice(0, 300);
  }
  if (value instanceof Error) return redact(value.message);
  return value;
}

type Level = "info" | "warn" | "error";

function emit(level: Level, scope: string, message: string, meta?: Record<string, unknown>) {
  const safeMeta: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta ?? {})) safeMeta[k] = redact(v);
  const line = `[${new Date().toISOString()}] ${level.toUpperCase()} ${scope}: ${redact(message)}`;
  const fn = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  if (Object.keys(safeMeta).length) fn(line, safeMeta);
  else fn(line);
}

export const log = {
  info: (scope: string, message: string, meta?: Record<string, unknown>) => emit("info", scope, message, meta),
  warn: (scope: string, message: string, meta?: Record<string, unknown>) => emit("warn", scope, message, meta),
  error: (scope: string, message: string, meta?: Record<string, unknown>) => emit("error", scope, message, meta),
};
