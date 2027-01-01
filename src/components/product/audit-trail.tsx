import { useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { Download } from "lucide-react";
import { Button, Panel, inputClass } from "@/components/ui/product";
import { authEnabled } from "@/lib/auth/client";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { resolveTenant } from "@/lib/product/tenant";
import {
  AUDIT_LIMIT, auditDecisions, auditNotes, auditPage, auditSources, type AuditAction, type AuditEntry,
} from "@/lib/product/audit";
import type { Evidence, Workspace } from "@/lib/product/contracts";
import { evidenceText } from "@/lib/product/evidence-status";
import { monitorKey, restoreMonitor, type MonitorState } from "@/lib/product/monitoring";
import { displayInstant, monitorText } from "@/lib/product/monitor-copy";
import { translate, translateFinding, type Locale } from "./messages";

type Session = Map<string, string>;
type Props = {
  workspace: Workspace;
  locale: Locale;
  log: AuditEntry[];
  problem: boolean;
  onRetry: () => void;
  onExport: () => void;
  onOpen: (documentId: string, page: number, quote?: string) => void;
  session?: Session;
};

const localize = (locale: Locale) => (en: string, vi: string, zh: string) =>
  locale === "vi" ? vi : locale === "zh" ? zh : en;

// The desk owns the lifetime of this in-memory map. Never put review text in it.
function useSetting(session: Session, key: string) {
  const [, refresh] = useReducer(n => n + 1, 0);
  return [session.get(key), (value: string) => {
    session.set(key, value);
    refresh();
  }] as const;
}

function PagedList<T>({ items, name, locale, session, children }: {
  items: T[];
  name: "actions" | "evidence" | "decisions" | "notes";
  locale: Locale;
  session: Session;
  children: (item: T, index: number) => ReactNode;
}) {
  const [saved, setPage] = useSetting(session, `audit.page.${name}`);
  const { page, total, start, rows } = auditPage(items, saved);
  const t = (key: string) => translate(locale, key);
  return (
    <>
      {total > 1 && (
        <div data-audit-pages={name} className="flex flex-wrap items-center gap-2 py-2">
          <Button variant="ghost" disabled={page === 1} onClick={() => setPage(String(page - 1))}>{t("Previous page")}</Button>
          <label className="flex items-center gap-2">
            {t("Page")}
            <select className={`${inputClass} w-auto`} value={page} onChange={event => setPage(event.target.value)}>
              {Array.from({ length: total }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
            </select>
            / {total}
          </label>
          <Button variant="ghost" disabled={page === total} onClick={() => setPage(String(page + 1))}>{t("Next page")}</Button>
          <span role="status" className="text-muted">{start + 1}–{start + rows.length} / {items.length}</span>
        </div>
      )}
      <ol key={page} start={start + 1} className="divide-y divide-line">
        {rows.map(children)}
      </ol>
    </>
  );
}

function Disclosure({ session, name, children }: { session: Session; name: string; children: ReactNode }) {
  const key = `audit.open.${name}`;
  return (
    <details open={session.has(key)} onToggle={event => {
      if (event.currentTarget.open) session.set(key, "1");
      else session.delete(key);
    }}>{children}</details>
  );
}

const actions = {
  "workspace.import": ["Workspace imported", "Đã nhập hồ sơ", "已匯入工作區"],
  "workspace.export": ["Workspace export requested", "Đã yêu cầu xuất hồ sơ", "已要求匯出工作區"],
  "document.import": ["Document imported", "Đã nhập tài liệu", "已匯入文件"],
  "document.update": ["Document details updated", "Đã sửa thông tin tài liệu", "已更新文件資料"],
  "document.link": ["Document link recorded", "Đã ghi liên kết tài liệu", "已記錄文件關聯"],
  "document.ocr": ["OCR text accepted", "Đã nhận văn bản OCR", "已接納 OCR 文字"],
  "claim.capture": ["Claim recorded", "Đã ghi phát biểu", "已記錄陳述"],
  "claim.extract": ["Claim extraction", "Trích xuất phát biểu", "擷取陳述"],
  "review.record": ["Review recorded", "Đã ghi quyết định", "已記錄覆核決定"],
  "analysis.run": ["Analysis run", "Lần phân tích", "執行分析"],
  "questions.export": ["Question export requested", "Đã yêu cầu xuất câu hỏi", "已要求匯出問題"],
  "report.generate": ["Report generated", "Đã tạo báo cáo", "已產生報告"],
  "agent.cycle": ["Monitoring cycle", "Chu kỳ giám sát", "監察週期"],
} satisfies Record<AuditAction, [string, string, string]>;

function Time({ at, locale }: { at: string; locale: Locale }) {
  return <time className="text-muted" dateTime={at}>{displayInstant(at, locale)}</time>;
}

function Actions({ log, problem, locale, onExport, session }: Required<Props>) {
  const l = localize(locale);
  const entries = log.slice(-AUDIT_LIMIT).reverse();
  const counts = new Map([
    ["documents", translate(locale, "Documents")], ["claims", translate(locale, "Claims")],
    ["findings", translate(locale, "Findings")], ["reviews", l("Reviews", "Quyết định", "覆核決定")],
    ["pages", l("Pages", "Số trang", "頁數")], ["page", l("Page", "Trang", "頁碼")],
    ["steps", l("Steps", "Số bước", "步驟數")], ["accepted", l("Accepted", "Đã nhận", "已接納")],
  ]);
  const ids = new Map([
    ["doc", l("Document", "Tài liệu", "文件")], ["claim", translate(locale, "Claim")],
    ["bond", l("Bond", "Trái phiếu", "債券")], ["link", l("Link", "Liên kết", "關聯")],
    ["finding", l("Finding", "Phát hiện", "分析發現")], ["run", translate(locale, "Run")],
    ["request", l("Request", "Yêu cầu", "請求")], ["cycle", l("Cycle", "Chu kỳ", "週期")],
    ["id", translate(locale, "Report")],
  ]);
  // Never print arbitrary detail text: older records may include unrecognised fields.
  function summary(detail: string) {
    const results: string[] = [];
    for (const token of detail.split(/\s+/)) {
      const [key, value] = token.split("=");
      if (!value) continue;
      if (ids.has(key) && /^[\w.:-]+$/.test(value)) results.push(`${ids.get(key)}: ${value}`);
      if (counts.has(key) && /^\d+$/.test(value)) results.push(`${counts.get(key)}: ${value}`);
      if (key === "confidence" && /^\d{1,3}$/.test(value)) results.push(`${evidenceText[locale].confidence}: ${value}%`);
      if (key === "decision" && /^(SUPPORTED|CONTRADICTED|UNVERIFIED|OUTDATED)$/.test(value)) {
        results.push(evidenceText[locale][value as Workspace["reviews"][number]["decision"]]);
      }
      if (key === "ok" && value === "false") results.push(l("Failed", "Thất bại", "失敗"));
      if (key === "ok" && value === "true") results.push(l("Completed", "Đã hoàn tất", "已完成"));
    }
    return results.join(" · ");
  }
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-prose space-y-1">
          <p className="font-medium" role="status">
            {entries.length > 0 ? `${l("Available actions", "Thao tác hiện có", "可查閱的操作")}: ${entries.length}`
              : problem ? l("Action history unavailable", "Chưa đọc được lịch sử thao tác", "暫時無法查閱操作記錄")
                : l("No actions recorded in this browser yet.", "Trình duyệt này chưa ghi thao tác nào.", "此瀏覽器尚未記錄任何操作。")}
          </p>
          <p className="text-muted">{l(
            `This browser keeps up to ${AUDIT_LIMIT} recent actions across workspaces. The JSON export contains only the available actions, without evidence versions or full reviews.`,
            `Trình duyệt này giữ tối đa ${AUDIT_LIMIT} thao tác gần nhất của các hồ sơ. Tệp JSON chỉ chứa thao tác hiện có, không kèm phiên bản bằng chứng hay nội dung duyệt đầy đủ.`,
            `此瀏覽器最多保留各工作區最近 ${AUDIT_LIMIT} 項操作。匯出的 JSON 只包含現有操作，不包括證據版本或完整覆核內容。`,
          )}</p>
        </div>
        {entries.length > 0 && <Button data-audit-export variant="primary" onClick={onExport}>
          <Download aria-hidden size={16} />{translate(locale, "Export audit log")} (JSON)
        </Button>}
      </div>
      <PagedList items={entries} name="actions" locale={locale} session={session}>
        {(entry, index) => (
          <li key={`${entry.id}:${index}`} data-audit-action={entry.action} className="grid min-w-0 gap-1 py-3 md:grid-cols-3 md:gap-4">
            <Time at={entry.at} locale={locale} />
            <div className="min-w-0 md:col-span-2">
              <p className="font-semibold">{l(...actions[entry.action])}</p>
              <p>{summary(entry.detail)}</p>
              <p className="text-xs text-muted">ID: <bdi>{entry.id}</bdi></p>
            </div>
          </li>
        )}
      </PagedList>
    </>
  );
}

type SourceProps = Pick<Required<Props>, "workspace" | "locale" | "onOpen" | "session">;

function Citation({ item, locale, onOpen }: Pick<Props, "locale" | "onOpen"> & { item: Evidence }) {
  const l = localize(locale);
  return (
    <div data-audit-citation={item.id}>
      <blockquote className="whitespace-pre-wrap" dir="auto">{item.quote}</blockquote>
      <button type="button" className="source-link max-w-full text-start" onClick={() => onOpen(item.documentId, item.page, item.quote)}>
        <span>{l("Open source", "Mở nguồn", "開啟來源")} · {evidenceText[locale].page(item.page)}<span className="sr-only"> · {item.id}</span></span>
      </button>
    </div>
  );
}

function Sources({ workspace, locale, onOpen, session }: SourceProps) {
  const l = localize(locale);
  const t = evidenceText[locale];
  const { documents, claims } = useMemo(() => auditSources(workspace), [workspace]);
  const bonds = new Map(workspace.bonds.map(bond => [bond.id, bond.name]));
  const linkStatus = {
    CONFIRMED: l("Confirmed", "Đã xác nhận", "已確認"),
    NEEDS_REVIEW: l("Needs review", "Cần rà soát", "須覆核"),
    REJECTED: l("Rejected", "Đã từ chối", "已拒絕"),
  };
  return (
    <>
      <p className="font-semibold">{l("No version history saved", "Chưa lưu lịch sử phiên bản", "尚未儲存版本記錄")}</p>
      <p className="mb-4 max-w-prose text-muted">{l(
        "These are the current workspace sources and their recorded dates. Earlier text and field changes cannot be recovered from the action log.",
        "Đây là các nguồn hiện có trong hồ sơ và thời điểm đã ghi nhận. Không thể khôi phục văn bản cũ hoặc thay đổi từng trường từ nhật ký thao tác.",
        "以下是工作區現有的來源及記錄時間。操作記錄無法還原舊有文字或各欄位的變更。",
      )}</p>
      {!documents.length && <p>{l("No documents in this workspace.", "Hồ sơ chưa có tài liệu.", "工作區暫無文件。")}</p>}
      <PagedList items={documents} name="evidence" locale={locale} session={session}>
        {({ doc, claims: linked, ocrPages, links, uncited }) => (
          <li key={doc.id} data-audit-document={doc.id} data-reader-claim={`audit:document:${doc.id}`} className="min-w-0 py-4">
            <h3 className="text-base font-semibold">{doc.title}</h3>
            <p>{l("Imported", "Đã nhập", "匯入時間")}: <Time at={doc.importedAt} locale={locale} /></p>
            <p className="text-muted">{doc.filename} · {translate(locale, "Claims")}: {linked.length} · {l("OCR pages", "Trang OCR", "OCR 頁數")}: {ocrPages.length}</p>
            <button type="button" className="source-link max-w-full text-start" onClick={() => onOpen(doc.id, doc.pages[0].number)}>
              <span>{l("Open document", "Mở tài liệu", "開啟文件")}<span className="sr-only"> · {doc.title}</span></span>
            </button>
            <Disclosure session={session} name={`document.${doc.id}`}>
              <summary className="min-h-11 py-3 font-medium">{l("File details, OCR and citations", "Thông tin tệp, OCR và trích dẫn", "檔案資料、OCR 及引文")}<span className="sr-only"> · {doc.title}</span></summary>
              <div className="space-y-4">
                <div className="text-muted">
                  <p>ID: <bdi>{doc.id}</bdi></p>
                  <p>SHA-256: <code>{doc.sha256}</code></p>
                  {doc.sourceUrl && <p>{doc.sourceUrl}</p>}
                </div>
                {ocrPages.map(({ number, ocr }) => ocr && (
                  <div key={number} data-audit-ocr={number}>
                    <p>{l("OCR text accepted", "Đã nhận văn bản OCR", "已接納 OCR 文字")} · <Time at={ocr.at} locale={locale} /></p>
                    <p>{ocr.engine} · {t.confidence}: {ocr.confidence}%{ocr.needsReview && ` · ${t.flagged}`}</p>
                    <button type="button" className="source-link" onClick={() => onOpen(doc.id, number)}>{t.page(number)} · {t.inspect}</button>
                  </div>
                ))}
                {links.map(link => (
                  <div key={link.id}>
                    <p className="font-medium">{l("Bond link", "Liên kết trái phiếu", "債券關聯")}: {bonds.get(link.bondId) ?? link.bondId} · {linkStatus[link.status]}</p>
                    <Citation item={link} locale={locale} onOpen={onOpen} />
                  </div>
                ))}
                {linked.map(claim => (
                  <div key={claim.id} data-audit-claim={claim.id} className="space-y-2">
                    <p className="font-semibold" dir="auto">{claim.text}</p>
                    <p>{t[claim.extractionMethod]} · {l("Created", "Đã tạo", "建立時間")}: <Time at={claim.createdAt} locale={locale} /></p>
                    <div className="text-muted">
                      <p>ID: <bdi>{claim.id}</bdi></p>
                      {claim.extractionAt && <p>{l("Extracted", "Đã trích xuất", "擷取時間")}: <Time at={claim.extractionAt} locale={locale} /></p>}
                      {claim.extractionModel && <p>{l("Model", "Mô hình", "模型")}: {claim.extractionModel}</p>}
                      {claim.extractionRunId && <p>{l("Run ID", "Mã lần chạy", "執行編號")}: {claim.extractionRunId}</p>}
                      {claim.extractionBatchId && <p>{l("Batch ID", "Mã lô", "批次編號")}: {claim.extractionBatchId}</p>}
                    </div>
                    {claims.get(claim.id)?.citations.map((item, index) => (
                      <Citation key={index} item={item} locale={locale} onOpen={onOpen} />
                    ))}
                  </div>
                ))}
                {uncited.length > 0 && <p className="font-medium">{l("Citations without a claim", "Trích dẫn chưa gắn với phát biểu", "未連結陳述的引文")}</p>}
                {uncited.map(item => <Citation key={item.id} item={item} locale={locale} onOpen={onOpen} />)}
              </div>
            </Disclosure>
          </li>
        )}
      </PagedList>
    </>
  );
}

function MonitorNotes({ locale, workspace, prefix, session }: Omit<SourceProps, "onOpen"> & { prefix: string }) {
  const l = localize(locale);
  const [state, setState] = useState<MonitorState | "failed">();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(monitorKey(prefix));
      setState(raw === null ? { entries: [], reviews: [] } : restoreMonitor(raw));
    } catch {
      setState("failed");
    }
  }, [prefix, attempt]);
  const notes = useMemo(() => typeof state === "object" ? auditNotes(workspace, state) : [], [workspace, state]);
  if (!state) return <p role="status">{monitorText(locale)("loading")}</p>;
  if (state === "failed") return (
    <div role="alert" className="space-y-2">
      <p>{l("Could not read SLL & ESG notes.", "Không đọc được ghi chú SLL & ESG.", "無法讀取 SLL 及 ESG 備註。")}</p>
      <Button onClick={() => setAttempt(n => n + 1)}>{l("Retry notes", "Tải lại ghi chú", "重新載入備註")}</Button>
    </div>
  );
  if (!notes.length) return <p className="text-muted">{l("No monitoring notes saved.", "Chưa lưu ghi chú giám sát.", "尚未儲存監察備註。")}</p>;
  return (
    <PagedList items={notes} name="notes" locale={locale} session={session}>
      {({ review, target }, index) => (
        <li key={index} data-audit-note className="space-y-1 py-4">
          <p className="font-medium">{target ? `${target.record.entity} · ${target.record.title}`
            : l("Original comparison unavailable", "Không xác định được bộ đối chiếu cũ", "原有比較資料無法確認")}</p>
          <p><Time at={review.at} locale={locale} /> · {l("Self-reported name", "Tên tự khai", "自行填報的姓名")}: <bdi>{review.reviewer}</bdi></p>
          <p dir="auto" className="whitespace-pre-wrap">{review.note}</p>
          <p className="text-xs text-muted">{l("Comparison ID", "Mã đối chiếu", "比較編號")}: {review.revision}</p>
        </li>
      )}
    </PagedList>
  );
}

