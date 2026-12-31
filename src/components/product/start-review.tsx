import { ArrowRight, BookOpen, Plus } from "lucide-react";
import { Button, Panel } from "@/components/ui/product";
import { translate, type Locale } from "./messages";

export function StartReview({ locale, disabled, add, sample, pilot, monitor }: {
  locale: Locale; disabled: boolean; add: () => void; sample: () => void; pilot: () => void; monitor: () => void;
}) {
  const t = (s: string) => translate(locale, s);
  const l = (en: string, vi: string, zh: string) => locale === "vi" ? vi : locale === "zh" ? zh : en;
  return <div className="space-y-4">
    <Panel className="grid gap-5 p-5 lg:p-7 xl:grid-cols-[1fr_0.95fr] xl:items-center">
      <div>
        <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-accent"><BookOpen size={16}/> AAHK · {l("Public case study", "Ví dụ từ tài liệu công khai", "公開個案")}</p>
        <h3 className="mt-3 text-balance font-display text-3xl leading-tight">{l("How did airport funding change?", "Vốn cho sân bay thay đổi ra sao?", "機場項目的資金分配有何變動？")}</h3>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted">{l("Compare three reporting years for the 2023 green bond. Trace each figure to its page and decide which questions to ask the issuer.", "So sánh ba kỳ báo cáo của trái phiếu xanh năm 2023. Kiểm tra từng số liệu trên trang nguồn và chọn câu hỏi cần gửi tổ chức phát hành.", "比較 2023 年綠色債券三個年度的報告。逐項查閱數據出處，決定要向發行人提出的問題。")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="primary" disabled={disabled} data-tour="load-dev" onClick={sample}>{t("Load DEV sample (AAHK 2023)")}<ArrowRight size={15} /></Button>
          <Button variant="ghost" disabled={disabled} onClick={pilot}>{t("Load AAHK pilot")}</Button>
        </div>
        <p className="mt-2 text-xs text-muted">{l("Sample: 5 PDFs with 16 claims. Pilot: 3 PDFs for your own extraction.", "Mẫu: 5 PDF với 16 thông tin công bố. Thử nghiệm: 3 PDF để tự trích xuất.", "示例：5 份 PDF、16 項陳述。試用：3 份 PDF 供自行擷取。")}</p>
      </div>
      <figure className="rounded-lg border border-line bg-bg p-5">
        <figcaption className="mb-5 text-sm font-medium">{l("Bond proceeds allocated to T2 Concourse", "Vốn trái phiếu phân bổ cho T2 Concourse", "分配予二號客運廊的債券資金")}</figcaption>
        <dl className="space-y-4 tabular-nums">
          {[[2024, 6051], [2025, 6177]].map(([year, amount]) => <div key={year}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className="text-xs text-muted">{locale === "vi" ? `31/03/${year}` : `${year}-03-31`}</dt>
              <dd className="text-lg">{l(`HK$${amount.toLocaleString("en")} million`, `${amount.toLocaleString("vi")} triệu HK$`, `${amount.toLocaleString("en")} 百萬港元`)}</dd>
            </div>
            <div aria-hidden className="mt-1 h-2 overflow-hidden rounded-sm bg-surface-2"><div style={{width: `${amount/70}%`}} className={`h-full ${year === 2025 ? "bg-accent" : "bg-muted"}`} /></div>
          </div>)}
        </dl>
        <p className="mt-5 border-t border-line pt-3 text-xs leading-relaxed text-muted">AAHK · Sustainable Finance Transactions Annual Reports 2023/24 &amp; 2024/25 · {l("p. 10 each", "tr. 10 mỗi báo cáo", "各第 10 頁")}</p>
      </figure>
    </Panel>
    <div className="grid gap-4 md:grid-cols-2">
      <Panel className="flex flex-col items-start">
        <h3 className="text-lg font-medium">{t("Start with your own source.")}</h3>
        <p className="mb-4 mt-2 text-sm text-muted">{l("Add a bond, import a PDF and capture a quotation or select pages for AI extraction.", "Thêm trái phiếu, nhập PDF rồi ghi nhận trích dẫn hoặc chọn trang để AI trích xuất.", "新增債券、匯入 PDF，再擷取引文或選頁交由 AI 擷取。")}</p>
        <Button className="mt-auto" disabled={disabled} onClick={add}><Plus size={16}/>{t("Add my bond and source")}</Button>
      </Panel>
      <Panel className="flex flex-col items-start">
        <h3 className="text-lg font-medium">{l("Monitor an ESG commitment", "Theo dõi một cam kết ESG", "監察 ESG 承諾")}</h3>
        <p className="mb-4 mt-2 text-sm text-muted">{l("Check a loan target or issuer disclosure against dated evidence and HKMA releases.", "Đối chiếu mục tiêu khoản vay hoặc công bố của doanh nghiệp với bằng chứng theo ngày và thông cáo HKMA.", "以附日期的證據和金管局新聞稿比對貸款目標或發行人的披露。")}</p>
        <Button className="mt-auto" disabled={disabled} onClick={monitor}>SLL &amp; ESG <ArrowRight size={16}/></Button>
      </Panel>
    </div>
  </div>;
}
