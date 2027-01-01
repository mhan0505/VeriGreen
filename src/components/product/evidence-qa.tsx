import { useId, useMemo, useState } from "react";
import { BookOpen } from "lucide-react";
import { Button, Input } from "@/components/ui/product";
import type { Claim, Workspace } from "@/lib/product/contracts";
import { answerEvidence, type EvidenceHit } from "@/lib/product/evidence-qa";
import { metricTopic } from "@/lib/product/evidence-qa-query";
import { localizedMetric, localizedValue } from "./local-values";
import { translate, type Locale } from "./messages";

type Props = {
  workspace: Workspace;
  claims: Claim[];
  locale: Locale;
  onOpen: (claim: Claim, citation: EvidenceHit["citations"][number]) => void;
};

const language = { en: 0, vi: 1, zh: 2 };
const prompts = {
  split: [
    "Financing vs refinancing?",
    "Tỷ lệ tài trợ mới và tái tài trợ?",
    "新融資和再融資各佔多少？",
  ],
  project: [
    "How did T2 allocation change?",
    "Vốn phân bổ cho T2 thay đổi thế nào?",
    "T2 的資金分配有何變化？",
  ],
  emissions: [
    "Compare avoided emissions",
    "So sánh lượng phát thải tránh được",
    "比較避免的排放量",
  ],
  allocation: ["Allocation status?", "Tình trạng phân bổ vốn?", "資金分配狀況如何？"],
  pending: [
    "What's pending human review?",
    "Thông tin nào đang chờ rà soát?",
    "哪些陳述待人工覆核？",
  ],
};

const date = (locale: Locale, day: string) =>
  locale === "vi" ? day.split("-").reverse().join("/") : day;

