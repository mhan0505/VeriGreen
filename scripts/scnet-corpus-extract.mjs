#!/usr/bin/env node
/**
 * Corpus extraction run for the pinned AAHK pilot: sends every page that has
 * text to the running dev server's /api/extract and records what survived.
 *
 *   npm run dev                (in another terminal)
 *   node scripts/scnet-corpus-extract.mjs [--url http://127.0.0.1:8080]
 *
 * The pilot is DEV material, not evaluation gold. This measures plumbing and
 * extraction yield, and produces a token/cost estimate for SC09. It never
 * saves claims into the product store, never writes gold labels and never
 * prints the API key. Bond-scoped claims need a document–bond link first
 * (the product refuses to guess), so a second pass runs for the annual report
 * with the AAHK Green Bond linked, mirroring the UI flow.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const urlFlag = args.indexOf("--url");
const base = urlFlag >= 0 ? args[urlFlag + 1] : "http://127.0.0.1:8080";
const MODEL = "Qwen3.8-Flash";
const OUT = join(root, ".grok", "corpus-extract-run.json");

const pilot = JSON.parse(readFileSync(join(root, "public", "pilot", "workspace.json"), "utf8"));
const bondB001 = pilot.bonds.find((bond) => bond.id === "B001");

// Rough Flash-class pricing in USD per 1M tokens (DeepSeek-V4.1-Flash console
// price 0.19 CNY in / 0.75 CNY out; Qwen3.8-Flash is the same tier). Used only
// for a budget estimate; the product does not depend on these numbers.
const PRICE = { in: 0.03, out: 0.1 };

async function extractPage(doc, page, bonds) {
  const startedAt = Date.now();
  const response = await fetch(`${base}/api/extract`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      document: {
        title: doc.title,
        type: doc.type,
        publisher: doc.publisher,
        reportingPeriod: doc.reportingPeriod,
        pages: [{ number: page.number, text: page.text }],
      },
      bonds: bonds.map((bond) => ({ id: bond.id, name: bond.name })),
    }),
  });
  const body = await response.json().catch(() => ({}));
  const usage = body.usage ?? {};
  const inTokens = usage.prompt_tokens ?? 0;
  const outTokens = usage.completion_tokens ?? 0;
  return {
    documentId: doc.id,
    page: page.number,
    chars: page.text.length,
    http: response.status,
    ms: Date.now() - startedAt,
    error: !response.ok ? (body.error ?? `HTTP ${response.status}`) : undefined,
    usage: { in: inTokens, out: outTokens, total: (inTokens + outTokens) || undefined },
    accepted: (body.accepted ?? []).map((claim) => ({
      scope: claim.scope,
      eventType: claim.eventType,
      basis: claim.basis,
      text: claim.text,
      quote: claim.quote,
      valueRaw: claim.valueRaw,
    })),
    rejected: (body.rejected ?? []).map((item) => item.code),
  };
}

const runs = [];
let totalIn = 0;
let totalOut = 0;
let rateLimited = false;

for (const doc of pilot.documents) {
  const pages = doc.pages.filter((page) => page.text.trim().length > 0);
  const skipped = doc.pages.filter((page) => page.text.trim().length === 0).map((p) => p.number);
  console.log(`\n${doc.id} ${doc.title} — ${pages.length} pages with text${skipped.length ? `, ${skipped.length} empty skipped` : ""}`);
  for (const page of pages) {
    const result = await extractPage(doc, page, []);
    runs.push(result);
    totalIn += result.usage.in ?? 0;
    totalOut += result.usage.out ?? 0;
    if (result.http === 429) rateLimited = true;
    const short = result.accepted.length
      ? `${result.accepted.length} claims`
      : `rejected[${[...new Set(result.rejected)].slice(0, 3).join(",")}]`;
    console.log(
      `  p.${String(page.number).padStart(2)} ${result.http} ${String(result.ms).padStart(5)}ms  ${short}`,
    );
    if (rateLimited) {
      console.log("  [stop] rate limited or out of quota — halting the run.");
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (rateLimited) break;
}

// Second pass for the annual report with the Green Bond linked (NEEDS_REVIEW
// link proposal, exactly like the UI flow). Mirrors what the product does.
if (!rateLimited) {
  const doc = pilot.documents.find((row) => row.id === "D003");
  console.log(`\nD003 second pass — with bond B001 linked (proposal, NEEDS_REVIEW):`);
  for (const page of doc.pages.filter((page) => page.text.trim().length > 0)) {
    const result = await extractPage(doc, page, [bondB001]);
    runs.push({ ...result, linkedPass: true });
    totalIn += result.usage.in ?? 0;
    totalOut += result.usage.out ?? 0;
    if (result.http === 429) rateLimited = true;
    console.log(
      `  p.${String(page.number).padStart(2)} ${result.http} ${String(result.ms).padStart(5)}ms  ${result.accepted.length} claims`,
    );
    if (rateLimited) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

const byDoc = {};
for (const run of runs) {
  byDoc[run.documentId] ??= { calls: 0, accepted: 0, empty: 0, httpErrors: 0, rejectedByCode: {} };
  const entry = byDoc[run.documentId];
  entry.calls += 1;
  entry.accepted += run.accepted.length;
  if (!run.http || run.http >= 400) entry.httpErrors += 1;
  for (const code of run.rejected ?? []) entry.rejectedByCode[code] = (entry.rejectedByCode[code] ?? 0) + 1;
}
const acceptedTotal = Object.values(byDoc).reduce((a, e) => a + e.accepted, 0);
const rejectedTotal = runs.reduce((a, r) => a + (r.rejected?.length ?? 0), 0);
const cost = (totalIn * PRICE.in + totalOut * PRICE.out) / 1_000_000;
const summary = {
  generatedAt: new Date().toISOString(),
  model: MODEL,
  base,
  pilot: "public/pilot/workspace.json (DEV only, no gold labels)",
  calls: runs.length,
  acceptedClaims: acceptedTotal,
  rejectedClaims: rejectedTotal,
  rateLimited,
  tokens: { in: totalIn, out: totalOut, total: totalIn + totalOut },
  estimatedCostUsd: Number(cost.toFixed(5)),
  priceAssumptionUsdPer1M: PRICE,
  byDoc: Object.fromEntries(
    Object.entries(byDoc).map(([id, e]) => [
      id,
      { ...e, rejectedByCode: { ...e.rejectedByCode } },
    ]),
  ),
};
writeFileSync(OUT, JSON.stringify(summary, null, 2), "utf8");

console.log(`\n=== SUMMARY ===`);
console.log(`calls: ${summary.calls}  accepted claims: ${acceptedTotal}  rejected: ${rejectedTotal}`);
console.log(`tokens: in ${totalIn} / out ${totalOut}  est. cost US$${cost.toFixed(5)}`);
console.log(`rateLimited: ${rateLimited}`);
for (const [id, e] of Object.entries(summary.byDoc))
  console.log(`  ${id}: ${e.calls} calls, ${e.accepted} accepted, ${e.httpErrors} http errors, ${JSON.stringify(e.rejectedByCode)}`);
console.log(`\nRun snapshot written to .grok/corpus-extract-run.json (no keys, no gold labels).`);
