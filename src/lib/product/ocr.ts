/**
 * Opt-in client-side OCR for scanned PDF pages.
 *
 * The reader renders the selected page with pdfjs and recognises it with
 * tesseract.js in the browser. Nothing leaves the device. OCR runs only when a
 * reviewer explicitly clicks "OCR this page"; its text is shown to the reviewer
 * first and is never written to the workspace without confirmation.
 */

export type OcrTable = {
  /** Cells in reading order; each row has at least two non-empty cells. */
  rows: string[][];
  /** Mean word confidence for the table, 0..100. */
  confidence: number;
  needsReview: boolean;
};

export type OcrResult = {
  text: string;
  /** 0..100 mean word confidence reported by the OCR engine. */
  confidence: number;
  engine: string;
  /** Words whose confidence was below the review threshold. */
  lowConfidenceWords: number;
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
 * conservative layout heuristic: a row is only kept when it has at least two
 * cells and one numeric/currency-like cell, and a table needs at least two
 * consecutive rows. Every result is flagged for human review because OCR
 * never verifies layout or figures.
 */
export function extractOcrTables(lines: OcrLineBox[]): OcrTable[] {
  const rows: { cells: string[]; confidence: number; y: number; height: number; hasNumeric: boolean }[] = [];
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
    let cellConfidence = [words[0].confidence];
    for (let index = 1; index < words.length; index += 1) {
      const gap = words[index].x0 - words[index - 1].x1;
      if (gap > splitAt) {
        cells.push(cell);
        cell = words[index].text.trim();
        cellConfidence = [words[index].confidence];
      } else {
        cell = `${cell} ${words[index].text.trim()}`;
        cellConfidence.push(words[index].confidence);
      }
    }
    cells.push(cell);
    if (cells.length < 2) continue;
    const hasNumeric = cells.some((value) => NUMERIC_CELL.test(value.replace(/\s+/g, " ")));
    const confidence = cellConfidence.length
      ? cellConfidence.reduce((sum, value) => sum + value, 0) / cellConfidence.length
      : 0;
    rows.push({
      cells,
      confidence,
      y: line.bbox ? line.bbox.y0 : Math.min(...words.map((word) => word.y0)),
      height,
      hasNumeric,
    });
  }
  const tables: OcrTable[] = [];
  let current: typeof rows = [];
  const flush = () => {
    if (current.length >= 2 && current.some((row) => row.hasNumeric)) {
      const confidence = Math.round(
        current.reduce((sum, row) => sum + row.confidence, 0) / current.length,
      );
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

const OCR_SCALE = 2;
const LOW_CONFIDENCE = 60;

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

export async function ocrPdfPage(
  pdfUrl: string,
  pageNumber: number,
  onProgress?: (detail: string) => void,
): Promise<OcrResult> {
  onProgress?.("Loading page for OCR…");
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).href;
  const response = await fetch(pdfUrl);
  if (!response.ok) throw new Error("The PDF could not be loaded for OCR.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  const task = pdfjs.getDocument({ data: bytes });
  let canvas: HTMLCanvasElement;
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: OCR_SCALE });
    canvas = window.document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot render the page for OCR.");
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    page.cleanup();
  } finally {
    await task.destroy();
  }

  onProgress?.("Running OCR on this device…");
  const { createWorker } = await import("tesseract.js");
  // tesseract.js fetches eng.traineddata (≈4 MB) from its CDN unless a
  // self-hosted langPath is configured; the page image itself never leaves
  // the device. Set VITE_OCR_LANG_PATH to serve the traineddata locally.
  const langPath = (import.meta.env.VITE_OCR_LANG_PATH as string | undefined)?.trim() || undefined;
  const worker = await createWorker("eng", 1, {
    ...(langPath ? { langPath } : {}),
    logger: (message: { status?: string; progress?: number }) => {
      if (message.status === "recognizing text" && typeof message.progress === "number")
        onProgress?.(`Running OCR on this device… ${Math.round(message.progress * 100)}%`);
    },
  });
  try {
    const { data } = await worker.recognize(canvas);
    const lineBoxes: OcrLineBox[] = (data.blocks ?? []).flatMap((block) =>
      (block.paragraphs ?? []).flatMap((paragraph) =>
        (paragraph.lines ?? []).map((line) => ({
          bbox: line.bbox,
          confidence: line.confidence,
          words: (line.words ?? [])
            .filter((word) => word.text.trim().length > 0)
            .map((word) => ({
              text: word.text,
              x0: word.bbox.x0,
              x1: word.bbox.x1,
              y0: word.bbox.y0,
              y1: word.bbox.y1,
              confidence: word.confidence,
            })),
        })),
      ),
    );
    const words = lineBoxes.flatMap((line) => line.words);
    const lowConfidenceWords = words.filter((word) => word.confidence < LOW_CONFIDENCE).length;
    const confidence = Math.round(typeof data.confidence === "number" ? data.confidence : 0);
    return {
      text: data.text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(),
      confidence,
      engine: "tesseract.js",
      lowConfidenceWords,
      wordCount: words.length,
      tables: extractOcrTables(lineBoxes),
    };
  } finally {
    await worker.terminate();
  }
}
