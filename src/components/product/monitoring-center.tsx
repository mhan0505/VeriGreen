import { useEffect, useState, useSyncExternalStore } from "react";
import { BellRing, Download, History } from "lucide-react";
import { comparisonTime } from "@/lib/product/comparisons";
import type { Claim, Workspace } from "@/lib/product/contracts";
import type { monitoringSummary } from "@/lib/product/monitoring-summary";
import { hongKongDay, monitorKey, restoreMonitor, type Entry } from "@/lib/product/monitoring";
import {
  buildCenterItems,
  buildCenterViews,
  centerCounts,
  compareWithBaseline,
  exportCenterState,
  filterCenterViews,
  loadCenterState,
  reconcileLifecycle,
  saveBaseline,
  saveCenterState,
  transitionLifecycle,
  type BaselineComparison,
  type CenterInput,
  type CenterItem,
  type CenterState,
  type CenterView,
  type LifecycleAction,
} from "@/lib/product/monitoring-center";
import { fetchMonitorService, type MonitorServiceState } from "@/lib/product/monitoring-service";
import { getServiceStatus, subscribeServiceStatus } from "@/lib/product/service-status";
import type { View } from "./desk-location";
import { findingTopic } from "./finding-topic";
import { translate, type Locale } from "./messages";

type Props = {
  locale: Locale;
  workspace: Workspace;
  bondId: string;
  cutoff: string;
  claims: Claim[];
  pending: Claim[];
  summary: ReturnType<typeof monitoringSummary>;
  storagePrefix: string;
  disabled: boolean;
  openFinding: (id?: string) => void;
  open: (view: View) => void;
  review: (claim?: Claim) => void;
};

const RISKS = ["allocation", "impact", "financing", "measurement", "governance", "disclosure", "loan", "source", "coverage"] as const;
const PRIORITIES = ["urgent", "high", "normal", "low"] as const;
const LIFECYCLES = ["all", "active", "new", "seen", "in_progress", "resolved", "reopened"] as const;

