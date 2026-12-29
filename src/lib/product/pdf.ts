import type { ProductDocument } from "./contracts";

export const MAX_PDF_BYTES = 25 * 1024 * 1024;
export const MAX_PDF_PAGES = 250;

export async function readPdf(
  file: File,
  onProgress: (detail: string) => void,
): Promise<Pick<ProductDocument, "pages" | "sha256">> {
  if (file.size > MAX_PDF_BYTES) throw new Error("Choose a PDF smaller than 25 MB.");
  const bytes = await file.arrayBuffer();
  if (!new TextDecoder().decode(bytes.slice(0, 1024)).includes("%PDF-"))
    throw new Error("This file does not have a PDF header.");
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const sha256 = Array.from(new Uint8Array(digest), (value) =>
    value.toString(16).padStart(2, "0"),
  ).join("");
  onProgress("Opening PDF…");
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).href;
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes) });
  try {
    const document = await task.promise;
    if (document.numPages > MAX_PDF_PAGES)
      throw new Error(`Choose a PDF with ${MAX_PDF_PAGES} pages or fewer.`);
    const pages: ProductDocument["pages"] = [];
    for (let number = 1; number <= document.numPages; number++) {
      onProgress(`Reading page ${number} of ${document.numPages}…`);
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : " ") : ""))
        .join("")
        .trim();
      pages.push({ number, text });
      page.cleanup();
    }
    return { sha256, pages };
  } finally {
    await task.destroy();
  }
}
