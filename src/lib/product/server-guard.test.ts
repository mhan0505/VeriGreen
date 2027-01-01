import test from "node:test";
import assert from "node:assert/strict";
import {
  ROUTE_LIMITS,
  checkGuard,
  checkGlobalBudget, DEFAULT_DAILY_CALL_BUDGET,
  clientKey,
  guardRequest,
  rateLimitResponse,
  resetGuards,
} from "./server-guard.ts";

test("a client is allowed up to the window cap then refused with a retry", () => {
  const store = new Map();
  const limit = { windowMs: 60_000, maxCalls: 3, dailyCalls: 10 };
  const now = Date.parse("2026-12-31T10:00:00.000Z");
  for (let i = 0; i < 3; i += 1) assert.equal(checkGuard(store, "extract:1.2.3.4", limit, now).allowed, true);
  const refused = checkGuard(store, "extract:1.2.3.4", limit, now);
  assert.equal(refused.allowed, false);
  if (!refused.allowed) {
    assert.equal(refused.reason, "rate");
    assert.ok(refused.retryAfterSeconds > 0);
  }
  // A different client has its own bucket.
  assert.equal(checkGuard(store, "extract:5.6.7.8", limit, now).allowed, true);
});

test("the daily cap refuses after the day limit and resets on a new day", () => {
  const store = new Map();
  const limit = { windowMs: 1_000, maxCalls: 100, dailyCalls: 2 };
  const day1 = Date.parse("2026-12-31T10:00:00.000Z");
  assert.equal(checkGuard(store, "report:ip", limit, day1).allowed, true);
  assert.equal(checkGuard(store, "report:ip", limit, day1 + 5_000).allowed, true);
  const refused = checkGuard(store, "report:ip", limit, day1 + 10_000);
  assert.equal(refused.allowed, false);
  if (!refused.allowed) assert.equal(refused.reason, "daily");
  // Next calendar day (UTC) resets the daily counter.
  const day2 = Date.parse("2027-01-01T00:00:01.000Z");
  assert.equal(checkGuard(store, "report:ip", limit, day2).allowed, true);
});

test("clientKey prefers the forwarded IP and falls back to a shared bucket", () => {
  const withHeader = new Request("https://example.test/api/report", {
    headers: { "x-forwarded-for": "9.9.9.9, 10.0.0.1" },
  });
  assert.equal(clientKey(withHeader, "report"), "report:9.9.9.9");
  const noHeader = new Request("https://example.test/api/report");
  assert.equal(clientKey(noHeader, "report"), "report:unknown");
});

test("route limits are defined with positive caps for every model route", () => {
  for (const route of ["extract", "report", "agent-plan", "explain"] as const) {
    const limit = ROUTE_LIMITS[route];
    assert.ok(limit.maxCalls > 0 && limit.dailyCalls >= limit.maxCalls && limit.windowMs > 0);
  }
});

test("guardRequest uses the shared store and resetGuards clears it", () => {
  resetGuards();
  const request = new Request("https://example.test/api/extract", {
    headers: { "x-forwarded-for": "4.4.4.4" },
  });
  const now = Date.now();
  let allowedCount = 0;
  for (let i = 0; i < ROUTE_LIMITS.extract.maxCalls + 2; i += 1) {
    if (guardRequest(request, "extract", now).allowed) allowedCount += 1;
  }
  assert.equal(allowedCount, ROUTE_LIMITS.extract.maxCalls);
  resetGuards();
  assert.equal(guardRequest(request, "extract", now).allowed, true);
});

test("a refused guard produces a 429 with Retry-After and no upstream work", async () => {
  const response = rateLimitResponse({ allowed: false, reason: "rate", retryAfterSeconds: 42 }, "slow down");
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "42");
  const body = await response.json();
  assert.equal(body.error, "RATE_LIMITED");
});

test("missing or malformed settings still cap a warm process; a positive custom limit takes precedence", () => {
  const previous = process.env.SCNET_DAILY_CALL_BUDGET;
  try {
    const now = Date.parse("2026-12-31T11:00:00.000Z");
    for (const raw of [undefined, "", "0", "-1", "2.5", "1abc", "9007199254740992"]) {
      resetGuards();
      if (raw === undefined) delete process.env.SCNET_DAILY_CALL_BUDGET;
      else process.env.SCNET_DAILY_CALL_BUDGET = raw;
      for (let i = 0; i < DEFAULT_DAILY_CALL_BUDGET; i++) assert.equal(checkGlobalBudget(now).allowed, true);
      assert.equal(checkGlobalBudget(now).allowed, false);
      assert.equal(checkGlobalBudget(now + 86_400_000).allowed, true);
    }
    resetGuards();
    process.env.SCNET_DAILY_CALL_BUDGET = "1";
    assert.equal(checkGlobalBudget(now).allowed, true);
    assert.equal(checkGlobalBudget(now).allowed, false);
  } finally {
    resetGuards();
    if (previous === undefined) delete process.env.SCNET_DAILY_CALL_BUDGET;
    else process.env.SCNET_DAILY_CALL_BUDGET = previous;
  }
});
