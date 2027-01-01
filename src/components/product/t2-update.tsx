import { useId, useState } from "react";
import { ArrowUpRight, CalendarDays, ChevronDown, Copy } from "lucide-react";
import { Button, Textarea } from "@/components/ui/product";
import type { Locale } from "./messages";
import { t2AsOf, t2Cutoffs, t2Sources } from "./t2-update-case";

function source(href: string, label: string) {
  return <a className="source-link font-medium" href={href} target="_blank" rel="noopener noreferrer">
    {label}<ArrowUpRight size={15} className="shrink-0" aria-hidden />
  </a>;
}

function date(day: string, locale: Locale, month: "long" | "short" = "short") {
  return new Date(day).toLocaleDateString({ en: "en-GB", vi: "vi-VN", zh: "zh-HK" }[locale], {
    year: "numeric", month, day: "numeric", timeZone: "UTC",
  });
}

function Draft({ question, text, locale }: { question: string; text: string; locale: Locale }) {
  const [state, setState] = useState<"idle" | "copying" | "copied" | "manual">("idle");
  const l = (en: string, vi: string, zh: string) => ({ en, vi, zh })[locale];
  async function copy() {
    setState("copying");
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("manual");
    }
  }
  return <div className="space-y-2 border-t border-line pt-4" data-t2-draft>
    <h4 className="font-semibold">{l("Draft question for AAHK", "Dự thảo câu hỏi cho AAHK", "向機管局查詢的草稿")}</h4>
    <p className="max-w-prose text-base">{question}</p>
    <div className="flex flex-wrap items-center gap-3">
      <Button onClick={copy} disabled={state === "copying"} data-t2-copy>
        <Copy size={16} aria-hidden />{l("Copy question and sources", "Sao chép câu hỏi và nguồn", "複製問題及出處")}
      </Button>
      <span role="status" className="text-muted">
        {state === "copied" && l("Copied with both page links.", "Đã sao chép kèm hai liên kết nguồn.", "已複製問題及兩個原文連結。")}
        {state === "manual" && l("Clipboard unavailable. Select and copy below.", "Không thể tự động sao chép. Hãy chọn và sao chép nội dung bên dưới.", "無法使用剪貼簿，請選取並複製下方文字。")}
      </span>
    </div>
    {state === "manual" && <Textarea readOnly rows={7} value={text} onFocus={e => e.currentTarget.select()}
      aria-label={l("Question and sources", "Câu hỏi và nguồn", "問題及出處")} />}
  </div>;
}

