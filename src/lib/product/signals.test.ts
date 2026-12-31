import test from "node:test";
import assert from "node:assert/strict";
import { parseReleases } from "./signals.ts";

const row = { link: "https://www.hkma.gov.hk/eng/news-and-media/press-releases/2026/12/20261231-7/", title: "  Example  release", date: "2026-12-31" };
const payload = (records: unknown[]) => ({ header: { success: true }, result: { records } });
test("only dated official HKMA items, deduplicated without inferring relevance", () => {
  const feed = parseReleases(payload([null, { ...row, link: "https://example.org/" }, { ...row, date: "2026-02-31" }, row, row]));
  assert.deepEqual(feed.items, [{ id: "hkma-20261231-7", title: "Example release", published: row.date, url: row.link }]);
});
test("feed failures are distinguishable from a clean search", () => {
  for (const input of [null, {}, payload([]), payload([{ ...row, title: "" }])]) assert.throws(() => parseReleases(input));
});
