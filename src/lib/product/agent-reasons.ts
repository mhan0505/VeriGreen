import type { AgentStep } from "./agent-cycle.ts";
import type { AgentReason } from "./agent-plan.ts";

type Locale = "en" | "vi" | "zh";
type Translation = [string, string, string];
const index = { en: 0, vi: 1, zh: 2 } as const;

// These are descriptions of validated choices, never free text from a model.
const reasons: Record<AgentReason["reasonCode"], Translation> = {
  check_coverage: ["Check which pages and periods are available.", "Kiểm tra các trang và kỳ có sẵn.", "確認可用的頁面及報告期。"],
  verify_citations: ["Check the figures against the cited pages.", "Đối chiếu số liệu với các trang được trích dẫn.", "對照引用頁面核實數字。"],
  verify_missing_periods: ["Some claims lack a period. Check their citations.", "Một số thông tin thiếu kỳ báo cáo. Cần kiểm tra trích dẫn.", "部分陳述缺少報告期，需核對引文。"],
  compare_periods: ["Compare disclosures across reporting periods.", "So sánh thông tin công bố giữa các kỳ báo cáo.", "比較不同報告期的披露。"],
  compare_after_evidence: ["The evidence check is complete. Compare disclosures over time.", "Đã đối chiếu bằng chứng. Tiếp tục so sánh thông tin qua các kỳ.", "已核對證據，下一步比較各期披露。"],
  locate_pages: ["Look for pages relevant to the objective.", "Tìm các trang liên quan đến mục tiêu.", "搜尋與目標相關的頁面。"],
  clarify_period: ["Look for pages that could clarify a reporting period.", "Tìm các trang có thể làm rõ kỳ báo cáo.", "搜尋有助釐清報告期的頁面。"],
  trace_flagged_finding: ["A finding needs review. Look for related source pages.", "Có phát hiện cần rà soát. Tìm các trang nguồn liên quan.", "有發現待覆核，需搜尋相關來源頁面。"],
  question_flagged_finding: ["A flagged finding has citations for an issuer question.", "Phát hiện cần rà soát có trích dẫn để soạn câu hỏi cho tổ chức phát hành.", "待覆核的發現有引文可供草擬發行人查詢。"],
  review_draft: ["The unsent question is ready for review.", "Câu hỏi chưa gửi đã sẵn sàng để rà soát.", "尚未發送的查詢草稿可供覆核。"],
  review_findings: ["Graph findings need human review.", "Có phát hiện từ đồ thị cần người rà soát.", "圖譜發現需由人員覆核。"],
  review_evidence: ["The evidence check raised issues for review.", "Bước đối chiếu bằng chứng ghi nhận vấn đề cần rà soát.", "核對證據時發現需要覆核的問題。"],
  no_findings: ["The graph returned no findings for this comparison.", "Đồ thị không trả về phát hiện nào cho lần so sánh này.", "本次圖譜比較沒有傳回任何發現。"],
  review_matches: ["Check the matching pages in context.", "Kiểm tra các trang tìm được trong ngữ cảnh.", "請按上下文核對相符頁面。"],
  no_matches: ["The page search found no matches.", "Không tìm được trang phù hợp.", "搜尋未找到相符頁面。"],
  return_to_reviewer: ["Leave the next decision to the reviewer.", "Để người rà soát quyết định bước tiếp theo.", "交由覆核人員決定下一步。"],
};

const attribution: Record<AgentReason["reasonSource"], Translation> = {
  model: ["Model-selected reason", "Lý do do mô hình chọn", "模型選擇的原因"],
  inferred: ["Locally inferred reason", "Lý do suy ra trên thiết bị", "本機推斷的原因"],
};

export function agentReasonText(locale: Locale, step: AgentStep): string {
  if (!step.reasonCode || !step.reasonSource) return "";
  const i = index[locale];
  return `${attribution[step.reasonSource][i]}${locale === "zh" ? "：" : ": "}${reasons[step.reasonCode][i]}`;
}

const retry: Record<NonNullable<AgentStep["retryCause"]>, Translation> = {
  network: ["Retry after a network error", "Thử lại sau lỗi mạng", "網絡錯誤後重試"],
  timeout: ["Retry after a timeout", "Thử lại sau khi quá thời gian", "逾時後重試"],
  unavailable: ["Retry after a temporary service failure", "Thử lại sau lỗi dịch vụ tạm thời", "服務暫時失效後重試"],
};

export function agentAttemptText(locale: Locale, step: AgentStep): string {
  if (!step.httpAttempts) return "";
  const i = index[locale];
  const label = ["Graph HTTP attempts", "Số lần gọi đồ thị qua HTTP", "圖譜 HTTP 嘗試次數"][i];
  const count = `${label}${locale === "zh" ? "：" : ": "}${step.httpAttempts}/2`;
  return step.retryCause ? `${count} · ${retry[step.retryCause][i]}` : count;
}
