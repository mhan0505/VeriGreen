#!/usr/bin/env node
/**
 * Minimal SCNet MaaS check: is the key valid, which models can it see, and does
 * a real (tiny) completion return usage?
 *
 * Key resolution, in order:
 *   1. SCNET_API_KEY environment variable
 *   2. .grok/scnet.local.json  { "apiKey": "...", "baseUrl": "...", "model": "..." }
 *
 * `.grok/` is local workspace config; it must never be served from `public/`.
 * The value is never printed.
 *
 * Usage:
 *   node scripts/scnet-ping.mjs
 *   node scripts/scnet-ping.mjs --model DeepSeek-V4-Pro-0813
 *
 * One run costs fractions of a cent. Check Console -> MaaS -> Invocation Logs /
 * Cost Analytics afterwards to see the call and what covered it.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

function localConfig() {
  try {
    return JSON.parse(readFileSync(join(root, ".grok", "scnet.local.json"), "utf8"));
  } catch {
    return {};
  }
}

const local = localConfig();
const apiKey = process.env.SCNET_API_KEY || local.apiKey;
const baseUrl = (process.env.SCNET_BASE_URL || local.baseUrl || "https://api.scnet.ai/api/llm/v1").replace(
  /\/+$/,
  "",
);

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function fail(message) {
  console.error(`\n[x] ${message}\n`);
  process.exit(1);
}

if (!apiKey) {
  fail(
    "No SCNet key found.\n" +
      "    Put it in baseproduct/.grok/scnet.local.json as {\"apiKey\":\"sk-...\"}\n" +
      "    or export SCNET_API_KEY before running this script.",
  );
}

async function request(path, init = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(45_000),
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }
  return { res, text, body };
}

console.log(`Base URL: ${baseUrl}`);
console.log("Key: set (value not printed)\n");

// 1. Which models does this key see? (The list is not an entitlement check:
//    /models answered 200 even for ids that later returned 401.)
let modelIds = [];
{
  const { res, text, body } = await request("/models");
  if (!res.ok) {
    console.error(`[x] GET /models -> ${res.status} ${res.statusText}`);
    console.error(text.slice(0, 600));
    fail("Key, base URL, or account access is wrong.");
  }
  modelIds = (body?.data ?? []).map((m) => m?.id).filter(Boolean);
  console.log(`[ok] GET /models -> ${res.status}, ${modelIds.length} model(s)`);
  for (const id of modelIds.slice(0, 40)) console.log(`     - ${id}`);
  if (modelIds.length > 40) console.log(`     ... ${modelIds.length - 40} more`);
  console.log("");
}

// 2. One real call, so we see usage and the served model.
//
// Not every id from /models is callable: on 2026-12-21 GLM-5.4, GLM-5.3,
// GLM-5.3-Flash and Kimi-K3.1-Pro answered 401 while nine ids answered 200 with
// the same key. Try a preference order and skip 401s instead of reporting a
// working key as broken.
const preferred = [
  argValue("--model"),
  process.env.SCNET_MODEL,
  local.model,
  "DeepSeek-V4.1-Flash-1017",
  "DeepSeek-V4-Pro-0813",
  "Qwen3.8-Flash",
  ...modelIds,
].filter(Boolean);
const candidates = [...new Set(preferred)];

let success;
const rejected = [];
for (const model of candidates) {
  const startedAt = Date.now();
  const { res, text, body } = await request("/chat/completions", {
    method: "POST",
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: "Reply with exactly one word: ok" }],
      max_tokens: 16,
      temperature: 0,
    }),
  });

  if (res.ok) {
    success = { model, body, status: res.status, ms: Date.now() - startedAt };
    break;
  }
  if (res.status === 401) {
    rejected.push(model);
    continue;
  }
  console.error(`[x] POST /chat/completions -> ${res.status} ${res.statusText} (${model})`);
  console.error(text.slice(0, 900));
  fail("The key works but this model failed for another reason. Read the error above.");
}

if (!success) {
  fail(
    `Every model was rejected with 401 (${rejected.join(", ")}).\n` +
      "    The key cannot call any model. Check that the key is active and not\n" +
      "    deleted, and that Model Services is activated for the account.",
  );
}
if (rejected.length) {
  console.log(`[i] 401 on ${rejected.length} model(s), skipped: ${rejected.join(", ")}\n`);
}

const { model, body, status, ms } = success;
const content = body?.choices?.[0]?.message?.content ?? "";
const usage = body?.usage ?? {};
console.log(`[ok] POST /chat/completions -> ${status} in ${ms} ms`);
console.log(`     requested    : ${model}`);
console.log(`     served model : ${body?.model ?? model}`);
console.log(`     reply        : ${JSON.stringify(String(content).slice(0, 80))}`);
console.log(
  `     usage        : in=${usage.prompt_tokens ?? "?"} out=${usage.completion_tokens ?? "?"} total=${usage.total_tokens ?? "?"}`,
);
console.log("\nDone. Check Console -> MaaS -> Invocation Logs for this request,");
console.log("and Cost Analytics for how it was billed.");
