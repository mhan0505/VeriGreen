/**
 * Safe upstream error details for API responses.
 *
 * Raw model output (which may contain page text, prompt echoes or a model's
 * own fabricated verdicts) and provider payloads must never be reflected back
 * to the browser in full. A short, sanitised detail is enough to debug an
 * outage without leaking source content or credentials.
 */

const MAX_SAFE_DETAIL = 160;

export function sanitizeUpstreamDetail(raw: unknown, limit = MAX_SAFE_DETAIL): string {
  if (typeof raw !== "string") return "";
  let text = raw
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [redacted]")
    .replace(/\b(?:sk|key|token)[-_][A-Za-z0-9_-]{8,}\b/gi, "[redacted]")
    .replace(/https?:\/\/[^\s"'<>]+/gi, "[url]")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length > limit) {
    text = `${text.slice(0, Math.max(0, limit - 1)).trimEnd()}…`;
  }
  return text;
}

/** True only for a bounded, non-empty detail string; useful for guards. */
export function hasSafeDetail(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_SAFE_DETAIL;
}
