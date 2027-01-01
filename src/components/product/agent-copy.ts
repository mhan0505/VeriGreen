import type { AgentStep, AgentStop } from "../../lib/product/agent-cycle.ts";
import type { DraftBasis } from "../../lib/product/agent-tools.ts";
import { financingQuestion } from "../../lib/product/follow-up.ts";
import { localizedMetric, localizedValue, shortId } from "./local-values.ts";
import { translateLabel, type Locale } from "./messages.ts";

export function agentCopy(locale: Locale) {
  const l = (en: string, vi: string, zh: string) => locale === "vi" ? vi : locale === "zh" ? zh : en;
  const names = {
    planning: l("Choosing the next step…", "Đang chọn bước tiếp theo…", "正在選擇下一步…"),
    source_inventory: l("Source inventory", "Kiểm kê nguồn", "來源清單"),
    evidence_check: l("Evidence checks", "Đối chiếu bằng chứng", "核對證據"),
    temporal_compare: l("Temporal graph", "So sánh các kỳ bằng đồ thị", "跨期圖譜比較"),
    source_search: l("Search saved pages", "Tìm trong các trang đã lưu", "搜尋已儲存頁面"),
    draft_followup: l("Issuer question · unsent draft", "Câu hỏi cho tổ chức phát hành · bản nháp chưa gửi", "發行人查詢 · 草稿尚未發送"),
    human_handoff: l("Human handoff", "Bàn giao cho người rà soát", "交由人員覆核"),
  };
  const stops: Record<AgentStop, string> = {
    complete: l("The planner finished the requested checks.", "Mô hình đã kết thúc các bước kiểm tra theo yêu cầu.", "規劃模型已完成所要求的檢查。"),
    review: l("The planner requested human review.", "Mô hình đề nghị người rà soát kiểm tra.", "規劃模型要求人工覆核。"),
    insufficient: l("The planner needs more source information.", "Mô hình cần thêm thông tin từ nguồn.", "規劃模型需要更多來源資料。"),
    unsupported: l("I can’t run this request. Try “Compare allocations across periods” or “Check report quotations”.", "Tôi chưa thể thực hiện yêu cầu này. Bạn có thể thử “So sánh phân bổ vốn giữa các kỳ” hoặc “Kiểm tra trích dẫn trong báo cáo”.", "我未能執行這項要求。請試試「比較各期的資金分配」或「核對報告中的原文引述」。"),
    limit: l("Step limit reached. Step 6 is reserved for handoff.", "Đã đạt giới hạn. Bước 6 dành cho việc bàn giao.", "已達步數上限。第六步保留作交接。"),
    exhausted: l("No further eligible tool remains.", "Không còn công cụ phù hợp để chạy.", "沒有其他可用工具。"),
    noClaims: l("No eligible claims. Check the cutoff or capture a claim first.", "Không có thông tin công bố đủ điều kiện. Kiểm tra ngày chốt hoặc ghi nhận thông tin trước.", "沒有合資格的陳述。請檢查截止日期或先擷取陳述。"),
    invalid: l("Safety stop: invalid, repeated or unavailable action.", "Dừng để đảm bảo an toàn: thao tác sai, lặp lại hoặc không khả dụng.", "安全停止：操作無效、重複或不可用。"),
    noChecks: l("The planner stopped before running a check.", "Mô hình dừng trước khi kiểm tra.", "規劃模型在檢查前已停止。"),
    timeout: l("Planning timed out. No automatic retry.", "Quá thời gian lập kế hoạch. Không tự động thử lại.", "規劃逾時，不會自動重試。"),
    quota: l("Planner request limit reached. Try again later.", "Đã hết hạn mức lập kế hoạch. Hãy thử lại sau.", "規劃請求已達上限，請稍後再試。"),
    offline: l("The planner is unavailable. Retry manually.", "Không kết nối được mô hình lập kế hoạch. Hãy thử lại thủ công.", "規劃模型暫時無法使用，請手動重試。"),
    graph: l("Graph comparison failed. No usable comparison for this cycle.", "So sánh bằng đồ thị thất bại. Lượt này không có kết quả so sánh dùng được.", "圖譜比較失敗。本次沒有可用的比較結果。"),
    tool: l("The tool could not finish. Check the source data.", "Công cụ không hoàn tất. Hãy kiểm tra dữ liệu nguồn.", "工具未能完成，請檢查來源資料。"),
  };
  const draft = (basis: DraftBasis) => {
    const label = (code: string) => translateLabel(locale, code.toLowerCase().replaceAll("_", " "));
    const items = basis.claims.map((claim) => [
      shortId(claim.id), localizedMetric(locale, claim.metricName), localizedValue(locale, claim),
      claim.eventDate || claim.reportingPeriod, label(claim.scope), label(claim.basis),
    ].filter(Boolean).join(" · "));
    const latest = basis.claims.map((claim) => claim.eventDate ?? "").sort().at(-1);
    const metrics = [...new Set(basis.claims.filter((claim) => claim.eventDate && latest && claim.eventDate < latest)
      .map((claim) => localizedMetric(locale, claim.metricName)).filter(Boolean))].join(" / ");
    const question = metrics ? l(
      `Could you confirm the scope and figures for “${metrics}” as of ${latest}, and cite the page with the calculation?`,
      `Xin quý tổ chức xác nhận phạm vi và số liệu cho “${metrics}” tại ngày ${latest} và cho biết trang trình bày cách tính?`,
      `請確認截至 ${latest}「${metrics}」的範圍及數字，並提供列出計算方法的頁碼。`,
    ) : l(
      "Could you confirm the applicable scope and period for these disclosures and point us to the latest figures and calculation table, with a page reference?",
      "Xin quý tổ chức xác nhận phạm vi và kỳ áp dụng cho các thông tin trên, đồng thời cho biết số trang có số liệu mới nhất và bảng tính tương ứng?",
      "請確認上述披露的適用範圍及期間，並提供最新數字、計算表及相關頁碼。",
    );
    return [shortId(basis.findingId), ...items, financingQuestion(basis.financing, locale) ?? question].join("\n");
  };
  function result(step: AgentStep) {
    if (step.stop) return stops[step.stop];
    if (step.state === "error") return l("Failed", "Thất bại", "失敗");
    const o = step.observation;
    if (!o) return "";
    switch (o.tool) {
      case "source_inventory": return l(`Readable pages: ${o.readablePages} · Distinct period labels: ${o.reportingPeriods} · Claims without a period: ${o.missingPeriods}`, `Trang có chữ: ${o.readablePages} · Nhãn kỳ khác nhau: ${o.reportingPeriods} · Thông tin thiếu kỳ: ${o.missingPeriods}`, `可讀頁面：${o.readablePages} · 不同期間標籤：${o.reportingPeriods} · 未列明期間的陳述：${o.missingPeriods}`);
      case "evidence_check": return l(`Source issues: ${o.reviewIssues} · Affected claims: ${o.affectedClaims} · Period issues: ${o.periodIssues}`, `Vấn đề cần đối chiếu: ${o.reviewIssues} · Thông tin liên quan: ${o.affectedClaims} · Vấn đề về kỳ: ${o.periodIssues}`, `來源問題：${o.reviewIssues} · 相關陳述：${o.affectedClaims} · 期間問題：${o.periodIssues}`);
      case "temporal_compare": {
        const source = o.source === "file" ? l("Approved replay file", "Tệp phát lại đã duyệt", "已核准的重播檔案") : l("Live graph service", "Dịch vụ đồ thị trực tuyến", "即時圖譜服務");
        return `${source} · ${l(`Findings: ${o.findings} · Flagged: ${o.needsReview}`, `Phát hiện: ${o.findings} · Cần chú ý: ${o.needsReview}`, `發現：${o.findings} · 需注意：${o.needsReview}`)}`;
      }
      case "source_search": return l(`Candidate pages: ${o.candidatePages} / ${o.pagesSearched} searched. Check matches in context. A missed match does not prove omission.`, `Trang gợi ý: ${o.candidatePages} / ${o.pagesSearched} đã tìm. Cần xem ngữ cảnh. Không tìm thấy chưa đủ để kết luận thiếu công bố.`, `候選頁面：${o.candidatePages} / 已搜尋 ${o.pagesSearched} 頁。請核對上下文。搜尋無結果不能證明披露有遺漏。`);
      case "draft_followup": return step.draft ? draft(step.draft) : "";
    }
  }
  return {
    names, stops, result,
    goal: l("Check the evidence and compare allocation and impact over time. If a finding needs review, search saved pages and draft an issuer question.", "Đối chiếu bằng chứng và so sánh phân bổ vốn, tác động qua các kỳ. Nếu có phát hiện cần rà soát, tìm trong tài liệu đã lưu và soạn câu hỏi cho tổ chức phát hành.", "核對證據並跨期比較資金分配及影響。如有發現需要覆核，請搜尋已儲存的頁面並草擬發行人查詢。"),
    intro: l("After each check, the planner uses the result to choose the next tool or hand off to you. Only the graph can produce findings.", "Sau mỗi lần kiểm tra, mô hình dựa vào kết quả để chọn công cụ tiếp theo hoặc bàn giao cho bạn. Chỉ đồ thị tạo phát hiện.", "每次檢查後，規劃模型會根據結果選擇下一個工具或交由你覆核。只有圖譜可產生發現。"),
    privacy: l("8–500 characters. The planner receives this objective, cutoff, record counts and aggregate results. Leave private text out of the objective.", "8–500 ký tự. Mô hình nhận mục tiêu, ngày chốt, số lượng hồ sơ và kết quả tổng hợp. Không nhập thông tin riêng tư vào mục tiêu.", "8–500 字元。規劃模型會收到此目標、截止日期、記錄數量及匯總結果。請勿在目標中輸入私人資料。"),
    limits: l("Planner configured · Up to 5 model calls (45 s total planning time) and 6 steps including handoff.", "Đã cấu hình mô hình · Tối đa 5 lần gọi (tổng thời gian lập kế hoạch 45 giây) và 6 bước kể cả bàn giao.", "已設定規劃模型 · 最多呼叫 5 次（規劃時間共 45 秒），包括交接共 6 步。"),
    search: l("Ranks up to three matches in eligible local documents.", "Gợi ý tối đa ba trang trong tài liệu đủ điều kiện trên thiết bị.", "列出本機合資格文件中最多三個相關頁面。"),
    followup: l("Uses one flagged finding and its cited claims. Nothing is sent to the issuer.", "Dựa trên một phát hiện cần chú ý và thông tin trích dẫn. Không tự gửi cho tổ chức phát hành.", "依據一項需關注的發現及其引用的陳述，不會發送給發行人。"),
    manual: l("All decisions remain with the reviewer.", "Mọi quyết định đều do người rà soát đưa ra.", "所有決定均由覆核人員作出。"),
    local: l("Local check", "Kiểm tra trên thiết bị", "本機檢查"),
    guard: l("Local stop", "Dừng trên thiết bị", "本機停止"),
    calls: l("Planner calls", "Lần gọi mô hình", "規劃呼叫"),
    lastGraph: l("Last completed graph cycle", "Lượt so sánh đồ thị hoàn tất gần nhất", "上次完成的圖譜週期"),
    skippedGraph: l("No graph comparison ran. The reminder schedule is unchanged.", "Lượt này không so sánh đồ thị. Lịch nhắc vẫn giữ nguyên.", "本次未執行圖譜比較，提醒時間維持不變。"),
    paused: l("Auto-run paused because this cycle did not compare periods. Set a comparison objective before re-enabling auto-run.", "Đã tạm dừng chạy tự động vì lượt này không so sánh các kỳ. Hãy đặt mục tiêu so sánh trước khi bật lại.", "本次未比較不同期間，已暫停自動執行。請先設定比較目標，再重新啟用自動執行。"),
    stop: l("Stopped", "Đã dừng", "已停止"),
    page: l("p.", "tr.", "頁"),
    missingSnapshot: l("Saved analysis unavailable. Counts are from the graph. Drafting disabled.", "Không đọc được bản phân tích đã lưu. Số liệu lấy từ đồ thị. Không thể soạn câu hỏi.", "無法讀取已儲存的分析。數量來自圖譜，草擬功能已停用。"),
    unsaved: l("This cycle could not be saved on this device.", "Không thể lưu lượt này trên thiết bị.", "無法在此裝置儲存本次記錄。"),
  };
}
