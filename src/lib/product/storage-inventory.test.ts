import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { configureStorageTenant, inspectBrowserSettings, inspectIndexedStorage } from "./storage.ts";
import { monitorKey } from "./monitoring.ts";

// Every test uses its own in-memory stand-ins, never the operating browser's stores.
function replaceGlobal(t: TestContext, key: string, value: unknown) {
  const original = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, { configurable: true, value });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, key, original);
    else Reflect.deleteProperty(globalThis, key);
  });
}

test("monitor records, notes, schedules and actions use the requested prefix; invalid data is not zero", t => {
  const prefix = "tenant:example:";
  const at = "2026-01-01T00:00:00Z";
  const rows = new Map([
    [monitorKey(prefix), JSON.stringify({
      version: 1,
      entries: [{ id: "e", origin: "manual", record: {
        kind: "esg", entity: "Example Ltd", title: "Report", stockCode: "00171", period: "2025",
        published: "2025-12-31", source: "p. 1", url: "https://example.org/report",
      } }],
      reviews: [{ revision: "a", reviewer: "Test", at, note: "Review" }],
    })],
    [prefix + "verigreen.monitoring-schedule.v1", JSON.stringify({ cadence: "off" })],
    [prefix + "verigreen.audit-log.v1", JSON.stringify([{ id: "a", at, action: "workspace.export", detail: "" }])],
  ]);
  replaceGlobal(t, "localStorage", { getItem: (key: string) => rows.get(key) ?? null });
  assert.deepEqual(inspectBrowserSettings(prefix), { monitoring: 1, notes: 1, schedule: 1, audit: 1 });
  assert.deepEqual(inspectBrowserSettings(""), { monitoring: 0, notes: 0, schedule: 0, audit: 0 });
  rows.set(monitorKey(prefix), "{}");
  rows.set(prefix + "verigreen.audit-log.v1", "[{}]");
  assert.deepEqual(inspectBrowserSettings(prefix), { monitoring: null, notes: null, schedule: 1, audit: null });
  assert.equal(rows.get(monitorKey(prefix)), "{}");
});

test("blocked localStorage is unreadable; signed-out tenants never inspect the base database", async t => {
  let reads = 0;
  const denied = () => { reads++; throw new Error("blocked"); };
  replaceGlobal(t, "localStorage", { getItem: denied });
  replaceGlobal(t, "indexedDB", { open: denied });
  const unavailable = { monitoring: null, notes: null, audit: null, schedule: null };
  assert.deepEqual(inspectBrowserSettings(""), unavailable);
  assert.ok(reads > 0);
  configureStorageTenant({ enabled: true, anonymous: true, tenantKey: "anonymous" });
  t.after(() => configureStorageTenant(null));
  reads = 0;
  assert.deepEqual(inspectBrowserSettings(""), unavailable);
  assert.equal((await inspectIndexedStorage([])).counts.workspace, null);
  assert.equal(reads, 0);
});

test("inspection does not request a schema version or initialise an absent database", async t => {
  let aborted = false;
  let args: unknown[] = [];
  replaceGlobal(t, "indexedDB", {
    open(...params: unknown[]) {
      args = params;
      const request = {
        transaction: { abort() { aborted = true; } },
        onupgradeneeded: () => {}, onerror: () => {},
      };
      queueMicrotask(() => { request.onupgradeneeded(); request.onerror(); });
      return request;
    },
  });
  const inventory = await inspectIndexedStorage([]);
  assert.deepEqual(args, ["fingraph-product-v1"]);
  assert.equal(aborted, true);
  assert.ok(Object.values(inventory.counts).every(value => value === null));
});

test("per-store reads preserve uncapped counts, isolate aborts and timeouts, and retry without writing", async t => {
  configureStorageTenant({ enabled: true, tenantKey: "example", anonymous: false });
  t.after(() => configureStorageTenant(null));
  const digest = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
  const docs = ["match", "mismatch", "missing", "linked", "invalid"].map(id => ({
    id, sha256: digest, pdfPath: id === "linked" ? "/pilot/test.pdf" : undefined,
  }));
  const files = new Map<string, unknown>([
    ["pdf:match", new Blob(["abc"])], ["pdf:mismatch", new Blob(["xyz"])], ["pdf:invalid", {}],
  ]);
  const requests: string[] = [];
  const modes = new Set<string>();
  const databases = new Set<string>();
  let closed = 0;
  let failed = true;
  let late = () => {};
  replaceGlobal(t, "IDBKeyRange", { bound: (...args: unknown[]) => args });
  replaceGlobal(t, "indexedDB", {
    open(name: string) {
      databases.add(name);
      const db = {
        close() { closed++; },
        transaction(store: string, mode: string) {
          modes.add(mode);
          if (failed && store === "agent_cycles") throw new Error("store missing");
          function read(result: unknown) {
            const request = { result, onsuccess: () => {} };
            const finish = () => { request.onsuccess(); transaction.oncomplete(); };
            if (failed && store === "reports") late = finish;
            else if (failed && store === "analyses") queueMicrotask(() => transaction.onabort());
            else queueMicrotask(finish);
            return request;
          }
          const transaction = {
            oncomplete: () => {}, onabort: () => {},
            objectStore: () => ({
              count(query: unknown) {
                if (query === "current") return read(1);
                if (JSON.stringify(query) === '["pdf:","pdf;",false,true]') return read(files.size);
                return read(store === "runs" ? 105 : 0);
              },
              get(key: string) { requests.push(key); return read(files.get(key)); },
            }),
          };
          return transaction;
        },
      };
      const request = { result: db, onsuccess: () => {} };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  });
  const first = await inspectIndexedStorage([], undefined, 25);
  assert.deepEqual(first.counts, {
    workspace: 1, pdf: 3, runs: 105, extraction_cache: 0, analyses: null, agent_cycles: null, reports: null,
  });
  failed = false;
  const retry = await inspectIndexedStorage(docs);
  late();
  assert.equal(first.counts.reports, null);
  assert.deepEqual(retry.counts, { ...first.counts, analyses: 0, agent_cycles: 0, reports: 0 });
  assert.deepEqual(retry.pdfs, ["matched", "mismatch", "missing", "linked", "unreadable"]);
  assert.deepEqual(requests, ["pdf:match", "pdf:mismatch", "pdf:missing", "pdf:invalid"]);
  assert.deepEqual([...databases], ["fingraph-product-v1::example"]);
  assert.deepEqual([...modes], ["readonly"]);
  assert.equal(closed, 2);
  replaceGlobal(t, "crypto", {});
  assert.deepEqual((await inspectIndexedStorage(docs.slice(0, 1))).pdfs, ["unverified"]);
});
