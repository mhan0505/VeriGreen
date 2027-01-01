import { ArrowRight, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/product";
import type { Workspace } from "@/lib/product/contracts";
import {
  firstReviewReason,
  overviewStep,
  pageCounts,
  watchlistRows,
  type OverviewScope,
} from "@/lib/product/overview";
import { translate, type Locale } from "./messages";

export type OverviewAction =
  | "bond"
  | "upload"
  | "documents"
  | "reviews"
  | "findings"
  | "report"
  | "monitor"
  | "sample"
  | "pilot"
  | "data"
  | "claims"
  | "bonds";

type SharedProps = { workspace: Workspace; bondId: string; locale: Locale; disabled: boolean };
type OverviewProps = SharedProps &
  OverviewScope & {
    cutoff: string;
    source?: string;
    historyProblem?: boolean;
    onAction: (action: OverviewAction) => void;
  };

function labels(locale: Locale) {
  const l = (en: string, vi: string, zh: string) =>
    locale === "vi" ? vi : locale === "zh" ? zh : en;
  const t = (key: string) => translate(locale, key);
  const language = { en: "en-GB", vi: "vi-VN", zh: "zh-HK" }[locale];
  const n = new Intl.NumberFormat(language).format;
  return {
    l,
    t,
    n,
    language,
    create: l("Create a bond", "Tạo trái phiếu", "新增債券"),
    issuerDocs: l("Issuer documents", "Tài liệu của tổ chức phát hành", "發行人文件"),
    claims: l("Claims in scope", "Phát biểu trong phạm vi", "範圍內的陳述"),
    page: (p: number) => l(`PDF p. ${n(p)}`, `PDF tr. ${n(p)}`, `PDF 第 ${n(p)} 頁`),
  };
}

function NextTask({
  scope,
  step,
}: {
  scope: OverviewProps;
  step: ReturnType<typeof overviewStep>;
}) {
  const { locale, workspace, documents, pending, findings, stale, disabled, onAction } = scope;
  const { l, n, t, create, page } = labels(locale);
  const upload = l("Upload source PDF", "Tải PDF nguồn lên", "上載來源 PDF");
  const report = l("Prepare report", "Chuẩn bị báo cáo", "準備報告");
  const viewFindings = l("View findings", "Xem phát hiện", "查看分析發現");
  const openDocuments = l("Open documents", "Mở tài liệu", "開啟文件");
  const action = (id: OverviewAction, label: string, secondary = false) => (
    <Button
      variant={secondary ? "ghost" : "primary"}
      disabled={disabled}
      onClick={() => onAction(id)}
      data-overview-action={id}
      className="max-sm:w-full"
    >
      {label}
      {!secondary && <ArrowRight size={16} aria-hidden />}
    </Button>
  );
  const title = "text-xl font-semibold tracking-tight sm:text-2xl";
  const actions = "flex w-full flex-wrap items-center gap-2";
  switch (step) {
    case "empty":
    case "monitor":
      return (
        <>
          <h3 className={title}>
            {step === "empty"
              ? l("No bonds yet", "Chưa có trái phiếu", "尚未新增債券")
              : l(
                  "Continue your SLL & ESG review",
                  "Tiếp tục rà soát hồ sơ SLL & ESG",
                  "繼續覆核 SLL 及 ESG 記錄",
                )}
          </h3>
          <p className="text-muted">
            {step === "empty"
              ? l(
                  "Add the issuer and bond, then upload the first disclosure.",
                  "Thêm tổ chức phát hành và trái phiếu, sau đó tải bản công bố đầu tiên lên.",
                  "新增發行人及債券，然後上載首份披露文件。",
                )
              : l(
                  "You can review your monitoring records without adding a bond.",
                  "Bạn có thể xem hồ sơ giám sát mà không cần tạo trái phiếu.",
                  "你可以直接查看監察記錄，毋須新增債券。",
                )}
          </p>
          <div className={actions}>
            {step === "monitor" &&
              action("monitor", l("Open SLL & ESG", "Mở SLL & ESG", "開啟 SLL 及 ESG"))}
            {action("bond", create, step === "monitor")}
            {step === "empty" && action("data", t("Import records (.json)"), true)}
          </div>
        </>
      );
    case "upload":
      return (
        <>
          <h3 className={title}>
            {l("Add the first disclosure", "Thêm bản công bố đầu tiên", "新增首份披露文件")}
          </h3>
          <p className="text-muted">
            {l(
              "There are no source documents in this scope yet.",
              "Chưa có tài liệu nguồn trong phạm vi này.",
              "此範圍內尚無來源文件。",
            )}
          </p>
          {action("upload", upload)}
        </>
      );
    case "sources":
    case "capture": {
      const counts = pageCounts(documents);
      const text = `${n(counts.withText)}/${n(counts.total)}`;
      return (
        <>
          <h3 className={title}>
            {step === "sources"
              ? l("Review existing documents", "Xem tài liệu đã có", "查閱現有文件")
              : l("Capture the first claim", "Ghi nhận phát biểu đầu tiên", "擷取首項陳述")}
          </h3>
          <p className="text-muted">
            {step === "sources"
              ? l(
                  "You only need to identify a bond when recording a bond-level claim.",
                  "Chỉ cần xác định trái phiếu khi ghi nhận phát biểu ở cấp trái phiếu.",
                  "只有在記錄個別債券層面的陳述時，才需要指明債券。",
                )
              : l(
                  "Select a passage in a source document. For scanned pages, preview the OCR text first.",
                  "Chọn một đoạn trong tài liệu nguồn. Với trang quét, hãy xem trước văn bản OCR.",
                  "在來源文件中選取段落。如屬掃描頁面，請先預覽 OCR 文字。",
                )}
          </p>
          <p className="text-sm">
            {l(
              `Pages with text: ${text}. To check: ${n(counts.toCheck)}.`,
              `Trang có văn bản: ${text}. Cần kiểm tra: ${n(counts.toCheck)}.`,
              `有文字的頁面：${text}。待核對頁面：${n(counts.toCheck)}。`,
            )}{" "}
            {counts.ocrReview > 0 &&
              l(
                `OCR pages to check: ${n(counts.ocrReview)}.`,
                `Trang OCR cần kiểm tra: ${n(counts.ocrReview)}.`,
                `待核對的 OCR 頁面：${n(counts.ocrReview)}。`,
              )}
          </p>
          <div className={actions}>
            {action("documents", openDocuments)}
            {step === "sources" ? action("bond", create, true) : action("upload", upload, true)}
          </div>
        </>
      );
    }
    case "review": {
      const first = pending[0];
      const reason = firstReviewReason(workspace, first);
      const citation = workspace.evidence.find((item) => item.id === first.evidenceIds[0]);
      const document = documents.find((doc) => doc.id === citation?.documentId);
      const count = n(pending.length);
      return (
        <>
          <h3 className={title}>
            {l(
              pending.length === 1 ? "1 claim needs review" : `${count} claims need review`,
              `${count} phát biểu cần rà soát`,
              `${count} 項陳述待覆核`,
            )}
          </h3>
          <div className="space-y-2">
            <p className="font-medium">{first.text}</p>
            <p className="text-sm text-muted">
              {
                {
                  pending: l("Pending human review", "Chưa duyệt", "待人手覆核"),
                  insufficient: l("Insufficient evidence", "Chưa đủ bằng chứng", "證據不足"),
                  alert: l(
                    "An alert remains open for this claim.",
                    "Phát biểu này vẫn còn cảnh báo cần xử lý.",
                    "此項陳述仍有待處理的警示。",
                  ),
                }[reason]
              }
            </p>
            {stale && findings !== null && (
              <p className="text-sm text-amber-300">
                {l(
                  "The comparison is out of date.",
                  "Kết quả so sánh không còn mới.",
                  "比對結果已過時。",
                )}
              </p>
            )}
          </div>
          <div className={actions}>
            {action("reviews", l("Open review queue", "Mở hàng chờ rà soát", "開啟覆核清單"))}
            {reason === "alert" && action("findings", viewFindings, true)}
          </div>
          {citation && document && (
            <figure className="mt-2 space-y-2">
              <figcaption className="text-sm text-muted">
                {document.title} · {page(citation.page)}
              </figcaption>
              <blockquote className="whitespace-pre-wrap leading-relaxed">
                {citation.quote}
              </blockquote>
            </figure>
          )}
        </>
      );
    }
    case "compare":
    case "refresh":
      return (
        <>
          <h3 className={title}>
            {step === "refresh"
              ? l("The comparison is out of date", "Cần cập nhật kết quả so sánh", "比對結果已過時")
              : l("Compare the disclosures", "So sánh các bản công bố", "比對披露文件")}
          </h3>
          <p className="text-muted">
            {step === "refresh"
              ? l(
                  "Check the scope and cutoff before comparing again. You can still prepare a local report.",
                  "Kiểm tra phạm vi và ngày chốt trước khi so sánh lại. Bạn vẫn có thể lập báo cáo cục bộ.",
                  "再次比對前，請核對範圍及截止日期。你仍可在本機準備報告。",
                )
              : l(
                  "No comparison is available yet. You can also prepare a report from the cited claims.",
                  "Chưa có kết quả so sánh. Bạn cũng có thể lập báo cáo từ các phát biểu có trích dẫn.",
                  "尚無比對結果。你也可以用附有引文的陳述準備報告。",
                )}
          </p>
          <div className={actions}>
            {action("findings", l("View analysis scope", "Xem phạm vi phân tích", "查看分析範圍"))}
            {action("report", report, true)}
          </div>
        </>
      );
    case "findings":
    case "report":
      return (
        <>
          <h3 className={title}>
            {step === "findings"
              ? l(
                  "Check the findings against the sources",
                  "Đối chiếu phát hiện với tài liệu nguồn",
                  "對照來源核查分析發現",
                )
              : l(
                  "The comparison returned no findings",
                  "Lần so sánh này không có phát hiện",
                  "本次比對沒有發現",
                )}
          </h3>
          <p className="text-muted">
            {step === "findings"
              ? l(
                  "Review the cited pages and decide what to ask the issuer.",
                  "Xem các trang trích dẫn và chọn câu hỏi cho tổ chức phát hành.",
                  "查閱引文所在頁面，再決定向發行人查詢甚麼。",
                )
              : l(
                  "Check the claims and citations to include in your report.",
                  "Kiểm tra các phát biểu và trích dẫn cần đưa vào báo cáo.",
                  "核對要納入報告的陳述及引文。",
                )}
          </p>
          {step === "findings" ? action("findings", viewFindings) : action("report", report)}
        </>
      );
  }
}

export function WorkspaceOverview(props: OverviewProps) {
  const {
    workspace,
    bondId,
    locale,
    disabled,
    documents,
    claims,
    pending,
    findings,
    stale,
    cutoff,
    onAction,
  } = props;
  const { l, t, n, language, issuerDocs, claims: claimsLabel } = labels(locale);
  const bond = workspace.bonds.find((row) => row.id === bondId);
  const issuer = workspace.issuers.find((row) => row.id === bond?.issuerId);
  const step = overviewStep(props);
  const empty = step === "empty" || step === "monitor";
  const date = cutoff
    ? new Date(`${cutoff}T00:00:00Z`).toLocaleDateString(language, {
        dateStyle: locale === "vi" ? "short" : "medium",
        timeZone: "UTC",
      })
    : l("No cutoff", "Không giới hạn ngày", "不設截止日期");
  const totals: [OverviewAction, string, string][] = [
    [
      "documents",
      bond ? issuerDocs : l("Source documents", "Tài liệu nguồn", "來源文件"),
      n(documents.length),
    ],
    ["claims", claimsLabel, n(claims.length)],
    ["reviews", t("Review queue"), n(pending.length)],
  ];
  const countLink = (id: OverviewAction, label: string, value: string) => (
    <button
      type="button"
      key={id}
      disabled={disabled}
      onClick={() => onAction(id)}
      className="group flex min-h-11 w-full items-center justify-between gap-3 rounded-md py-2 text-left text-sm enabled:hover:bg-surface-2 disabled:opacity-50"
    >
      <span className="text-accent underline-offset-4 group-hover:underline">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </button>
  );
  const examples = (
    <div className="flex flex-wrap gap-x-5">
      <button
        type="button"
        className="source-link disabled:opacity-50"
        disabled={disabled}
        onClick={() => onAction("sample")}
      >
        {t("Explore AAHK example")}
      </button>
      <button
        type="button"
        className="source-link disabled:opacity-50"
        disabled={disabled}
        onClick={() => onAction("pilot")}
      >
        {t("Open 3 PDFs")}
      </button>
    </div>
  );
  const exampleTitle = l(
    "Practice with public disclosures",
    "Thực hành với tài liệu công khai",
    "使用公開披露文件練習",
  );
  return (
    <div className="min-w-0 space-y-8 py-4 tabular-nums" data-workspace-overview="">
      {!!workspace.bonds.length && (
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
          <div className="min-w-0">
            <h3 className="text-lg font-semibold">
              {bond?.name ?? `${t("All bonds")} (${n(workspace.bonds.length)})`}
            </h3>
            {issuer && <p className="mt-1 text-sm text-muted">{issuer.legalName}</p>}
          </div>
          <Button
            variant="ghost"
            className="px-0"
            disabled={disabled}
            onClick={() => onAction("bonds")}
          >
            {l("Choose a bond", "Chọn trái phiếu", "選擇債券")}
            <ChevronRight size={16} aria-hidden />
          </Button>
        </div>
      )}
      <div className="grid min-w-0 gap-8 md:grid-cols-3 md:gap-10">
        <section className="flex min-w-0 max-w-prose flex-col items-start gap-4 md:col-span-2">
          <NextTask scope={props} step={step} />
        </section>
        {empty ? (
          <section className="min-w-0">
            <h3 className="font-semibold">{exampleTitle}</h3>
            {examples}
            {step === "monitor" && (
              <Button
                variant="ghost"
                className="px-0"
                disabled={disabled}
                onClick={() => onAction("data")}
              >
                {t("Import records (.json)")}
              </Button>
            )}
          </section>
        ) : (
          <section className="min-w-0">
            <h3 className="mb-2 font-semibold">
              {l("Review scope", "Phạm vi rà soát", "覆核範圍")}
            </h3>
            {totals.map(([id, label, value]) => countLink(id, label, value))}
            <h3 className="mt-5 font-semibold">
              {l("Workspace analysis", "Phân tích toàn bộ hồ sơ", "工作區整體分析")}
            </h3>
            {countLink(
              "findings",
              stale && findings !== null
                ? l("Previous findings", "Phát hiện lần trước", "上次分析發現")
                : t("Findings"),
              findings === null ? props.historyProblem ? t("Analysis history unavailable") : l("No analysis", "Chưa phân tích", "尚未分析") : n(findings),
            )}
            {props.source && <p className="text-sm text-muted">{t(props.source === "http" ? "live graph service" : "approved replay file")}</p>}
            {findings !== null && (
              <p className="text-sm text-muted">
                {cutoff ? (
                  <>
                    {l("Cutoff", "Ngày chốt", "截止日期")}: <time dateTime={cutoff}>{date}</time>
                  </>
                ) : (
                  date
                )}
              </p>
            )}
          </section>
        )}
      </div>
      {!empty && (
        <details className="text-sm text-muted">
          <summary className="w-fit font-medium">{exampleTitle}</summary>
          {examples}
        </details>
      )}
    </div>
  );
}

export function BondWatchlist({
  workspace,
  bondId,
  locale,
  disabled,
  onChoose,
  onAdd,
}: SharedProps & {
  onChoose: (id: string) => void;
  onAdd: () => void;
}) {
  const { l, n, t, create, page, issuerDocs, claims } = labels(locale);
  const rows = watchlistRows(workspace);
  const suggested = l("Suggested links", "Liên kết đề xuất", "建議連結");
  const confirmed = l("Confirmed links", "Liên kết đã xác nhận", "已確認連結");
  return (
    <div className="space-y-4 py-4 tabular-nums" data-bond-watchlist="">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {rows.length ? (
          <Button
            variant={bondId === "all" ? "secondary" : "ghost"}
            aria-pressed={bondId === "all"}
            disabled={disabled}
            onClick={() => onChoose("all")}
          >
            {t("All bonds")} ({n(rows.length)})
          </Button>
        ) : (
          <p>
            {l(
              "No bonds yet. Add a bond to start tracking its disclosures.",
              "Chưa có trái phiếu. Hãy tạo trái phiếu để theo dõi các bản công bố.",
              "尚未新增債券。新增債券後便可追蹤相關披露。",
            )}
          </p>
        )}
        <Button variant="primary" disabled={disabled} onClick={onAdd}>
          <Plus size={16} aria-hidden />
          {create}
        </Button>
      </div>
      {!!rows.length && (
        <p className="max-w-prose text-sm text-muted">
          {l(
            "Documents from the same issuer can cover several bonds. Check the cited passage before relying on a suggested link.",
            "Tài liệu của cùng tổ chức phát hành có thể đề cập đến nhiều trái phiếu. Hãy kiểm tra trích dẫn trước khi dùng liên kết đề xuất.",
            "同一發行人的文件可能涵蓋多隻債券。採用建議連結前，請先核對引文。",
          )}
        </p>
      )}
      <ul className="divide-y divide-line">
        {rows.map((row) => {
          const { bond } = row;
          const selected = bond.id === bondId;
          const identityConfirmed = bond.identityStatus === "CONFIRMED";
          return (
            <li
              key={bond.id}
              className="grid min-w-0 items-start gap-4 py-5 md:grid-cols-12 md:gap-5"
            >
              <div className="min-w-0 space-y-1 md:col-span-6">
                <h3 className="text-lg font-semibold leading-snug">{bond.name}</h3>
                <p>{row.issuer}</p>
                <p className="text-sm text-muted">
                  {bond.isin.trim() ? `ISIN: ${bond.isin}` : t("ISIN not recorded")}
                </p>
                <p className={identityConfirmed ? "text-sm" : "text-sm text-amber-300"}>
                  {identityConfirmed
                    ? l("Identity confirmed", "Đã xác nhận định danh", "已確認債券身分")
                    : l("Identity needs review", "Cần kiểm tra định danh", "債券身分待核對")}
                </p>
                <details className="text-sm text-muted">
                  <summary className="w-fit">
                    {l("Identification details", "Chi tiết định danh", "識別資料")}
                  </summary>
                  <p>
                    {l("Bond ID", "Mã trái phiếu", "債券編號")}: {bond.id}
                  </p>
                  {bond.identityNote && (
                    <p className="mt-2 whitespace-pre-wrap">{bond.identityNote}</p>
                  )}
                </details>
              </div>
              <div className="min-w-0 text-sm md:col-span-4">
                <dl className="space-y-1.5">
                  <div className="flex justify-between gap-3">
                    <dt>{issuerDocs}</dt>
                    <dd>{n(row.issuerDocs)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt>{claims}</dt>
                    <dd>{n(row.claims)}</dd>
                  </div>
                </dl>
                {(
                  [
                    [confirmed, row.confirmed],
                    [suggested, row.suggested],
                  ] as const
                ).map(([label, links]) =>
                  links.length ? (
                    <details key={label} className="mt-1">
                      <summary className="min-h-11 text-accent">
                        <span className="float-right text-fg">{n(links.length)}</span>
                        {label}
                      </summary>
                      {links.map((link) => (
                        <figure className="mb-4 space-y-2" key={link.id}>
                          <figcaption className="text-muted">
                            {link.title} · {page(link.page)}
                          </figcaption>
                          <blockquote className="whitespace-pre-wrap">{link.quote}</blockquote>
                        </figure>
                      ))}
                    </details>
                  ) : (
                    <p key={label} className="mt-1.5 flex justify-between gap-3 text-muted">
                      <span>{label}</span>
                      {n(0)}
                    </p>
                  ),
                )}
              </div>
              <Button
                aria-pressed={selected}
                variant={selected ? "secondary" : "ghost"}
                disabled={disabled}
                className="w-full px-2 md:col-span-2"
                onClick={() => onChoose(bond.id)}
              >
                {selected ? l("Selected", "Đang chọn", "已選擇") : l("Select", "Chọn", "選擇")}
                <span className="sr-only">{bond.name}</span>
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
