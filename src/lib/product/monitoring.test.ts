import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Workspace } from "./contracts.ts";
import {
  assessLoan,
  entityKey,
  exportSnapshot,
  fictionalCase,
  hongKongDay,
  mergeRecords,
  monitorKey,
  newsKey,
  parseFeed,
  parsePack,
  parseRecord,
  relatedRows,
  restoreMonitor,
  reviewKey,
  safeSource,
  snapshot,
  timing,
  validDay,
  type Loan,
  type MonitorRecord,
} from "./monitoring.ts";

const workspace: Workspace = JSON.parse(
  readFileSync(new URL("../../../public/pilot/workspace.dev.json", import.meta.url), "utf8"),
);
const base = {
  entity: "Fictional Entity Ltd",
  published: "2024-04-01",
  source: "Test p. 1",
  url: "https://example.org/test",
};
const loan: Loan = {
  ...base,
  kind: "sll",
  facility: "F1",
  title: "Energy use",
  unit: "MWh",
  observation: "2024-12-31",
  direction: "max",
  target: 120,
  actual: {
    value: 130,
    source: "Later report p. 3",
    url: "https://example.org/later",
    published: "2025-02-15",
  },
};
const esg: MonitorRecord = {
  ...base,
  kind: "esg",
  title: "Energy data coverage",
  stockCode: "12",
  period: "2023",
};
const event: MonitorRecord = {
  ...base,
  kind: "event",
  title: "Review notice",
  category: "notice",
  published: "2025-01-01",
  occurred: null,
};
const entries = mergeRecords([], [loan, esg, event].map(parseRecord), "manual").added;
const local = (cutoff: string) =>
  snapshot(workspace, entries, cutoff).filter((r) => r.origin !== "workspace");

test("dated bond references retain the actual workspace scope, basis and source evidence", () => {
  const before = JSON.stringify(workspace);
  for (const [cutoff, count] of [
    ["2023-01-15", 2],
    ["2024-09-01", 9],
    ["2025-12-31", 16],
  ] as const) {
    const rows = snapshot(workspace, [], cutoff);
    assert.equal(rows.length, count);
    assert.ok(
      rows.every(
        (r) => r.record.kind === "bond" && r.record.evidence.length && r.record.published <= cutoff,
      ),
    );
    assert.ok(
      rows.some(
        ({ record }) => record.kind === "bond" && record.basis === "COMMITMENT" && !record.bond,
      ),
    );
  }
  const unknown = structuredClone(workspace);
  unknown.documents.forEach((doc) => {
    doc.publicationDate = null;
    doc.publicationPrecision = "UNKNOWN";
  });
  assert.equal(snapshot(unknown, [], "2025-12-31").length, 0);
  assert.equal(JSON.stringify(workspace), before);
});

test("Hong Kong rollover and invalid calendar days are deterministic", () => {
  assert.equal(hongKongDay(new Date("2024-12-31T16:00:00Z")), "2025-01-01");
  assert.equal(validDay("2024-02-29"), true);
  assert.throws(() => snapshot(workspace, entries, "2025-02-29"));
  assert.throws(() => parseRecord({ ...event, published: "2025-04-31" }));
  assert.throws(() => parseRecord({ ...event, occurred: "2025-01-02" }));
  assert.throws(() =>
    parseRecord({ ...loan, actual: { ...loan.actual, published: "2024-12-01" } }),
  );
});

test("actual and its citation cannot appear in detail, revision or export before publication", () => {
  assert.equal(local("2024-03-31").length, 0);
  assert.equal(local("2024-12-30")[0].status, "upcoming");
  assert.equal(local("2024-12-31")[0].status, "missing");
  const historical = local("2025-02-14");
  assert.equal(historical[0].status, "missing");
  assert.doesNotMatch(JSON.stringify(historical), /Later report|example.org\/later/);
  assert.doesNotMatch(exportSnapshot(historical), /Later report/);
  assert.equal(local("2025-02-15")[0].status, "outside");
});

test("both directions are inclusive; actual zero differs from a missing report", () => {
  for (const direction of ["max", "min"] as const) {
    const row = { ...loan, direction, target: 0, actual: { ...loan.actual!, value: 0 } };
    assert.equal(assessLoan(row, "2025-05-01"), "within");
    assert.equal(assessLoan({ ...row, actual: null }, "2025-05-01"), "missing");
    assert.equal(
      assessLoan({ ...row, target: 1 }, "2025-05-01"),
      direction === "max" ? "within" : "outside",
    );
    assert.equal(
      assessLoan({ ...row, target: -1 }, "2025-05-01"),
      direction === "max" ? "outside" : "within",
    );
  }
});

test("entity comparison is symmetric, dated, non-fuzzy and scoped to separate sides", () => {
  const rows = local("2025-01-01");
  const [target, disclosure, notice] = rows;
  assert.deepEqual(relatedRows(rows, notice), [target, disclosure]);
  assert.deepEqual(relatedRows(rows, target), [notice]);
  assert.equal(timing(target, notice), "later");
  assert.equal(timing(notice, target), "later");
  assert.equal(relatedRows(local("2024-12-31"), target).length, 0);
  assert.equal(entityKey(" FICTIONAL   Entity Ltd "), entityKey(event.entity));
  for (const entity of [
    "Fictional Entity",
    "Fictional Entity Ltd (Branch)",
    "Fictionál Entity Ltd",
  ]) {
    assert.notEqual(entityKey(entity), entityKey(event.entity));
    assert.deepEqual(relatedRows(rows, { ...notice, record: { ...event, entity } }), []);
  }
  const earlier = { ...notice, record: { ...event, published: "2020-01-01" } };
  assert.equal(timing(target, earlier), "earlier");
  assert.equal(
    timing(target, { ...notice, record: { ...event, published: target.record.published } }),
    "same",
  );
});

