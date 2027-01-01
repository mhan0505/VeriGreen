import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { displayInstant } from "./monitor-copy.ts";
import { fileProvider, httpProvider } from "./provider.ts";
import { createAnalysisRequest, emptyWorkspace } from "./workspace.ts";
import { getServiceStatus, serviceFetch, subscribeServiceStatus } from "./service-status.ts";

function browser(t: TestContext) {
  Object.defineProperty(globalThis, "window", {
    value: { location: new URL("https://desk.test/?section=system") },
    configurable: true,
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "window");
  });
}

test("server calls and unrecognized or cross-origin routes leave status unchecked", async (t) => {
  const calls = t.mock.method(globalThis, "fetch", async () => Response.json({}));
  await serviceFetch("/api/signals");
  await serviceFetch("http://127.0.0.1:8787/health");
  browser(t);
  const before = getServiceStatus();
  assert.deepEqual(before, {});
  for (const url of [
    "https://other.test/api/signals",
    "//other.test/api/hkex",
    "/api/auth",
    "/api/extract/private",
    "/pilot/data.json",
  ]) {
    await serviceFetch(url);
  }
  assert.equal(getServiceStatus(), before);
  assert.equal(calls.mock.callCount(), 7);
});

test("a completed lookup records the response time, never query strings or source timestamps", async (t) => {
  browser(t);
  const at = "2026-12-31T16:05:01.000Z";
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(at) });
  const response = Response.json({ retrievedAt: "2026-01-01T00:00:00Z", title: "private" });
  const calls = t.mock.method(globalThis, "fetch", async () => response);
  const listener = t.mock.fn();
  const unsubscribe = subscribeServiceStatus(listener);
  const url = new URL("https://desk.test/api/hkex?code=00171&cutoff=2026-12-30");
  const init: RequestInit = { cache: "no-store", signal: new AbortController().signal };
  const result = await serviceFetch(url, init);
  unsubscribe();
  assert.equal(calls.mock.callCount(), 1);
  assert.equal(calls.mock.calls[0].arguments[0], url);
  assert.equal(calls.mock.calls[0].arguments[1], init);
  assert.equal(result, response);
  assert.equal(result.bodyUsed, false);
  assert.deepEqual(getServiceStatus().hkex, { at, status: 200, outcome: "received" });
  for (const locale of ["en", "vi", "zh"] as const) {
    const time = displayInstant(getServiceStatus().hkex?.at, locale);
    assert.match(time, /2027/);
    assert.match(time, /00:05:01/);
    assert.match(time, / HKT$/);
  }
  await serviceFetch("/api/signals");
  assert.equal(getServiceStatus().hkma?.outcome, "received");
  assert.equal(listener.mock.callCount(), 1);
});

test("GET configuration checks do not imply model use or overwrite the last POST", async (t) => {
  browser(t);
  const replies = [
    Response.json({ error: "private" }, { status: 429 }),
    Response.json({ configured: false, model: "private" }),
    Response.json({ configured: true }),
    new Response("invalid"),
  ];
  const calls = t.mock.method(globalThis, "fetch", async () => replies.shift()!);
  const input = new Request("https://desk.test/api/agent-plan", {
    method: "POST",
    body: "private",
  });
  assert.equal((await serviceFetch(input)).status, 429);
  const last = getServiceStatus().planner;
  assert.equal(last?.outcome, "httpError");
  assert.equal(last?.status, 429);
  const checked = new Promise<void>((resolve) => {
    const unsubscribe = subscribeServiceStatus(() => {
      const { plannerConfig, explainConfig, extractConfig } = getServiceStatus();
      if (
        [plannerConfig, explainConfig, extractConfig].every(
          (result) => result && result.outcome !== "received",
        )
      ) {
        unsubscribe();
        resolve();
      }
    });
  });
  const response = await serviceFetch("/api/agent-plan");
  assert.deepEqual(await response.json(), { configured: false, model: "private" });
  await serviceFetch("/api/explain");
  await serviceFetch("/api/extract");
  await checked;
  const status = getServiceStatus();
  assert.equal(status.plannerConfig?.outcome, "unconfigured");
  assert.equal(status.explainConfig?.outcome, "configured");
  assert.equal(status.extractConfig?.outcome, "unknownConfig");
  assert.equal(status.planner, last);
  assert.equal(status.explain, undefined);
  assert.equal(status.extract, undefined);
  assert.doesNotMatch(JSON.stringify(status), /private/);
  assert.equal(calls.mock.callCount(), 4);
});

test("a failure is rethrown unchanged and a retry replaces just that observation", async (t) => {
  browser(t);
  const errors = [
    new TypeError("private"),
    new DOMException("private", "TimeoutError"),
    new DOMException("private", "AbortError"),
  ];
  let attempt = 0;
  const calls = t.mock.method(globalThis, "fetch", async () => {
    if (attempt < errors.length) throw errors[attempt++];
    return Response.json({ body: "private" });
  });
  const run = () => serviceFetch("/api/report", { method: "POST", body: "private" });
  for (const outcome of ["noResponse", "timeout", "cancelled"]) {
    const expected = errors[attempt];
    await assert.rejects(run, (reason) => reason === expected);
    const { report } = getServiceStatus();
    assert.equal(report?.outcome, outcome);
    assert.equal(report?.status, undefined);
    assert.doesNotMatch(JSON.stringify(report), /private/);
  }
  await run();
  assert.equal(getServiceStatus().report?.outcome, "received");
  assert.equal(calls.mock.callCount(), 4);
});

test("only real graph operations count; replay and connection checks preserve analysis outcome", async (t) => {
  browser(t);
  const calls = t.mock.method(
    globalThis,
    "fetch",
    async (url: string) => new Response(null, { status: url.endsWith("/health") ? 204 : 503 }),
  );
  const request = createAnalysisRequest(emptyWorkspace(), null);
  await assert.rejects(httpProvider("http://127.0.0.1:8787").analyze(request), /HTTP 503/);
  const last = getServiceStatus().graph;
  assert.equal(last?.status, 503);
  await assert.rejects(fileProvider("/pilot/file.json").analyze(request), /HTTP 503/);
  await serviceFetch("https://other.test/health");
  assert.equal(getServiceStatus().graphHealth, undefined);
  await serviceFetch("http://127.0.0.1:8787/health");
  assert.equal(getServiceStatus().graphHealth?.status, 204);
  assert.equal(getServiceStatus().graph, last);
  assert.equal(calls.mock.callCount(), 4);
});
