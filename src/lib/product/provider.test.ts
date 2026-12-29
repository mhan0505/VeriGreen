import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileProvider, httpProvider } from "./provider.ts";
import { validateWorkspace } from "./workspace.ts";
import { createAnalysisRequest } from "./workspace.ts";

const packUrl = new URL("../../../../FinGraph_GreenBond_Data/05_Product_Bridge/workspace_dev.json", import.meta.url);
const workspace = validateWorkspace(JSON.parse(readFileSync(packUrl, "utf8")));
const request = { ...createAnalysisRequest(workspace, "2025-12-31"), requestId: "run-test-provider" };
const result = {
  contractVersion: "sentinel-analysis-v1",
  requestId: request.requestId,
  findings: [],
};

test("HTTP provider posts the complete analysis request and validates its response", async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async (input, init) => {
    assert.equal(input, "http://graph.example/analyze");
    assert.equal(init?.method, "POST");
    assert.equal(JSON.parse(String(init?.body)).requestId, request.requestId);
    return Response.json(result);
  };
  const response = await httpProvider("http://graph.example/").analyze(request);
  assert.deepEqual(response.findings, []);
});

test("file provider validates against its request snapshot", async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => Response.json(result);
  assert.equal((await fileProvider("/result.json").analyze(request)).requestId, result.requestId);
});

test("HTTP provider result request ID must match the submitted request", async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => Response.json({ ...result, requestId: "run-unrelated" });
  await assert.rejects(
    httpProvider("http://graph.example").analyze(request).then((response) => {
      if (response.requestId !== request.requestId) throw new Error("request ID mismatch");
      return response;
    }),
    /request ID mismatch/,
  );
});

test("provider failures reject rather than inventing findings", async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => new Response("unavailable", { status: 503 });
  await assert.rejects(httpProvider("http://graph.example").analyze(request), /HTTP 503/);
  await assert.rejects(fileProvider("/result.json").analyze(request), /HTTP 503/);
});
