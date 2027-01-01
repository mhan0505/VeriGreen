/**
 * Opt-in client-side OCR for scanned PDF pages.
 *
 * The reader renders the selected page with pdfjs and recognises it with
 * tesseract.js in the browser. Only public runtime assets need downloading.
 * The PDF and recognition results stay local. OCR runs only when a
 * reviewer explicitly clicks "OCR this page"; its text is shown to the reviewer
 * first and is never written to the workspace without confirmation.
 */

import type { Worker } from "tesseract.js";

export const OCR_LANGUAGES = ["eng", "vie", "chi_tra"] as const;
export type OcrLanguage = (typeof OCR_LANGUAGES)[number];

export type OcrTable = {
  /** Cells in reading order; each row has at least two non-empty cells. */
  rows: string[][];
  /** Mean word confidence for the table, 0..100. */
  confidence: number;
  needsReview: boolean;
};

export type OcrResult = {
  text: string;
  language: OcrLanguage;
  /** 0..100 mean word confidence reported by the OCR engine. */
  confidence: number;
  engine: string;
  /** Words whose confidence was below the review threshold. */
  lowConfidenceWords: number;
  /** Preview only. A token can be absent from the formatted page text. */
  flags: { text: string; confidence: number; offset: number }[];
  wordCount: number;
  /** Detected table-like rows for reviewer checking (never auto-verified). */
  tables: OcrTable[];
};

export type OcrWordBox = {
  text: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  confidence: number;
};

export type OcrLineBox = {
  words: OcrWordBox[];
  bbox?: { x0: number; x1: number; y0: number; y1: number };
  confidence?: number;
};

const NUMERIC_CELL = /^[+(]?[$€£¥]?\s*-?\d[\d,.]*(?:\s*%|\s*(?:m|bn|million|billion|kg|t|kwh|mwh|tco2e|hkd|usd|cny|rmb))?\)?$/i;
const ALLOWED_GAP_FACTOR = 0.85;

/**
 * Turn positioned OCR words into candidate table rows. This is deliberately a
 * conservative layout heuristic: each row needs at least two cells, and a
 * table needs at least two nearby rows including a numeric/currency-like
 * cell. Every result is flagged for human review because OCR
 * never verifies layout or figures.
 */
export function extractOcrTables(lines: OcrLineBox[]): OcrTable[] {
  const rows: { cells: string[]; words: OcrWordBox[]; y: number; height: number; hasNumeric: boolean }[] = [];
  for (const line of lines) {
    const words = line.words
      .filter((word) => word.text.trim().length > 0)
      .sort((a, b) => a.x0 - b.x0);
    if (words.length < 2) continue;
    const height = line.bbox
      ? Math.max(1, line.bbox.y1 - line.bbox.y0)
      : Math.max(1, ...words.map((word) => word.y1 - word.y0));
    const splitAt = Math.max(16, height * ALLOWED_GAP_FACTOR);
    const cells: string[] = [];
    let cell = words[0].text.trim();
    for (let index = 1; index < words.length; index += 1) {
      const gap = words[index].x0 - words[index - 1].x1;
      if (gap > splitAt) {
        cells.push(cell);
        cell = words[index].text.trim();
      } else {
        cell = `${cell} ${words[index].text.trim()}`;
      }
    }
    cells.push(cell);
    if (cells.length < 2) continue;
    const hasNumeric = cells.some((value) => NUMERIC_CELL.test(value.replace(/\s+/g, " ")));
    rows.push({
      cells,
      words,
      y: line.bbox ? line.bbox.y0 : Math.min(...words.map((word) => word.y0)),
      height,
      hasNumeric,
    });
  }
  const tables: OcrTable[] = [];
  let current: typeof rows = [];
  const flush = () => {
    if (current.length >= 2 && current.some((row) => row.hasNumeric)) {
      const words = current.flatMap((row) => row.words);
      const confidence = Math.round(words.reduce((sum, word) => sum + word.confidence, 0) / words.length);
      tables.push({
        rows: current.map((row) => row.cells),
        confidence,
        needsReview: true,
      });
    }
    current = [];
  };
  for (const row of rows) {
    const previous = current[current.length - 1];
    if (previous && row.y - (previous.y + previous.height) > Math.max(previous.height, row.height) * 2.5) {
      flush();
    }
    current.push(row);
  }
  flush();
  return tables;
}

export const LOW_CONFIDENCE = 60;

/** Confidence bands used by the UI; OCR text is never treated as verified. */
export function ocrConfidenceBand(confidence: number): "low" | "medium" | "high" {
  if (confidence < LOW_CONFIDENCE) return "low";
  if (confidence < 85) return "medium";
  return "high";
}

/**
 * True when OCR text is uncertain enough that the UI must flag it for review:
 * a low mean confidence or a meaningful share of low-confidence words.
 */
export function ocrNeedsReview(result: Pick<OcrResult, "confidence" | "lowConfidenceWords" | "wordCount">): boolean {
  if (result.wordCount === 0) return true;
  return result.confidence < 85 || result.lowConfidenceWords / result.wordCount > 0.2;
}

function score(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
}