function Decisions({ workspace, locale, onOpen, session }: SourceProps) {
  const l = localize(locale);
  const user = useCurrentUser();
  const tenant = resolveTenant({ authEnabled, user });
  const reviews = useMemo(() => auditDecisions(workspace), [workspace]);
  const { claims } = useMemo(() => auditSources(workspace), [workspace]);
  const titles = new Map(workspace.documents.map(doc => [doc.id, doc.title]));
  return (
    <>
      <h3 className="text-base font-semibold">{l("Claim and finding decisions", "Quyết định về phát biểu và phát hiện", "陳述及分析發現的覆核決定")} ({reviews.length})</h3>
      <p className="mb-3 max-w-prose text-muted">{reviews.length ? l(
        "All direct decisions in this workspace, newest first. A finding that inherits a claim decision has no separate review entry.",
        "Mọi quyết định trực tiếp trong hồ sơ, mới nhất trước. Phát hiện kế thừa quyết định từ phát biểu không có lần duyệt riêng.",
        "工作區內所有直接覆核決定按時間倒序排列。沿用陳述決定的分析發現沒有獨立的覆核記錄。",
      ) : l("No review decisions in this workspace.", "Hồ sơ chưa có quyết định rà soát.", "此工作區尚未有覆核決定。")}</p>
      <PagedList items={reviews} name="decisions" locale={locale} session={session}>
        {review => {
          const source = claims.get(review.claimId);
          return (
            <li key={review.id} data-audit-review={review.id} data-reader-claim={`audit:review:${review.id}`} className="min-w-0 space-y-2 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h4 className="font-semibold">{review.findingId ? l("Finding", "Phát hiện", "分析發現") : translate(locale, "Claim")} · {evidenceText[locale][review.decision]}</h4>
                <Time at={review.reviewedAt} locale={locale} />
              </div>
              <p className="text-muted">{l("Reviewer not recorded", "Chưa ghi nhận người duyệt", "未有記錄覆核人員")}</p>
              {review.findingId && <p>{l("Finding ID", "Mã phát hiện", "分析發現編號")}: <bdi>{review.findingId}</bdi></p>}
              {review.findingReason && <p>{l("Finding rationale", "Căn cứ phát hiện", "分析依據")}: {translateFinding(locale, review.findingReason)}</p>}
              <p>{translate(locale, "Claim")}: <bdi>{source?.claim.text ?? review.claimId}</bdi></p>
              <p className="whitespace-pre-wrap"><strong>{l("Reviewer’s reason", "Lý do của người duyệt", "覆核理由")}:</strong> <bdi>{review.reason}</bdi></p>
              <Disclosure session={session} name={`review.${review.id}`}>
                <summary className="min-h-11 py-3 font-medium">{l("Record IDs and current citations", "Mã bản ghi và trích dẫn hiện có", "記錄編號及現有引文")}<span className="sr-only"> · {review.id}</span></summary>
                <p className="text-muted">{l("Review ID", "Mã quyết định", "覆核編號")}: {review.id}</p>
                <p className="text-muted">{l("Claim ID", "Mã phát biểu", "陳述編號")}: {review.claimId}</p>
                {source && <p className="my-2 font-medium">{titles.get(source.claim.documentId)}</p>}
                {source?.citations.map((item, index) => <Citation key={index} item={item} locale={locale} onOpen={onOpen} />)}
              </Disclosure>
            </li>
          );
        }}
      </PagedList>
      <h3 className="mt-5 mb-2 text-base font-semibold">{l("SLL & ESG notes", "Ghi chú SLL & ESG", "SLL 及 ESG 備註")}</h3>
      {tenant.anonymous ? <p>{monitorText(locale)("anonymous")}</p>
        : <MonitorNotes key={tenant.tenantKey} prefix={tenant.storagePrefix} workspace={workspace} locale={locale} session={session} />}
    </>
  );
}

