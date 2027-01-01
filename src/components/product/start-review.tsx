import { ArrowRight, ArrowUpRight, FilePlus2, Files, Leaf, ShieldCheck, Upload } from "lucide-react";
import { Button } from "@/components/ui/product";
import { translate, type Locale } from "./messages";
import { T2Update } from "./t2-update";

export function RestoreRecords({ locale, disabled, restore }: {
  locale: Locale; disabled: boolean; restore: (file: File) => void;
}) {
  return <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-surface-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent has-[:disabled]:opacity-50">
    <Upload size={16} aria-hidden />{translate(locale, "Import records (.json)")}
    <input type="file" accept=".json,application/json" className="sr-only" disabled={disabled}
      onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        if (file) restore(file);
        event.currentTarget.value = "";
      }} />
  </label>;
}

const sources = [
  { year: 2024, amount: 6051, pdf: "D004_AAHK_Report_2023_24.pdf" },
  { year: 2025, amount: 6177, pdf: "D003_AAHK_Report_2024_25.pdf" },
];

export function StartReview({ locale, disabled, add, sample, pilot, monitor, restore, resume }: {
  locale: Locale; disabled: boolean; add: () => void; sample: () => void; pilot: () => void; monitor: () => void;
  restore?: (file: File) => void;
  resume?: () => void;
}) {
  const t = (s: string) => translate(locale, s);
  const l = (en: string, vi: string, zh: string) => locale === "vi" ? vi : locale === "zh" ? zh : en;
  return <div className="space-y-4 sm:space-y-6 lg:pt-4">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0 flex-auto sm:flex-1 sm:basis-96">
        <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{l("Review a green bond", "Rà soát trái phiếu xanh", "覆核綠色債券")}</h2>
        <p className="mt-2 text-muted">{l("Compare disclosures, check the original pages and decide what to ask the issuer.", "So sánh các kỳ công bố, kiểm tra trang gốc rồi chọn câu hỏi cho tổ chức phát hành.", "比對各期披露，查閱原文，再決定向發行人查詢甚麼。")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:[&>button]:grow">
        {resume && <Button variant="primary" data-resume-workspace onClick={resume}>
          {t("Resume workspace")} <ArrowRight size={17} aria-hidden />
        </Button>}
        <Button disabled={disabled} onClick={add}><FilePlus2 size={17} aria-hidden />{t("Add bond")}</Button>
      </div>
    </div>
    <section aria-labelledby="example-title" className="grid overflow-hidden rounded-2xl bg-ink text-paper md:grid-cols-[1.12fr_1fr]">
      <div className="flex flex-col items-start justify-center gap-3 p-5 sm:gap-4 sm:p-8 lg:p-10">
        <p className="text-sm font-medium text-mint">{l("Public example", "Ví dụ công khai", "公開個案")} · Airport Authority Hong Kong</p>
        <h3 id="example-title" className="font-display text-2xl leading-tight tracking-tight sm:text-3xl lg:text-4xl">{l("How much more went to T2 Concourse?", "Vốn cho T2 Concourse tăng bao nhiêu?", "二號客運廊獲增撥多少資金？")}</h3>
        <p className="max-w-prose text-sm leading-relaxed text-paper/85 sm:text-base">{l("The airport reported HK$126 million more from its 2023 green bond. Check both figures on page 10 of each annual report.", "Sân bay báo cáo phân bổ thêm 126 triệu HK$ từ trái phiếu xanh 2023. Xem hai con số ở trang 10 của từng báo cáo thường niên.", "機場的報告顯示，2023 年綠色債券的資金分配增加了 1.26 億港元。請查閱兩份年報的第 10 頁。")}</p>
        <div className="flex w-full flex-wrap gap-x-4 gap-y-2 sm:gap-x-7">
          {sources.map(({ year, amount, pdf }) => <a key={year} data-example-year={year} className="group flex min-h-11 flex-col border-t border-paper/30 pt-2 hover:text-mint focus-visible:outline-mint" href={`/pilot/${pdf}#page=10`} target="_blank" rel="noopener noreferrer">
            <span className="flex items-center gap-1 text-xs text-paper/85">{l(`31 Mar ${year}`, `31/03/${year}`, `${year} 年 3 月 31 日`)} <ArrowUpRight size={14} aria-hidden /></span>
            <span className="text-base font-semibold tabular-nums underline decoration-paper/40 underline-offset-4 group-hover:decoration-mint sm:text-lg">{l(`HK$${amount.toLocaleString("en")} million`, `${amount.toLocaleString("vi")} triệu HK$`, `${amount.toLocaleString("en")} 百萬港元`)}</span>
          </a>)}
        </div>
        <Button className="mt-1 bg-mint text-ink hover:bg-paper focus-visible:outline-mint" disabled={disabled} data-tour="load-dev" onClick={sample}>{t("Explore AAHK example")} <ArrowRight size={16} /></Button>
        <p className="text-xs text-paper/80">{l("5 PDFs · 16 cited claims · saved example results for three dates", "5 PDF · 16 thông tin có nguồn · kết quả mẫu đã lưu cho 3 ngày chốt", "5 份 PDF · 16 項附引文陳述 · 3 個日期的已儲存示例結果")}</p>
      </div>
      <figure className="relative order-first min-h-36 md:order-last">
        <img alt={l("T2 Concourse as illustrated in the airport’s report", "Phối cảnh T2 Concourse trong báo cáo của sân bay", "機場年報中的二號客運廊示意圖")} className="absolute inset-0 size-full object-cover" width="1236" height="839" src="/pilot/t2-p10.webp" fetchPriority="high" />
        <figcaption className="absolute bottom-0 right-0 rounded-tl-lg bg-ink/90 px-3 py-2 text-xs">AAHK · 2023/24 · {l("p. 10", "tr. 10", "第 10 頁")}</figcaption>
      </figure>
    </section>
    <div className="divide-y divide-line border-y border-line md:grid md:grid-cols-2 md:divide-x md:divide-y-0">
      <button disabled={disabled} onClick={pilot} aria-label={t("Open 3 PDFs")} className="flex w-full items-start gap-3 p-4 text-left hover:bg-surface-2">
        <Files className="mt-1 shrink-0 text-accent" size={20}/><span className="flex-1"><strong className="font-semibold">{t("Open 3 PDFs")}</strong><span className="mt-1 block text-sm text-muted">{l("Practise extracting figures from AAHK reports yourself.", "Tự trích xuất số liệu từ các báo cáo AAHK.", "自行練習從機管局報告擷取數據。")}</span></span><ArrowRight size={18} className="mt-1 shrink-0 text-muted" />
      </button>
      <button disabled={disabled} data-monitor-open={restore ? "" : undefined} onClick={monitor} className="flex w-full items-start gap-3 p-4 text-left hover:bg-surface-2 md:pl-6">
        <Leaf className="mt-1 shrink-0 text-accent" size={20}/><span className="flex-1"><strong className="font-semibold">SLL &amp; ESG</strong><span className="mt-1 block text-sm text-muted">{l("Check loan targets, disclosures and HKMA releases.", "Đối chiếu mục tiêu khoản vay, công bố ESG và tin HKMA.", "核對貸款目標、披露及金管局新聞稿。")}</span></span><ArrowRight size={18} className="mt-1 shrink-0 text-muted" />
      </button>
    </div>
    <T2Update locale={locale} />
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
      <p className="flex items-center gap-2"><ShieldCheck size={17} className="shrink-0"/>{l("Your PDFs and review notes stay in this browser. Use public documents for this demo.", "PDF và ghi chú được lưu trong trình duyệt này. Chỉ dùng tài liệu công khai khi thử.", "PDF 及覆核筆記儲存於此瀏覽器。示範時請只使用公開文件。")}</p>
      {restore && <RestoreRecords locale={locale} disabled={disabled} restore={restore} />}
    </div>
  </div>;
}
