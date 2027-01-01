import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  appendAuditEntry, auditDecisions, auditExport, auditNotes, auditPage, auditSources,
  loadAuditLog, parseAuditLog, readAuditLog, saveAuditLog, type AuditEntry,
} from "./audit.ts";
import type { Workspace } from "./contracts.ts";
import { displayInstant } from "./monitor-copy.ts";
import { relatedRows, reviewKey, snapshot } from "./monitoring.ts";

function fixture(): Workspace {
  return JSON.parse(readFileSync(new URL("../../../public/pilot/workspace.dev.json", import.meta.url), "utf8"));
}

function storage(t: TestContext) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const data = new Map<string, string>();
  const store = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: store });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  return { data, store };
}

const at = "2026-01-01T16:01:02.000Z";
const entry: AuditEntry = { id: "audit-1", at, action: "document.update", detail: "doc=D1" };

test("appendAuditEntry adds an entry with an id and time", () => {
  const log = appendAuditEntry([], {
    action: "review.record",
    detail: "claim=C1 decision=SUPPORTED",
    at: "2026-01-01T10:00:00.000Z",
    id: "aud-1",
  });
  assert.equal(log.length, 1);
  assert.equal(log[0].id, "aud-1");
  assert.equal(log[0].action, "review.record");
  assert.equal(log[0].at, "2026-01-01T10:00:00.000Z");
});

test("detail is truncated and the log keeps only the newest entries", () => {
  let log: import("./audit.ts").AuditEntry[] = [];
  for (let i = 0; i < 600; i += 1) {
    log = appendAuditEntry(log, {
      action: "claim.capture",
      detail: "x".repeat(400),
      at: new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString(),
      id: `aud-${i}`,
    });
  }
  assert.equal(log.length, 500);
  assert.equal(log[log.length - 1].id, "aud-599");
  assert.equal(log[0].detail.length, 240);
});

test("parseAuditLog drops junk and keeps valid actions", () => {
  const parsed = parseAuditLog([
    { id: "a", at: "2026-01-01T10:00:00.000Z", action: "review.record", detail: "ok" },
    { id: "b", at: "not-a-date", action: "review.record", detail: "bad" },
    { id: "c", at: "2026-01-01T10:00:00.000Z", action: "not.an.action", detail: "bad" },
    null,
    "junk",
  ]);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, "a");
  assert.deepEqual(parseAuditLog(null), []);
});

test("auditExport produces JSON and CSV", () => {
  const log = appendAuditEntry([], {
    action: "export.not.valid" as never,
    detail: "n/a",
    at: "2026-01-01T10:00:00.000Z",
    id: "a",
  });
  assert.equal(log.length, 0); // unknown actions are never appended
  const valid = appendAuditEntry([], {
    action: "review.record",
    detail: 'claim="C1"',
    at: "2026-01-01T10:00:00.000Z",
    id: "v",
  });
  const json = JSON.parse(auditExport(valid, "json"));
  assert.equal(json.schema, "verigreen-audit-v1");
  assert.equal(json.entries.length, 1);
  const csv = auditExport(valid, "csv");
  assert.match(csv, /^id,at,action,detail/);
  assert.match(csv, /review\.record/);
  assert.match(csv, /""C1""/);
});

test("a missing key is empty; malformed data is reported and left untouched", t => {
  const { data } = storage(t);
  const key = "verigreen.audit-log.v1";
  assert.deepEqual(readAuditLog(), { entries: [], problem: false });
  for (const raw of ["", "{", "null", "{}", "123", '[{"action":"document.link"}]']) {
    data.set(key, raw);
    assert.deepEqual(readAuditLog(), { entries: [], problem: true });
    assert.equal(saveAuditLog([entry]), false);
    assert.equal(data.get(key), raw);
  }
  const raw = JSON.stringify([entry, null, { ...entry, id: "" }, { ...entry, at: "2026-02-30T00:00:00Z" }]);
  data.set(key, raw);
  assert.deepEqual(readAuditLog(), { entries: [entry], problem: true });
  assert.deepEqual(loadAuditLog(), [entry]);
  assert.equal(saveAuditLog([entry]), false);
  assert.equal(data.get(key), raw);
});

test("blocked reads and quota failures are distinguishable from an empty log", t => {
  const { store } = storage(t);
  assert.equal(saveAuditLog([entry]), true);
  const read = store.getItem;
  store.getItem = () => { throw new Error("blocked"); };
  assert.deepEqual(readAuditLog(), { entries: [], problem: true });
  assert.equal(saveAuditLog([]), false);
  store.getItem = read;
  store.setItem = () => { throw new Error("quota"); };
  assert.equal(saveAuditLog([]), false);
  assert.deepEqual(readAuditLog(), { entries: [entry], problem: false });
});

