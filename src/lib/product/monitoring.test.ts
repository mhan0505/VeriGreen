import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Workspace } from "./contracts.ts";
import { displayInstant, monitorText } from "./monitor-copy.ts";
import {
  assessLoan,
  confirmedEntry,
  entityKey,
  eventProvenance,
  exportRecord,
  exportSnapshot,
  fictionalCase,
  hongKongDay,
  mergeRecords,
  monitorKey,
  newsKey,
  parseFeed,
  parsePack,
  parseRecord,
  protectedResult,
  relatedRows,
  restoreMonitor,
  reviewKey,
  safeSource,
  serializeMonitor,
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
  const withoutResult = entries.map((entry) =>
    entry.record.kind === "sll" ? { ...entry, record: { ...entry.record, actual: null } } : entry,
  );
  const projected = snapshot(workspace, withoutResult, "2025-02-14").filter(
    (row) => row.origin !== "workspace",
  );
  assert.deepEqual(historical, projected);
  assert.equal(exportSnapshot(historical), exportSnapshot(projected));
  for (const i of [0, 2]) {
    assert.equal(
      reviewKey(historical[i], relatedRows(historical, historical[i])),
      reviewKey(projected[i], relatedRows(projected, projected[i])),
    );
    assert.doesNotMatch(
      JSON.stringify(relatedRows(historical, historical[i]).map(exportRecord)),
      /Later report|example.org\/later|2025-02-15/,
    );
  }
  assert.equal(protectedResult(entries, entries[0].id, "2025-02-14"), true);
  assert.equal(protectedResult(entries, entries[0].id, "2025-02-15"), false);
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
  assert.equal(JSON.parse(exported).version, 2);
  assert.deepEqual(records, local("2025-12-31").map(exportRecord));
  assert.equal(records.length, 3);
  assert.ok(records[2].kind === "event" && records[2].provenance?.retrievedAt === null);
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
  assert.throws(() => parsePack(JSON.stringify({ version: 3, records: [] })));
  assert.throws(() => parsePack(JSON.stringify({ version: 1, records: Array(501).fill(esg) })));
  assert.throws(() => parseRecord({ ...loan, target: Infinity }));
});

const hkma = {
  ...event,
  url: "https://www.hkma.gov.hk/eng/news-and-media/press-releases/2025/01/20250101-7/",
};
const retrievedAt = "2025-01-01T16:06:07.000Z";
const recordedAt = "2025-01-02T00:20:00+08:00";
const importedAt = "2026-01-01T00:00:00Z";
const notice = { ...hkma, id: "hkma-20250101-7", retrievedAt };
const savedNotice = confirmedEntry(
  { id: "stable", origin: "feed", feedId: notice.id, record: parseRecord(hkma) },
  recordedAt,
  notice,
);

test("v2 preserves official citation and retrieval across exports and records import separately", () => {
  const state = restoreMonitor(serializeMonitor({ entries: [savedNotice], reviews: [] }));
  const rows = snapshot(workspace, state.entries, hkma.published);
  const exported = exportSnapshot(rows);
  const records = parsePack(exported);
  const preview = mergeRecords([], records, "import").added[0];
  const imported = confirmedEntry(preview, importedAt);
  assert.equal(imported.origin, "import");
  assert.equal(imported.feedId, undefined);
  const copy = restoreMonitor(serializeMonitor({ entries: [imported], reviews: [] })).entries[0];
  assert.ok(copy.record.kind === "event");
  assert.deepEqual(copy.record.provenance, {
    provider: "HKMA",
    sourceId: notice.id,
    ingestion: "import",
    retrievedAt,
    originalRecordedAt: recordedAt,
    recordedAt: importedAt,
    confirmedEntity: hkma.entity,
    linkBasis: "confirmed",
    excerptTruncated: null,
  });
  assert.equal(copy.record.url, hkma.url);
  assert.equal(mergeRecords([copy], records, "import").duplicates, 1);
  assert.equal(
    mergeRecords([copy], [{ ...copy.record, source: "different source" }], "import").conflicts,
    1,
  );
  assert.doesNotMatch(
    exportSnapshot(snapshot(workspace, state.entries, "2024-12-31")),
    /hkma|20250101|Review notice/,
  );
  for (const locale of ["en", "vi", "zh"] as const) {
    assert.match(displayInstant(retrievedAt, locale), /00:06:07.*HKT$/);
    assert.equal(displayInstant(null, locale), monitorText(locale)("unavailable"));
  }
});

