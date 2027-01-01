// Offline by default. --live runs both production checks; --local-extraction runs six local POSTs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { runFeedbackCycle } from "../src/lib/product/agent-cycle.ts";
import { agentWorkspace } from "../src/lib/product/agent-tools.ts";
import { validateAnalysisResult } from "../src/lib/product/analysis.ts";
import { extractedClaimSchema, extractionRequestSchema } from "../src/lib/product/extraction.ts";

const args = process.argv.slice(2);
const local = args.length === 1 && args[0] === "--local-extraction";
const origin = local ? "http://localhost:8080" : "https://baseproduct.vercel.app";
const maxRequests = local ? 6 : 15;
const root = new URL("../", import.meta.url);
const sha = (text) => createHash("sha256").update(text).digest("hex");
const norm = (text) => text.normalize("NFKC").replace(/\s+/g, " ").trim();
const pins = {
  "workspace.dev": "f84857f5c3c05680a9ba57580507240eacc82e53be8f2ce576dd6c5aae1395ce",
  analysis_result_dev: "6c9c5c1d9d54c03f3c9a4b1ab175b9f65fde1a7db1cd630ea135297db622bde7",
  "analysis_result_dev_2023-01-15":
    "34378c6fcdf360bbeb79449a98b9138f8b22d9090b80be0f8ceb94735a648bed",
};
function pilot(name) {
  const data = JSON.parse(readFileSync(new URL(`public/pilot/${name}.json`, root), "utf8"));
  assert.equal(sha(JSON.stringify(data)), pins[name], `Public fixture changed: ${name}`);
  return data;
}
const workspace = pilot("workspace.dev");

// Criteria v1. Only the document metadata, linked bond and single page go to extraction.
const units = {
  share: /^(%|percent|per cent)$/i,
  money: /^(hk\$|hkd)\s*(million|mn|m)$/i,
  energy: /^mwh(\/year|\/yr| per year| annually)?$/i,
  carbon: /^(tco2e|tonnes? (of )?co2e)(\/year|\/yr| per year| annually)?$/i,
};
function target(id, value, anchor, unit, scope = "BOND") {
  const impact = unit === "energy" || unit === "carbon";
  return {
    id,
    value,
    anchor,
    unit,
    scope,
    basis: impact ? "ESTIMATE" : "REPORTED_ACTUAL",
    eventType: impact ? "REPORTING_EVIDENCE" : "PROCEEDS_ALLOCATION",
  };
}
function project(amount, energy, carbon) {
  return [
    target("allocation", amount, `2023 Green Bond: HK$${amount} million`, "money", "PROJECT"),
    target("savings", energy, `${energy} MWh total annual energy savings`, "energy", "PROJECT"),
    target("emissions", carbon, `${carbon} tonnes of CO2e`, "carbon", "PROJECT"),
  ];
}
const pages = [
  [
    "D005",
    6,
    [
      target("refinancing", "49", "Refinancing 49%", "share"),
      target("new", "51", "New financing 51%", "share"),
    ],
  ],
  [
    "D003",
    6,
    [
      target("buildings", "6,550", "Green Buildings HK$6,550 million", "money"),
      target("transport", "1,130", "Clean Transportation HK$1,130 million", "money"),
    ],
  ],
  ["D004", 10, project("6,051", "45,000", "17,500")],
  ["D003", 10, project("6,177", "45,000", "17,100")],
  ["D003", 11, project("373", "5,267", "2,001")],
  ["D003", 1, []], // Report cover: expect zero accepted claims.
];
const late = "2025-12-31";
const early = "2023-01-15";
const follow =
  "Compare disclosures over time. Draft one unsent issuer question only if a finding needs review, then stop.";
const tasks = [
  [
    "evidence",
    late,
    "Only check whether cited evidence supports the recorded figures, then stop.",
    ["evidence_check", "human_handoff"],
  ],
  ["follow-up", late, follow, ["temporal_compare", "draft_followup", "human_handoff"]],
  ["empty", early, follow, ["temporal_compare", "human_handoff"]],
  [
    "lookup",
    late,
    "Only find source pages about refinancing in the saved documents, then stop.",
    ["source_search", "human_handoff"],
  ],
];

