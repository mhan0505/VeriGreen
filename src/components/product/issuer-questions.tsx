import { useState } from "react";
import type { AnalysisFinding, Workspace } from "@/lib/product/contracts";
import { followUpRows, financingQuestion } from "@/lib/product/follow-up";
import { Button, Textarea } from "@/components/ui/product";
import type { Locale } from "./messages";

export function IssuerQuestions({ locale, workspace, findings, onExport, drafts, edit, run }: {
  locale: Locale; workspace: Workspace; findings: AnalysisFinding[];
  drafts: Record<string,string>; edit: (next: Record<string,string>) => void; run: string;
  onExport: (text: string) => void;
}) {
  const rows = followUpRows(workspace, findings);
  const [issuer, setIssuer] = useState(rows[0]?.issuer.id);
  const issuers = [...new Map(rows.map(row => [row.issuer.id, row.issuer])).values()];
  const selected = issuers.find(i => i.id === issuer) ?? issuers[0];
  if (!selected) return null;
  const l = (en: string, vi: string, zh: string) => locale === "vi" ? vi : locale === "zh" ? zh : en;
  const title = l("Issuer questions", "Câu hỏi cho tổ chức phát hành", "向發行人提問");
  const draft = l("Draft for review", "Dự thảo chờ rà soát", "待覆核草稿");
  const questions = rows.filter(r => r.issuer.id === selected.id).map(row => {
    const question = row.id.startsWith("F-R4-")
      ? l("Could you provide the latest split between new financing and refinancing, including the calculation and source page?", "Xin cung cấp tỷ lệ tài trợ mới và tái tài trợ cuối kỳ, cách tính và trang tài liệu liên quan.", "請提供最新的新融資及再融資比例、計算方法和來源頁碼。")
      : l("Could you clarify the reporting period, scope, units and calculation for these disclosures and cite the source pages?", "Xin làm rõ kỳ báo cáo, phạm vi, đơn vị và cách tính cho các thông tin này, kèm số trang nguồn.", "請說明相關披露的報告期、範圍、單位及計算方法，並提供來源頁碼。 ");
    const key = JSON.stringify([run, locale, selected.id, row.id]);
    return { ...row, key, text: drafts[key] ?? financingQuestion(row.financing, locale) ?? [row.metrics, row.dates, question].filter(Boolean).join("\n") };
  });
  const included = questions.filter(q => q.text.trim());
  return <details data-issuer-questions className="text-sm">
    <summary className="py-3 text-accent">{title} · {rows.length}</summary>
    <p className="mb-3 text-xs text-muted">{l("Drafts stay in this tab for this comparison. Clear a question to omit it. Export before reloading. Nothing is sent.", "Nháp của lần so sánh này chỉ giữ trong thẻ đang mở. Xóa nội dung để bỏ câu hỏi. Xuất trước khi tải lại trang. Ứng dụng không gửi thư.", "此比較的草稿只會保留在本分頁。清空問題即可略過。重新載入前請匯出。系統不會發送。")}</p>
    <select className="mb-3 min-h-11 rounded-md border border-line bg-surface p-2" aria-label={title} value={selected.id} onChange={e => setIssuer(e.target.value)}>
      {issuers.map(i => <option key={i.id} value={i.id}>{i.legalName}</option>)}
    </select>
    {questions.map(q => <label key={q.key} className="mb-3 block space-y-2">
      <span>{q.id}</span>
      <Textarea rows={4} maxLength={3000} value={q.text} onChange={e => edit({ ...drafts, [q.key]: e.target.value })} />
      <span className="block text-xs text-muted">{q.references.join(" · ")}</span>
    </label>)}
    <Button className="mb-4" data-export-questions disabled={!included.length} onClick={() => onExport([draft, selected.legalName,
      ...included.map((q,i) => `${i+1}. ${q.id}\n${q.text.trim()}\n${q.references.join("\n")}`)].join("\n\n"))}>
      {l("Export questions", "Xuất câu hỏi", "匯出問題")} (.txt)
    </Button>
  </details>;
}
