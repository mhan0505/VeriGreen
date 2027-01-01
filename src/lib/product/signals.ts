import { hkmaId, validDay } from "./monitor-source.ts";
import { parseFeed } from "./monitoring.ts";

export const HKMA_SOURCE = "Hong Kong Monetary Authority · Press releases";
export const HKMA_ENDPOINT = "https://api.hkma.gov.hk/public/press-releases?lang=en&pagesize=100";

/** The regulator feed includes routine notices. No sentiment or issuer is inferred here. */
export function parseReleases(input: unknown) {
  const payload = input as {
    header?: { success?: boolean };
    result?: { records?: unknown[] };
  } | null;
  const records = payload?.result?.records;
  if (payload?.header?.success !== true || !Array.isArray(records))
    throw Error("Unexpected HKMA response");
  const seen = new Set<string>();
  const items = [];
  for (const record of records.slice(0, 100)) {
    if (!record || typeof record !== "object") continue;
    const { link, title, date } = record as Record<string, unknown>;
    if (typeof link !== "string" || typeof title !== "string" || typeof date !== "string") continue;
    const id = hkmaId(link);
    if (!id || !validDay(date) || seen.has(id) || !title.trim() || title.length > 600) continue;
    seen.add(id);
    items.push({ id, published: date, title: title.replace(/\s+/g, " ").trim(), url: link });
  }
  if (records.length && !items.length) throw Error("No usable HKMA releases");
  return {
    source: HKMA_SOURCE,
    partial: records.length >= 100 || items.length < records.length,
    items: items.sort((a, b) => b.published.localeCompare(a.published)),
  };
}

export function parseHkmaFeed(input: unknown) {
  const batch = parseFeed(input);
  if (
    batch.source !== HKMA_SOURCE ||
    batch.items.length > 100 ||
    batch.items.some((item) => hkmaId(item.url) !== item.id)
  )
    throw Error("Invalid HKMA citation");
  return batch;
}