export function T2Update({ locale, initiallyOpen=false }: { locale: Locale; initiallyOpen?:boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const [day, setDay] = useState(t2Cutoffs[1]);
  const id = useId();
  const l = (en: string, vi: string, zh: string) => ({ en, vi, zh })[locale];
  const { records, comparison, draft } = t2AsOf(day, locale);
  const page = (number: number) => l(`p. ${number}`, `tr. ${number}`, `第 ${number} 頁`);
  return <section data-t2-update className="bg-bg text-fg">
    <h3>
      <Button variant="ghost" data-t2-toggle aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
        className="w-full justify-start gap-3 py-3 text-left text-base text-fg">
        <CalendarDays size={20} className="text-accent" aria-hidden />
        <span className="flex-1">{l("AAHK 2026 · When will T2 Concourse be complete?", "AAHK 2026 · Khi nào T2 Concourse hoàn thành?", "機管局 2026 年報告 · 二號客運廊何時完工？")}</span>
        <ChevronDown size={18} aria-hidden className={open ? "rotate-180" : "text-muted"} />
      </Button>
    </h3>
    <div id={id} hidden={!open}>
      {open && <div className="space-y-4 px-4 pb-5 text-sm leading-relaxed sm:px-6">
        <p className="text-muted" data-t2-provenance data-t2-method="deterministic-page-text">{l(
          "Values parsed deterministically from the page-10 text of the linked reports. Not live monitoring or an Agent run; the report package is not fetched here. Your workspace and the saved example counts (4/1/0) stay unchanged.",
          "Giá trị được trích xuất xác định từ văn bản trang 10 của các báo cáo được dẫn. Không theo dõi trực tiếp hay chạy Agent; không tải gói báo cáo ở đây. Hồ sơ và số phát hiện trong ví dụ đã lưu (4/1/0) vẫn giữ nguyên.",
          "數值由所連結報告第 10 頁文字按固定規則擷取。不涉及即時監察或執行智能代理；此處不會下載報告套件。工作區及已儲存示例的發現數目（4/1/0）維持不變。",
        )}</p>
        <div role="group" aria-label={l("As of", "Tính đến", "截至")} className="flex flex-wrap items-center gap-2">
          <span className="mr-1 w-full font-medium md:w-auto">{l("As of (Hong Kong)", "Tính đến (Hồng Kông)", "截至（香港時間）")}</span>
          {t2Cutoffs.map((cutoff, i) => <Button key={cutoff} data-t2-as-of={cutoff} aria-pressed={cutoff === day}
            className="w-full sm:w-auto" variant={cutoff === day ? "primary" : "secondary"} onClick={() => setDay(cutoff)}>
            {date(cutoff, locale)} · {i === 0 ? l("Before release", "Trước công bố", "發布前") : l("Release day", "Ngày công bố", "發布當日")}
          </Button>)}
        </div>
        <p role="status" className="font-display text-xl font-semibold" data-t2-result>
          {comparison ? <>{l("Completion year", "Năm hoàn thành", "完工年份")} · {comparison.from} → {comparison.to}</> : l(
            "Only the 2024/25 report is available for this comparison.",
            "Ở mốc này, chỉ có báo cáo 2024/25 để đối chiếu.",
            "截至當日，本個案只有 2024/25 年度報告可供比對。",
          )}
        </p>
        <div className="grid gap-4 md:grid-cols-2 md:gap-6">
          {records.map(record => <article key={record.edition} data-t2-report={record.edition} className="border-t border-line">
            <h4>{source(record.page, `AAHK · ${record.edition} · ${page(10)} (PDF)`)}</h4>
            <dl lang="en" className="space-y-1 border-l-2 border-line pl-3">
              <div className="flex flex-wrap gap-x-2"><dt>Completion date</dt><dd className="font-semibold text-accent">{record.completionYear}</dd></div>
              <div className="flex flex-wrap gap-x-2"><dt>Project status</dt><dd>{record.status.split(" – ")[0]}{record.status.includes(" – ") && " …"}</dd></div>
              <div>
                <dt>Bond proceeds allocated (as of {date(record.allocationAsOf, "en", "long")})</dt>
                <dd className="font-medium">2023 Green Bond: HK${record.bond2023HKDm.toLocaleString("en")} million</dd>
              </div>
            </dl>
          </article>)}
        </div>
        {comparison && <>
          {comparison.sameAllocationDate && comparison.sameAmount && <p>{l(
            `Both reports give the same allocation as of ${date(records[0].allocationAsOf, locale)}. These figures cannot establish later cash flows or a breach.`,
            `Hai báo cáo ghi cùng số vốn phân bổ tại ngày ${date(records[0].allocationAsOf, locale)}. Các số liệu này không đủ để xác định dòng tiền kỳ sau hay kết luận có vi phạm.`,
            `兩份報告均列出截至 ${date(records[0].allocationAsOf, locale)} 的同一筆撥款。單憑這些數字無法判斷其後的資金流向或是否有違規情況。`,
          )}</p>}
          {draft && <Draft key={locale} locale={locale} {...draft} />}
          <div className="border-t border-line pt-3 text-muted">
            <p>{l(
              "AAHK released the 2025/26 Sustainability Report on 28 August 2026. The standalone PDF posting date is unverified.",
              "AAHK công bố Báo cáo phát triển bền vững 2025/26 ngày 28/08/2026. Chưa xác minh ngày đăng tệp PDF riêng.",
              "機管局於 2026 年 8 月 28 日發布《可持續發展報告 2025/26》。獨立 PDF 的上載日期尚未核實。",
            )}</p>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {source(t2Sources.announcement, l("Release notice", "Thông cáo", "新聞稿"))}
              {source(t2Sources.appendix, `${l("Appendix VI", "Phụ lục VI", "附錄六")} · ${page(171)} (PDF)`)}
            </div>
            <p>{l(
              "The new financing and refinancing split (R4) remains open. AAHK points to earlier reports:",
              "Tỷ lệ tài trợ mới và tái tài trợ (R4) vẫn cần xác minh. AAHK dẫn về các báo cáo trước:",
              "新融資及再融資比例（R4）仍待核實。機管局請讀者參閱過往報告：",
            )} <q lang="en">{t2Sources.financingExcerpt}</q></p>
            {source(t2Sources.financing, `AAHK · 2025/26 · ${page(8)} (PDF)`)}
          </div>
        </>}
      </div>}
    </div>
  </section>;
}
