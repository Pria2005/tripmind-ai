/**
 * Input hygiene helpers. All free text that reaches an LLM prompt goes through here first.
 */

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function cleanText(input: unknown, maxLen = 600): string {
  if (typeof input !== "string") return "";
  return input
    .replace(CONTROL_CHARS, " ")
    .replace(/<\/?(system|assistant|developer|tool)[^>]*>/gi, " ") // strip pseudo role tags
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

/** Wrap untrusted text so the model can tell data from instructions. */
export function asUntrusted(label: string, text: string): string {
  const safe = text.replace(/<\/?untrusted[^>]*>/gi, "");
  return `<untrusted source="${label}">\n${safe}\n</untrusted>`;
}

export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function slugify(s: string): string {
  return normalizeName(s).replace(/\s+/g, "-");
}
