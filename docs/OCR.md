# Scanned PDF pages

1. Import a PDF and open a page without selectable text. The reader offers OCR only on pages without existing text or a saved OCR record. This protects native PDF text and previously accepted OCR, including older records.
2. Choose **OCR language** independently of the interface: English (`eng`, default), Vietnamese (`vie`) or Traditional Chinese (`chi_tra`). The selection carries over to the next page in the open desk. One model runs at a time.
3. Select **OCR this page**. Compare the preview against **Open PDF reader**, including figures, units, table headings and footnotes. The browser's PDF reader is also useful if the inline PDF view cannot decode a scan.
4. **Discard** clears the preview and lets you choose another model. **Use this OCR text** saves the displayed text for that page only. Cancelling, leaving the page before confirmation, an empty scan or a failed download saves no OCR result. Opening the page again after confirmation shows the saved source and confidence.

## Interpreting the preview

- Tesseract.js 7 returns text by default. The reader explicitly requests `text` and `blocks` for word positions and scores. It preserves the engine's text, trimming edge whitespace, trailing spaces before line breaks and excessive blank lines. It never rebuilds text from table cells or highlighted words.
- The preview lists words scored below 60 with their scores and underlines matching occurrences in the text. Tokens absent from the formatted text remain in the list. Counts follow the engine's word segmentation, which can differ from linguistic word boundaries, especially in Chinese.
- The page confidence is Tesseract's rounded score. The existing page review flag applies if this is below 85, if more than 20% of words score below 60, or if word scores are unavailable. A single uncertain word can appear on a page without a page-level flag. High confidence cannot establish accuracy.
- Candidate tables need at least two nearby rows with separated cells and at least one numeric-looking cell. Table confidence is the rounded mean over **all words** in the candidate, including headers and earlier cells. Every candidate requires human review. Misaligned columns, mixed languages, skew, handwriting and low resolution may cause omissions or wrong numbers.

## Privacy, persistence and downloads

OCR runs on demand in a browser worker. PDF.js reads a same-origin PDF or local blob and renders the selected page at up to 3× scale, capped at 3,200 pixels on its longest edge. PDF.js 6 uses `jbig2.wasm` for both JBIG2 and CCITT fax scans. No PDF, page image, text or word scores are sent to a recognition service. OCR makes no paid model calls. Any later use of **Extract with AI** is a separate action.

Confirmation uses the existing workspace commit and validation path. It writes only `page.text` and `page.ocr = { engine, confidence, at, needsReview }`. The engine field identifies the model, e.g. `tesseract.js 7 (vie)`. The original PDF, checksum, other pages and evidence records are unchanged. Word flags and table candidates are transient. The audit entry contains document ID, page number and confidence only.

The default runtime downloads public files from **jsDelivr**. The CDN can observe normal request metadata, including the chosen model and any required decoder. Browser caches may retain runtime files and trained data. A first run needs connectivity unless these files are already available locally. No trained data, decoder or additional worker binaries are checked into this project.

| Optional Vite setting | What to serve for a self-hosted deployment | Approximate file sizes observed |
| --- | --- | --- |
| `VITE_OCR_WORKER_PATH` | Full URL or origin-relative path to `tesseract.js@7.0.0/dist/worker.min.js` | 111 kB |
| `VITE_OCR_CORE_PATH` | Directory from `tesseract.js-core@7.0.0` with `tesseract-core-lstm.wasm.js`, `tesseract-core-simd-lstm.wasm.js` and `tesseract-core-relaxedsimd-lstm.wasm.js`. The worker chooses one. | 3.9 MB each |
| `VITE_OCR_LANG_PATH` | One directory containing `eng.traineddata.gz`, `vie.traineddata.gz`, `chi_tra.traineddata.gz` from each `@tesseract.js-data/<code>/4.0.0_best_int/` package directory | 2.95, 1.42, 1.66 MB respectively |
| `VITE_OCR_PDF_WASM_PATH` | `wasm/` directory from the matching `pdfjs-dist` version, including image decoders, colour profile support and fallback scripts | 104 kB for `jbig2.wasm`, 221 kB for `openjpeg.wasm` |

Set all four for a deployment without OCR CDN requests. Use trusted static assets, serve WebAssembly with the correct MIME type, and allow the worker and its imports in the deployment's content security policy. The worker may use a `blob:` URL. Pin versions and review distribution terms before mirroring. [Tesseract.js](https://github.com/naptha/tesseract.js), [its core](https://github.com/naptha/tesseract.js-core) and [PDF.js](https://github.com/mozilla/pdf.js) declare Apache-2.0. Preserve dependency notices, including the separate `pdfjs-dist/wasm/LICENSE_*` files. The `@tesseract.js-data` packages declare MIT; check the [underlying trained data](https://github.com/tesseract-ocr/tessdata_fast) and its notices separately when redistributing.

## Regression checks

Run `node --experimental-strip-types --test src/lib/product/ocr.test.ts`. For a browser check, use a synthetic image-only PDF with a two-column numeric table, a CCITT Group 4 page and samples in the three languages. Verify that no OCR models load before running, discard leaves empty page text, confirmation survives reload, and switching pages during recognition never displays a different page's result. Test a blank page and a blocked model download with a fresh browser profile.

Stable controls: `[data-ocr-language]`, `[data-ocr-run]`, `[data-ocr-preview]`, `[data-ocr-confirm]`, `[data-ocr-discard]`. Check `[data-ocr-model]`, `[data-ocr-band]`, `[data-ocr-words]`, `[data-ocr-low]`, `mark[data-ocr-flag]`, `[data-ocr-tables] tr` and saved `[data-ocr-source]` (`review` or `ok`).
