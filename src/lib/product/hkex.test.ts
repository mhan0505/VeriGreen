import assert from "node:assert/strict";
import test from "node:test";
import {
  hkexEvent,
  hkexIndex,
  hkexOrigin,
  officialArticle,
  parseHkexResults,
  stockCode,
  titleCodes,
} from "./hkex.ts";
import { decisionFromLines, hkexResponse, readArticle, readIndex } from "./hkex.server.ts";
import {
  confirmedEntry,
  mergeRecords,
  parseRecord,
  restoreMonitor,
  serializeMonitor,
} from "./monitoring.ts";

// Synthetic cases use the structure of the English index and decision paragraphs.
const path = "/News/Regulatory-Announcements/2026/260905news?sc_lang=en";
const title = "Disciplinary Action against Example Limited (Stock Code: 9182) and Two Directors";
const listing = { title, published: "2026-09-05", url: hkexOrigin + path };
const index = `<input id="keyword" value="9182" />
  <div class="whats_on_tdy_row"><div class="whats_on_tdy_ball_number"><div>05</div></div><div>Sep 2026</div>
  <div class="whats_on_tdy_text_2"><a href="${path}">${title}</a></div></div>`;
const article = `<h1>${title}</h1><div class="news-timetag-container">05 Sep 2026</div>
  <div class="listing-committee__brief"><p>THE STOCK EXCHANGE OF HONG KONG LIMITED<br />
  (Subsidiary disclosure)</p><p>The Stock Exchange of Hong Kong Limited</p>
  <p><strong>CENSURES:</strong></p><ol><li>Mr A, former director of Example Limited;</li>
  <li>Example Limited (Stock Code: 9182); and</li><li>Ms B, former director.</li></ol>
  <p>AND FURTHER DIRECTS:</p><p>Mr A to attend training.</p></div>`;
const item = readArticle(article, listing);

test("codes are positive and exact, including previously listed codes", () => {
  assert.equal(stockCode("171"), "00171");
  assert.equal(stockCode("01747"), "01747");
  for (const bad of ["00000", "023456", "1.1", "1&Keyword=171", "", null, 1])
    assert.equal(stockCode(bad), null);
  assert.deepEqual(titleCodes("171 people (Stock Code: 1711) (Previous Stock Code: 00171)"), [
    "01711",
    "00171",
  ]);
  assert.deepEqual(readIndex(index, "09182").items, [listing]);
  assert.deepEqual(readIndex(index.replace("Code: 9182", "Code: 91821"), "09182").items, []);
  assert.throws(() => readIndex(index, "00001"));
  assert.throws(() => readIndex("<p>Unavailable</p>", "09182"));
});

test("only corroborated regulatory URLs, titles and dates are usable", () => {
  for (const url of [
    "https://elsewhere.invalid" + path,
    "//other.invalid" + path,
    path + "&a=1",
    path.replace("260905", "260904"),
    path.replace("news", "../news"),
  ]) {
    const parsed = readIndex(index.replace(path, url), "09182");
    assert.ok(parsed.partial && !parsed.items.length);
  }
  assert.equal(officialArticle(listing.url, "2026-10-05"), false);
  assert.throws(() => readArticle(article.replace("05 Sep", "06 Sep"), listing));
  assert.throws(() => readArticle(article.replace("9182", "9183"), listing));
});

test("a role is not a target, and decision lists work in either order", () => {
  const only = decisionFromLines([
    "IMPOSES A DIRECTOR UNSUITABILITY STATEMENT1 and CENSURE against Mr A, former executive director of Example Limited (Stock Code: 9182).",
    "The Company was also mentioned.",
  ]);
  assert.equal(only.scope, "individuals");
  assert.deepEqual(only.subjects, [{ name: "Mr A", kind: "individual" }]);
  assert.equal(hkexEvent({ ...listing, ...only }, "09182", listing.published), undefined);
  for (const list of ["Mr A; and Example Limited", "Example Limited; and Mr A"]) {
    assert.equal(decisionFromLines([`Censures: ${list}`]).scope, "both");
  }
  assert.equal(item.scope, "both");
  assert.deepEqual(
    item.subjects.map((s) => s.name),
    ["Mr A", "Example Limited", "Ms B"],
  );
  assert.ok(!item.excerpt.includes("training"));
  assert.equal(
    decisionFromLines([
      "CENSURES:",
      "Example Limited (Stock Code: 9182).",
      "The directors were discussed.",
    ]).scope,
    "company",
  );
  assert.equal(
    decisionFromLines([
      "CENSURES:",
      "Example Limited;",
      "IMPOSES A STATEMENT and CENSURE against:",
      "Dr A, director.",
    ]).scope,
    "both",
  );
});

