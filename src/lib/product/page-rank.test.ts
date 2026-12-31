import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { Workspace } from "./contracts.ts";
import { EXTRACTION_PAGE_CHAR_LIMIT } from "./extraction.ts";
import { rankPages } from "./page-rank.ts";

test("ranking favors figures with disclosure context, ignoring noise and text beyond the request", () => {
  const pages = [
    { number: 1, text: "Green bond ".repeat(100) },
    { number: 2, text: "\t   " },
    { number: 3, text: "\nHK$ 200 million" },
    { number: 4, text: "Use of\nproceeds  HK$\t1,230 million" },
    { number: 5, text: "-".repeat(EXTRACTION_PAGE_CHAR_LIMIT) + " Allocated 95%" },
  ];
  assert.deepEqual(rankPages(pages).map((row) => row.number), [4, 1]);
  assert.equal(pages[0].number, 1);
});

test("Vietnamese and Traditional Chinese disclosures tie by page number, independent of input order", () => {
  const pages = [
    { number: 12, text: "Phân bổ vốn: 12 triệu" },
    { number: 9, text: "資金分配：９５％" },
  ];
  const ranked = rankPages(pages);
  assert.deepEqual(ranked.map((row) => row.number), [9, 12]);
  assert.deepEqual(ranked, rankPages(pages.reverse()));
});

test("the DEV report shortlist includes its allocation and impact tables", () => {
  const pack: Workspace = JSON.parse(readFileSync(new URL("../../../public/pilot/workspace.dev.json", import.meta.url), "utf8"));
  const doc = pack.documents.find((row) => row.id === "D003")!;
  const numbers = rankPages(doc.pages).slice(0, 5).map((row) => row.number);
  assert.ok(numbers.includes(6));
  assert.ok(numbers.includes(10));
});