test("legacy review keys and both unknown clocks survive the first v2 write; old JSON receives only the new save time", () => {
  const before = local("2025-01-01");
  const revision = reviewKey(before[2], relatedRows(before, before[2]));
  const reviews = [{ revision, at: recordedAt, note: "An older note", reviewer: "A" }];
  const legacy = JSON.stringify({ entries, reviews });
  const original = restoreMonitor(legacy);
  const again = restoreMonitor(serializeMonitor(original));
  assert.deepEqual(again, original);
  const after = snapshot(workspace, again.entries, "2025-01-01");
  const record = after[2].record;
  assert.ok(record.kind === "event");
  assert.equal(eventProvenance(record, "manual").recordedAt, null);
  assert.equal(eventProvenance(record, "manual").retrievedAt, null);
  assert.equal(reviewKey(after[2], relatedRows(after, after[2])), reviews[0].revision);
  assert.doesNotMatch(exportSnapshot(after), /older note|00:20:00/);
  const old = parsePack(JSON.stringify({ version: 1, records: [hkma] }));
  const imported = confirmedEntry(mergeRecords([], old, "import").added[0], importedAt);
  assert.ok(imported.record.kind === "event");
  assert.equal(imported.record.provenance?.retrievedAt, null);
  assert.equal(imported.record.provenance?.originalRecordedAt, null);
  assert.equal(imported.record.provenance?.recordedAt, importedAt);
});

test("unknown versions, forged links and invalid or unzoned source metadata fail before saving", () => {
  const record = savedNotice.record;
  assert.ok(record.kind === "event");
  const state = { entries: [savedNotice], reviews: [] };
  for (const version of [undefined, 1, 3, "2"])
    assert.throws(() => restoreMonitor(JSON.stringify({ ...state, version })));
  assert.throws(() => parsePack(JSON.stringify({ version: 1, records: [record] })));
  for (const patch of [
    { provider: "HKEX" },
    { sourceId: "another" },
    { confirmedEntity: "Parent Ltd" },
    { ingestion: "demo" },
    { linkBasis: "decision" },
    { excerptTruncated: "no" },
    { retrievedAt: "2026-04-31T00:00:00Z" },
    { recordedAt: "2026-01-01T00:00:00" },
    { originalRecordedAt: "2026-01-01" },
    { unrecognised: 1 },
  ]) {
    const invalid = { ...record, provenance: { ...record.provenance, ...patch } };
    assert.throws(() => parsePack(JSON.stringify({ version: 2, records: [loan, invalid] })));
    assert.throws(() =>
      restoreMonitor(
        JSON.stringify({ version: 2, entries: [{ ...savedNotice, record: invalid }], reviews: [] }),
      ),
    );
  }
  assert.throws(() =>
    serializeMonitor({ entries: [{ ...savedNotice, feedId: "other" }], reviews: [] }),
  );
});

test("entity corrections preserve retrieval and recording clocks, reopening only the affected reviews", () => {
  const original = savedNotice.record;
  assert.ok(original.kind === "event");
  const changed = confirmedEntry(
    { ...savedNotice, record: { ...original, entity: "Other Entity Ltd" } },
    importedAt,
    undefined,
    true,
  );
  assert.ok(changed.record.kind === "event");
  assert.equal(changed.record.provenance?.confirmedEntity, "Other Entity Ltd");
  assert.equal(changed.record.provenance?.retrievedAt, retrievedAt);
  assert.equal(changed.record.provenance?.recordedAt, recordedAt);
  const keys = (notice: typeof savedNotice) => {
    const rows = snapshot(workspace, [notice, ...entries.slice(0, 2)], "2025-01-02");
    return rows.map((row) => reviewKey(row, relatedRows(rows, row)));
  };
  const before = keys(savedNotice);
  const after = keys(changed);
  assert.notEqual(before[0], after[0]);
  assert.notEqual(before[1], after[1]);
  assert.notEqual(before[2], after[2]);
  assert.deepEqual(before.slice(3), after.slice(3));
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