function extractionInput([id, number, targets]) {
  const { title, type, publisher, reportingPeriod, pages } = workspace.documents.find(
    (d) => d.id === id,
  );
  const page = pages.find((p) => p.number === number);
  assert(page.text.length > 0 && page.text.length <= 6000);
  for (const t of targets) assert(norm(page.text).includes(t.anchor) && t.anchor.includes(t.value));
  const bonds = workspace.bonds.filter((b) =>
    workspace.documentBondLinks.some(
      (l) => l.documentId === id && l.bondId === b.id && l.status === "CONFIRMED",
    ),
  );
  return extractionRequestSchema.parse({
    document: { title, type, publisher, reportingPeriod, pages: [page] },
    bonds,
  });
}

// Require one positive, unscaled numeric magnitude in valueRaw. No substring or row-only credit.
function magnitude(raw) {
  const match = norm(raw).match(
    /^(?:(?:HK\$|HKD)\s*)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.0+)?(?:\s*(?:%|million|MWh|tCO2e|tonnes (?:of )?CO2e))?$/i,
  );
  return match?.[1].replaceAll(",", "");
}
function checkTarget(t, grounded) {
  const numeric = grounded.filter((c) => magnitude(c.valueRaw) === magnitude(t.value));
  const anchored = numeric.filter((c) => norm(c.quote).includes(t.anchor));
  if (!anchored.length) return numeric.length ? "anchor_absent" : "value_absent";
  const mismatches = anchored
    .map((c) => [
      ...["scope", "basis", "eventType"].filter((key) => t[key] !== c[key]),
      ...(units[t.unit].test(norm(c.unit)) ? [] : ["unit"]),
    ])
    .sort((a, b) => a.length - b.length);
  return mismatches[0].length ? `mismatch:${mismatches[0].join(",")}` : "match";
}
function score(body, page, targets) {
  assert.deepEqual(body.pagesSent, [page.number]);
  const accepted = extractedClaimSchema.array().parse(body.accepted);
  const grounded = accepted.filter(
    (c) =>
      c.page === page.number &&
      norm(c.quote).length >= 12 &&
      norm(page.text).includes(norm(c.quote)),
  );
  const rejected = {};
  for (const [code, count] of Object.entries(body.rejectedByCode)) {
    assert(Number.isSafeInteger(count) && count >= 0);
    const key =
      /^(SCHEMA|PAGE_NOT_SENT|QUOTE_TOO_SHORT|QUOTE_NOT_ON_PAGE|VALUE_NOT_IN_QUOTE|NO_BOND_LINK|DUPLICATE)$/.test(
        code,
      )
        ? code
        : "OTHER";
    rejected[key] = (rejected[key] ?? 0) + count;
  }
  return {
    versions: [body.promptVersion, body.rulesVersion, body.schemaVersion].map(label),
    accepted: accepted.length,
    grounded: grounded.length,
    rejected,
    ...(targets.length
      ? { targets: Object.fromEntries(targets.map((t) => [t.id, checkTarget(t, grounded)])) }
      : { abstained: accepted.length === 0 }),
  };
}

