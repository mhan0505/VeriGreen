import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight, Files, Leaf, Paperclip, Plus, ShieldCheck, Upload } from "lucide-react";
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

export function StartReview({ locale, disabled, add, sample, pilot, monitor, restore, resume, attach, question, overview }: {
  locale: Locale; disabled: boolean; add: () => void; sample: () => void; pilot: () => void; monitor: () => void;
  attach: (file: File) => void;
  question: ReactNode;
  overview: ReactNode;
  restore?: (file: File) => void;
  resume?: () => void;
}) {
  const t = (s: string) => translate(locale, s);
  const l = (en: string, vi: string, zh: string) => locale === "vi" ? vi : locale === "zh" ? zh : en;
  return <div className="space-y-6 lg:space-y-8 lg:pt-3">
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">{overview ? l('Monitoring overview','Tổng quan giám sát','監察概覽') : l('Monitor sustainable finance commitments','Giám sát cam kết tài chính bền vững','監察可持續金融承諾')}</h2>
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:[&>*]:grow">
        {resume && <Button variant="primary" data-resume-workspace onClick={resume}>
          {t("Resume workspace")} <ArrowRight size={17} aria-hidden />
        </Button>}
        <Button variant={resume ? 'secondary' : 'primary'} disabled={disabled} onClick={add}><Plus size={17} aria-hidden />{t("Add bond")}</Button>
        <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold text-accent hover:bg-surface-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent has-[:disabled]:opacity-50">
          <Paperclip size={16} aria-hidden />{t("Import PDF")}
          <input data-home-pdf type="file" className="sr-only" accept="application/pdf,.pdf" disabled={disabled} onChange={event => {
            const file = event.currentTarget.files?.[0];
            if (file) attach(file);
            event.currentTarget.value = '';
          }} />
        </label>
        </div>
      </div>
      {question}
    </div>
    {overview}
    <section aria-labelledby="example-title" className="case-grid">
      <div className="flex min-w-0 flex-col items-start justify-center gap-4 lg:py-4">
        <p className="text-sm font-medium text-accent">{l("Public example", "Ví dụ công khai", "公開個案")} · Airport Authority Hong Kong</p>
        <h3 id="example-title" className="font-display text-3xl font-semibold leading-[1.16] tracking-tight sm:text-4xl lg:text-[2.75rem]">{l("How much more went to T2 Concourse?", "Vốn cho T2 Concourse tăng bao nhiêu?", "二號客運廊獲增撥多少資金？")}</h3>
        <p className="text-pretty leading-relaxed text-muted">{l("Reported allocation from the 2023 green bond", "Phân bổ từ trái phiếu xanh 2023 theo báo cáo", "報告所載的 2023 年綠色債券資金分配")}<strong data-allocation-change className="mt-1 block text-xl font-semibold tabular-nums text-fg">{l("+HK$126 million (+2.08%)", "+126 triệu HK$ (+2,08%)", "+1.26 億港元（+2.08%）")}</strong></p>
        <div className="flex w-full flex-wrap gap-x-5 gap-y-2 py-1 lg:gap-x-10">
          {sources.map(({ year, amount, pdf }) => <a key={year} data-example-year={year} className="group flex min-h-11 flex-col gap-0.5 text-accent" href={`/pilot/${pdf}#page=10`} target="_blank" rel="noopener noreferrer">
            <span className="flex items-center gap-1 text-sm text-muted">{l(`31 Mar ${year}`, `31/03/${year}`, `${year} 年 3 月 31 日`)} <ArrowUpRight size={15} aria-hidden /></span>
            <span className="font-semibold tabular-nums underline-offset-4 group-hover:underline sm:text-lg lg:text-xl">{l(`HK$${amount.toLocaleString("en")} million`, `${amount.toLocaleString("vi")} triệu HK$`, `${amount.toLocaleString("en")} 百萬港元`)}</span>
            <span className="text-xs text-muted">PDF · {l("p. 10", "tr. 10", "第 10 頁")}</span>
          </a>)}
        </div>
        <Button disabled={disabled} data-tour="load-dev" onClick={sample}>{t("Explore AAHK example")}</Button>
        <p className="-mt-1 text-sm text-muted">{l("5 PDFs, 16 cited claims and saved results for three dates", "5 PDF, 16 thông tin có nguồn và kết quả mẫu cho 3 ngày chốt", "5 份 PDF、16 項附引文陳述及 3 個日期的已儲存示例結果")}</p>
      </div>
      <figure className="relative order-first aspect-[2.15] md:order-last md:aspect-auto">
        <img alt={l("T2 Concourse as illustrated in the airport’s report", "Phối cảnh T2 Concourse trong báo cáo của sân bay", "機場年報中的二號客運廊示意圖")} className="absolute inset-0 size-full object-cover" width="1236" height="839" src="/pilot/t2-p10.webp" fetchPriority="high" />
        <figcaption className="absolute bottom-0 right-0 bg-ink/90 px-3 py-2 text-xs text-paper">AAHK 2023/24, {l("p. 10", "tr. 10", "第 10 頁")}</figcaption>
      </figure>
    </section>
    <div className="case-grid">
      <button disabled={disabled} onClick={pilot} aria-label={t("Open 3 PDFs")} className="flex w-full items-start gap-3 py-2 text-left text-accent hover:[&_strong]:underline">
        <Files className="mt-1 shrink-0 text-accent" size={20}/><span className="flex-1"><strong className="font-semibold">{t("Open 3 PDFs")}</strong><span className="mt-1 block text-sm text-muted">{l("Practise extracting figures from AAHK reports yourself.", "Tự trích xuất số liệu từ các báo cáo AAHK.", "自行練習從機管局報告擷取數據。")}</span></span><ArrowRight size={18} className="mt-1 shrink-0 text-muted" />
      </button>
      <button disabled={disabled} data-monitor-open={restore ? "" : undefined} onClick={monitor} className="flex w-full items-start gap-3 py-2 text-left text-accent hover:[&_strong]:underline">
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
