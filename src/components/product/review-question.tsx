import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Pencil } from "lucide-react";
import { Button } from "@/components/ui/product";
import type { Claim, Evidence, Workspace } from "@/lib/product/contracts";
import type { HkexResults } from "@/lib/product/hkex";
import { comparisonTime } from "@/lib/product/comparisons";
import type { kpiSummary, monitoringSummary } from "@/lib/product/monitoring-summary";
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
    if (["queue", "alerts", "kpi"].includes(next.kind)) remember(undefined);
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
              {kind === "alerts" && <p className="text-muted">{l("This view uses saved disclosures. There is no last-visit baseline to identify new alerts.","Chỉ xét công bố đã lưu. Chưa có mốc lần xem trước để xác định cảnh báo mới.","此處只核對已存披露，沒有上次查閱的基準可識別新增警示。")}</p>}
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
