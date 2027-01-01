import {
  hkexIndex,
  hkexLimit,
  hkexOrigin,
  officialArticle,
  parseHkexResults,
  stockCode,
  titleCodes,
  type HkexArticle,
  type HkexResults,
} from "./hkex.ts";
import { hongKongDay, validDay } from "./monitoring.ts";

type Listing = Pick<HkexArticle, "published" | "title" | "url">;
type Decision = Pick<HkexArticle, "scope" | "subjects" | "excerpt" | "excerptTruncated">;
const entities: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rsquo: "’",
  lsquo: "‘",
  ldquo: "“",
  rdquo: "”",
  ndash: "–",
  mdash: "—",
  lt: "<",
  gt: ">",
};

function plain(html: string) {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, key: string) => {
      if (!key.startsWith("#")) return Object.hasOwn(entities, key) ? entities[key] : whole;
      const n = Number(key.slice(1).replace(/^x/i, "0x"));
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : whole;
    })
    .replace(/\s+/g, " ")
    .trim();
}

function dated(text: string) {
  const m = /^(\d{1,2}) ([A-Z][a-z]{2}) (20\d\d)$/.exec(text);
  if (!m) return "";
  const month = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ").indexOf(m[2]) + 1;
  const date = `${m[3]}-${String(month).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return validDay(date) ? date : "";
}

export function readIndex(html: string, code: string) {
  const term = html.match(/id="keyword"\s+value="(\d+)"/i)?.[1];
  if (term !== String(Number(code))) throw Error("Unconfirmed HKEX query");
  const rows = html.split(/<div class="whats_on_tdy_row">/i).slice(1);
  if (!rows.length && !html.includes('class="news-releases__section">No results found.'))
    throw Error("Unknown HKEX format");
  const items = new Map<string, Listing>();
  let partial = rows.length >= 20;
  for (const row of rows.slice(0, 20)) {
    const link = /class="whats_on_tdy_text_2">\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(row);
    const time =
      /class="whats_on_tdy_ball_number">\s*<div>(\d+)<\/div><\/div><div>([^<]+)<\/div>/i.exec(row);
    if (!link || !time) {
      partial = true;
      continue;
    }
    const title = plain(link[2]);
    if (!titleCodes(title).includes(code)) continue;
    const published = dated(`${time[1]} ${time[2]}`);
    const url = hkexOrigin + link[1];
    if (!officialArticle(url, published) || title.length > 1200) {
      partial = true;
      continue;
    }
    items.set(url, { url, title, published });
  }
  return {
    items: [...items.values()].sort((a, b) => b.published.localeCompare(a.published)),
    partial,
  };
}

// Recognise the object of each operative clause. References inside a person's role
// (e.g. "former director of X Limited") are never separate corporate subjects.
function subject(value: string): Decision["subjects"][number] | undefined {
  const text = value.replace(/^(?:and\s+)?(?:\(\d+\)|\d+\.)?\s*/i, "").trim();
  const name = /^(?:Mr|Ms|Mrs|Dr|Miss|Prof)\.?\s+[^,;()]+/u
    .exec(text)?.[0]
    .trim()
    .replace(/\.$/, "");
  if (name && name.length <= 120 && !/\b(?:Limited|Ltd|director|and|of)\b/i.test(name))
    return { kind: "individual", name };
  const company = /^(.{1,300}?\b(?:Limited|Ltd\.?))(?=\s*(?:\(|[.,]?$))/i.exec(text)?.[1];
  if (
    company &&
    !/\b(?:Mr|Ms|Dr|Mrs|Miss|director|secretary|officer|employee|manager|chairman|against|representative|former|of the company)\b/i.test(
      company,
    )
  )
    return { kind: "company", name: company };
}

const action =
  /^(?:(?:AND\s+)?(?:FURTHER\s+)?(?:CENSURES?|CRITICISES?)\b(?:\s+against\b)?|IMPOSES\b.{1,180}?\bagainst\b)\s*:?\s*/i;

export function decisionFromLines(lines: string[]): Decision {
  const excerpt: string[] = [];
  const subjects: Decision["subjects"] = [];
  let incomplete = false;
  let needsName = false;
  for (const line of lines) {
    const clause = action.exec(line);
    if (!excerpt.length && !clause) break;
    if (
      /^(?:AND )?(?:FURTHER )?DIRECTS\b|^\(The directors\b|^Key messages?:|^for breach(?:ing|es)?\b/i.test(
        line,
      )
    )
      break;
    if (clause) {
      if (needsName && !excerpt.at(-1)?.endsWith(";")) incomplete = true;
      needsName = true;
    } else if (
      !needsName &&
      !/^(?:\(?\d+[.)]|and\s+|Mr\b|Ms\b|Mrs\b|Dr\b|Miss\b|Prof\b)/.test(line) &&
      !(/^[A-Z]/.test(line) && subject(line))
    ) {
      if (/^(?:AND )?(?:IMPOSES|ORDERS|REPRIMANDS)\b/i.test(line)) incomplete = true;
      break;
    }
    excerpt.push(line);
    const targets = line.slice(clause?.[0].length ?? 0);
    if (!targets) continue;
    for (const part of targets.split(/;\s*|\s+and\s+(?=(?:Mr|Ms|Mrs|Dr|Miss|Prof)\b)/)) {
      if (!part || /^and$/i.test(part)) continue;
      const found = subject(part.trim());
      if (!found) incomplete = true;
      else subjects.push(found);
      needsName = false;
    }
    if (/;\s*(?:and)?$/i.test(targets)) needsName = true;
  }
  const text = excerpt.join(" ");
  if (incomplete || needsName || subjects.length > 20 || text.length > 2400 || !subjects.length)
    return {
      scope: "unknown",
      subjects: [],
      excerpt: text.slice(0, 2400),
      excerptTruncated: text.length > 2400,
    };
  const company = subjects.some((s) => s.kind === "company");
  const people = subjects.some((s) => s.kind === "individual");
  return {
    scope: company ? (people ? "both" : "company") : "individuals",
    subjects,
    excerpt: text,
    excerptTruncated: false,
  };
}

export function readArticle(html: string, listing: Listing): HkexArticle {
  const title = plain(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? "");
  const published = dated(
    html.match(/class="news-timetag-container"[^>]*>\s*([^<]+)/i)?.[1].trim() ?? "",
  );
  if (title !== listing.title || published !== listing.published)
    throw Error("Unverified HKEX citation");
  const brief =
    html.split(/class="listing-committee__brief">/i)[1]?.split(/<table\b|<\/main>/i)[0] ?? "";
  const lines = brief
    .split(/<\/(?:li|p)>|<br\s*\/?>/i)
    .map(plain)
    .filter(Boolean)
    .slice(0, 50);
  // The bilingual masthead also spells the Exchange's name in all caps.
  const issuer = lines
    .map((s) => s.toLowerCase())
    .lastIndexOf("the stock exchange of hong kong limited");
  const committee = lines.findIndex((s) =>
    /^The Listing Committee of The Stock Exchange of Hong Kong Limited\b/i.test(s),
  );
  const decision = decisionFromLines(lines.slice(Math.max(issuer, committee) + 1));
  // Some older notices expressly limit sanctions to the company in a separate paragraph.
  const companyOnly =
    committee >= 0 &&
    decision.scope === "company" &&
    /^The Listing Committee censures\b/i.test(title) &&
    lines.some((s) => /the sanctions in this news release apply only to the Company\.$/i.test(s));
  if (titleCodes(title).length !== 1 || (!/disciplinary action/i.test(title) && !companyOnly)) {
    return { ...listing, ...decision, scope: "unknown", subjects: [] };
  }
  return { ...listing, ...decision };
}

async function getHtml(url: string, signal: AbortSignal) {
  try {
    return await readHtml(url, signal);
  } catch (error) {
    // A reset can occur before headers or partway through an article. Discard
    // the incomplete response. Never replay a denial, rate limit or bad HTML.
    const cause = error instanceof Error ? error.cause : undefined;
    if (
      signal.aborted ||
      !cause ||
      typeof cause !== "object" ||
      !("code" in cause) ||
      (cause.code !== "ECONNRESET" && cause.code !== "UND_ERR_SOCKET")
    )
      throw error;
    await new Promise((resolve) => setTimeout(resolve, 350));
    signal.throwIfAborted();
    return readHtml(url, signal);
  }
}

async function readHtml(url: string, signal: AbortSignal) {
  const response = await fetch(url, {
    signal,
    redirect: "error",
    credentials: "omit",
    headers: { Accept: "text/html" },
  });
  const reader = response.body?.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let bytes = 0;
  try {
    if (
      !reader ||
      !response.ok ||
      !/^text\/html\b/i.test(response.headers.get("content-type") ?? "")
    )
      throw Error("HKEX response");
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > 1_000_000) throw Error("HKEX size");
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    void reader?.cancel().catch(() => {});
  }
}

type Batch = {
  checked: string;
  retrievedAt: string;
  partial: boolean;
  articles: (HkexArticle | { published: string })[];
};

async function search(code: string): Promise<Batch> {
  const signal = AbortSignal.timeout(12_000);
  const index = await getHtml(`${hkexIndex}&Keyword=${Number(code)}`, signal);
  const retrievedAt = new Date().toISOString();
  const { items, partial } = readIndex(index, code);
  const articles = await Promise.all(
    items.slice(0, hkexLimit).map(async (listing) => {
      try {
        const html = await getHtml(listing.url, signal);
        const retrievedAt = new Date().toISOString();
        return { ...readArticle(html, listing), retrievedAt };
      } catch {
        return { published: listing.published };
      }
    }),
  );
  return {
    retrievedAt,
    checked: new Date().toISOString(),
    partial: partial || items.length > hkexLimit,
    articles,
  };
}

// Process-local, public source data only. Never key by tenant, portfolio, or cutoff.
const cache = new Map<string, { batch: Batch; expires: number }>();
const pending = new Map<string, Promise<Batch>>();

async function getBatch(code: string) {
  const saved = cache.get(code);
  if (saved && saved.expires > Date.now()) return saved.batch;
  if (pending.has(code)) return pending.get(code)!;
  if (pending.size >= 6) throw Error("Busy");
  const request = search(code)
    .then((batch) => {
      cache.delete(code);
      if (cache.size >= 64) cache.delete(cache.keys().next().value!);
      const ttl = batch.articles.some((a) => !("url" in a)) ? 30_000 : 300_000;
      cache.set(code, { batch, expires: Date.now() + ttl });
      return batch;
    })
    .finally(() => pending.delete(code));
  pending.set(code, request);
  return request;
}

export async function hkexResponse(request: Request) {
  const params = new URL(request.url).searchParams;
  const code = stockCode(params.get("code"));
  const cutoff = params.get("cutoff") ?? hongKongDay();
  const headers = { "Cache-Control": "no-store" };
  if (
    !code ||
    !validDay(cutoff) ||
    params.getAll("code").length !== 1 ||
    params.getAll("cutoff").length > 1
  )
    return Response.json({ error: "HKEX_QUERY" }, { status: 400, headers });
  try {
    const batch = await getBatch(code);
    const visible = batch.articles.filter(
      (a) => a.published <= cutoff && a.published <= hongKongDay(),
    );
    const items = visible.filter((a): a is HkexArticle => "url" in a);
    const result: HkexResults = {
      code,
      cutoff,
      checked: batch.checked,
      retrievedAt: batch.retrievedAt,
      items,
      outside: visible.length < batch.articles.length,
      partial: batch.partial || visible.length > items.length,
    };
    return Response.json(parseHkexResults(result, code, cutoff), { headers });
  } catch {
    return Response.json({ error: "HKEX_UNAVAILABLE" }, { status: 503, headers });
  }
}