// Reuse the same pinned comparisons as the DEV replay. The cycle validates the saved
// result and computes the actual draft basis, feedback counts and local tool outputs.
function replay(date) {
  const scoped = agentWorkspace(workspace, date);
  const file = date === late ? "analysis_result_dev" : `analysis_result_dev_${date}`;
  const result = validateAnalysisResult(pilot(file), scoped);
  const { requestId, findings } = result;
  const record = { resultId: requestId, requestId, source: "file", asOfDate: date, result };
  return {
    readAnalyses: async () => [record],
    compare: async () => ({
      savedId: record.resultId,
      requestId,
      source: record.source,
      engineVersion: null,
      findings: findings.length,
      needsReview: findings.filter((f) => f.alertDecision !== "NO").length,
    }),
  };
}
const inputs = pages.map(extractionInput);
const replays = new Map([late, early].map((date) => [date, replay(date)]));
const activeTasks = local ? [] : tasks;
assert.equal(pages.length + activeTasks.reduce((n, task) => n + task[3].length, 0), maxRequests);
assert.equal(magnitude("29,100"), "29100");
assert.equal(magnitude("49% / 51%"), undefined);
assert.equal(magnitude("-6,177"), undefined);
const source = readFileSync(new URL(import.meta.url), "utf8").replaceAll("\r\n", "\n");
// Pin the original inputs and scoring code, including the target list and unit patterns.
const criteriaSha256 = sha(
  source.slice(source.indexOf("const norm ="), source.indexOf("// Reuse the same")),
);
assert.equal(criteriaSha256, "4688dca0e1fdadca41e41b4beb922292073da78837913b3426697a92be79d5b2");
const report = {
  startedUtc: new Date().toISOString(),
  origin,
  node: process.version,
  localHead:
    args[0] === "--live"
      ? execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim()
      : null,
  extractionSourceSha256: sha(
    readFileSync(new URL("src/lib/product/extraction.ts", root), "utf8").replaceAll("\r\n", "\n"),
  ),
  scriptSha256: sha(source),
  criteriaSha256,
  maxRequests,
  requests: 0,
  halted: null,
  extraction: [],
  planner: [],
};
function label(value) {
  return typeof value === "string" && /^[\w./:-]{1,80}$/.test(value) ? value : null;
}
async function post(route, data, log, timeout) {
  assert(!report.halted && report.requests < maxRequests);
  if (report.requests) await delay(1800);
  report.requests++;
  try {
    const response = await fetch(`${origin}/api/${route}`, {
      method: "POST",
      redirect: "manual",
      credentials: "omit",
      signal: AbortSignal.timeout(timeout),
      headers: { "content-type": "application/json" },
      body: JSON.stringify(data),
    });
    log.http = response.status;
    if (response.status === 429) report.halted = "rate_limit";
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const upstream = body?.status ?? body?.error?.match?.(/HTTP (\d{3})/)?.[1];
      if (/^\d{3}$/.test(upstream)) log.upstream = Number(upstream);
      if (log.upstream === 429 || /\b429\b|rate limited|out of quota/i.test(body?.error))
        report.halted = "rate_limit";
      if ([401, 402, 403, 503].some((code) => code === log.http || code === log.upstream))
        report.halted ??= "unavailable";
      log.error = "http";
    } else if (!body) log.error = "invalid_json";
    else {
      log.model = label(body.model);
      return body;
    }
  } catch (e) {
    log.error = e.name === "TimeoutError" ? "timeout" : "transport";
    if (log.error === "transport") report.halted = "transport";
  }
  return null;
}
async function plan([id, replayDate, objective, expected]) {
  const calls = [];
  let capped = false;
  const result = await runFeedbackCycle({
    workspace,
    objective,
    replayDate,
    ...replays.get(replayDate),
    decide: async (request, timeout) => {
      if (calls.length >= expected.length) {
        capped = true;
        throw new Error("cap");
      }
      const log = {};
      calls.push(log);
      const body = await post("agent-plan", request, log, timeout);
      if (!body)
        throw new Error({ 422: "invalid", 429: "quota", 504: "timeout" }[log.http] ?? log.error);
      return body;
    },
  });
  // A locally forced handoff on failure is never counted as a model decision.
  const chosen = result.steps.filter((s) => s.model).map((s) => s.tool);
  const observations = result.steps.flatMap((s) => s.observation ?? []);
  return {
    id,
    replayDate,
    inventory: result.inventory,
    expected,
    chosen,
    observations,
    calls,
    stop: capped ? "evaluation_cap" : result.stop,
    match: result.ok && !capped && chosen.join() === expected.join(),
  };
}

if (!args.length) {
  console.log(
    "Offline preflight passed. --local-extraction: 6 local POSTs; --live: up to 15 production POSTs.",
  );
  console.log(JSON.stringify({ ...report, pages, tasks }, null, 2));
} else {
  assert.deepEqual(args, local ? ["--local-extraction"] : ["--live"]);
  for (const [i, [id, page, targets]] of pages.entries()) {
    const log = { id, page, targetCount: targets.length };
    report.extraction.push(log);
    if (report.halted) {
      log.skipped = true;
      continue;
    }
    const body = await post("extract", inputs[i], log, 125_000);
    if (body) {
      try {
        Object.assign(log, score(body, inputs[i].document.pages[0], targets));
      } catch {
        log.error = "invalid_response";
      }
    }
  }
  for (const task of activeTasks) {
    report.planner.push(report.halted ? { id: task[0], skipped: true } : await plan(task));
  }
  report.finishedUtc = new Date().toISOString();
  const file = `docs/scnet-pilot-${report.startedUtc.replace(/[:.]/g, "-")}.json`;
  writeFileSync(new URL(file, root), JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
  console.log(`${file}: ${report.requests} requests; halt=${report.halted ?? "none"}`);
}
