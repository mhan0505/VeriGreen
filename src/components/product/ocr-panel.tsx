import { useEffect, useRef, useState, type ReactNode } from "react";
import { ScanText } from "lucide-react";
import { Button, Field, inputClass } from "@/components/ui/product";
import {
  LOW_CONFIDENCE, OCR_LANGUAGES, ocrConfidenceBand, ocrNeedsReview, ocrPdfPage,
  type OcrLanguage, type OcrResult,
} from "@/lib/product/ocr";
import { translate, type Locale } from "./messages";

const labels = {
  en: {
    language: "OCR language", eng: "English", vie: "Vietnamese", chi_tra: "Traditional Chinese",
    privacy: "Your PDF stays in this browser. OCR may download the engine and selected language data. Review the text before saving.",
    retry: "Check your connection and try again, or open the original PDF.",
    missing: "The original PDF is unavailable in this browser. OCR needs the PDF file.",
    words: "Words", flagged: "Words below", noScores: "Word scores unavailable. Check all text.",
    cancel: "Cancel OCR",
  },
  vi: {
    language: "Ngôn ngữ OCR", eng: "Tiếng Anh", vie: "Tiếng Việt", chi_tra: "Tiếng Trung phồn thể",
    privacy: "PDF vẫn ở trong trình duyệt này. OCR có thể tải công cụ và dữ liệu ngôn ngữ đã chọn. Hãy kiểm tra văn bản trước khi lưu.",
    retry: "Kiểm tra kết nối và thử lại hoặc mở PDF gốc.",
    missing: "Trình duyệt này không có PDF gốc. Cần tệp PDF để chạy OCR.",
    words: "Số từ", flagged: "Từ có độ tin cậy dưới", noScores: "Không có điểm cho từng từ. Hãy kiểm tra toàn bộ văn bản.",
    cancel: "Huỷ OCR",
  },
  zh: {
    language: "OCR 語言", eng: "英文", vie: "越南文", chi_tra: "繁體中文",
    privacy: "PDF 會保留在此瀏覽器內。OCR 可能需要下載辨識引擎及所選語言的資料。請先核對文字再儲存。",
    retry: "請檢查網絡連線後再試，或開啟原始 PDF。",
    missing: "此瀏覽器沒有原始 PDF。執行 OCR 需要 PDF 檔案。",
    words: "詞數", flagged: "信心度低於", noScores: "未能取得逐詞評分，請核對全部文字。",
    cancel: "取消 OCR",
  },
};

function flaggedText({ text, flags }: OcrResult) {
  const parts: ReactNode[] = [];
  let start = 0;
  for (const flag of flags) {
    if (flag.offset < 0) continue;
    parts.push(text.slice(start, flag.offset));
    parts.push(
      <mark key={flag.offset} className="bg-transparent font-semibold text-amber-300 underline decoration-dotted underline-offset-4"
        data-ocr-flag={flag.confidence} title={`${Math.floor(flag.confidence)}%`}>
        {flag.text}
      </mark>,
    );
    start = flag.offset + flag.text.length;
  }
  parts.push(text.slice(start));
  return parts;
}

