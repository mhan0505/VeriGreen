import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { Workspace } from "./contracts.ts";
import { nextReviewId, quoteRange } from "./reader.ts";
import { normalizeQuote } from "./workspace.ts";

test("table quotes map to the original line breaks, with punctuation kept literal", () => {
  const text = "\tHK$ (1)\r\n Total \n7,850\n\tmillion.\nNext";
  const range = quoteRange(text, "  HK$ (1) Total 7,850\u00a0million. ");
  assert.ok(range);
  assert.equal(text.slice(range.from, range.to), "HK$ (1)\r\n Total \n7,850\n\tmillion.");
  assert.equal(quoteRange(text, "Total 7850 million"), null);
  assert.equal(quoteRange(text, "total 7,850 million"), null);
  assert.equal(quoteRange(text, " \t"), null);
});

test("compatibility normalization and UTF-16 offsets retain the first exact source span", () => {
  const text = "📄 計劃 ﬁle ①\nCafe\u0301\tCO₂ / Café CO2";
  const range = quoteRange(text, "Café CO2");
  assert.ok(range);
  assert.equal(text.slice(range.from, range.to), "Cafe\u0301\tCO₂");
});

test("all DEV evidence highlights agree with the validated page quotation", () => {
  const pack: Workspace = JSON.parse(readFileSync(new URL("../../../public/pilot/workspace.dev.json", import.meta.url), "utf8"));
  assert.equal(pack.evidence.length, 16);
  for (const row of pack.evidence) {
    const text = pack.documents.find((doc) => doc.id === row.documentId)!.pages[row.page - 1].text;
    const range = quoteRange(text, row.quote);
    assert.ok(range, row.id);
    assert.equal(normalizeQuote(text.slice(range.from, range.to)), normalizeQuote(row.quote), row.id);
  }
});

test("review progression skips resolved claims, wraps pending work and retains the last card", () => {
  const claims = ["A", "B", "C", "D"].map((id) => ({ id }));
  const pending = [claims[0], claims[2]];
  assert.equal(nextReviewId(claims, pending, "A"), "C");
  assert.equal(nextReviewId(claims, pending, "C"), "A");
  assert.equal(nextReviewId(claims, [claims[2]], "C"), "C");
  assert.equal(nextReviewId(claims, [], "D"), "D");
});
