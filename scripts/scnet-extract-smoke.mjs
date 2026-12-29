#!/usr/bin/env node
/**
 * End-to-end smoke for the extraction route: sends one pinned AAHK page to the
 * running dev server and prints what survived quote validation.
 *
 *   npm run dev            (in another terminal)
 *   node scripts/scnet-extract-smoke.mjs [pageNumber] [--url http://127.0.0.1:8080]
 *
 * The pinned pilot is DEV material, not evaluation gold. This checks plumbing,
 * not extraction quality.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const urlFlag = args.indexOf("--url");
const base = urlFlag >= 0 ? args[urlFlag + 1] : "http://127.0.0.1:8080";
const pageNumber = Number(args.find((arg) => /^\d+$/.test(arg)) ?? 6);

const pilot = JSON.parse(readFileSync(join(root, "public", "pilot", "workspace.json"), "utf8"));
const document = pilot.documents.find((doc) => doc.pages.some((page) => page.text.trim().length > 400));
if (!document) {
  console.error("[x] No document with usable page text in the pinned pilot.");
  process.exit(1);
}
const page = document.pages.find((row) => row.number === pageNumber) ?? document.pages[0];
if (!page.text.trim()) {
  console.error(`[x] Page ${page.number} has no text; run OCR first.`);
  process.exit(1);
}

const bonds = pilot.bonds.filter((bond) => bond.issuerId === document.issuerId);

console.log(`Document: ${document.title}`);
console.log(`Page: ${page.number} (${page.text.length} chars)`);
console.log(`Target: ${base}/api/extract\n`);

const startedAt = Date.now();
const response = await fetch(`${base}/api/extract`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    document: {
      title: document.title,
      type: document.type,
      publisher: document.publisher,
      reportingPeriod: document.reportingPeriod,
      pages: [{ number: page.number, text: page.text }],
    },
    bonds: bonds.map((bond) => ({ id: bond.id, name: bond.name })),
  }),
});
const body = await response.json().catch(() => ({}));
console.log(`HTTP ${response.status} in ${Date.now() - startedAt} ms`);
console.log(`model: ${body.model ?? "?"}  usage: ${JSON.stringify(body.usage ?? {})}`);

if (!response.ok) {
  console.error(`\n[x] ${body.error ?? "request failed"}`);
  if (body.detail) console.error(String(body.detail).slice(0, 400));
  process.exit(1);
}

console.log(`\naccepted: ${(body.accepted ?? []).length}   rejected: ${(body.rejected ?? []).length}`);
for (const claim of body.accepted ?? []) {
  console.log(`\n- [p.${claim.page}] ${claim.eventType} / ${claim.scope} / ${claim.basis}`);
  console.log(`  text : ${claim.text}`);
  console.log(`  quote: ${claim.quote.slice(0, 160)}`);
}
for (const item of body.rejected ?? []) {
  console.log(`\n  dropped: ${item.reason}`);
}
console.log("\nReminder: these are proposals. Nothing here has been verified.");