export async function recognizeOcrPage(
  worker: Pick<Worker, "recognize">,
  image: HTMLCanvasElement | Blob,
  language: OcrLanguage,
): Promise<OcrResult> {
  // Tesseract.js 7 defaults to text only; blocks supply positions and scores.
  const { data } = await worker.recognize(image, {}, { text: true, blocks: true });
  const text = data.text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const lines: OcrLineBox[] = [];
  const flags: OcrResult["flags"] = [];
  let wordCount = 0;
  let cursor = 0;
  for (const block of data.blocks ?? []) {
    for (const paragraph of block.paragraphs ?? []) {
      for (const line of paragraph.lines ?? []) {
        const words: OcrWordBox[] = [];
        for (const word of line.words ?? []) {
          const token = word.text.trim();
          if (!token) continue;
          const confidence = score(word.confidence);
          words.push({ ...word.bbox, text: token, confidence });
          wordCount++;
          // Advance even past high-confidence occurrences of a repeated word.
          // Never rebuild the evidence text from tokens (especially for CJK).
          const offset = text.indexOf(token, cursor);
          if (offset >= 0) cursor = offset + token.length;
          if (confidence < LOW_CONFIDENCE) flags.push({ text: token, confidence, offset });
        }
        lines.push({ bbox: line.bbox, words });
      }
    }
  }
  return {
    text, language, flags, wordCount,
    confidence: Math.round(score(data.confidence)),
    engine: `tesseract.js 7 (${language})`,
    lowConfidenceWords: flags.length,
    tables: extractOcrTables(lines),
  };
}

async function renderPage(pdfUrl: string, pageNumber: number, signal?: AbortSignal) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).href;
  const response = await fetch(pdfUrl, { mode: "same-origin", signal });
  if (!response.ok) throw new Error("The PDF could not be loaded for OCR.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  // PDF.js 6 uses its JBIG2 decoder even for CCITT Group 4 scanner images.
  // Without this directory such pages may render as an empty white canvas.
  const decoderPath = import.meta.env.VITE_OCR_PDF_WASM_PATH?.trim() ||
    `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/wasm`;
  const wasmUrl = new URL(`${decoderPath.replace(/\/$/, "")}/`, document.baseURI).href;
  const task = pdfjs.getDocument({ data: bytes, wasmUrl });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(pageNumber);
    signal?.throwIfAborted();
    const size = page.getViewport({ scale: 1 });
    // Target roughly 200 dpi on A4; bound memory for oversized scan pages.
    const scale = Math.min(3, 3200 / Math.max(size.width, size.height));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot render the page for OCR.");
    const render = page.render({ canvas, canvasContext: context, viewport });
    const cancel = () => render.cancel();
    signal?.addEventListener("abort", cancel);
    try {
      await render.promise;
    } finally {
      signal?.removeEventListener("abort", cancel);
      page.cleanup();
    }
    return canvas;
  } finally {
    await task.destroy();
  }
}

/** Keep the original three arguments valid; select one model per page. */
export async function ocrPdfPage(
  pdfUrl: string,
  pageNumber: number,
  onProgress?: (detail: string, percent?: number) => void,
  language: OcrLanguage = "eng",
  signal?: AbortSignal,
): Promise<OcrResult> {
  if (!OCR_LANGUAGES.includes(language)) throw new Error("Unsupported OCR language.");
  signal?.throwIfAborted();
  onProgress?.("Loading page for OCR…");
  const { createWorker } = await import("tesseract.js");
  const canvas = await renderPage(pdfUrl, pageNumber, signal);
  let worker: Worker | undefined;
  let finished = false;
  // v7 can report a failed model download only to errorHandler, leaving
  // createWorker pending. Reject the UI operation on that path too.
  let fail!: (reason: unknown) => void;
  const failure = new Promise<never>((_, reject) => { fail = reject; });
  const abort = () => fail(signal?.reason);
  const timeout = setTimeout(() => fail(new Error("OCR timed out.")), 120_000);
  signal?.addEventListener("abort", abort);
  try {
    signal?.throwIfAborted();
    onProgress?.("Running OCR on this device…");
    const langPath = import.meta.env.VITE_OCR_LANG_PATH?.trim();
    const corePath = import.meta.env.VITE_OCR_CORE_PATH?.trim();
    const workerPath = import.meta.env.VITE_OCR_WORKER_PATH?.trim();
    const starting = createWorker(language, 1, {
      ...(langPath && { langPath }),
      ...(corePath && { corePath }),
      ...(workerPath && { workerPath }),
      errorHandler: fail,
      logger: ({ status, progress }) => {
        if (!finished && status === "recognizing text") {
          const percent = Math.round(progress * 100);
          onProgress?.(`Running OCR on this device… ${percent}%`, percent);
        }
      },
    }).then((ready) => {
      if (finished) void ready.terminate();
      return ready;
    });
    worker = await Promise.race([starting, failure]);
    return await Promise.race([recognizeOcrPage(worker, canvas, language), failure]);
  } finally {
    finished = true;
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
    canvas.width = canvas.height = 0;
    await worker?.terminate();
  }
}