export function MonitoringCenter({
  locale,
  workspace,
  bondId,
  cutoff,
  claims,
  pending,
  summary,
  storagePrefix,
  disabled,
  openFinding,
  open,
  review,
}: Props) {
  const l = (en: string, vi: string, zh: string) => ({ en, vi, zh })[locale];
  const t = (s: string) => translate(locale, s);
  const services = useSyncExternalStore(subscribeServiceStatus, getServiceStatus, getServiceStatus);
  const failures = Object.entries(services)
    .filter(([, event]) => ["noResponse", "httpError", "timeout"].includes(event.outcome))
    .map(([name, event]) => ({ name, outcome: event.outcome, at: event.at }));
  const [state, setState] = useState<CenterState | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [day, setDay] = useState("");
  const [service, setService] = useState<MonitorServiceState | null>(null);
  const [filter, setFilter] = useState<{ state: string; risk: string; priority: string }>({
    state: "active", risk: "all", priority: "all",
  });
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    setState(loadCenterState(storagePrefix));
    setDay(hongKongDay());
    try {
      const raw = localStorage.getItem(monitorKey(storagePrefix));
      setEntries(raw ? restoreMonitor(raw).entries : []);
    } catch {
      setEntries([]);
    }
  }, [storagePrefix]);

  useEffect(() => {
    const controller = new AbortController();
    fetchMonitorService(controller.signal)
      .then((next) => { if (!controller.signal.aborted) setService(next); })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const heading = (
    <h3 className="flex items-center gap-2 text-lg font-semibold">
      <BellRing size={18} className="text-accent" />
      {l("Alert centre", "Trung tâm cảnh báo", "警示中心")}
    </h3>
  );
  if (!state || !day) {
    return (
      <section data-monitoring-center data-center-ready="false" className="min-w-0 space-y-3 border-t border-line pt-4 text-sm">
        {heading}
      </section>
    );
  }

  const input: CenterInput = {
    workspace, summary, claims, pending, entries, day, bondId, cutoff, serviceFailures: failures,
  };
  const comparison = compareWithBaseline(state, input);
  const items = buildCenterItems(input);
  const views = buildCenterViews(items, state, comparison);
  const filtered = filterCenterViews(views, filter);
  const counts = centerCounts(views, comparison);
  const shown = showAll ? filtered : filtered.slice(0, 6);
  const serviceEvents = views.filter((item) => item.kind === "service");
  const unchecked = views.filter((item) => item.kind === "coverage");
  const titleOf = (item: CenterView | CenterItem) =>
    item.findingId ? findingTopic(item.findingId, locale) : item.kind === "service" ? t(item.title) : item.title;
  const stateText = (status: CenterView["lifecycle"]) => ({
    new: l("New", "Mới", "新增"),
    seen: l("Seen", "Đã xem", "已查看"),
    in_progress: l("In progress", "Đang xử lý", "處理中"),
    resolved: l("Resolved", "Đã xử lý", "已處理"),
    reopened: l("Reopened", "Mở lại", "重新開啟"),
    unclassified: l("Open", "Chưa phân loại", "待分類"),
  })[status];
  const priorityText = (priority: CenterItem["priority"]) => ({
    urgent: l("Urgent", "Khẩn", "緊急"),
    high: l("High", "Cao", "高"),
    normal: l("Normal", "Thường", "一般"),
    low: l("Low", "Thấp", "低"),
  })[priority];
  const severityText = (severity: CenterItem["severity"]) => ({
    alert: l("Rule alert", "Cảnh báo theo quy tắc", "規則警示"),
    review: l("Needs review", "Cần rà soát", "待覆核"),
    change: l("Reported change", "Thay đổi trong báo cáo", "披露變動"),
    loan: l("Loan observation", "Quan sát khoản vay", "貸款觀察"),
    source: l("Source check", "Kiểm tra nguồn", "來源核對"),
    coverage: l("Not checked", "Chưa kiểm tra", "未檢查"),
  })[severity];
  const actionText = (action: "new" | "seen" | "in_progress" | "resolved" | "reopened" | "baseline_saved") => ({
    new: l("New", "Mới", "新增"),
    seen: l("Marked seen", "Đã xem", "已查看"),
    in_progress: l("Started", "Bắt đầu xử lý", "開始處理"),
    resolved: l("Resolved", "Đã xử lý", "已處理"),
    reopened: l("Reopened", "Mở lại", "重新開啟"),
    baseline_saved: l("Baseline saved", "Đã lưu mốc", "已儲存基準"),
  })[action];
  const reasonLabel = (reason: string) => ({
    effective_yes: l("Effective YES rule alert", "Cảnh báo YES đang hiệu lực", "有效的 YES 規則警示"),
    needs_review: l("Needs human review", "Cần người rà soát", "需人手覆核"),
    cited_evidence: l("Cited evidence", "Bằng chứng có trích dẫn", "附引文證據"),
    partial_evidence: l("Partial evidence", "Bằng chứng chưa đủ", "證據不完整"),
    bond_linked: l("Linked to this bond", "Gắn với trái phiếu này", "連結至此債券"),
    issuer_level: l("Issuer-level", "Cấp tổ chức phát hành", "發行人層面"),
    reported_change: l("Reported change, separate from alerts", "Thay đổi trong báo cáo, tách khỏi cảnh báo", "披露變動，與警示分開"),
    pending_human_review: l("Pending human review", "Chờ người rà soát", "等候人手覆核"),
    evidence_unknown: l("Evidence not attached", "Chưa gắn bằng chứng", "未附證據"),
    observation_date_not_deadline: l("Observation date is not a contractual deadline", "Ngày đo không phải hạn hợp đồng", "觀察日並非合約期限"),
    kpi_outside_target: l("Reported value outside the saved target", "Giá trị báo cáo ngoài mục tiêu đã lưu", "報告值超出已存目標"),
    kpi_observation_missing: l("Observation date reached, result not published yet", "Đã đến ngày đo, chưa công bố kết quả", "已到觀察日，尚未公布結果"),
    kpi_observation_upcoming: l("Observation date not reached", "Chưa đến ngày đo", "未到觀察日"),
    loan_linked: l("Linked to a saved loan record", "Gắn với hồ sơ khoản vay đã lưu", "連結至已存貸款記錄"),
    asset_not_checked: l("No cited claim in the current result", "Chưa có thông tin có nguồn trong kết quả hiện tại", "目前結果中未有附引文陳述"),
    source_not_checked: l("Source check did not complete", "Lượt kiểm tra nguồn chưa hoàn tất", "來源核對未完成"),
    source_not_configured: l("Source was not configured", "Nguồn chưa được cấu hình", "來源未設定"),
  }[reason] ?? reason
  );
  const evidenceText = (evidence: CenterItem["evidence"]) => ({
    cited: l("Cited", "Có trích dẫn", "有引文"),
    partial: l("Partial", "Một phần", "部分"),
    unknown: l("Unknown", "Chưa rõ", "未明"),
    not_applicable: l("Not applicable", "Không áp dụng", "不適用"),
  })[evidence];
  const debtText = (debt: CenterItem["debt"]) => ({
    linked: l("Linked to this bond", "Gắn trái phiếu", "連結債券"),
    issuer: l("Issuer-level", "Cấp tổ chức", "發行人層面"),
    none: l("Not linked", "Không liên kết", "無連結"),
  })[debt];

  function commit(next: CenterState) {
    saveCenterState(storagePrefix, next);
    setState(next);
  }
  const snapshot = state;
  function act(item: CenterItem, action: LifecycleAction) {
    const base = reconcileLifecycle(snapshot, items);
    try {
      commit(transitionLifecycle(base, item, action, new Date().toISOString()));
    } catch {
      commit(base);
    }
  }
  function setBaseline() {
    if (!summary.current) return;
    commit(saveBaseline(reconcileLifecycle(snapshot, items), input, new Date().toISOString()));
  }
  function exportState() {
    const blob = new Blob([exportCenterState(snapshot)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "verigreen-monitoring-center.json";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const baselineText = (comparison: BaselineComparison) => {
    if (comparison.state === "comparable") {
      return l(
        `Baseline saved ${comparisonTime(comparison.baseline.viewedAt)} (${comparison.baseline.viewedHktDay} HKT). Since then: ${comparison.newFindings.length} new · ${comparison.changedFindings.length} changed · ${comparison.resolvedFindings.length} no longer in the current result.`,
        `Mốc lưu lúc ${comparisonTime(comparison.baseline.viewedAt)} (${comparison.baseline.viewedHktDay} giờ Hồng Kông). Từ đó: ${comparison.newFindings.length} mới · ${comparison.changedFindings.length} thay đổi · ${comparison.resolvedFindings.length} không còn trong kết quả hiện tại.`,
        `基準儲存於 ${comparison.baseline.viewedHktDay}（香港時間）。其後：${comparison.newFindings.length} 項新增 · ${comparison.changedFindings.length} 項變動 · ${comparison.resolvedFindings.length} 項不再出現於目前結果。`,
      );
    }
    if (comparison.state === "no_baseline")
      return l(
        "No last-visit baseline saved yet. Existing findings are not counted as new.",
        "Chưa lưu mốc lần xem trước. Các phát hiện hiện có không bị tính là mới.",
        "尚未儲存上次查閱基準。現有發現不會計為新增。",
      );
    return comparison.reason === "scope_changed"
      ? l(
          "Not comparable with the saved baseline: the bond, cutoff or tenant scope changed.",
          "Không so được với mốc đã lưu: trái phiếu, ngày chốt hoặc phạm vi tổ chức đã đổi.",
          "無法與已存基準比較：債券、截止日或所屬範圍已更改。",
        )
      : l(
          "Not comparable with the saved baseline: there is no current, non-stale result for this cutoff.",
          "Không so được với mốc đã lưu: chưa có kết quả hiện hành cho ngày chốt này.",
          "無法與已存基準比較：此截止日暫無現行有效結果。",
        );
  };

  return (
    <section data-monitoring-center data-center-ready="true" className="min-w-0 space-y-3 border-t border-line pt-4 text-sm">
      {heading}
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1" data-center-counts>
        <span>{severityText("alert")}: {counts.alerts}</span>
        <span>{severityText("review")}: {counts.reviews}</span>
        <span>{severityText("loan")}: {counts.loans}</span>
        <span>{severityText("coverage")}: {counts.coverage}</span>
        {counts.newCount !== null && <strong data-center-new-count>{l("New since baseline", "Mới từ mốc", "基準後新增")}: {counts.newCount}</strong>}
      </div>
      <div className="space-y-1 bg-surface-2 px-3 py-3" data-center-baseline-state={comparison.state}>
        <p>{baselineText(comparison)}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <button
            type="button"
            data-center-baseline
            disabled={disabled || !summary.current}
            className="source-link text-left disabled:opacity-50"
            onClick={setBaseline}
          >
            {comparison.state === "comparable"
              ? l("Update viewing baseline", "Cập nhật mốc lần xem", "更新查閱基準")
              : l("Save current view as baseline", "Lưu mốc lần xem này", "儲存目前檢視為基準")}
          </button>
          <span className="text-muted">
            {l("Only this explicit action moves the baseline.", "Chỉ thao tác chủ động này mới đổi mốc.", "只有此明確操作會更新基準。")}
          </span>
        </div>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2" data-center-filters>
        <label className="min-w-0">
          <span className="sr-only">{l("Status", "Trạng thái", "狀態")}</span>
          <select
            data-center-filter="state"
            value={filter.state}
            onChange={(event) => setFilter((prior) => ({ ...prior, state: event.target.value }))}
            className="min-h-11 max-w-full bg-surface p-2"
          >
            {LIFECYCLES.map((value) => (
              <option key={value} value={value}>
                {{
                  all: l("All", "Tất cả", "全部"),
                  active: l("Active", "Đang mở", "待處理"),
                  new: l("New since baseline", "Mới từ mốc", "基準後新增"),
                  seen: stateText("seen"),
                  in_progress: stateText("in_progress"),
                  resolved: stateText("resolved"),
                  reopened: stateText("reopened"),
                }[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0">
          <span className="sr-only">{l("Risk area", "Loại rủi ro", "風險類別")}</span>
          <select
            data-center-filter="risk"
            value={filter.risk}
            onChange={(event) => setFilter((prior) => ({ ...prior, risk: event.target.value }))}
            className="min-h-11 max-w-full bg-surface p-2"
          >
            <option value="all">{l("All risk areas", "Tất cả loại rủi ro", "所有風險類別")}</option>
            {RISKS.map((risk) => (
              <option key={risk} value={risk}>
                {{
                  allocation: l("Allocation", "Phân bổ vốn", "資金分配"),
                  impact: l("Impact", "Tác động", "影響"),
                  financing: l("Financing", "Cơ cấu tài trợ", "融資結構"),
                  measurement: l("Measurement", "Đo lường", "量度"),
                  governance: l("Governance", "Quản trị", "管治"),
                  disclosure: l("Disclosure", "Công bố", "披露"),
                  loan: l("Loan KPI", "KPI khoản vay", "貸款指標"),
                  source: l("Source check", "Kiểm tra nguồn", "來源核對"),
                  coverage: l("Coverage", "Độ bao phủ", "覆蓋範圍"),
                }[risk]}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0">
          <span className="sr-only">{l("Priority", "Ưu tiên", "優先次序")}</span>
          <select
            data-center-filter="priority"
            value={filter.priority}
            onChange={(event) => setFilter((prior) => ({ ...prior, priority: event.target.value }))}
            className="min-h-11 max-w-full bg-surface p-2"
          >
            <option value="all">{l("All priorities", "Tất cả ưu tiên", "所有優先次序")}</option>
            {PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>{priorityText(priority)}</option>
            ))}
          </select>
        </label>
        <button type="button" className="source-link" data-center-export onClick={exportState}>
          <Download size={14} aria-hidden /> {l("Export centre data", "Xuất dữ liệu trung tâm", "匯出中心資料")}
        </button>
      </div>
      <p className="text-muted text-xs" data-center-storage-note>
        {l(
          "Baseline and handling history for the alert centre are stored separately in this browser; they are not included in the workspace backup.",
          "Mốc xem và lịch sử xử lý của trung tâm cảnh báo được lưu riêng trong trình duyệt này; không nằm trong bản sao lưu workspace.",
          "警示中心的基準與處理紀錄分開儲存在此瀏覽器；不包含在工作區備份內。",
        )}
      </p>
      {!shown.length ? (
        <p className="text-muted" data-center-empty>
          {l("No items match these filters.", "Không có mục nào khớp bộ lọc.", "沒有相符的項目。")}
        </p>
      ) : (
        <ul className="divide-y divide-line" data-center-list>
          {shown.map((item) => {
            const resolved = item.lifecycle === "resolved";
            const status = item.lifecycleEntry?.status ?? item.lifecycle;
            return (
              <li
                key={item.id}
                data-center-item={item.kind}
                data-center-key={item.lifecycleKey}
                data-lifecycle={item.lifecycle}
                data-priority={item.priority}
                data-new={item.newSinceLastView ? "true" : "false"}
                className="min-w-0 space-y-1 py-3"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <strong className="min-w-0 break-words">
                    {item.action.type === "finding" && item.findingId
                      ? <button type="button" disabled={disabled} className="text-left hover:underline" onClick={() => openFinding(item.findingId)}>{titleOf(item)}</button>
                      : titleOf(item)}
                  </strong>
                  {item.findingId && <span className="text-muted">{item.findingId}</span>}
                  <span className="text-muted" data-center-severity>{severityText(item.severity)}</span>
                  <span data-center-status>{stateText(item.lifecycle)}</span>
                  {item.newSinceLastView && <strong className="text-accent" data-center-new>{l("New since last view", "Mới từ lần xem trước", "上次查閱後新增")}</strong>}
                  {item.changedSinceLastView && <span className="text-amber-300">{l("Changed since last view", "Đã thay đổi từ lần xem trước", "上次查閱後變動")}</span>}
                </div>
                <p className="min-w-0 break-words text-muted">
                  {priorityText(item.priority)} · {item.priorityRule} · {evidenceText(item.evidence)} · {debtText(item.debt)}
                  {item.bondName && ` · ${item.bondName}`}
                  {item.entity && ` · ${item.entity}`}
                  {item.action.type === "monitor" && (
                    <> · <button type="button" disabled={disabled} className="source-link" onClick={() => open("monitor")}>{l("Open SLL & ESG", "Mở SLL & ESG", "開啟 SLL 及 ESG")}</button></>
                  )}
                  {item.action.type === "review" && item.claimId && (
                    <> · <button type="button" disabled={disabled} className="source-link" onClick={() => review(claims.find((claim) => claim.id === item.claimId))}>{l("Open review", "Mở mục rà soát", "開啟覆核")}</button></>
                  )}
                  {item.action.type === "system" && (
                    <> · <button type="button" disabled={disabled} className="source-link" onClick={() => open("system")}>{l("Open service status", "Mở trạng thái dịch vụ", "開啟服務狀態")}</button></>
                  )}
                </p>
                {!!item.priorityReasons.length && (
                  <p className="min-w-0 break-words text-xs text-muted" data-center-reasons>
                    {item.priorityReasons.map(reasonLabel).join(" · ")}
                  </p>
                )}
                {item.kind !== "coverage" && item.kind !== "service" && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {(status === "unclassified" || status === "seen" || status === "reopened") && (
                      <button type="button" data-center-action="see" disabled={disabled || resolved} className="source-link" onClick={() => act(item, "see")}>
                        {l("Mark seen", "Đánh dấu đã xem", "標記已查看")}
                      </button>
                    )}
                    {(status === "unclassified" || status === "seen" || status === "reopened") && (
                      <button type="button" data-center-action="start" disabled={disabled} className="source-link" onClick={() => act(item, "start")}>
                        {l("Start", "Bắt đầu xử lý", "開始處理")}
                      </button>
                    )}
                    {!resolved && (
                      <button type="button" data-center-action="resolve" disabled={disabled} className="source-link" onClick={() => act(item, "resolve")}>
                        {l("Resolve", "Đánh dấu đã xử lý", "標記已處理")}
                      </button>
                    )}
                    {resolved && (
                      <button type="button" data-center-action="reopen" disabled={disabled} className="source-link" onClick={() => act(item, "reopen")}>
                        {l("Reopen", "Mở lại", "重新開啟")}
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {filtered.length > 6 && (
        <button type="button" className="source-link" data-center-show-all onClick={() => setShowAll((value) => !value)}>
          {showAll
            ? l("Show fewer", "Thu gọn", "顯示較少")
            : l(`Show all ${filtered.length}`, `Xem tất cả ${filtered.length}`, `顯示全部 ${filtered.length} 項`)}
        </button>
      )}
      {unchecked.length > 0 && (
        <div data-center-unchecked className="text-muted">
          <strong>{l("Assets not yet checked", "Tài sản chưa kiểm tra", "尚未檢查的資產")}: {unchecked.length}</strong>
          <p>{unchecked.slice(0, 4).map((item) => `${item.bondName || item.title}${item.entity ? ` (${item.entity})` : ""}`).join(" · ")}</p>
          <p>{l("Coverage only, not a finding about the asset.", "Chỉ là độ bao phủ, không phải kết luận về tài sản.", "僅屬覆蓋範圍，並非對資產的結論。")}</p>
        </div>
      )}
      <div className="space-y-1 border-t border-line pt-3" data-center-service-state={service ? (service.mode === "local" ? (service.misconfigured ? "misconfigured" : "local") : service.reachable ? "reachable" : "unreachable") : "loading"}>
        <strong>{l("Background monitoring service", "Dịch vụ giám sát nền", "背景監察服務")}</strong>
        {!service ? (
          <p className="text-muted">{l("Checking service configuration…", "Đang kiểm tra cấu hình dịch vụ…", "正在檢查服務設定…")}</p>
        ) : service.mode === "local" ? (
          <p className="text-muted">
            {service.misconfigured
              ? l("The service address is not valid. Local mode only: checks run while this tab stays open; nothing is sent to a background service.", "Địa chỉ dịch vụ không hợp lệ. Chỉ chế độ cục bộ: kiểm tra khi tab mở; không gửi gì tới dịch vụ nền.", "服務地址無效。僅限本機模式：只在分頁開啟時核對，不會傳送資料至背景服務。")
              : l("Not configured. Local mode only: checks run while this tab stays open; nothing is sent to a background service.", "Chưa cấu hình. Chỉ chế độ cục bộ: kiểm tra khi tab mở; không gửi gì tới dịch vụ nền.", "未設定。僅限本機模式：只在分頁開啟時核對，不會傳送資料至背景服務。")}
          </p>
        ) : !service.reachable ? (
          <p role="status" className="text-amber-300">
            {l("Configured service is unreachable. Source checks have not run; the number of new alerts is unknown.", "Đã cấu hình nhưng không kết nối được dịch vụ. Chưa có lượt kiểm tra nguồn; chưa rõ số cảnh báo mới.", "已設定但無法連接服務。來源核對尚未執行；新增警示數目未明。")}
          </p>
        ) : (
          <>
            <p>
              {service.health?.scheduler.enabled
                ? l("Scheduler enabled in the service process.", "Bộ lập lịch đang bật trong tiến trình dịch vụ.", "服務程序內的排程器已啟用。")
                : l("Service reachable, scheduler disabled in the service process.", "Kết nối được dịch vụ, bộ lập lịch đang tắt.", "可連接服務，但服務程序內的排程器未啟用。")}{" "}
              {service.health?.scheduler.lastSuccessfulTickAt
                ? `${l("Last completed tick", "Lượt hoàn tất gần nhất", "上次完成週期")}: ${comparisonTime(service.health.scheduler.lastSuccessfulTickAt)}`
                : l("No completed tick recorded.", "Chưa ghi nhận lượt nào hoàn tất.", "未記錄任何完成的週期。")}{" "}
              {service.health?.availability}
            </p>
            {serviceEvents.length > 0 && (
              <p className="text-muted">{l("Source checks that did not complete", "Lượt kiểm tra nguồn chưa hoàn tất", "未完成的來源核對")}: {serviceEvents.slice(0, 3).map((item) => titleOf(item)).join(", ")}</p>
            )}
            {service.events.length > 0 && (
              <ul className="space-y-1" data-center-service-events>
                {service.events.slice(0, 5).map((event) => (
                  <li key={event.id} className="min-w-0 break-words">
                    <span className="text-muted">{event.first_seen_hkt} · {priorityText(event.priority)} · {stateText(event.status)}</span>{" "}
                    <a className="source-link" href={event.source_url} target="_blank" rel="noopener noreferrer">{event.title}</a>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-muted">
              {l("Service events are shown as data. Notifications are never sent without approval.", "Sự kiện từ dịch vụ chỉ hiển thị như dữ liệu. Không tự gửi thông báo khi chưa được duyệt.", "服務事件僅作資料顯示。未經批准不會發送通知。")}
            </p>
          </>
        )}
      </div>
      {state.history.length > 0 && (
        <details data-center-history className="border-t border-line pt-3">
          <summary className="flex cursor-pointer items-center gap-2 text-muted">
            <History size={15} aria-hidden />
            {l("Handling history", "Lịch sử xử lý", "處理記錄")} · {state.history.length}
          </summary>
          <ul className="mt-2 space-y-1">
            {[...state.history].reverse().slice(0, 8).map((row, index) => (
              <li key={`${row.at}-${row.key}-${index}`} className="min-w-0 break-words text-muted">
                {row.hktDay} HKT · {actionText(row.action)} · {views.find((item) => item.lifecycleKey === row.key)?.title ?? l("Saved item", "Mục đã lưu", "已存項目")}
                {row.note ? ` · ${row.note}` : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
