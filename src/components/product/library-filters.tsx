import { useId, useMemo } from "react";
import type { ProductDocument, Workspace } from "../../lib/product/contracts.ts";
import type { emptyFilters } from "../../lib/product/library-filter.ts";
import { Button, Field, Input, inputClass } from "../ui/product";
import { translate, type Locale } from "./messages";

type Filters = typeof emptyFilters;

const copy = {
  en: {
    filters: "Filters",
    clear: "Clear filters",
    all: "All",
    missing: "Not recorded",
    from: "Published from",
    to: "Published to",
    unknown: "Unknown publication date only",
    reversed: "Choose an end date on or after the start date.",
    text: "Page text",
    none: "No text",
    partial: "Text on some pages",
    full: "Text on all pages",
    review: (n: string) => `Check ${n} OCR ${n === "1" ? "page" : "pages"} against the original`,
  },
  vi: {
    filters: "Bộ lọc",
    clear: "Xóa bộ lọc",
    all: "Tất cả",
    missing: "Chưa ghi",
    from: "Công bố từ ngày",
    to: "Công bố đến ngày",
    unknown: "Chỉ tài liệu chưa rõ ngày công bố",
    reversed: "Chọn ngày kết thúc trùng hoặc sau ngày bắt đầu.",
    text: "Văn bản trên trang",
    none: "Không có văn bản",
    partial: "Một số trang có văn bản",
    full: "Tất cả các trang có văn bản",
    review: (n: string) => `Cần đối chiếu ${n} trang OCR với bản gốc`,
  },
  zh: {
    filters: "篩選條件",
    clear: "清除篩選條件",
    all: "全部",
    missing: "未記錄",
    from: "公布日期（由）",
    to: "公布日期（至）",
    unknown: "只顯示公布日期不明的文件",
    reversed: "結束日期須為開始日期或之後的日子。",
    text: "頁面文字",
    none: "沒有文字",
    partial: "部分頁面有文字",
    full: "所有頁面均有文字",
    review: (n: string) => `請對照原圖核對 ${n} 頁 OCR 文字`,
  },
};

function count(locale: Locale, n: number) {
  return n.toLocaleString(locale === "zh" ? "zh-HK" : locale);
}

function coverage(doc: ProductDocument) {
  const total = doc.pages.length;
  const pages = doc.pages.filter((page) => page.text.trim()).length;
  const status = !pages ? "none" : pages === total ? "full" : "partial";
  return { pages, total, status } as const;
}

export function TextCoverage({ locale, doc }: { locale: Locale; doc: ProductDocument }) {
  const t = copy[locale];
  const { pages, total, status } = coverage(doc);
  const review = doc.pages.filter((page) => page.ocr?.needsReview).length;
  return (
    <span className="inline-flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums">
      <span>
        {t[status]} ({count(locale, pages)}/{count(locale, total)})
      </span>
      {review > 0 && <span className="text-amber-300">{t.review(count(locale, review))}</span>}
    </span>
  );
}

export function LibraryFilters({
  locale,
  documents,
  filters,
  onChange,
  onClear,
}: {
  locale: Locale;
  documents: Workspace["documents"];
  filters: Filters;
  onChange: (filters: Filters) => void;
  onClear: () => void;
}) {
  const t = copy[locale];
  const errorId = useId();
  const { type, from, to, unknownDate, period, text } = filters;
  const reversed = !unknownDate && !!from && !!to && from > to;
  const active = [type, unknownDate || from || to, period !== null, text].filter(Boolean).length;
  const totals = useMemo(() => {
    const counts = { none: 0, partial: 0, full: 0 };
    for (const doc of documents) counts[coverage(doc).status]++;
    return counts;
  }, [documents]);
  const types = new Set(documents.map((doc) => doc.type));
  const periods = new Set(documents.map((doc) => doc.reportingPeriod.trim()));
  // Keep the active choice visible if an edit removes its last matching document.
  if (type) types.add(type);
  if (period !== null) periods.add(period);

  return (
    <div className="@container grid min-w-0 grid-cols-1 items-start text-sm tabular-nums">
      <details className="group col-start-1 row-start-1 min-w-0">
        <summary className="me-32 min-h-11 py-3 font-semibold">
          {t.filters}
          {active > 0 && ` (${count(locale, active)})`}
          {reversed && <span className="block text-rose-300 group-open:hidden">{t.reversed}</span>}
        </summary>
        <div className="grid gap-4 pt-1 pb-4 @2xl:grid-cols-3">
          <Field label={translate(locale, "Document type")}>
            <select
              className={inputClass}
              value={type}
              onChange={(e) => onChange({ ...filters, type: e.target.value as Filters["type"] })}
            >
              <option value="">{t.all}</option>
              {Array.from(types, (value) => {
                const label = translate(locale, value.toLowerCase().replaceAll("_", " "));
                return (
                  <option key={value} value={value}>
                    {label[0].toUpperCase() + label.slice(1)}
                  </option>
                );
              })}
            </select>
          </Field>
          <Field label={translate(locale, "Reporting period")}>
            <select
              className={inputClass}
              value={period === null ? "" : `:${period}`}
              onChange={(e) =>
                onChange({ ...filters, period: e.target.value ? e.target.value.slice(1) : null })
              }
            >
              <option value="">{t.all}</option>
              {Array.from(periods, (value) => (
                <option key={value} value={`:${value}`} translate={value ? "no" : undefined}>
                  {value || t.missing}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.text}>
            <select
              className={inputClass}
              value={text}
              onChange={(e) => onChange({ ...filters, text: e.target.value as Filters["text"] })}
            >
              <option value="">
                {t.all} ({count(locale, documents.length)})
              </option>
              {(["none", "partial", "full"] as const).map((status) => (
                <option key={status} value={status}>
                  {t[status]} ({count(locale, totals[status])})
                </option>
              ))}
            </select>
          </Field>
          {(["from", "to"] as const).map((key) => (
            <Field key={key} label={t[key]}>
              <Input
                type="date"
                value={filters[key]}
                disabled={unknownDate}
                className="disabled:bg-bg disabled:text-muted aria-invalid:border-rose-300"
                aria-invalid={reversed}
                aria-describedby={reversed ? errorId : undefined}
                onChange={(e) => onChange({ ...filters, [key]: e.target.value })}
              />
            </Field>
          ))}
          <label className="flex min-h-11 cursor-pointer items-center gap-2 self-end">
            <input
              type="checkbox"
              className="size-4 shrink-0"
              checked={unknownDate}
              onChange={(e) => onChange({ ...filters, unknownDate: e.target.checked })}
            />
            {t.unknown}
          </label>
          {reversed && (
            <p id={errorId} role="alert" className="col-span-full text-rose-300">
              {t.reversed}
            </p>
          )}
        </div>
      </details>
      <Button
        variant="ghost"
        className="col-start-1 row-start-1 max-w-32 justify-self-end px-2"
        onClick={onClear}
      >
        {t.clear}
      </Button>
    </div>
  );
}