export function AuditTrail(props: Props) {
  const l = localize(props.locale);
  const [local] = useState(() => new Map<string, string>());
  const session = props.session ?? local;
  const [mode, setMode] = useSetting(session, "audit.mode");
  const modes = {
    actions: l("Actions", "Thao tác", "操作"),
    evidence: l("Evidence history", "Lịch sử bằng chứng", "證據記錄"),
    decisions: l("Reviewer decisions", "Quyết định rà soát", "覆核決定"),
  };
  return (
    <Panel data-audit-trail className="min-w-0 p-4 text-sm wrap-anywhere tabular-nums sm:p-5">
      {props.problem && (
        <div data-audit-problem role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-prose font-medium text-amber-300">{l(
            "This browser could not read or save the full action log. Some actions may be missing or unsaved. Review decisions are stored separately.",
            "Trình duyệt không đọc hoặc lưu được toàn bộ nhật ký. Một số thao tác có thể bị thiếu hoặc chưa lưu. Quyết định rà soát được lưu riêng.",
            "此瀏覽器未能讀取或儲存完整的操作記錄。部分操作可能遺失或尚未儲存。覆核決定另行儲存。",
          )}</p>
          <Button data-audit-retry onClick={props.onRetry}>{l("Retry action log", "Thử lại nhật ký thao tác", "重試操作記錄")}</Button>
        </div>
      )}
      <Tabs.Root value={mode && Object.hasOwn(modes, mode) ? mode : "actions"} onValueChange={setMode} activationMode="manual">
        <Tabs.List aria-label={translate(props.locale, "Audit trail")} className="mb-5 flex flex-wrap gap-x-5 gap-y-1 border-b border-line">
          {Object.entries(modes).map(([mode, label]) => (
            <Tabs.Trigger key={mode} value={mode} data-audit-mode={mode} className="tab-trigger min-h-11 max-w-full text-start text-muted">{label}</Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="actions"><Actions {...props} session={session} /></Tabs.Content>
        <Tabs.Content value="evidence"><Sources {...props} session={session} /></Tabs.Content>
        <Tabs.Content value="decisions"><Decisions {...props} session={session} /></Tabs.Content>
      </Tabs.Root>
    </Panel>
  );
}
