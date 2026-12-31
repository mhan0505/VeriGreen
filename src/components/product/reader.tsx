import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentLoadingTask, RenderTask } from "pdfjs-dist";
import { Button } from "@/components/ui/product";
import type { ProductDocument } from "@/lib/product/contracts";
import { quoteRange } from "@/lib/product/reader";
import { loadPdf } from "@/lib/product/storage";
import { translate, type Locale } from "./messages";

const labels = {
  en: {
    text: "Page text", pdf: "Original PDF", loading: "Loading PDF page…",
    failed: "PDF preview unavailable. Switch to page text to check the citation.",
    missing: "The exact quotation could not be located on this page.",
    zoom: "Enlarge", fit: "Fit width",
  },
  vi: {
    text: "Văn bản trang", pdf: "PDF gốc", loading: "Đang tải trang PDF…",
    failed: "Không thể xem trước PDF. Chuyển sang văn bản trang để kiểm tra trích dẫn.",
    missing: "Không tìm thấy nguyên văn trích dẫn trên trang này.",
    zoom: "Phóng to", fit: "Vừa chiều rộng",
  },
  zh: {
    text: "頁面文字", pdf: "原始 PDF", loading: "正在載入 PDF 頁面……",
    failed: "無法預覽 PDF。請切換至頁面文字以核對引文。",
    missing: "在此頁找不到完全相符的引文。",
    zoom: "放大", fit: "符合頁寬",
  },
};

type PageProps = {
  doc: ProductDocument;
  page: ProductDocument["pages"][number];
  locale: Locale;
  pdfUrl?: string | null;
};

function PdfCanvas({ doc, page, locale, pdfUrl }: PageProps) {
  const copy = labels[locale];
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [zoom, setZoom] = useState(false);
  const url = pdfUrl ?? doc.pdfPath;
  useEffect(() => {
    let disposed = false;
    let task: PDFDocumentLoadingTask | undefined;
    let render: RenderTask | undefined;
    async function draw() {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url,
      ).href;
      // A queue preview can open the stored upload without a reader blob URL.
      const upload = url ? undefined : await loadPdf(doc.id);
      const bytes = await upload?.arrayBuffer();
      if (disposed || !canvas.current) return;
      if (!url && !bytes) return setState("failed");
      task = pdfjs.getDocument(url ? { url } : { data: bytes });
      const pdf = await task.promise;
      if (disposed) return;
      const source = await pdf.getPage(page.number);
      if (disposed) return;
      const size = source.getViewport({ scale: 1 });
      const scale = Math.min(1800 / size.width, 2800 / size.height);
      const viewport = source.getViewport({ scale });
      canvas.current.width = Math.ceil(viewport.width);
      canvas.current.height = Math.ceil(viewport.height);
      render = source.render({ canvas: canvas.current, viewport });
      await render.promise;
      if (!disposed) setState("ready");
    }
    void draw().catch(() => { if (!disposed) setState("failed"); });
    return () => {
      disposed = true;
      render?.cancel();
      void task?.destroy().catch(() => {});
    };
  }, [doc.id, page.number, url]);

  return (
    <div>
      {state !== "ready" ? (
        <p className="p-4 text-sm" role="status">{state === "loading" ? copy.loading : copy.failed}</p>
      ) : (
        <Button variant="ghost" onClick={() => setZoom(!zoom)}>{zoom ? copy.fit : copy.zoom}</Button>
      )}
      <div className="overflow-auto" tabIndex={zoom ? 0 : undefined}>
        <canvas
          ref={canvas}
          hidden={state !== "ready"}
          role="img"
          aria-label={`${doc.title} · ${translate(locale, "Page")} ${page.number}`}
          className={zoom ? "w-auto max-w-none" : "w-full"}
        />
      </div>
    </div>
  );
}

export function ReaderPage({ doc, page, locale, pdfUrl, quote, preview, onSelection }: PageProps & {
  quote?: string;
  preview?: boolean;
  onSelection?: (selection: string) => void;
}) {
  const copy = labels[locale];
  const [layout, setLayout] = useState(false);
  const mark = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const range = useMemo(() => quote && quoteRange(page.text, quote), [page.text, quote]);
  const canRender = Boolean(pdfUrl || doc.pdfPath || (preview && doc.origin === "UPLOAD"));
  const showPdf = layout && canRender;

  useLayoutEffect(() => {
    const container = body.current;
    if (!container) return;
    if (preview) {
      // Move only the preview pane; leave the review controls in place.
      const hit = mark.current;
      container.scrollTop = !showPdf && hit
        ? hit.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop - container.clientHeight / 3
        : 0;
      return;
    }
    // Step six owns scrolling while it retargets the external reader link.
    if (document.querySelector('[data-tour-step="6"]')) return;
    if (!showPdf && mark.current) {
      mark.current.focus({ preventScroll: true });
      mark.current.scrollIntoView({ block: "center", inline: "nearest" });
    } else if (showPdf || quote) {
      container.scrollIntoView({ block: "start" });
    }
  }, [preview, range, quote, showPdf, page.number]);

  function capture(element: HTMLElement) {
    const selection = window.getSelection();
    if (selection && element.contains(selection.anchorNode) && element.contains(selection.focusNode)) {
      onSelection?.(selection.toString());
    }
  }

  return (
    <div className="min-w-0">
      {canRender && (
        <div className={`flex flex-wrap gap-2 bg-surface py-2 ${preview ? "" : "sticky top-14 z-10"}`}>
          <Button aria-pressed={!showPdf} variant={showPdf ? "ghost" : "secondary"} onClick={() => setLayout(false)}>
            {copy.text}
          </Button>
          <Button aria-pressed={showPdf} variant={showPdf ? "secondary" : "ghost"} onClick={() => setLayout(true)}>
            {copy.pdf}
          </Button>
        </div>
      )}
      {quote && !range && <p role="status" className="mb-2 text-sm">{copy.missing}</p>}
      <div
        ref={body}
        className={preview ? "max-h-96 overflow-auto" : showPdf ? "min-h-dvh scroll-mt-32" : "scroll-mt-32"}
        tabIndex={preview ? 0 : undefined}
      >
        {showPdf && <PdfCanvas key={`${doc.id}:${page.number}`} doc={doc} page={page} locale={locale} pdfUrl={pdfUrl} />}
        <div
          hidden={showPdf}
          className={`${preview ? "rounded-md bg-bg p-4" : "document-page"} whitespace-pre-wrap break-words text-sm leading-relaxed`}
          data-explainable
          data-explain-kind="passage"
          data-explain-title={doc.title}
          data-explain-page={page.number}
          onMouseUp={(event) => capture(event.currentTarget)}
          onKeyUp={(event) => capture(event.currentTarget)}
        >
          {range ? (
            <>
              {page.text.slice(0, range.from)}
              <mark ref={mark} tabIndex={-1} className="bg-accent text-accent-fg">
                {page.text.slice(range.from, range.to)}
              </mark>
              {page.text.slice(range.to)}
            </>
          ) : page.text || translate(locale, "No selectable text on this page. OCR is needed before capturing evidence.")}
        </div>
      </div>
    </div>
  );
}
