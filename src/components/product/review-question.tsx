import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Pencil } from "lucide-react";
import { Button } from "@/components/ui/product";
import type { Claim, Evidence, Workspace } from "@/lib/product/contracts";
import type { HkexResults } from "@/lib/product/hkex";
import { comparisonTime } from "@/lib/product/comparisons";
import type { kpiSummary, monitoringSummary } from "@/lib/product/monitoring-summary";
import { hongKongDay, monitorKey, restoreMonitor } from "@/lib/product/monitoring";
import {
  buildCenterItems,
  buildCenterViews,
  compareWithBaseline,
  loadCenterState,
  type BaselineComparison,
  type CenterInput,
  type CenterItem,
} from "@/lib/product/monitoring-center";
import { fetchMonitorService, type MonitorServiceState } from "@/lib/product/monitoring-service";
import { getServiceStatus } from "@/lib/product/service-status";
import { findingTopic } from "./finding-topic";
import { answerKinds, routeQuestion } from "@/lib/product/conversation";
import { answerEvidence } from "@/lib/product/evidence-qa";
import { evidenceQuestion, fold, refinePeriod } from "@/lib/product/evidence-qa-query";
import { reportScope } from "@/lib/product/report-scope";
import { validateWorkspace } from "@/lib/product/workspace";
import { translate, type Locale } from "./messages";
import { ObjectiveHelp } from "./objective-help";
import { EvidenceResult } from "./evidence-qa";
import { T2Update } from "./t2-update";

export type QuestionMemory = {
  workspace: Workspace;
  key: string;
  question: string;
  instrument: string;
};
export type QuestionProps = {
  workspace: Workspace;
  claims: Claim[];
  cutoff: string;
  bondId: string;
  locale: Locale;
  disabled: boolean;
  memory?: QuestionMemory;
  recentLookup?: HkexResults;
  draft: string;
  setDraft: (value: string) => void;
  remember: (next?: QuestionMemory) => void;
  lookup: (code: string) => void;
  setup: (goal: string) => void;
  monitor: () => void;
  open: (claim: Claim, source: Evidence) => void;
  review: (claim?: Claim) => void;
  sample: () => void;
  documents: () => void;
  schedules: () => void;
  pending: number;
  summary: ReturnType<typeof monitoringSummary>;
  openFinding: (id?: string) => void;
  savedKpis: () => ReturnType<typeof kpiSummary> | null;
  storagePrefix: string;
  system: () => void;
};

