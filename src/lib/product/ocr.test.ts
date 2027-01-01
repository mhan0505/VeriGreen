import test from "node:test";
import assert from "node:assert/strict";
import type { Page, Worker } from "tesseract.js";
import {
  OCR_LANGUAGES, extractOcrTables, ocrConfidenceBand, ocrNeedsReview, ocrPdfPage,
  recognizeOcrPage, type OcrLanguage, type OcrLineBox,
} from "./ocr.ts";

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

function pageWorker(text: string, confidence: number, rows?: [string, number, number][][]): Pick<Worker, "recognize"> {
  const lines = rows?.map((row, i) => ({
    words: row.map(([text, confidence, x]) => ({
      text, confidence, bbox: { x0: x, x1: x + 18, y0: i * 20, y1: i * 20 + 14 },
    })),
  }));
  return {
    async recognize(_image, _options, output) {
      assert.equal(output?.text, true);
      assert.equal(output?.blocks, true, "v7 needs explicit block output for word positions and scores");
      const blocks = lines ? [{ paragraphs: [{ lines }] }] : null;
      return { jobId: "fixture", data: { text, confidence, blocks } as Page };
    },
  };
}

test("Tesseract block output weights each word once, including earlier cells and longer rows", async () => {
  const worker = pageWorker("Wind farm 70\nGrid 30", 81.6, [
    [["Wind", 10, 0], ["farm", 20, 21], ["70", 100, 180]],
    [["Grid", 90, 0], ["30", 100, 180]],
  ]);
  const result = await recognizeOcrPage(worker, new Blob(), "eng");
  assert.deepEqual(result.tables, [{ rows: [["Wind farm", "70"], ["Grid", "30"]], confidence: 64, needsReview: true }]);
  assert.equal(result.confidence, 82);
  assert.equal(result.wordCount, 5);
  assert.equal(result.lowConfidenceWords, 2);
  assert.equal(ocrNeedsReview(result), true);
});

test("flags retain the correct occurrence without changing spacing, diacritics or Chinese text", async () => {
  const worker = pageWorker("  綠色債券  \n\n\nTrái phiếu 25 25\n", 95, [
    [["綠色", 60, 0], ["債券", 59.8, 20]],
    [["Trái", 95, 0], ["phiếu", 93, 20], [" ", 0, 40], ["25", 98, 60], ["25", 22, 80]],
  ]);
  const result = await recognizeOcrPage(worker, new Blob(), "chi_tra");
  assert.equal(result.text, "綠色債券\n\nTrái phiếu 25 25");
  assert.equal(result.wordCount, 6);
  assert.deepEqual(result.flags, [
    { text: "債券", confidence: 59.8, offset: 2 },
    { text: "25", confidence: 22, offset: result.text.lastIndexOf("25") },
  ]);
  assert.equal(ocrNeedsReview(result), true);
});

test("unmatched tokens stay in the review list, never inserted into the page", async () => {
  const result = await recognizeOcrPage(pageWorker("Vốn", 90, [[["V0n", 30, 0]]]), new Blob(), "vie");
  assert.deepEqual(result.flags, [{ text: "V0n", confidence: 30, offset: -1 }]);
  assert.equal(result.text, "Vốn");
});

test("missing blocks require review and all three models fit the existing engine field", async () => {
  assert.deepEqual(OCR_LANGUAGES, ["eng", "vie", "chi_tra"]);
  for (const language of OCR_LANGUAGES) {
    const result = await recognizeOcrPage(pageWorker("Text", 101), new Blob(), language);
    assert.equal(result.language, language);
    assert.ok(result.engine.includes(language) && result.engine.length <= 60);
    assert.equal(result.confidence, 100);
    assert.equal(result.wordCount, 0);
    assert.deepEqual(result.flags, []);
    assert.deepEqual(result.tables, []);
    assert.equal(ocrNeedsReview(result), true);
  }
});

test("unsupported models and already cancelled jobs fail before loading PDF or runtime assets", async () => {
  await assert.rejects(ocrPdfPage("unused", 1, undefined, "other" as OcrLanguage), /Unsupported OCR language/);
  await assert.rejects(ocrPdfPage("unused", 1, undefined, undefined, AbortSignal.abort()), { name: "AbortError" });
});