test("new actions round-trip under their tenant prefix and HKT rolls over on all locales", t => {
  storage(t);
  let log = [entry];
  for (const action of ["document.link", "claim.extract"] as const) {
    log = appendAuditEntry(log, { action, detail: "doc=D1 page=2", at });
  }
  assert.equal(saveAuditLog(log, "tenant:a:"), true);
  assert.deepEqual(readAuditLog("tenant:a:"), { entries: log, problem: false });
  assert.deepEqual(loadAuditLog("tenant:b:"), []);
  assert.deepEqual(loadAuditLog(), []);
  for (const locale of ["en", "vi", "zh"] as const) {
    assert.match(displayInstant(at, locale), /00:01:02.* HKT$/);
    assert.equal(displayInstant(at, locale), displayInstant("2026-01-02T00:01:02+08:00", locale));
  }
});

test("retention, JSON export and restored pages agree at and beyond 500 entries", t => {
  const { data } = storage(t);
  const log = Array.from({ length: 502 }, (_, i) => ({ ...entry, id: `aud-${i}` }));
  data.set("verigreen.audit-log.v1", JSON.stringify(log));
  assert.deepEqual(readAuditLog(), { entries: log.slice(2), problem: false });
  assert.equal(saveAuditLog(log), true);
  const entries = loadAuditLog();
  assert.deepEqual(JSON.parse(auditExport(entries)).entries, log.slice(2));
  assert.equal(auditPage(entries).total, 20);
  const newest = entries.reverse();
  assert.equal(auditPage(newest, "2").rows[0].id, "aud-476");
  assert.equal(auditPage(newest, "100").rows.at(-1)?.id, "aud-2");
  assert.equal(auditPage(newest.slice(0, 26), "20").rows.length, 1);
  assert.equal(auditPage(newest, "invalid").page, 1);
  assert.deepEqual(auditPage([], "20").rows, []);
});

test("current sources preserve OCR, run IDs and exact citations without inferring versions", () => {
  const workspace = fixture();
  const claim = workspace.claims[0];
  const doc = workspace.documents.find(item => item.id === claim.documentId)!;
  const first = workspace.evidence.find(item => item.id === claim.evidenceIds[0])!;
  const extra = { ...first, id: "extra" };
  workspace.evidence.push(extra, { ...first, id: "uncited" });
  claim.evidenceIds.push(extra.id);
  const page = doc.pages.find(item => item.number === first.page)!;
  page.ocr = { engine: "test", confidence: 58, needsReview: true, at };
  Object.assign(claim, { extractionMethod: "LLM", extractionRunId: "r1", extractionBatchId: "b2" });
  const before = structuredClone(workspace);
  const result = auditSources(workspace);
  const source = result.documents.find(row => row.doc.id === doc.id)!;
  assert.deepEqual(source.ocrPages, [page]);
  assert.equal(source.uncited.some(item => item.id === "uncited"), true);
  assert.equal(source.doc.sha256, doc.sha256);
  assert.equal(result.claims.get(claim.id)?.claim.extractionRunId, "r1");
  assert.deepEqual(result.claims.get(claim.id)?.citations.at(-1), extra);
  assert.equal(result.documents.length, workspace.documents.length);
  assert.deepEqual(workspace, before);
});

test("all direct decisions survive log loss, including old and finding-specific reviews", t => {
  const { store } = storage(t);
  const workspace = fixture();
  const base = { claimId: workspace.claims[0].id, reviewedAt: at, reason: "Private reason" };
  workspace.reviews = [
    { ...base, id: "a", decision: "SUPPORTED" },
    { ...base, id: "b", decision: "OUTDATED" },
    { ...base, id: "c", decision: "UNVERIFIED", findingId: "G9" },
    { ...base, id: "d", decision: "CONTRADICTED", findingId: "R3" },
  ];
  const before = structuredClone(workspace);
  store.getItem = () => { throw new Error("blocked"); };
  assert.equal(readAuditLog().problem, true);
  assert.deepEqual(auditDecisions(workspace), [...before.reviews].reverse());
  assert.deepEqual(workspace, before);
  assert.doesNotMatch(auditExport([entry]), /Private reason/);
});

test("monitoring notes retain every self-reported author and require an exact comparison match", () => {
  const workspace = fixture();
  const cutoff = "2025-12-31";
  const rows = snapshot(workspace, [], cutoff);
  const revision = reviewKey(rows[0], relatedRows(rows, rows[0]));
  const review = { revision, at, reviewer: "Ang", note: "First review" };
  const reviews = [review, { ...review, note: "Second review" }, { ...review, revision: `${rows[0].revision}|old` }];
  const notes = auditNotes(workspace, { entries: [], reviews }, cutoff);
  assert.deepEqual(notes.map(item => item.review), reviews);
  assert.equal(notes[0].target?.id, rows[0].id);
  assert.equal(notes[2].target, undefined);
});