function Source({ hit, locale, onOpen }: Pick<Props, "locale" | "onOpen"> & { hit: EvidenceHit }) {
  const { claim, document, decision, citations } = hit;
  const label = (s: string) => translate(locale, s.toLowerCase().replaceAll("_", " "));
  const review = decision
    ? `${translate(locale, "Human review")}: ${label(decision)}`
    : translate(locale, "pending human review");
  return (
    <div data-qa-source={claim.id} className="mt-1 min-w-0 space-y-1">
      <p className="text-xs leading-relaxed text-muted">
        {[
          label(claim.scope),
          claim.scopeDescription,
          hit.allocationBond,
          label(claim.basis),
          review,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {citations.map((e) => (
        <div key={e.id} className="border-l-2 border-line pl-3">
          <button
            type="button"
            className="source-link max-w-full text-left"
            data-qa-open={e.id}
            onClick={() => onOpen(claim, e)}
          >
            <BookOpen size={16} aria-hidden className="shrink-0" />
            <span className="min-w-0">
              {document.title} ·{" "}
              {locale === "zh" ? `第 ${e.page} 頁` : `${locale === "vi" ? "tr. " : "p."}${e.page}`}
            </span>
          </button>
          <blockquote data-qa-quote className="whitespace-pre-wrap text-sm">
            {e.quote}
          </blockquote>
          <p className="mt-1 text-xs text-muted">
            {document.publicationDate
              ? `${translate(locale, "Publication date")}: ${date(locale, document.publicationDate)}`
              : translate(locale, "Publication date UNKNOWN")}
          </p>
        </div>
      ))}
    </div>
  );
}

export function EvidenceQA({ workspace, claims, locale, onOpen }: Props) {
  const id = useId();
  const [question, setQuestion] = useState("");
  const [submitted, setSubmitted] = useState("");
  // Never retain answers across selection, cutoff, evidence or review changes.
  const answer = useMemo(
    () => (submitted ? answerEvidence(workspace, claims, submitted) : null),
    [workspace, claims, submitted],
  );
  const i = language[locale];
  const l = (en: string, vi: string, zh: string) => [en, vi, zh][i];
  const topics = new Set(claims.map(metricTopic));
  const examples = (Object.keys(prompts) as (keyof typeof prompts)[])
    .filter((key) => {
      if (key === "pending") return true;
      if (key === "project")
        return claims.some(
          (c) => metricTopic(c) === key && /\bt2\b/i.test(`${c.metricName} ${c.scopeDescription}`),
        );
      return topics.has(key);
    })
    .slice(0, 3);
  const documentCount = new Set(claims.map((c) => c.documentId)).size;
  const title = l("Ask about the evidence", "Hỏi về bằng chứng", "查詢證據");
  const missing = l(
    "No matching evidence in this selection. Try another metric or reporting date.",
    "Không tìm thấy bằng chứng phù hợp trong phạm vi đã chọn. Hãy thử chỉ số hoặc ngày báo cáo khác.",
    "所選範圍內未找到相符證據。請嘗試其他指標或報告日期。",
  );
  return (
    <details
      data-evidence-qa
      className="mb-4 min-w-0 rounded-lg border border-line bg-surface px-4 text-sm text-fg"
    >
      <summary className="min-h-11 py-3 font-semibold text-accent">{title}</summary>
      {!claims.length ? (
        <p className="pb-4 text-muted">
          {l(
            "No claims in scope. Check the filters or save a page quote first.",
            "Không có thông tin trong phạm vi này. Kiểm tra bộ lọc hoặc lưu trích dẫn từ trang nguồn.",
            "此範圍內沒有陳述。請檢查篩選條件或先儲存原文引述。",
          )}
        </p>
      ) : (
        <div className="pb-3">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setSubmitted(question.trim());
            }}
          >
            <label htmlFor={id} className="w-full text-xs text-muted">
              {l(
                "Search selected evidence on this device",
                "Tìm trong bằng chứng đã chọn trên thiết bị này",
                "在此裝置搜尋所選證據",
              )}{" "}
              · {l("Claims", "Thông tin", "陳述")}: {claims.length} ·{" "}
              {l("Documents", "Tài liệu", "文件")}: {documentCount}
            </label>
            <Input
              id={id}
              data-qa-question
              type="search"
              autoComplete="off"
              maxLength={300}
              value={question}
              className="flex-1"
              placeholder={l(
                "Ask a question or enter a metric",
                "Nhập câu hỏi hoặc chỉ số",
                "輸入問題或指標",
              )}
              onChange={(e) => {
                setQuestion(e.target.value);
                setSubmitted("");
              }}
            />
            <Button data-qa-submit type="submit" variant="primary" disabled={!question.trim()}>
              {l("Ask", "Hỏi", "查詢")}
            </Button>
          </form>
          <div className="flex flex-wrap gap-x-4">
            {examples.map((key) => (
              <button
                type="button"
                key={key}
                data-qa-example={key}
                className="min-h-11 text-left text-accent underline-offset-4 hover:underline"
                onClick={() => {
                  setQuestion(prompts[key][i]);
                  setSubmitted(prompts[key][i]);
                }}
              >
                {prompts[key][i]}
              </button>
            ))}
          </div>
          <p role="status" className="sr-only">
            {answer && `${title}: ${answer.rows.length + answer.gaps.length || missing}`}
          </p>
          <div data-qa-answer className="space-y-3">
            {answer && (
              <>
                {!answer.rows.length && !answer.gaps.length && <p data-qa-missing>{missing}</p>}
                {answer.gaps.map((hit) => (
                  <div key={hit.claim.id} data-qa-gap className="border-t border-line pt-3">
                    <p className="font-medium">
                      {date(locale, hit.day)} ·{" "}
                      {l(
                        "No financing split found for this date in the selection. The passage gives allocation status. Ask the issuer for both shares.",
                        "Chưa tìm thấy tỷ lệ tài trợ mới và tái tài trợ tại ngày này trong phạm vi đã chọn. Đoạn trích cho biết tình trạng phân bổ. Hãy hỏi tổ chức phát hành về cả hai tỷ lệ.",
                        "在所選範圍內未找到當日的融資比例。引文列明資金分配狀況。請向發行人查詢新融資及再融資比例。",
                      )}
                    </p>
                    <Source hit={hit} locale={locale} onOpen={onOpen} />
                  </div>
                ))}
                {answer.insufficient && answer.rows.length > 0 && (
                  <p>
                    {l(
                      "Insufficient comparable evidence. Check the periods, scope, units and basis below.",
                      "Chưa đủ bằng chứng để so sánh. Kiểm tra kỳ báo cáo, phạm vi, đơn vị và cơ sở số liệu bên dưới.",
                      "可比較的證據不足。請核對下列報告期、範圍、單位及披露依據。",
                    )}
                  </p>
                )}
                {answer.changes.map(({ from, to, start, end, delta }) => (
                  <div
                    key={from.claim.id}
                    data-qa-change
                    className="rounded-md bg-surface-2 p-3 text-fg"
                  >
                    <p className="font-semibold">
                      {localizedMetric(locale, from.claim.metricName)} · {date(locale, start)} →{" "}
                      {date(locale, end)}
                    </p>
                    <p className="tabular-nums">
                      {localizedValue(locale, from.claim)} → {localizedValue(locale, to.claim)} ·{" "}
                      {l("Change", "Chênh lệch", "變動")}:{" "}
                      {localizedValue(locale, {
                        valueRaw: delta === "0" || delta.startsWith("-") ? delta : `+${delta}`,
                        unit: from.claim.unit,
                      })}
                    </p>
                  </div>
                ))}
                {answer.rows.some((r) => r.claim.basis === "ESTIMATE") && (
                  <p className="text-muted">
                    {l(
                      "Estimates alone cannot establish measured performance or its causes.",
                      "Chỉ dựa vào ước tính thì chưa thể kết luận về hiệu quả thực đo hay nguyên nhân.",
                      "單憑估算無法確定實測成效或其成因。",
                    )}
                  </p>
                )}
                {answer.rows.map((hit) => (
                  <div
                    key={hit.claim.id}
                    data-qa-hit={hit.claim.id}
                    className="border-t border-line pt-3"
                  >
                    <p className="font-medium">
                      {[
                        hit.day ? date(locale, hit.day) : hit.claim.reportingPeriod,
                        localizedMetric(locale, hit.claim.metricName),
                        hit.showValue
                          ? localizedValue(locale, hit.claim)
                          : l("Check the original passage", "Đối chiếu nguyên văn", "請核對原文"),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <Source hit={hit} locale={locale} onOpen={onOpen} />
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </details>
  );
}