test("unsupported, incomplete and ambiguous decisions stay unlinked", () => {
  for (const lines of [
    [],
    ["Company Limited"],
    ["CENSURES:"],
    ["CENSURES: Mr A; and"],
    ["CENSURES: Someone; and Example Limited"],
    ["The parties discussed possible measures.", "CENSURES: Example Limited"],
  ]) {
    assert.equal(decisionFromLines(lines).scope, "unknown");
  }
  const unknown = readArticle(article.replace("CENSURES:", "UNRESOLVED"), listing);
  assert.equal(unknown.scope, "unknown");
  assert.equal(hkexEvent(unknown, "09182", listing.published), undefined);
  assert.equal(
    hkexEvent(
      { ...item, title: title.replace("Example", "Parent Example") },
      "09182",
      listing.published,
    ),
    undefined,
  );
  assert.equal(
    hkexEvent({ ...item, title: title + " (Stock Code: 123)" }, "09182", listing.published),
    undefined,
  );
});

test("legacy committee notice needs an express corporate limitation; the Exchange is not a target", () => {
  const title =
    "The Listing Committee censures Example Limited (Stock Code: 9182) for breaching the Listing Rules";
  const older = `<h1>${title}</h1><div class="news-timetag-container">05 Sep 2026</div>
    <div class="listing-committee__brief"><p>The Listing Committee of The Stock Exchange of Hong Kong Limited</p>
    <p>CENSURES:</p><p>Example Limited (Stock Code: 9182)</p>
    <p>for breaching rules of The Stock Exchange of Hong Kong Limited (Rules).</p>
    <p>The sanctions in this news release apply only to the Company.</p></div>`;
  const result = readArticle(older, { ...listing, title });
  assert.equal(result.scope, "company");
  assert.equal(hkexEvent(result, "09182", listing.published)?.company, "Example Limited");
  assert.equal(
    readArticle(older.replace("apply only", "apply"), { ...listing, title }).scope,
    "unknown",
  );
});

test("event citations survive monitor v1 and respect dates; the client rejects bad links", () => {
  const event = hkexEvent(item, "09182", listing.published)!;
  assert.equal(event.company, "Example Limited");
  assert.equal(hkexEvent(item, "09182", "2026-09-04"), undefined);
  assert.equal(hkexEvent(item, "09181", listing.published), undefined);
  const { company: entity, id, retrievedAt, excerptTruncated, ...citation } = event;
  assert.equal(retrievedAt, null);
  assert.equal(excerptTruncated, false);
  const record = parseRecord({
    kind: "event",
    ...citation,
    entity,
    occurred: null,
    category: "notice",
  });
  const entries = mergeRecords([], [record], "feed").added;
  entries[0].feedId = id;
  const saved = restoreMonitor(JSON.stringify({ entries, reviews: [] }));
  assert.ok(saved.entries[0].record.source.includes(item.excerpt));
  const result = {
    code: "09182",
    checked: new Date().toISOString(),
    cutoff: listing.published,
    partial: false,
    outside: false,
    items: [item],
  };
  assert.deepEqual(parseHkexResults(result, "09182", listing.published), result);
  assert.throws(() =>
    parseHkexResults(
      { ...result, items: [{ ...item, url: "javascript:bad" }] },
      "09182",
      listing.published,
    ),
  );
  assert.throws(() => parseHkexResults({ ...result, cutoff: "2026-09-04" }, "09182", "2026-09-04"));
  assert.throws(() =>
    parseHkexResults(
      { ...result, items: [{ ...item, retrievedAt: "2026-09-10" }] },
      "09182",
      listing.published,
    ),
  );
  assert.equal(hkexEvent({ ...item, excerpt: "Mr A" }, "09182", listing.published), undefined);
});

