export const HKMA_SOURCE = "Hong Kong Monetary Authority · Press releases";
export const HKMA_ENDPOINT = "https://api.hkma.gov.hk/public/press-releases?lang=en&pagesize=100";

/** The regulator feed includes routine notices. No sentiment or issuer is inferred here. */
export function parseReleases(input: unknown) {
  const payload = input as { header?: { success?: boolean }; result?: { records?: unknown[] } } | null;
  const records = payload?.result?.records;
  if (!payload?.header?.success || !Array.isArray(records)) throw Error("Unexpected HKMA response");
  const seen = new Set<string>();
  const items = [];
  for (const record of records.slice(0, 100)) {
    if (!record || typeof record !== "object") continue;
    const { link, title, date } = record as Record<string, unknown>;
    if (typeof link !== "string" || typeof title !== "string" || typeof date !== "string") continue;
    if (!/^https:\/\/www\.hkma\.gov\.hk\/eng\/news-and-media\/press-releases\/\d{4}\/\d{2}\/[a-zA-Z0-9-]+\/?$/.test(link)) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) continue;
    const id = `hkma-${link.split("/").filter(Boolean).at(-1)}`;
    if (seen.has(id) || !title.trim() || title.length > 600) continue;
    seen.add(id);
    items.push({ id, published: date, title: title.replace(/\s+/g, " ").trim(), url: link });
  }
  if (!items.length) throw Error("No usable HKMA releases");
  return { source: HKMA_SOURCE, items: items.sort((a,b) => b.published.localeCompare(a.published)) };
}
