import test from "node:test";
import assert from "node:assert/strict";
import { extractOcrTables, ocrConfidenceBand, ocrNeedsReview, type OcrLineBox } from "./ocr.ts";

test("OCR confidence bands separate low, medium and high", () => {
  assert.equal(ocrConfidenceBand(40), "low");
  assert.equal(ocrConfidenceBand(60), "medium");
  assert.equal(ocrConfidenceBand(84), "medium");
  assert.equal(ocrConfidenceBand(85), "high");
  assert.equal(ocrConfidenceBand(99), "high");
});

test("OCR text needs review when confidence is low, empty or many words are uncertain", () => {
  assert.equal(ocrNeedsReview({ confidence: 90, lowConfidenceWords: 1, wordCount: 100 }), false);
  assert.equal(ocrNeedsReview({ confidence: 60, lowConfidenceWords: 0, wordCount: 100 }), true);
  assert.equal(ocrNeedsReview({ confidence: 90, lowConfidenceWords: 30, wordCount: 100 }), true);
  assert.equal(ocrNeedsReview({ confidence: 95, lowConfidenceWords: 0, wordCount: 0 }), true);
});

test("OCR table heuristic keeps spaced numeric rows and ignores prose", () => {
  const word = (text: string, x0: number, x1: number, confidence = 92) => ({
    text,
    x0,
    x1,
    y0: 10,
    y1: 24,
    confidence,
  });
  const line = (y: number, words: ReturnType<typeof word>[]): OcrLineBox => ({
    words: words.map((row) => ({ ...row, y0: y, y1: y + 14 })),
    bbox: { x0: 0, x1: 500, y0: y, y1: y + 14 },
  });
  const lines: OcrLineBox[] = [
    line(10, [word("Project", 10, 70), word("Allocated", 200, 270), word("Share", 380, 430)]),
    line(28, [word("T2", 10, 30), word("Concourse", 35, 90), word("6,177", 200, 250), word("78.7%", 380, 440)]),
    line(46, [word("Total", 10, 60), word("7,850", 200, 250), word("100%", 380, 430)]),
    // A prose sentence with normal single spaces is not a table cell row.
    line(120, [word("The", 10, 35), word("issuer", 38, 80), word("allocated", 83, 140), word("the", 143, 170), word("proceeds.", 173, 240)]),
  ];
  const tables = extractOcrTables(lines);
  assert.equal(tables.length, 1);
  assert.deepEqual(tables[0].rows[0], ["Project", "Allocated", "Share"]);
  assert.equal(tables[0].rows[1][1], "6,177");
  assert.equal(tables[0].needsReview, true);
  assert.equal(tables[0].confidence, 92);
  // A single numeric row is not enough to call it a table.
  assert.deepEqual(extractOcrTables([lines[1]]), []);
});