export function ReviewQuestion(props: QuestionProps) {
  const { workspace, claims, cutoff, bondId, locale, disabled, memory, remember } = props;
  const l = (en: string, vi: string, zh: string) => ({ en, vi, zh })[locale];
  const t = (s: string) => translate(locale, s);
  // Retain the query through date changes, never the answer. Recheck only
  // against the current cutoff; changing portfolio or filters resets context.
  const key = JSON.stringify([bondId, claims.map((c) => c.id)]);
  const prior = memory?.workspace === workspace && memory.key === key ? memory : undefined;
  const { draft, setDraft } = props;
  const [turn, setTurn] = useState<ReturnType<typeof routeQuestion>>();
  const [kpis, setKpis] = useState<ReturnType<typeof kpiSummary> | null>(null);
  const [baseline, setBaseline] = useState<BaselineComparison | null>(null);
  const [coverage, setCoverage] = useState<CenterItem[]>([]);
  const [serviceState, setServiceState] = useState<MonitorServiceState | null>(null);
  const [failures, setFailures] = useState<{ name: string; outcome: string; at: string }[]>([]);
  const {current, flags, reviews, updates, active} = props.summary;
  const [instrument, setInstrument] = useState(prior?.instrument ?? bondId);
  const [example, setExample] = useState<Workspace>();
  const [failed, setFailed] = useState(false);
  const fresh = !workspace.bonds.length && !workspace.documents.length;
  const task = routeQuestion(draft, prior?.question);
  const kind = turn?.kind;
  const text = turn?.text ?? "";
  const show = !!turn && answerKinds.includes(turn.kind) && !!text;
  const publicCase =
    fresh && show && /\baahk\b|airport authority|\bt2\b|機管局|二號客運廊/.test(fold(text));
  useEffect(() => {
    if (!publicCase || example) return;
    const controller = new AbortController();
    setFailed(false);
    fetch("/pilot/workspace.dev.json", { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = validateWorkspace(await r.json());
        if (!controller.signal.aborted) setExample(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [publicCase, example, turn]);
  const data = publicCase ? example : workspace;
  const day = publicCase && !cutoff ? "2025-12-31" : cutoff;
  const choices = data?.bonds.filter((b) => bondId === "all" || b.id === bondId) ?? [];
  const selected =
    choices.find((b) => b.id === instrument) ?? (choices.length === 1 ? choices[0] : undefined);
  const issuer = data?.issuers.find((i) => i.id === selected?.issuerId);
  const eligible = useMemo(() => {
    if (!show || !data) return [];
    const rows = (publicCase ? data.claims : claims).filter(
      (c) =>
        !selected || (c.issuerId === selected.issuerId && (!c.bondId || c.bondId === selected.id)),
    );
    return reportScope(data, rows, day || null, null, null).selected;
  }, [data, claims, day, selected, show, publicCase]);
  const ambiguous = choices.length > 1 && !selected;
  const answer = useMemo(
    () => (show && data && !ambiguous ? answerEvidence(data, eligible, text) : null),
    [show, data, ambiguous, eligible, text],
  );
  const scope = [
    publicCase && l("Public example", "Ví dụ công khai", "公開個案"),
    issuer?.legalName,
    selected?.name,
    day && `${l("Published by", "Công bố đến", "發布截止")} ${day}`,
  ]
    .filter(Boolean)
    .join(" · ");
  const edit = (value: string) => {
    setDraft(value);
    setTurn(undefined);
    document.getElementById("home-objective")?.focus();
  };
  const observedFailures = () =>
    Object.entries(getServiceStatus())
      .filter(([, event]) => ["noResponse", "httpError", "timeout"].includes(event.outcome))
      .map(([name, event]) => ({ name, outcome: event.outcome, at: event.at }));
  function centerInput(): CenterInput {
    let entries: ReturnType<typeof restoreMonitor>["entries"] = [];
    try {
      const raw = typeof window === "undefined"
        ? null
        : window.localStorage.getItem(monitorKey(props.storagePrefix));
      entries = raw ? restoreMonitor(raw).entries : [];
    } catch {
      entries = [];
    }
    return {
      workspace, summary: props.summary, claims, pending: [], entries,
      day: hongKongDay(), bondId, cutoff, serviceFailures: observedFailures(),
    };
  }
  useEffect(() => {
    if (kind !== "service") return;
    const controller = new AbortController();
    fetchMonitorService(controller.signal)
      .then((next) => { if (!controller.signal.aborted) setServiceState(next); })
      .catch(() => {});
    return () => controller.abort();
  }, [kind, turn]);
  function ask(value: string) {
    if (disabled) return;
    if (
      kind === "year" &&
      /^(?:y toi la |i meant |我指的是)?(?:ma (?:co phieu|hkex)|hkex|stock code|股份代號)[.!?]*$/i.test(
        fold(value),
      )
    )
      return props.lookup("0" + text);
    if (!memory && props.recentLookup && routeQuestion(value, "HKEX").kind === "sources")
      return props.lookup(props.recentLookup.code);
    const next = routeQuestion(value, prior?.question);
    if (next.kind === "timeline" && !fresh) next.kind = "scope";
    if (next.kind === "lookup") return props.lookup(next.text);
    if (next.kind === "setup") return props.setup(next.text);
    if (next.kind === "kpi") setKpis(props.savedKpis());
    if (next.kind === "alerts") {
      setBaseline(compareWithBaseline(loadCenterState(props.storagePrefix), centerInput()));
    }
    if (next.kind === "coverage") {
      const input = centerInput();
      const state = loadCenterState(props.storagePrefix);
      const views = buildCenterViews(buildCenterItems(input), state, compareWithBaseline(state, input));
      setCoverage(views.filter((item) => item.kind === "coverage"));
    }
    if (next.kind === "service") {
      setFailures(observedFailures());
      setServiceState(null);
    }
    if (["queue", "alerts", "kpi", "service", "coverage"].includes(next.kind)) remember(undefined);
    setTurn(next);
    if (answerKinds.includes(next.kind) && next.text)
      remember({ workspace, key, question: next.text, instrument });
    if (next.kind !== "invalid") setDraft("");
  }
  const link = (label: string, run: () => void) => (
    <button type="button" disabled={disabled} className="source-link text-left" onClick={run}>
      {label}
    </button>
  );
  const allocation = l(
    "Compare AAHK T2 allocation from the 2023 green bond in 2024 and 2025",
    "So sánh phân bổ T2 của AAHK từ trái phiếu xanh 2023 trong 2024 và 2025",
    "比較機管局 2023 年綠色債券於 2024 及 2025 年的 T2 資金分配",
  );
  const previous = prior?.question;
  const noData = kind === "missing" || (show && !publicCase && !claims.length);
  const choose = l(
    "Choose the metric for T2 Concourse.",
    "Chọn chỉ số cho T2 Concourse.",
    "請選擇二號客運廊的指標。",
  );
  return (
    <div className="space-y-2" data-question-desk>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          ask(draft);
        }}
      >
        <label htmlFor="home-objective" className="mb-2 block text-sm font-medium">
          {l(
            "Ask about a disclosure, enter an HKEX code or add a PDF",
            "Hỏi về công bố, nhập mã HKEX hoặc thêm PDF",
            "查詢披露資料、輸入港交所股份代號或加入 PDF",
          )}
        </label>
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-control bg-surface p-1.5 focus-within:border-accent focus-within:ring-1 focus-within:ring-accent">
          <input
            id="home-objective"
            className="min-h-11 min-w-0 flex-1 basis-60 bg-transparent px-3 text-base outline-none"
            maxLength={500}
            autoComplete="off"
            disabled={disabled}
            value={draft}
            placeholder={
              previous
                ? l(
                    "Ask a follow-up or start a new check",
                    "Hỏi tiếp hoặc bắt đầu kiểm tra mới",
                    "追問或開始新核對",
                  )
                : l(
                    "What changed between the last two reports?",
                    "Hai báo cáo gần nhất có gì thay đổi?",
                    "最近兩份報告有何變化？",
                  )
            }
            onChange={(e) => {
              setDraft(e.target.value);
              if (kind === "invalid" || kind === "help") setTurn(undefined);
            }}
            aria-invalid={kind === "invalid"}
          />
          <Button
            type="submit"
            variant="primary"
            data-home-continue
            disabled={disabled}
            className="max-sm:w-full"
          >
            {task.kind === "lookup"
              ? l("Open HKEX lookup", "Mở tra cứu HKEX", "前往港交所查詢")
              : task.kind === "setup"
                ? l("Set up monitoring", "Thiết lập giám sát", "設定監察")
                : l("Check", "Kiểm tra", "核對")}
            <ArrowRight size={16} aria-hidden />
          </Button>
        </div>
      </form>
      {!turn && (
        <div className="flex flex-wrap items-center gap-x-5 text-sm">
          {previous
            ? link(l("Last sources", "Nguồn vừa xem", "上次出處"), () => ask("Source?"))
            : fresh
              ? link("AAHK · T2", () => ask(allocation))
              : link(t("Review queue"), () => ask("review queue"))}
          {link("HKEX 01747", () => edit("01747"))}
          {link("SLL & ESG", props.monitor)}
        </div>
      )}
      {kind === "help" && <ObjectiveHelp locale={locale} disabled={disabled} choose={edit} />}
      {kind === "invalid" && (
        <p role="alert" id="home-error" className="text-sm text-rose-300">
          {l(
            "Enter a valid code, a question or a monitoring objective of at least 8 characters.",
            "Nhập mã hợp lệ, câu hỏi hoặc mục tiêu giám sát dài ít nhất 8 ký tự.",
            "請輸入有效代號、問題或至少 8 個字元的監察目標。",
          )}
        </p>
      )}
      {turn && kind !== "invalid" && kind !== "help" && (
        <section
          data-local-reply={kind}
          className="space-y-3 border-l-2 border-accent bg-bg p-4 text-sm"
          aria-live="polite"
        >
          {kind === "year" && (
            <div className="flex flex-wrap items-center gap-x-4">
              {l(
                "Reporting year or stock code?",
                "Kỳ báo cáo hay mã cổ phiếu?",
                "報告年度還是股份代號？",
              )}
              {link(`${l("Year", "Năm", "年度")} ${text}`, () =>
                edit(refinePeriod(previous ?? "", text)),
              )}
              {link(`HKEX 0${text}`, () => props.lookup("0" + text))}
            </div>
          )}
          {kind === "choose" && (
            <div className="flex flex-wrap items-center gap-x-4">
              {choose}
              {link(l("Allocation", "Vốn phân bổ", "資金分配"), () =>
                ask(fresh ? allocation : "Compare T2 allocation"),
              )}
              {link(l("Avoided emissions", "Phát thải tránh được", "避免排放量"), () =>
                ask("Compare T2 emissions"),
              )}
            </div>
          )}
          {kind === "schedule" && (
            <p>
              {t(
                "Local scheduler: reminders and opt-in auto-run work only while this tab is open; nothing runs in the background or when the tab is closed.",
              )}{" "}
              {link(t("Review reminder"), props.schedules)}
            </p>
          )}
          {kind === "reviewOnly" && (
            <p>
              {l(
                "No decisions changed or messages sent. Review each claim first.",
                "Chưa thay đổi quyết định hay gửi thư. Hãy duyệt từng mục.",
                "沒有更改決定或發送訊息。請逐項覆核。",
              )}{" "}
              {link(t("Review queue"), () => props.review())}
            </p>
          )}
          {(kind === "queue" || kind === "alerts") && (
            <div className="space-y-2" data-alert-summary>
              <strong>{workspace.bonds.find(b => b.id === bondId)?.name ?? t("All bonds")} · {cutoff || t("Document review")}</strong>
              {current ? <>
                <p>{t("Selected result")} · {comparisonTime(current.at)} · {t(current.source === "http" ? "live graph service" : "approved replay file")}</p>
                <p>{l("YES alerts", "Cảnh báo YES", "YES 警示")}: {flags.length} · {t("Needs human review")}: {reviews.length} · {l("Reported changes", "Thay đổi trong báo cáo", "披露變動")}: {updates.length}</p>
                {active.length > 0 && link(`${l("Review first", "Ưu tiên xem", "優先覆核")}: ${findingTopic(active[0].id,locale)}`,()=>props.openFinding(active[0].id))}
              </> : <p>{l("No current comparison. Alert counts are unknown.", "Chưa có so sánh phù hợp nên chưa biết số cảnh báo.", "暫無相符比對，警示數目未明。")}</p>}
              {kind === "alerts" && (baseline?.state === "comparable" ? (
                <div className="space-y-1" data-baseline-summary>
                  <p>{l(
                    `Since the saved viewing baseline (${baseline.baseline.viewedHktDay} HKT): ${baseline.newFindings.length} new finding(s), ${baseline.changedFindings.length} changed, ${baseline.resolvedFindings.length} no longer in the current result, ${baseline.newUpdates.length} new reported change(s).`,
                    `Từ mốc lần xem đã lưu (${baseline.baseline.viewedHktDay} giờ Hồng Kông): ${baseline.newFindings.length} phát hiện mới, ${baseline.changedFindings.length} thay đổi, ${baseline.resolvedFindings.length} không còn trong kết quả hiện tại, ${baseline.newUpdates.length} thay đổi báo cáo mới.`,
                    `自上次已存查閱基準（${baseline.baseline.viewedHktDay} 香港時間）起：新增發現 ${baseline.newFindings.length} 項、變動 ${baseline.changedFindings.length} 項、不再出現於目前結果 ${baseline.resolvedFindings.length} 項、新增披露變動 ${baseline.newUpdates.length} 項。`,
                  )}</p>
                  <p className="text-muted">{l(
                    "Only findings that appeared after the explicit baseline are counted as new. Background refresh does not move the baseline.",
                    "Chỉ các phát hiện xuất hiện sau mốc được lưu rõ ràng mới được tính là mới. Tự động làm mới không đổi mốc.",
                    "只有明確儲存基準後出現的發現才計為新增。自動更新不會移動基準。",
                  )}</p>
                </div>
              ) : baseline?.state === "incomparable" ? (
                <p className="text-muted" data-baseline-summary>
                  {baseline.reason === "scope_changed"
                    ? l(
                        "Not comparable with the saved baseline: the bond, cutoff or tenant scope changed. No finding is counted as new here.",
                        "Không so được với mốc đã lưu: trái phiếu, ngày chốt hoặc phạm vi tổ chức đã đổi. Không phát hiện nào được tính là mới ở đây.",
                        "無法與已存基準比較：債券、截止日或所屬範圍已更改。此處不會把任何發現計為新增。",
                      )
                    : l(
                        "Not comparable with the saved baseline: there is no current, non-stale result for this cutoff. No finding is counted as new here.",
                        "Không so được với mốc đã lưu: chưa có kết quả hiện hành cho ngày chốt này. Không phát hiện nào được tính là mới ở đây.",
                        "無法與已存基準比較：此截止日暫無現行有效結果。此處不會把任何發現計為新增。",
                      )}
                </p>
              ) : (
                <p className="text-muted">{l("This view uses saved disclosures. There is no last-visit baseline to identify new alerts. Open Alert centre to save the current view as a baseline.","Chỉ xét công bố đã lưu. Chưa có mốc lần xem trước để xác định cảnh báo mới. Mở Trung tâm cảnh báo để lưu mốc xem hiện tại.","此處只核對已存披露，沒有上次查閱的基準可識別新增警示。開啟警示中心以儲存目前檢視為基準。")}</p>
              ))}
              <div className="flex flex-wrap gap-x-4">
                {props.pending > 0 && link(`${t("Review queue")}: ${props.pending}`, () => props.review())}
                {fresh ? link(t("Explore AAHK example"),props.sample) : link(t(current ? "Open findings" : "Findings"),()=>props.openFinding())}
                {link("SLL & ESG",props.monitor)}
              </div>
            </div>
          )}
          {kind === "kpi" && <div className="space-y-2">
            <strong>SLL · {l("Saved targets", "Mục tiêu đã lưu", "已存目標")} {kpis && `· ${kpis.day} HKT`}</strong>
            <p>{!kpis ? l("Saved records unavailable.","Không đọc được hồ sơ đã lưu.","未能讀取已存記錄。") : !kpis.total ? l("No eligible loan targets saved.","Chưa có mục tiêu khoản vay đủ điều kiện.","沒有合資格的已存貸款目標。") :
              `${l("Observation date reached, result missing", "Đã đến ngày đo, thiếu kết quả", "已到觀察日但缺少結果")}: ${kpis.missing} · ${l("Outside target", "Chưa đạt mục tiêu", "未達標")}: ${kpis.outside} · ${l("Total", "Tổng", "總數")}: ${kpis.total}`}</p>
            <p>{l("Check the reporting deadline in the loan terms. The observation date alone cannot establish an overdue report.","Kiểm tra hạn báo cáo trong điều khoản vay. Riêng ngày đo chưa đủ để kết luận quá hạn.","請核對貸款條款的報告期限。單憑觀察日無法判定報告逾期。")}</p>
            {link("SLL & ESG",props.monitor)}
          </div>}
          {kind === "service" && (
            <div className="space-y-2" data-service-summary data-service-mode={serviceState?.mode ?? "loading"}>
              <strong>{l("Background monitoring service", "Dịch vụ giám sát nền", "背景監察服務")}</strong>
              {!serviceState ? (
                <p className="text-muted">{l("Checking service configuration…", "Đang kiểm tra cấu hình dịch vụ…", "正在檢查服務設定…")}</p>
              ) : serviceState.mode === "local" ? (
                <p>
                  {serviceState.misconfigured
                    ? l("The service address is not valid. Local mode only: checks run while this tab stays open; nothing is sent to a background service.", "Địa chỉ dịch vụ không hợp lệ. Chỉ chế độ cục bộ: kiểm tra khi tab mở; không gửi gì tới dịch vụ nền.", "服務地址無效。僅限本機模式：只在分頁開啟時核對，不會傳送資料至背景服務。")
                    : l("Not configured. Local mode only: checks run while this tab stays open; nothing is sent to a background service.", "Chưa cấu hình. Chỉ chế độ cục bộ: kiểm tra khi tab mở; không gửi gì tới dịch vụ nền.", "未設定。僅限本機模式：只在分頁開啟時核對，不會傳送資料至背景服務。")}
                </p>
              ) : !serviceState.reachable ? (
                <p role="status">
                  {l("Configured service is unreachable. Source checks have not run, so the number of new alerts is unknown — not zero.", "Đã cấu hình nhưng không kết nối được dịch vụ. Chưa có lượt kiểm tra nguồn; chưa rõ số cảnh báo mới, không phải bằng không.", "已設定但無法連接服務。來源核對尚未執行；新增警示數目未明，並非零。")}
                </p>
              ) : (
                <p>
                  {serviceState.health?.scheduler.enabled
                    ? l("Scheduler enabled in the service process.", "Bộ lập lịch đang bật trong tiến trình dịch vụ.", "服務程序內的排程器已啟用。")
                    : l("Service reachable, scheduler disabled in the service process.", "Kết nối được dịch vụ, bộ lập lịch đang tắt.", "可連接服務，但服務程序內的排程器未啟用。")}{" "}
                  {serviceState.health?.scheduler.lastSuccessfulTickAt
                    ? `${l("Last completed tick", "Lượt hoàn tất gần nhất", "上次完成週期")}: ${comparisonTime(serviceState.health.scheduler.lastSuccessfulTickAt)}`
                    : l("No completed tick recorded.", "Chưa ghi nhận lượt nào hoàn tất.", "未記錄任何完成的週期。")}{" "}
                  {serviceState.health?.availability}
                </p>
              )}
              {failures.length > 0 && (
                <p className="text-muted">
                  {l("Page checks that did not complete", "Lượt kiểm tra nguồn chưa hoàn tất", "未完成的來源核對")}: {failures.map((failure) => `${failure.name} (${failure.outcome})`).join(", ")}
                </p>
              )}
              <p className="text-muted">
                {l("A failed or missing source check is shown as failed, never as zero alerts. Notifications are never sent without approval.", "Lượt kiểm tra nguồn lỗi hoặc thiếu được hiển thị là lỗi, không bao giờ là không có cảnh báo. Không tự gửi thông báo khi chưa được duyệt.", "來源核對失敗或缺失會顯示為失敗，而非零警示。未經批准不會發送通知。")}
              </p>
              {link(l("Open service status", "Mở trạng thái dịch vụ", "開啟服務狀態"), props.system)}
            </div>
          )}
          {kind === "coverage" && (
            <div className="space-y-2" data-coverage-summary>
              <strong>{l("Assets without checked claims", "Tài sản chưa có thông tin được kiểm tra", "未有已核對陳述的資產")}</strong>
              {!coverage.length ? (
                <p>{l("Every selected asset has at least one cited claim in the current result.", "Mọi tài sản trong phạm vi đều có ít nhất một thông tin có trích dẫn trong kết quả hiện tại.", "所選範圍內每項資產在目前結果中都至少有一項附引文陳述。")}</p>
              ) : (
                <>
                  <ul className="space-y-1">
                    {coverage.slice(0, 8).map((item) => (
                      <li key={item.id} className="min-w-0 break-words">
                        {item.bondName || item.title}{item.entity ? ` · ${item.entity}` : ""}
                      </li>
                    ))}
                  </ul>
                  <p className="text-muted">{l("Coverage only: this is not a finding about the asset. Without a current result no asset counts as checked.", "Chỉ là độ bao phủ: không phải kết luận về tài sản. Chưa có kết quả hiện hành thì không tài sản nào được tính là đã kiểm tra.", "僅屬覆蓋範圍：並非對資產的結論。沒有現行結果時，任何資產都不計為已檢查。")}</p>
                </>
              )}
              {link("SLL & ESG", props.monitor)}
            </div>
          )}
          {kind === "limit" && !text && (
            <p>
              {l(
                "There is not enough evidence for a verdict or investment advice. Choose a disclosure to check.",
                "Chưa đủ bằng chứng để kết luận hay khuyến nghị đầu tư. Hãy chọn công bố để kiểm tra.",
                "證據不足以作出判斷或投資建議。請選擇披露文件。",
              )}
            </p>
          )}
          {kind === "outside" && (
            <p>
              {l(
                "I can check sustainable finance disclosures. Return to the current review below.",
                "Mình có thể kiểm tra công bố tài chính bền vững. Bạn có thể tiếp tục hồ sơ đang xem bên dưới.",
                "我可核對可持續金融披露。請在下方繼續覆核。",
              )}{" "}
              {previous &&
                link(l("Resume answer", "Xem lại câu trả lời", "返回答案"), () => ask("Source?"))}
            </p>
          )}
          {kind === "scope" && (
            <p>
              {l(
                "Specify one issuer, one instrument, one project and up to two exact periods. Check that they match the selected records.",
                "Hãy nêu một tổ chức, một công cụ, một dự án và tối đa hai kỳ cụ thể khớp với hồ sơ đang chọn.",
                "請指明與所選記錄相符的一個發行人、一項工具、一個項目及最多兩個期間。",
              )}
            </p>
          )}
          {kind === "timeline" && <T2Update locale={locale} initiallyOpen />}
          {noData && (
            <p>
              {!claims.length && workspace.claims.length
                ? l(
                    "No claims match these filters. Check your selection.",
                    "Không có thông tin khớp bộ lọc. Kiểm tra phạm vi đã chọn.",
                    "篩選範圍內沒有陳述。請核對所選項目。",
                  )
                : !claims.length
                  ? workspace.documents.length
                    ? t("Your source is ready, but no claims have been captured yet.")
                    : l(
                        "Add a PDF or explore a public case first.",
                        "Hãy thêm PDF hoặc mở ví dụ công khai trước.",
                        "請先加入 PDF 或開啟公開個案。",
                      )
                  : l(
                      "Name the metric and periods again. Earlier sources may be outside this selection.",
                      "Hãy nêu lại chỉ số và kỳ. Nguồn cũ có thể nằm ngoài phạm vi này.",
                      "請再指定指標及期間。舊來源可能不在所選範圍內。",
                    )}{" "}
              {fresh
                ? link(t("Explore AAHK example"), props.sample)
                : link(t("Open source library"), props.documents)}
            </p>
          )}
          {show && !data && (
            <p>
              {failed
                ? l(
                    "Example unavailable. Retry the question.",
                    "Chưa tải được ví dụ. Hãy thử lại.",
                    "無法載入個案，請重試。",
                  )
                : t("Restoring your workspace…")}
            </p>
          )}
          {show && data && !noData && (
            <>
              {choices.length > 1 && (
                <label>
                  {l("Instrument", "Công cụ", "工具")}{" "}
                  <select
                    value={instrument}
                    className="min-h-11 max-w-full bg-surface p-2"
                    onChange={(e) => {
                      setInstrument(e.target.value);
                      remember({ workspace, key, question: text, instrument: e.target.value });
                    }}
                  >
                    <option value="all">{l("Choose one", "Chọn một", "選擇一項")}</option>
                    {choices.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {answer && (
                <EvidenceResult
                  {...{ locale, answer, kind: turn.kind, question: text, scopeLabel: scope }}
                  onOpen={(claim, source) => {
                    if (!publicCase) return props.open(claim, source);
                    const path = data.documents.find((d) => d.id === claim.documentId)?.pdfPath;
                    if (path && /^\/pilot\/[\w.-]+\.pdf$/.test(path))
                      window.open(`${path}#page=${source.page}`, "_blank", "noopener,noreferrer");
                  }}
                />
              )}
              {!!answer && !!(answer.rows.length + answer.gaps.length) && (
                <div className="flex flex-wrap gap-x-5">
                  {link(l("Why?", "Vì sao?", "為甚麼？"), () => ask("Why?"))}
                  {link(l("Draft a question", "Soạn câu hỏi", "草擬問題"), () => ask("Draft it"))}
                  {publicCase
                    ? link(t("Explore AAHK example"), props.sample)
                    : link(t("Human review"), () =>
                        props.review((answer.gaps[0] ?? answer.rows[0]).claim),
                      )}
                </div>
              )}
            </>
          )}
          <div className="flex flex-wrap items-center gap-x-4 border-t border-line pt-1">
            {text && (
              <button type="button" className="source-link text-left" onClick={() => edit(text)}>
                <Pencil size={14} />
                {l("Edit scope", "Sửa phạm vi", "修改範圍")}{" "}
                {evidenceQuestion(text).dates.join(" / ")}
              </button>
            )}
            {link(l("Close", "Đóng", "關閉"), () => setTurn(undefined))}
          </div>
        </section>
      )}
    </div>
  );
}
