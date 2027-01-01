import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { workspaceSchema, type ProductDocument } from "./contracts.ts";
import { emptyFilters, filterDocuments } from "./library-filter.ts";

function pilot(file: string) {
  const path = new URL(`../../../public/pilot/${file}.json`, import.meta.url);
  return workspaceSchema.parse(JSON.parse(readFileSync(path, "utf8"))).documents;
}

const dev = pilot("workspace.dev");
const undated = pilot("workspace");

test("P2-04: type, publication date and reporting period narrow the supplied scope", () => {
  const reports = { ...emptyFilters, type: "COMBINED_REPORT" } as const;
  const recent = { ...reports, from: "2025-01-01" };
  assert.deepEqual(
    filterDocuments(dev, reports).map((doc) => doc.id),
    ["D003", "D004", "D005"],
  );
  assert.deepEqual(filterDocuments(dev, recent), [dev[2]]);
  assert.deepEqual(filterDocuments(dev, { ...recent, period: dev[3].reportingPeriod }), []);
  assert.deepEqual(filterDocuments(dev, { ...reports, period: dev[3].reportingPeriod }), [dev[3]]);
  assert.deepEqual(filterDocuments(dev.slice(0, 2), reports), []);
  assert.deepEqual(filterDocuments(dev, emptyFilters), dev);
  assert.equal(dev.length, 5);
});

test("both bounds are inclusive, including one-day and open-ended ranges", () => {
  const from = "2024-08-30";
  const to = "2025-08-29";
  assert.deepEqual(filterDocuments(dev, { ...emptyFilters, from, to }), [dev[2], dev[3]]);
  assert.deepEqual(filterDocuments(dev, { ...emptyFilters, from, to: from }), [dev[3]]);
  assert.deepEqual(filterDocuments(dev, { ...emptyFilters, to: "2021-11-29" }), [dev[1]]);
  assert.deepEqual(filterDocuments(dev, { ...emptyFilters, from: to, to: from }), []);
});

test("unknown date mode replaces the range and still respects the other filters", () => {
  const documents = [dev[3], ...undated];
  const range = { ...emptyFilters, from: "2020-01-01", to: "2026-01-01" };
  assert.deepEqual(filterDocuments(documents, emptyFilters), documents);
  assert.deepEqual(filterDocuments(documents, range), [dev[3]]);
  assert.deepEqual(filterDocuments(undated, { ...emptyFilters, to: range.to }), []);
  assert.deepEqual(filterDocuments(documents, { ...range, unknownDate: true }), undated);
  assert.deepEqual(filterDocuments(documents, { ...range, unknownDate: true, type: "FRAMEWORK" }), [
    undated[0],
  ]);
});

test("missing periods are distinct from all periods and literal free text", () => {
  const blank = { ...dev[0], reportingPeriod: " \t " };
  const literal = { ...dev[1], reportingPeriod: " unknown " };
  const documents = [blank, literal, dev[2]];
  assert.deepEqual(filterDocuments(documents, { ...emptyFilters, period: "" }), [blank]);
  assert.deepEqual(filterDocuments(documents, { ...emptyFilters, period: "unknown" }), [literal]);
  assert.deepEqual(filterDocuments(documents, { ...emptyFilters, period: "FY2024" }), []);
});

test("page text depends on trimmed content, including OCR text pending review", () => {
  const scan = { number: 1, text: " \n\t\u3000" };
  const ocr = {
    number: 2,
    text: " 文字 ",
    ocr: { engine: "OCR", confidence: 40, needsReview: true, at: dev[0].importedAt },
  };
  const none = { ...dev[0], pages: [scan] };
  const partial = { ...dev[1], pages: [scan, ocr] };
  const full = { ...dev[2], pages: [{ number: 1, text: "0" }, ocr] };
  const documents: ProductDocument[] = [none, partial, full];
  assert.deepEqual(filterDocuments(documents, { ...emptyFilters, text: "none" }), [none]);
  assert.deepEqual(filterDocuments(documents, { ...emptyFilters, text: "partial" }), [partial]);
  assert.deepEqual(filterDocuments(documents, { ...emptyFilters, text: "full" }), [full]);
  assert.deepEqual(filterDocuments(documents, { ...emptyFilters, period: "", text: "full" }), []);
});
