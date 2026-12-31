/**
 * Opt-in client-side OCR for scanned PDF pages.
 *
 * The reader renders the selected page with pdfjs and recognises it with
 * tesseract.js in the browser. Nothing leaves the device. OCR runs only when a
 * reviewer explicitly clicks "OCR this page"; its text is shown to the reviewer
 * first and is never written to the workspace without confirmation.
 */

export type OcrResult = {
  text: string;
  /** 0..100 mean word confidence reported by the OCR engine. */
  confidence: number;
  engine: string;
  /** Words whose confidence was below the review threshold. */
  lowConfidenceWords: number;
  wordCount: number;
};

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
    const words = (data.blocks ?? []).flatMap((block) =>
      (block.paragraphs ?? []).flatMap((paragraph) =>
        (paragraph.lines ?? []).flatMap((line) => line.words ?? []),
      ),
    ).filter((word) => word.text.trim().length > 0);
    const lowConfidenceWords = words.filter((word) => word.confidence < LOW_CONFIDENCE).length;
    const confidence = Math.round(typeof data.confidence === "number" ? data.confidence : 0);
    return {
      text: data.text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(),
      confidence,
      engine: "tesseract.js",
      lowConfidenceWords,
      wordCount: words.length,
    };
  } finally {
    await worker.terminate();
  }
}