/** Keyed by workspace, document and page so an old job cannot populate a new page. */
export function OcrPanel({ locale, pdfUrl, page, disabled, language, onLanguage, onConfirm }: {
  locale: Locale;
  pdfUrl: string | null;
  page: number;
  disabled: boolean;
  language: OcrLanguage;
  onLanguage: (value: OcrLanguage) => void;
  onConfirm: (result: OcrResult) => void;
}) {
  const t = (key: string) => translate(locale, key);
  const copy = labels[locale];
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<"empty" | "failed" | null>(null);
  const [preview, setPreview] = useState<OcrResult | null>(null);
  const active = useRef<AbortController | null>(null);
  const running = progress !== null;
  useEffect(() => () => active.current?.abort(), []);

  async function run() {
    if (!pdfUrl || active.current || disabled || preview) return;
    const controller = new AbortController();
    active.current = controller;
    setProgress(0);
    setError(null);
    try {
      const result = await ocrPdfPage(pdfUrl, page, (_, percent) => setProgress(percent ?? 0), language, controller.signal);
      if (controller.signal.aborted) return;
      if (result.text) setPreview(result);
      else setError("empty");
    } catch {
      if (!controller.signal.aborted) setError("failed");
    } finally {
      active.current = null;
      setProgress(null);
    }
  }

  return (
    <section className="mt-4 min-w-0 border-t border-line pt-4" aria-label={t("OCR for scanned pages")}>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={copy.language}>
          <select data-ocr-language className={inputClass} value={language} disabled={disabled || running || !!preview}
            onChange={(event) => { onLanguage(event.target.value as OcrLanguage); setError(null); }}>
            {OCR_LANGUAGES.map((code) => <option key={code} value={code}>{copy[code]}</option>)}
          </select>
        </Field>
        {!preview && <Button data-ocr-run disabled={disabled || !pdfUrl || running} onClick={() => void run()}>
          <ScanText size={16} aria-hidden />{t("OCR this page")}
        </Button>}
        {running && <Button variant="ghost" onClick={() => active.current?.abort()}>{copy.cancel}</Button>}
      </div>
      <p role="status" className="mt-2 text-xs leading-relaxed text-muted">
        {running ? `${t("Running OCR on this device…")} ${progress}%` : !pdfUrl ? copy.missing : copy.privacy}
      </p>
      {error && <p role="alert" className="mt-2 text-sm text-amber-300">
        {error === "empty" ? t("OCR found no readable text on this page. Try a clearer scan or enter the passage manually.")
          : `${t("OCR could not run in this browser.")} ${copy.retry}`}
      </p>}
      {preview && (
        <div className="mt-3 min-w-0 rounded-md border border-line bg-surface-2 p-3 text-fg"
          data-ocr-preview data-ocr-band={ocrConfidenceBand(preview.confidence)} data-ocr-model={preview.language}>
          <p role="status" className="text-sm font-medium">
            {t("OCR preview")} · {t("confidence")} {preview.confidence}% · {preview.engine}
            {ocrNeedsReview(preview) && <span className="ml-2 text-amber-300">{t("Low confidence — review carefully")}</span>}
          </p>
          <div data-ocr-words={preview.wordCount} data-ocr-low={preview.lowConfidenceWords} className="mt-2 text-sm">
            {preview.wordCount ? `${copy.words}: ${preview.wordCount} · ${copy.flagged} ${LOW_CONFIDENCE}%: ${preview.lowConfidenceWords}` : copy.noScores}
            {preview.flags.length > 0 && (
              <ul className="mt-1 flex max-h-24 flex-wrap gap-x-4 gap-y-1 overflow-auto text-xs text-amber-300" tabIndex={0}>
                {preview.flags.map((word, i) => <li key={i} className="break-all">{word.text} ({Math.floor(word.confidence)}%)</li>)}
              </ul>
            )}
          </div>
          <pre tabIndex={0} lang={{ eng: "en", vie: "vi", chi_tra: "zh-HK" }[preview.language]}
            className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md border border-line bg-bg p-3 font-sans text-sm leading-relaxed text-fg">
            {flaggedText(preview)}
          </pre>
          {preview.tables.length > 0 && (
            <div className="mt-3" data-ocr-tables>
              <p className="text-xs font-medium text-amber-300">
                {t("Detected table-like rows (check against the PDF):")} {preview.tables.length}
              </p>
              {preview.tables.map((table, tableIndex) => (
                <div key={tableIndex} tabIndex={0} className="mt-2 max-h-64 overflow-auto rounded-md border border-line bg-bg p-2 text-fg">
                  <table className="w-full text-left text-xs">
                    <caption className="caption-bottom pt-2 text-left text-muted">
                      {t("Table confidence")}: {table.confidence}% · {t("requires human review")}
                    </caption>
                    <tbody>
                      {table.rows.map((row, rowIndex) => (
                        <tr key={rowIndex} className="border-b border-line last:border-b-0">
                          {row.map((cell, cellIndex) => <td key={cellIndex} className="px-2 py-1 align-top">{cell}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}
          <p className="mt-3 text-xs leading-relaxed text-muted">
            {t("OCR text is machine-generated and is not verified evidence. Confirm it against the PDF before capturing claims.")}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button data-ocr-confirm variant="primary" disabled={disabled} onClick={() => onConfirm(preview)}>
              {t("Use this OCR text")}
            </Button>
            <Button data-ocr-discard variant="ghost" className="border border-line" disabled={disabled} onClick={() => setPreview(null)}>
              {t("Discard")}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
