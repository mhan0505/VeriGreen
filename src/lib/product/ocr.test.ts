import test from "node:test";
import assert from "node:assert/strict";
import { ocrConfidenceBand, ocrNeedsReview } from "./ocr.ts";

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