test("confirmed corporate decisions retain a bounded excerpt and a source clock independent of the local save", () => {
  const retrievedAt = "2026-11-01T01:00:00.000Z";
  const savedAt = "2026-11-01T01:05:00.000Z";
  const event = hkexEvent(
    { ...item, retrievedAt, excerpt: item.excerpt + " followed by".repeat(45) },
    "09182",
    listing.published,
  )!;
  assert.ok(event.excerptTruncated && event.source.endsWith("…") && event.source.length <= 350);
  const record = parseRecord({
    ...listing,
    source: event.source,
    entity: event.company,
    kind: "event",
    category: "discipline",
    occurred: null,
  });
  const linked = { ...mergeRecords([], [record], "feed").added[0], feedId: event.id };
  const saved = confirmedEntry(linked, savedAt, event);
  const again = restoreMonitor(serializeMonitor({ entries: [saved], reviews: [] }));
  const restored = again.entries[0].record;
  assert.ok(restored.kind === "event");
  assert.deepEqual(restored.provenance, {
    provider: "HKEX",
    sourceId: "hkex-260905news",
    ingestion: "feed",
    confirmedEntity: event.company,
    linkBasis: "decision",
    excerptTruncated: true,
    retrievedAt,
    recordedAt: savedAt,
    originalRecordedAt: null,
  });
  assert.throws(() =>
    confirmedEntry(
      { ...linked, record: { ...record, entity: "Parent Example Limited" } },
      savedAt,
      event,
    ),
  );
  assert.throws(() => confirmedEntry(linked, savedAt, { ...event, id: "hkex-260904news" }));
});

const query = (params: string) =>
  hkexResponse(new Request(`https://example.org/api/hkex?${params}`));
const html = (body: string) => new Response(body, { headers: { "Content-Type": "text/html" } });

test("HKEX retries a reset once at the same URL and deadline, never an HTTP denial", async (t) => {
  const attempts: { url: string; signal: RequestInit["signal"] }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    attempts.push({ url, signal: init.signal });
    if (url.endsWith("=9573")) return new Response(null, { status: 429 });
    if (url.endsWith("=9574")) return new Response(null, { status: 403 });
    if (attempts.length === 1 || url.endsWith("=9572")) {
      throw new TypeError("fetch failed", { cause: { code: "ECONNRESET" } });
    }
    return html((url === listing.url ? article : index).replaceAll("9182", "9571"));
  });
  const result = await (await query("code=9571")).json();
  assert.equal(result.items[0].scope, "both");
  assert.equal(attempts.length, 3);
  assert.equal(attempts[0].url, attempts[1].url);
  assert.ok(attempts[0].signal && attempts.every((a) => a.signal === attempts[0].signal));
  for (const code of [9572, 9573, 9574]) {
    assert.equal((await query(`code=${code}`)).status, 503);
    assert.equal(attempts.filter((a) => a.url.endsWith(`=${code}`)).length, code === 9572 ? 2 : 1);
  }
});

test("fixed outbound requests coalesce and project separate cutoffs without later evidence", async (t) => {
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls.push(url);
    assert.equal(init.redirect, "error");
    assert.equal(init.credentials, "omit");
    assert.ok(init.signal);
    return html(url === listing.url ? article : index);
  });
  for (const params of [
    "code=0",
    "code=171&code=171",
    "code=171&cutoff=2026-02-30",
    "code=https://example.org",
  ]) {
    assert.equal((await query(params)).status, 400);
  }
  const [before, on] = await Promise.all([
    query("code=09182&cutoff=2026-09-04"),
    query("code=9182&cutoff=2026-09-05"),
  ]);
  assert.deepEqual(calls, [`${hkexIndex}&Keyword=9182`, listing.url]);
  assert.equal(before.headers.get("cache-control"), "no-store");
  const earlier = await before.json();
  assert.ok(earlier.outside && !earlier.items.length);
  assert.ok(!JSON.stringify(earlier).includes("Example Limited"));
  const current = await on.json();
  const { retrievedAt, ...actual } = current.items[0];
  assert.deepEqual(actual, item);
  assert.equal(current.items.length, 1);
  assert.ok(
    Number.isFinite(Date.parse(retrievedAt)) && Number.isFinite(Date.parse(current.retrievedAt)),
  );
  assert.equal(earlier.retrievedAt, current.retrievedAt);
  const cached = await (await query("code=9182")).json();
  assert.equal(cached.retrievedAt, current.retrievedAt);
  assert.equal(cached.items[0].retrievedAt, retrievedAt);
  assert.equal(calls.length, 2);
});

test("empty, unverified detail, malformed and oversized responses remain distinct", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.endsWith("=9551"))
      return html(
        '<input id="keyword" value="9551" /><div class="news-releases__section">No results found.</div>',
      );
    if (url.endsWith("=9552")) return html(index.replaceAll("9182", "9552"));
    if (url.endsWith("=9553"))
      return html(index.replaceAll("9182", "9553") + " ".repeat(1_000_000));
    return html("<html>Unexpected page</html>");
  });
  const empty = await (await query("code=9551")).json();
  assert.ok(!empty.items.length && !empty.partial);
  const missing = await (await query("code=9552")).json();
  assert.ok(!missing.items.length && missing.partial);
  assert.equal((await query("code=9553")).status, 503);
  assert.equal((await query("code=9554")).status, 503);
});
