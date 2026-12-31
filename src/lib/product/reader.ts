import { normalizeQuote } from "./workspace.ts";

/** Map the workspace's normalized match back to the unmodified PDF text. */
export function quoteRange(text: string, quote: string) {
  const needle = normalizeQuote(quote);
  if (!needle) return null;
  const start = normalizeQuote(text).indexOf(needle);
  if (start < 0) return null;

  // Most pages only need whitespace folding. Segment the exceptions so a
  // ligature, combining accent or surrogate pair cannot shift the highlight.
  const normalized = text.normalize("NFKC");
  const units = normalized === text ? text : new Intl.Segmenter().segment(text);
  let position = 0;
  let offset = 0;
  let from = -1;
  let space = true;
  for (const unit of units) {
    const raw = typeof unit === "string" ? unit : unit.segment;
    const value = typeof unit === "string" ? raw : raw.normalize("NFKC");
    for (const char of value) {
      const whitespace = /\s/u.test(char);
      if (whitespace && space) continue;
      space = whitespace;
      if (offset === start) from = position;
      offset += char.length;
      if (offset >= start + needle.length) return { from, to: position + raw.length };
    }
    position += raw.length;
  }
  return null;
}

/** Advance in document order. Keep the final card available for amendments. */
export function nextReviewId(
  claims: readonly { id: string }[],
  pending: readonly { id: string }[],
  currentId: string,
) {
  const remaining = new Set(pending.map((claim) => claim.id));
  const index = claims.findIndex((claim) => claim.id === currentId);
  for (let step = 1; step < claims.length; step++) {
    const next = claims[(index + step) % claims.length];
    if (remaining.has(next.id)) return next.id;
  }
  return currentId;
}
