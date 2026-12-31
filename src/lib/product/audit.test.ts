import test from "node:test";
import assert from "node:assert/strict";
import { appendAuditEntry, auditExport, parseAuditLog } from "./audit.ts";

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
