import { z } from "zod";
import { entityKey, validDay, type NewsItem } from "./monitoring.ts";

export const hkexOrigin = "https://www.hkex.com.hk";
export const hkexIndex = `${hkexOrigin}/News/Regulatory-Announcements?sc_lang=en`;
export const hkexLimit = 5;

export function stockCode(value: unknown) {
  if (typeof value !== "string" || !/^\d{1,5}$/.test(value) || Number(value) === 0) return null;
  return value.padStart(5, "0");
}

export function titleCodes(title: string) {
  return [...title.matchAll(/\bstock\s+code\s*:\s*(\d{1,5})\b/gi)].map((m) => stockCode(m[1]));
}

export function officialArticle(url: string, published: string) {
  const match =
    /^https:\/\/www\.hkex\.com\.hk\/News\/Regulatory-Announcements\/(20\d\d)\/(\d{6})\d{0,2}news\?sc_lang=en$/.exec(
      url,
    );
  return (
    !!match &&
    validDay(published) &&
    match[1] === published.slice(0, 4) &&
    match[2] === published.slice(2).replaceAll("-", "")
  );
}

const announcement = z.object({
  url: z.string().max(160),
  title: z.string().min(1).max(1200),
  published: z.string(),
  scope: z.enum(["company", "individuals", "both", "unknown"]),
  excerpt: z.string().max(2400),
  subjects: z
    .array(
      z.object({
        kind: z.enum(["company", "individual"]),
        name: z.string().min(1).max(350),
      }),
    )
    .max(20),
});
const results = z.object({
  code: z.string(),
  cutoff: z.string(),
  checked: z.iso.datetime(),
  partial: z.boolean(),
  outside: z.boolean(),
  items: z.array(announcement).max(hkexLimit),
});

export type HkexArticle = z.infer<typeof announcement>;
export type HkexResults = z.infer<typeof results>;

export function parseHkexResults(input: unknown, code: string, cutoff: string) {
  const data = results.parse(input);
  if (data.code !== code || stockCode(code) !== code || data.cutoff !== cutoff || !validDay(cutoff))
    throw Error("HKEX query");
  for (const item of data.items) {
    if (
      !officialArticle(item.url, item.published) ||
      item.published > cutoff ||
      !titleCodes(item.title).includes(code)
    )
      throw Error("HKEX citation");
    const companies = item.subjects.filter((s) => s.kind === "company").length;
    const people = item.subjects.length - companies;
    const scope = companies ? (people ? "both" : "company") : people ? "individuals" : "unknown";
    if (scope !== item.scope || item.subjects.some((s) => !item.excerpt.includes(s.name)))
      throw Error("HKEX subjects");
  }
  return data;
}

// A single company must be independently named in both the decision and the coded headline.
export function companySubject(item: HkexArticle) {
  const companies = item.subjects.filter((s) => s.kind === "company");
  if (
    (item.scope !== "company" && item.scope !== "both") ||
    companies.length !== 1 ||
    titleCodes(item.title).length !== 1
  )
    return;
  const name = companies[0].name;
  const titled = item.title.match(
    /(?:\bagainst|^The Listing Committee censures)\s+(.+?)\s+\((?:Delisted, Previous )?Stock Code:/i,
  )?.[1];
  if (titled && entityKey(titled) === entityKey(name)) return name;
}

export type HkexEvent = NewsItem & { source: string; company: string };

export function hkexEvent(item: HkexArticle, code: string, cutoff: string): HkexEvent | undefined {
  const company = companySubject(item);
  if (
    !company ||
    !item.excerpt ||
    !officialArticle(item.url, item.published) ||
    !validDay(cutoff) ||
    item.published > cutoff ||
    !titleCodes(item.title).includes(code)
  )
    return;
  // Keep the original headline and a quoted source locator in monitoring v1 exports.
  const label = `HKEX · ${code} · ${item.scope === "both" ? "Company and individuals" : "Company"}`;
  const text = `${label}\n${item.excerpt}`;
  return {
    id: `hkex-${item.url.split("/").at(-1)!.split("?")[0]}`,
    company,
    url: item.url,
    published: item.published,
    title: item.title,
    source: text.length > 350 ? `${text.slice(0, 349).trimEnd()}…` : text,
  };
}
