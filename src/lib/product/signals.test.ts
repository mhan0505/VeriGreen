import test from "node:test";
import assert from "node:assert/strict";
import { HKMA_ENDPOINT, parseHkmaFeed, parseReleases } from "./signals.ts";
import { signalsResponse } from "./signals.server.ts";

const row = {
  link: "https://www.hkma.gov.hk/eng/news-and-media/press-releases/2026/12/20261231-7/",
  title: "  Example  release",
  date: "2026-12-31",
};
const payload = (records: unknown[]) => ({ header: { success: true }, result: { records } });
test("only dated official HKMA items, deduplicated without inferring relevance", () => {
  const feed = parseReleases(
    payload([
      null,
      { ...row, link: "https://example.org/" },
      { ...row, date: "2026-02-31" },
      row,
      row,
    ]),
  );
  assert.deepEqual(feed.items, [
    { id: "hkma-20261231-7", title: "Example release", published: row.date, url: row.link },
  ]);
  assert.equal(feed.partial, true);
});
test("feed failures are distinguishable from a clean search", () => {
  for (const input of [null, {}, payload([{ ...row, title: "" }])])
    assert.throws(() => parseReleases(input));
  const empty = parseReleases(payload([]));
  assert.equal(empty.partial, false);
  assert.deepEqual(empty.items, []);
  const clean = parseReleases(payload([row]));
  assert.equal(parseHkmaFeed(clean).retrievedAt, null);
  assert.throws(() =>
    parseHkmaFeed({ ...clean, items: [{ ...clean.items[0], url: "https://example.org/" }] }),
  );
  assert.throws(() => parseHkmaFeed({ ...clean, retrievedAt: "2027-01-01T00:00:00" }));
  assert.throws(() => parseHkmaFeed({ ...clean, partial: "false" }));
});

test("HKMA failures can be retried; coalesced and cached responses keep the source retrieval time", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls++;
    assert.equal(url, HKMA_ENDPOINT);
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "error");
    if (calls === 1) return new Response(null, { status: 503 });
    if (calls === 2) return Response.json({ unexpected: true });
    return Response.json(payload([null, row]));
  });
  for (let i = 0; i < 2; i++) {
    const failure = await signalsResponse();
    assert.equal(failure.status, 503);
    assert.equal(failure.headers.get("cache-control"), "no-store");
  }
  const start = Date.now();
  const [first, second] = await Promise.all([signalsResponse(), signalsResponse()]);
  const batch = parseHkmaFeed(await first.json());
  assert.ok(
    batch.retrievedAt &&
      Date.parse(batch.retrievedAt) >= start &&
      Date.parse(batch.retrievedAt) <= Date.now(),
  );
  assert.equal(batch.partial, true);
  assert.deepEqual(parseHkmaFeed(await second.json()), batch);
  assert.deepEqual(parseHkmaFeed(await (await signalsResponse()).json()), batch);
  assert.equal(calls, 3);
});