test("a name shared by two workspace issuers blocks candidate links", () => {
  const w = structuredClone(workspace);
  w.issuers[0].legalName = base.entity;
  const rows = snapshot(w, entries, "2025-12-31");
  assert.equal(relatedRows(rows, rows[2]).length, 18);
  assert.deepEqual(relatedRows(rows, rows[3]), [rows[2]]);
  w.issuers.push({ id: "other", legalName: base.entity.toUpperCase() });
  const blocked = snapshot(w, entries, "2025-12-31");
  assert.equal(blocked[2].ambiguous, true);
  assert.deepEqual(relatedRows(blocked, blocked[2]), []);
});

test("validated JSON round trip excludes bond references, keeps stock code and deduplicates without overwriting", () => {
  const exported = exportSnapshot(snapshot(workspace, entries, "2025-12-31"));
  const records = parsePack(exported);
  assert.deepEqual(
    records,
    entries.map((entry) => entry.record),
  );
  assert.equal(records[1].kind === "esg" && records[1].stockCode, "00012");
  const result = mergeRecords(entries, [...records, parseRecord({ ...loan, target: 1 })], "import");
  assert.equal(result.duplicates, 3);
  assert.equal(result.conflicts, 1);
  assert.deepEqual(result.added, []);
  assert.deepEqual(mergeRecords([], [event, event], "import").added.length, 1);
});

test("reject malformed packs atomically, unsafe URLs and unsupported provenance", () => {
  for (const url of [
    "javascript:alert(1)",
    "file:///private",
    "https://user:password@example.org",
    "data:text/plain,a",
    "//example.org",
  ]) {
    assert.equal(safeSource(url), false);
    assert.throws(() => parseRecord({ ...event, url }));
  }
  for (const row of [
    null,
    { ...event, origin: "feed" },
    { ...event, entity: "   " },
    { ...esg, stockCode: "00123X" },
    { ...loan, target: "" },
    { ...loan, direction: "eq" },
    { ...loan, actual: { ...loan.actual, value: "0" } },
  ]) {
    assert.throws(() => parsePack(JSON.stringify({ version: 1, records: [loan, row] })));
  }
  assert.throws(() => parsePack(JSON.stringify({ version: 2, records: [] })));
  assert.throws(() => parsePack(JSON.stringify({ version: 1, records: Array(501).fill(esg) })));
  assert.throws(() => parseRecord({ ...loan, target: Infinity }));
});

test("tenant persistence restores review state; changed observations or new linked evidence reopen it", () => {
  assert.notEqual(monitorKey("tenant:A:"), monitorKey("tenant:B:"));
  const rows = local("2025-02-14");
  const key = reviewKey(rows[2], relatedRows(rows, rows[2]));
  const review = { revision: key, reviewer: "R", note: "Check scope", at: "2025-03-10T00:00:00Z" };
  const restored = restoreMonitor(JSON.stringify({ entries, reviews: [review] }));
  assert.deepEqual(restored.reviews[0], review);
  const again = snapshot(workspace, restored.entries, "2025-02-14");
  assert.equal(reviewKey(again[2], relatedRows(again, again[2]).reverse()), key);
  assert.notEqual(reviewKey(rows[2], [rows[0]]), key);
  const later = local("2025-02-15");
  assert.notEqual(reviewKey(later[2], relatedRows(later, later[2])), key);
  assert.throws(() =>
    restoreMonitor(JSON.stringify({ entries: [entries[0], entries[0]], reviews: [] })),
  );
});

test("news feed deduplication, chronological sorting and no inferred issuer", () => {
  const early = { id: "one", title: "Notice", published: "2024-01-01", url: base.url };
  const latest = { ...early, id: "two", published: "2025-12-01", title: "New notice" };
  const feed = parseFeed({ source: "Test", items: [early, latest, early] });
  assert.deepEqual(feed.items, [latest, early]);
  assert.notEqual(newsKey(early), newsKey(latest));
  assert.throws(() => parseFeed({ source: "Test", items: [{ ...latest, entity: "inferred" }] }));
  assert.throws(() => parseFeed({ source: "Test", items: [{ ...latest, url: "javascript:x" }] }));
});

test("only a locally linked notice carries a feed identifier; imports cannot confer feed provenance", () => {
  const record = { ...entries[2], origin: "feed", feedId: "release-1" };
  const state = restoreMonitor(JSON.stringify({ entries: [record], reviews: [] }));
  const rows = snapshot(workspace, state.entries, "2025-02-01");
  assert.equal(rows[0].feedId, "release-1");
  assert.doesNotMatch(exportSnapshot(rows), /release-1/);
  assert.throws(() =>
    restoreMonitor(JSON.stringify({ entries: [{ ...record, origin: "import" }], reviews: [] })),
  );
  assert.throws(() =>
    restoreMonitor(JSON.stringify({ entries: [{ ...record, record: loan }], reviews: [] })),
  );
});

test("fictional examples never mix with workspace data or exports, in any locale", () => {
  for (const locale of ["en", "vi", "zh"] as const) {
    const demo = fictionalCase(locale);
    const rows = snapshot(workspace, [...entries, ...demo], "2025-12-31", true);
    assert.equal(rows.length, 4);
    assert.equal(relatedRows(rows, rows[0]).length, 3);
    assert.deepEqual(parsePack(exportSnapshot(rows)), []);
    assert.equal(snapshot(workspace, demo, "2025-12-31").length, 16);
    assert.throws(() => restoreMonitor(JSON.stringify({ entries: demo, reviews: [] })));
  }
});
