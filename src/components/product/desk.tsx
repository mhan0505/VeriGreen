import { createContext, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { locales, translate, translateFinding, type Locale } from "./messages";
import { QuickGuide } from "./quick-guide";
import { PassageHelper } from "./passage-helper";
import { pdfReaderHref } from "@/lib/product/links";
import { ocrConfidenceBand, ocrNeedsReview, ocrPdfPage, type OcrTable } from "@/lib/product/ocr";
import { authEnabled } from "@/lib/auth/client";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { resolveTenant } from "@/lib/product/tenant";
import {
  loadSchedule,
  markCycleCompleted,
  saveSchedule,
  scheduleStatus,
  setAutoRun,
  setCadence,
  shouldAutoRun,
  type ScheduleCadence,
  type ScheduleState,
} from "@/lib/product/schedule";
import {
  appendAuditEntry,
  auditExport,
  loadAuditLog,
  saveAuditLog,
  type AuditAction,
  type AuditEntry,
} from "@/lib/product/audit";
import { findingReview, findingScope, findingState, sortFindingsForTriage, validateAnalysisResult } from "@/lib/product/analysis";
import * as Tabs from "@radix-ui/react-tabs";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ExternalLink,
  FilePlus2,
  FileText,
  FolderOpen,
  Leaf,
  Link2,
  LoaderCircle,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  Badge,
  Button,
  Field,
  Input,
  Modal,
  Panel,
  Textarea,
  inputClass,
} from "@/components/ui/product";
import {
  SCHEMA_VERSION,
  claimBases,
  documentTypes,
  eventTypes,
  scopeLevels,
  type Bond,
  type Claim,
  type AnalysisFinding,
  type AnalysisResult,
  type Evidence,
  type ProductDocument,
  type Workspace,
} from "@/lib/product/contracts";
import { fileProvider, httpProvider } from "@/lib/product/provider";
import { parseRecordPack } from "@/lib/product/import";
import {
  createAnalysisRequest,
  emptyWorkspace,
  latestReview,
  newId,
  normalizeQuote,
  renderReport,
  validateWorkspace,
} from "@/lib/product/workspace";
import {
  configureStorageTenant,
  loadPdf,
  hasMatchingPdf,
  loadWorkspace,
  replaceWorkspace,
  saveWorkspace,
  appendExtractionRun,
  recordExtractionRun,
  listExtractionRuns,
  getCachedExtraction,
  putCachedExtraction,
  appendReport,
  listReports,
  appendAnalysis,
  listAnalyses,
  appendAgentCycle,
  deleteAnalysisRecord,
  type AnalysisRecord,
  type AgentCycleRecord,
  type ExtractionRun,
  type CachedExtraction,
  type ReportRecord,
} from "@/lib/product/storage";
import { readPdf } from "@/lib/product/pdf";
import {
  EXTRACTION_MAX_CHARS,
  EXTRACTION_MAX_PAGES,
  EXTRACTION_PAGE_CHAR_LIMIT,
  type ExtractedClaim,
} from "@/lib/product/extraction";
import {
  DEFAULT_BUDGET_USD,
  DEFAULT_EXTRACTION_MODEL,
  EXTRACTION_PRICE_ASSUMPTION,
  budgetAllows,
  classifyExtractionFailure,
  estimateBatch,
  estimateCostUsd,
  estimatePageTokens,
  extractionCacheKey,
  fitPagesToLimits,
  sha256Hex,
  type TokenUsage,
} from "@/lib/product/pipeline";
import {
  decimalChange,
  formatDecimalLocalized,
  workspaceReconciliation,
  type ReconciliationIssue,
} from "@/lib/product/reconcile";
import {
  REPORT_MAX_FINDINGS,
  REPORT_PROMPT_VERSION,
  reportInputHash,
  validateReportOutput,
  type ReportFindingInput,
} from "@/lib/product/report";

type View = "agent" | "documents" | "claims" | "reviews" | "findings" | "report";
type DialogName = "bond" | "upload" | "claim" | "metadata" | "link" | "export" | "extract" | null;

type PageStatus =
  | "QUEUED"
  | "RUNNING"
  | "COMPLETED"
  | "EMPTY"
  | "CACHED"
  | "FAILED"
  | "STOPPED"
  | "BUDGET_STOP";
type PageState = {
  status: PageStatus;
  accepted: number;
  rejected: number;
  rejectedByCode: Record<string, number>;
  message?: string;
  runId?: string;
  tokens?: TokenUsage;
  costUsd?: number;
  cached?: boolean;
};
type BatchStatus = "IDLE" | "RUNNING" | "COMPLETED" | "PARTIAL" | "FAILED" | "STOPPED";
type ServerInfo = {
  configured: boolean;
  model: string;
  promptVersion: string;
  rulesVersion: string;
  schemaVersion: string;
};
type ExtractResult = {
  error?: string;
  status?: number;
  timedOut?: boolean;
  model?: string;
  ms?: number;
  accepted?: ExtractedClaim[];
  rejected?: { code?: string; reason: string }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  promptVersion?: string;
  rulesVersion?: string;
  schemaVersion?: string;
};

const pageStatusLabel = (status: PageStatus) =>
  status === "BUDGET_STOP"
    ? "Budget stop"
    : status === "STOPPED"
      ? "Not run (stopped)"
      : status.charAt(0) + status.slice(1).toLowerCase();
const pretty = (value: string) => value.toLowerCase().replaceAll("_", " ");
const messageOf = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;
const field = (data: FormData, name: string) => String(data.get(name) ?? "").trim();

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const LocaleContext = createContext<Locale>("en");
const languageKey = "verigreen.language";
const guideKey = "verigreen.guide-seen";
async function restoredSnapshot(record: AnalysisRecord, workspace: Workspace) {
  const date = record.asOfDate === undefined
    ? /^run-dev-replay-(\d{4}-\d{2}-\d{2})$/.exec(record.requestId)?.[1]
    : record.asOfDate;
  // Reconstruct the same date-filtered, cited-pages-only input the graph saw.
  // A legacy live result with no recoverable cutoff cannot be treated as current.
  const request = createAnalysisRequest(workspace, date ?? null);
  const result = validateAnalysisResult(record.result, request.workspace);
  if (result.requestId !== record.requestId) throw new Error("Mismatched snapshot");
  const [inputHash, reviewHash] = await Promise.all([
    sha256Hex(stableJson(request.workspace)), sha256Hex(stableJson(workspace.reviews)),
  ]);
  return {
    date: date ?? "",
    analysis: { result, source: record.source, recordId: record.resultId, inputHash: record.inputHash },
    stale: date === undefined || record.inputHash !== inputHash ||
      (record.reviewHash !== undefined && record.reviewHash !== reviewHash),
  };
}

function ruleOfFinding(findingId: string): string {
  return /^F-([RG]\d+)-/.exec(findingId)?.[1] ?? "";
}

function graphEdgeForRule(rule: string): string {
  if (["R1", "R2", "R3", "G1", "G3"].includes(rule)) return "same metric · next period";
  if (rule === "G2") return "same metric · multiple scopes";
  if (rule === "G6") return "same metric · same period";
  if (rule === "G7") return "EVIDENCE_FOR → page text";
  if (rule === "G8") return "COMMITMENT vs REPORTED_ACTUAL";
  if (rule === "G5") return "PUBLISHES → Document";
  if (rule === "G4") return "missing EVIDENCE_FOR";
  if (rule === "R4") return "PROCEEDS_ALLOCATION (by date)";
  return "—";
}

function shortHash(hash: string): string {
  return hash.length > 22 ? `${hash.slice(0, 12)}…${hash.slice(-8)}` : hash;
}

/** SHA-256 of the normalised evidence quote; computed client-side on demand. */
function QuoteHash({ quote }: { quote: string }) {
  const [hash, setHash] = useState("");
  useEffect(() => {
    let active = true;
    sha256Hex(normalizeQuote(quote))
      .then((value) => {
        if (active) setHash(value);
      })
      .catch(() => {
        if (active) setHash("unavailable");
      });
    return () => {
      active = false;
    };
  }, [quote]);
  if (!hash) return <span className="text-muted">…</span>;
  return (
    <code title={hash} className="break-all font-mono text-[11px]">
      {shortHash(hash)}
    </code>
  );
}

/**
 * Per-request engine status. Every line is factual for this browser session:
 * a planner counts as connected only when the server reports a configured
 * model, the graph engine only after an HTTP result or an explicit check.
 */
function EngineStatusPanel({
  locale,
  agentPlannerReady,
  graphEngine,
  analysis,
  workspace,
  onCheck,
}: {
  locale: Locale;
  agentPlannerReady: boolean | null;
  graphEngine: "unknown" | "connected" | "unavailable";
  analysis: { result: AnalysisResult; source: string } | null;
  workspace: Workspace;
  onCheck: () => void;
}) {
  const t = (text: string) => translate(locale, text);
  const { verified, total } = useMemo(() => {
    let ok = 0;
    for (const item of workspace.evidence) {
      const doc = workspace.documents.find((entry) => entry.id === item.documentId);
      const page = doc?.pages.find((entry) => entry.number === item.page);
      if (page && normalizeQuote(page.text).includes(normalizeQuote(item.quote))) ok += 1;
    }
    return { verified: ok, total: workspace.evidence.length };
  }, [workspace.evidence, workspace.documents]);
  const claimsWithEvidence = workspace.claims.filter(
    (claim) =>
      claim.evidenceIds.length > 0 &&
      claim.evidenceIds.every((id) => workspace.evidence.some((item) => item.id === id)),
  ).length;
  const integrity =
    total === 0
      ? t("no evidence yet")
      : `${verified === total ? t("passed") : t("incomplete")} · ${verified}/${total} ${t("quotes verified on cited page")}`;
  const engine = analysis?.result.engine;
  const rows: { label: string; value: string }[] = [
    {
      label: t("Agent planner"),
      value:
        agentPlannerReady === null
          ? t("checking…")
          : agentPlannerReady
            ? t("connected")
            : t("not configured"),
    },
    {
      label: t("Graph engine"),
      value:
        graphEngine === "connected"
          ? t("connected")
          : graphEngine === "unavailable"
            ? t("unavailable")
            : t("not queried yet"),
    },
    {
      label: t("Evidence integrity"),
      value: `${integrity}${workspace.claims.length ? ` · ${claimsWithEvidence}/${workspace.claims.length} ${t("claims carry evidence")}` : ""}`,
    },
    {
      label: t("Findings source"),
      value: analysis
        ? analysis.source === "http"
          ? t("live analysis")
          : t("approved replay file")
        : t("no analysis yet"),
    },
  ];
  return (
    <Panel className="mb-4" data-engine-status>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-medium">{t("Engine status")}</h3>
        <Button onClick={onCheck}>
          <Search size={14} />
          {t("Check graph connection")}
        </Button>
      </div>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-3 rounded-md border border-line bg-bg px-3 py-2"
          >
            <dt className="text-muted">{row.label}</dt>
            <dd className="text-right font-medium">{row.value}</dd>
          </div>
        ))}
      </dl>
      {engine && (
        <p className="mt-3 text-xs text-muted">
          {engine.name} {engine.version}
          {engine.genericApplied !== undefined &&
            ` · ${t("generic rules")}: ${engine.genericApplied ? t("active") : t("skipped for pinned replay")}`}
          {engine.graphNodes !== undefined &&
            ` · ${engine.graphNodes} ${t("nodes")} / ${engine.graphEdges ?? 0} ${t("edges")}`}
        </p>
      )}
    </Panel>
  );
}

/** Plain-language before/after view of a finding plus its audit trail. */
function FindingDetails({
  finding,
  claims,
  workspace,
  result,
  source,
  locale,
  onOpen,
}: {
  finding: AnalysisFinding;
  claims: Claim[];
  workspace: Workspace;
  result: AnalysisResult;
  source: string;
  locale: Locale;
  onOpen: (documentId: string, page: number) => void;
}) {
  const t = (text: string) => translate(locale, text);
  const rule = ruleOfFinding(finding.id);
  const ordered = [...claims].sort((left, right) => {
    const a = `${left.eventDate ?? ""}|${left.reportingPeriod ?? ""}|${left.id}`;
    const b = `${right.eventDate ?? ""}|${right.reportingPeriod ?? ""}|${right.id}`;
    return a < b ? -1 : a > b ? 1 : 0;
  });
  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  const sameMetric =
    !!first &&
    !!last &&
    first.metricName === last.metricName &&
    first.unit === last.unit &&
    first.scope === last.scope;
  // Exact decimal arithmetic for the displayed change: no binary floating
  // point, no locale-dependent parseFloat, and no precision loss on large
  // figures. Qualitative values yield null rather than NaN.
  const change = ordered.length > 1 && sameMetric && first && last
    ? decimalChange(first.valueRaw, last.valueRaw)
    : null;
  const delta = change?.delta ?? null;
  const formattedDelta = delta === null
    ? null
    : `${delta.startsWith("-") ? "" : "+"}${formatDecimalLocalized(delta, locale)}`;
  const formattedPercent = change?.percent
    ? `${change.percent.startsWith("-") ? "" : "+"}${formatDecimalLocalized(change.percent, locale)}`
    : null;
  const formatValue = (claim: Claim) => `${claim.valueRaw}${claim.unit ? ` ${claim.unit}` : ""}`;
  const state = findingState(workspace, finding);
  const conclusion =
    state.review?.decision === "SUPPORTED"
      ? `${t("Resolved")}: SUPPORTED`
      : state.review?.decision === "OUTDATED"
        ? `${t("Resolved")}: OUTDATED`
        : state.alertDecision === "YES"
      ? t("Contradiction — alert raised")
      : state.alertDecision === "NEEDS_REVIEW"
        ? t("Uncertain — human review required")
        : t("Status update — no alert");
  const decisions = workspace.reviews
    .filter((review) => review.findingId === finding.id || (!review.findingId && finding.claimIds.includes(review.claimId)))
    .sort((left, right) => (left.reviewedAt < right.reviewedAt ? -1 : left.reviewedAt > right.reviewedAt ? 1 : 0));
  const latest = decisions[decisions.length - 1];
  const lastClaim = last;
  const lastEvidence = lastClaim
    ? workspace.evidence.find((item) => lastClaim.evidenceIds.includes(item.id))
    : undefined;
  const engine = result.engine;
  const provider = source === "http" ? (engine?.name ?? "graph service") : t("approved replay file");

  return (
    <>
      {ordered.length > 0 && (
        <div
          className="mt-4 rounded-lg border border-line bg-surface-2 p-4"
          data-story
          data-explainable
          data-explain-kind="finding"
          data-explain-title={rule || finding.id}
        >
          <p className="text-xs font-medium uppercase tracking-wider text-muted">{t("Monitoring story")}</p>
          {ordered.length > 1 && sameMetric && first && last ? (
            <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">{t("Before")}</dt>
                <dd className="mt-0.5">
                  {first.eventDate ?? first.reportingPeriod} · {formatValue(first)} · {first.id}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("After")}</dt>
                <dd className="mt-0.5">
                  {last.eventDate ?? last.reportingPeriod} · {formatValue(last)} · {last.id}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("Change")}</dt>
                <dd className="mt-0.5">
                  {formattedDelta !== null
                    ? `${formattedDelta}${last.unit ? ` ${last.unit}` : ""}${formattedPercent !== null ? ` (${formattedPercent}%)` : ""}`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("Conclusion")}</dt>
                <dd className="mt-0.5">{conclusion}</dd>
              </div>
            </dl>
          ) : (
            <div className="mt-3 text-sm">
              <p className="text-xs text-muted">{t("Claims in this finding")}</p>
              <ul className="mt-1 flex flex-col gap-1">
                {ordered.map((claim) => (
                  <li key={claim.id} className="break-words">
                    {claim.eventDate ?? claim.reportingPeriod ?? claim.id} · {formatValue(claim)} ·{" "}
                    {claim.metricName || claim.id}
                  </li>
                ))}
              </ul>
              <p className="mt-2">
                <span className="text-xs text-muted">{t("Conclusion")}: </span>
                {conclusion}
              </p>
            </div>
          )}
          {ordered.length > 0 && (
            <ol className="mt-4 flex flex-wrap items-center gap-2 text-xs" aria-label={t("Timeline")}>
              {ordered.map((claim, index) => (
                <li key={claim.id} className="flex items-center gap-2">
                  {index > 0 && <span aria-hidden className="h-px w-6 bg-line" />}
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-bg px-2.5 py-1">
                    <span aria-hidden className="size-2 rounded-full bg-accent" />
                    {claim.eventDate ?? claim.reportingPeriod ?? claim.id} · {claim.id}
                  </span>
                </li>
              ))}
            </ol>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            {lastClaim && lastEvidence && (
              <Button onClick={() => onOpen(lastClaim.documentId, lastEvidence.page)}>
                <BookOpen size={14} />
                {t("Open cited page")}
              </Button>
            )}
            <p className="text-muted">
              {t("Handled by")}:{" "}
              {latest
                ? `${t(pretty(latest.decision))} · ${latest.reviewedAt.slice(0, 10)} · ${latest.reason}`
                : t("Pending human review")}
            </p>
          </div>
        </div>
      )}
      <details className="mt-4 rounded-lg border border-line bg-bg p-4" data-audit>
        <summary className="cursor-pointer text-sm font-medium">{t("Audit trail")}</summary>
        <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
          <div className="flex gap-2">
            <dt className="text-muted">{t("Rule")}:</dt>
            <dd>{rule || "-"} · {t(graphEdgeForRule(rule))}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted">{t("Request ID")}:</dt>
            <dd className="break-all font-mono">{result.requestId}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted">{t("Provider")}:</dt>
            <dd>{provider}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted">{t("Provider version")}:</dt>
            <dd>{engine ? `${engine.name} ${engine.version}` : "—"}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted">{t("Graph size")}:</dt>
            <dd>
              {engine && engine.graphNodes !== undefined
                ? `${engine.graphNodes} ${t("nodes")} / ${engine.graphEdges ?? 0} ${t("edges")}`
                : "—"}
            </dd>
          </div>
          {engine?.genericApplied !== undefined && (
            <div className="flex gap-2">
              <dt className="text-muted">{t("generic rules")}:</dt>
              <dd>{engine.genericApplied ? t("active") : t("skipped for pinned replay")}</dd>
            </div>
          )}
        </dl>
        <div className="mt-4 flex flex-col gap-3">
          {ordered.map((claim) => {
            const doc = workspace.documents.find((entry) => entry.id === claim.documentId);
            const claimEvidence = workspace.evidence.filter((item) => claim.evidenceIds.includes(item.id));
            const claimDecisions = workspace.reviews.filter((review) => review.claimId === claim.id);
            return (
              <div key={claim.id} className="rounded-md border border-line bg-surface-2 p-3 text-xs">
                <p className="font-medium">
                  {claim.id} · {doc?.title ?? claim.documentId}
                </p>
                <dl className="mt-2 grid gap-1 sm:grid-cols-2">
                  <div className="flex gap-2">
                    <dt className="text-muted">{t("PDF SHA-256")}:</dt>
                    <dd>
                      {doc ? (
                        <code title={doc.sha256} className="break-all font-mono text-[11px]">
                          {shortHash(doc.sha256)}
                        </code>
                      ) : (
                        "—"
                      )}
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="text-muted">{t("Imported")}:</dt>
                    <dd>{doc ? doc.importedAt.replace("T", " ").slice(0, 19) : "—"}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="text-muted">{t("Extraction model")}:</dt>
                    <dd>
                      {claim.extractionMethod === "LLM"
                        ? `${claim.extractionModel ?? "model not recorded"}${claim.extractionPromptVersion ? ` · ${t("Prompt version")} ${claim.extractionPromptVersion}` : ""}`
                        : t("manual capture")}
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="text-muted">{t("Human decision history")}:</dt>
                    <dd>
                      {claimDecisions.length
                        ? claimDecisions
                            .map((review) => `${t(pretty(review.decision))} · ${review.reviewedAt.slice(0, 10)} · ${review.reason}`)
                            .join(" | ")
                        : t("No human decision yet")}
                    </dd>
                  </div>
                </dl>
                {claimEvidence.map((item) => (
                  <div key={item.id} className="mt-2 flex flex-wrap gap-2 border-t border-line pt-2">
                    <span className="text-muted">
                      {t("Evidence quote")} · {item.documentId} p.{item.page} · {t("Quote SHA-256")}:
                    </span>
                    <QuoteHash quote={item.quote} />
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </details>
    </>
  );
}

export function ProductDesk() {
  const [locale, setLocale] = useState<Locale>("en");
  const [guide, setGuide] = useState<"ask" | "steps" | null>(null);
  const guideButton = useRef<HTMLButtonElement>(null);
  const runsLoadRef = useRef(0);
  const currentUser = useCurrentUser();
  // Auth is OFF by default (VITE_AUTH_ENABLED=false) → local tenant, unchanged
  // storage. When a deployment turns sign-in on, records are scoped per user.
  const tenant = useMemo(
    () => resolveTenant({ authEnabled, user: currentUser }),
    [currentUser],
  );
  const t = (text: string) => translate(locale, text);
  const countLabel = (count: number, singular: string, plural: string) =>
    t(count === 1 ? singular : plural);
  const statusLabel = (status: string) =>
    status === "SUPPORTED"
      ? t("Supported")
      : status === "CONTRADICTED"
        ? t("Contradicted")
        : status === "UNVERIFIED"
          ? t("Unverified")
          : status === "OUTDATED"
            ? t("Outdated")
            : status;
  const [workspace, setWorkspace] = useState<Workspace>(emptyWorkspace);
  const [ready, setReady] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [view, setView] = useState<View>("documents");
  const [bondId, setBondId] = useState("all");
  const [query, setQuery] = useState("");
  const [docId, setDocId] = useState<string | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [selection, setSelection] = useState("");
  const [dialog, setDialog] = useState<DialogName>(null);
  const [claimScope, setClaimScope] = useState<Claim["scope"]>("UNKNOWN");
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [ocrBusy, setOcrBusy] = useState("");
  const [ocrError, setOcrError] = useState("");
  const [ocrPreview, setOcrPreview] = useState<{
    documentId: string;
    page: number;
    text: string;
    confidence: number;
    engine: string;
    needsReview: boolean;
    tables: OcrTable[];
  } | null>(null);
  const [runs, setRuns] = useState<ExtractionRun[]>([]);
  const [extractPages, setExtractPages] = useState<number[]>([]);
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);
  const [extractError, setExtractError] = useState("");
  const [pageStates, setPageStates] = useState<Record<number, PageState>>({});
  const [batchId, setBatchId] = useState<string | null>(null);
  const [batchStatus, setBatchStatus] = useState<BatchStatus>("IDLE");
  const [budgetInput, setBudgetInput] = useState(String(DEFAULT_BUDGET_USD));
  const [cacheHits, setCacheHits] = useState<number[]>([]);
  const [planning, setPlanning] = useState(false);
  const [reportTitle, setReportTitle] = useState("Green bond disclosure review");
  const [reportAsOf, setReportAsOf] = useState("");
  const [reportSelection, setReportSelection] = useState<string[]>([]);
  const [reportOutput, setReportOutput] = useState<{
    markdown: string;
    model: string;
    promptVersion: string;
    schemaVersion: string;
    at: string;
    inputHash: string;
    tokens: TokenUsage;
    estimatedCostUsd: number;
  } | null>(null);
  const [reportHistory, setReportHistory] = useState<ReportRecord[]>([]);
  const [analysis, setAnalysis] = useState<{ result: AnalysisResult; source: string; recordId?: string; inputHash?: string } | null>(null);
  const [analysisStale, setAnalysisStale] = useState(false);
  const [graphConsent, setGraphConsent] = useState<boolean | null>(null);
  const graphConsentKey = tenant.storagePrefix + "verigreen.graph-consent.v1";
  const [consentDialog, setConsentDialog] = useState<"agent" | "analysis" | null>(null);
  const [storedAnalyses, setStoredAnalyses] = useState<AnalysisRecord[]>([]);
  const [returnView, setReturnView] = useState<View | null>(null);
  const [asOfDate, setAsOfDate] = useState("2025-12-31");
  const [agentGoal, setAgentGoal] = useState("Monitor this workspace for material allocation, impact and reporting changes.");
  const [agentSteps, setAgentSteps] = useState<{ label: string; state: "done" | "active" | "waiting" | "error" }[]>([]);
  const [agentLastRun, setAgentLastRun] = useState("");
  const [agentPlannerReady, setAgentPlannerReady] = useState<boolean | null>(null);
  const [schedule, setSchedule] = useState<ScheduleState>(() => ({
    cadence: "off",
    lastRunAt: null,
    configuredAt: "",
    autoRun: false,
  }));
  const cycleActive = useRef(false);
  const [runningCycle, setRunningCycle] = useState(false);
  // Load the audit log and schedule after mount: reading localStorage during
  // render would differ between the server HTML and the first client render.
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);
  const [graphEngine, setGraphEngine] = useState<"unknown" | "connected" | "unavailable">("unknown");

  useEffect(() => {
    try {
      const savedLanguage = localStorage.getItem(languageKey);
      if (savedLanguage === "en" || savedLanguage === "vi" || savedLanguage === "zh") setLocale(savedLanguage);
      const savedConsent = localStorage.getItem(graphConsentKey);
      setGraphConsent(savedConsent === "allowed" ? true : savedConsent === "declined" ? false : null);
      if (localStorage.getItem(guideKey) !== "1") setGuide("ask");
    } catch {
      setGraphConsent(null);
      setGuide("ask");
    }
    const savedSchedule = loadSchedule(tenant.storagePrefix);
    setSchedule(savedSchedule);
    setAgentLastRun(savedSchedule.lastRunAt ?? "");
    setAuditLog(loadAuditLog(tenant.storagePrefix));
  }, [graphConsentKey, tenant.storagePrefix]);

  useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-HK" : locale;
  }, [locale]);

  useEffect(() => {
    let active = true;
    fetch("/api/agent-plan")
      .then((response) => response.json())
      .then((result: { configured?: boolean }) => {
        if (active) setAgentPlannerReady(result.configured === true);
      })
      .catch(() => {
        if (active) setAgentPlannerReady(false);
      });
    return () => { active = false; };
  }, []);

  function chooseLanguage(value: Locale) {
    setLocale(value);
    try { localStorage.setItem(languageKey, value); } catch { /* Session preference still works. */ }
  }

  function closeGuide() {
    setGuide(null);
    try { localStorage.setItem(guideKey, "1"); } catch { /* Closing still works for this visit. */ }
    guideButton.current?.focus();
  }

  function changeGuideStep(step: number) {
    // Keep each highlighted agent control mounted before QuickGuide measures it.
    if (step >= 1 && step <= 3) setView("agent");
    if (step === 4) setView("findings");
    if (step >= 5) setView("claims");
  }

  useEffect(() => {
    let active = true;
    configureStorageTenant(tenant);
    setStorageReady(false);
    setAnalysis(null);
    setStoredAnalyses([]);
    setWorkspace(emptyWorkspace);
    setAgentSteps([]);
    setConsentDialog(null);
    if (tenant.anonymous) {
      // Sign-in is enabled but nobody is signed in: do not read a previous
      // user's records and do not pretend the workspace is empty.
      setWorkspace(emptyWorkspace);
      setStoredAnalyses([]);
      setAnalysis(null);
      setStorageReady(false);
      setReady(true);
      return () => { active = false; };
    }
    loadWorkspace()
      .then(async (saved) => {
        if (!active) return;
        if (saved) {
          setWorkspace(saved);
          const records = await listAnalyses(5).catch(() => []);
          if (!active) return;
          setStoredAnalyses(records);
          if (records[0]) {
            const snapshot = await restoredSnapshot(records[0], saved).catch(() => null);
            if (!active) return;
            if (snapshot) {
              setAsOfDate(snapshot.date);
              setAnalysis(snapshot.analysis);
              setAnalysisStale(snapshot.stale);
            }
          }
        }
        setStorageReady(true);
      })
      .catch((reason) => {
        if (active)
          setError(
            `${t("Cannot restore browser workspace:")} ${messageOf(reason, t("Something went wrong."))}. ${t("Existing data has not been overwritten.")}`,
          );
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
    // Re-scope storage whenever the tenant changes (sign-in/out or user switch).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant.tenantKey, tenant.anonymous]);

  const activeBond = workspace.bonds.find((bond) => bond.id === bondId);
  const documents = useMemo(
    () =>
      workspace.documents.filter(
        (doc) =>
          (!activeBond || doc.issuerId === activeBond.issuerId) &&
          `${doc.title} ${doc.publisher} ${doc.type}`.toLowerCase().includes(query.toLowerCase()),
      ),
    [workspace.documents, activeBond, query],
  );
  const currentDoc = workspace.documents.find((doc) => doc.id === docId);
  const currentPage = currentDoc?.pages.find((page) => page.number === pageNumber);
  const claims = workspace.claims.filter(    (claim) =>
      (!activeBond ||
        (claim.issuerId === activeBond.issuerId &&
          (!claim.bondId || claim.bondId === activeBond.id))) &&
      `${claim.text} ${claim.scopeDescription}`.toLowerCase().includes(query.toLowerCase()),
  );
  const pending = claims.filter((claim) => {
    const related = analysis?.result.findings.filter((finding) => finding.claimIds.includes(claim.id)) ?? [];
    if (related.length && related.every((finding) => findingReview(workspace, finding) && findingState(workspace, finding).alertDecision === "NO")) return false;
    if (related.some((finding) => findingState(workspace, finding).alertDecision !== "NO")) return true;
    const review = latestReview(workspace, claim);
    return !review || review.decision === "UNVERIFIED";
  });
  const reconciliation = useMemo(() => workspaceReconciliation(workspace), [workspace]);
  const budgetUsd = Number(budgetInput);
  const budgetValid = Number.isFinite(budgetUsd) && budgetUsd >= 0;
  const spentSoFar = Object.values(pageStates).reduce((sum, state) => sum + (state.costUsd ?? 0), 0);

  useEffect(() => {
    if (dialog !== "extract") return;
    let active = true;
    fetch("/api/extract")
      .then(async (response) => {
        if (!response.ok) throw new Error(t("The extraction service is not available right now."));
        const info = (await response.json()) as ServerInfo;
        if (active) setServerInfo(info);
      })
      .catch((reason) => {
        if (active) {
          setExtractError(messageOf(reason, t("Something went wrong.")));
          setPlanning(false);
        }
      });
    return () => {
      active = false;
    };
  }, [dialog]);

  // Cache identity check before any paid call: same page text, model, prompt
  // and rules means the page can be replayed from cache at no cost.
  useEffect(() => {
    if (dialog !== "extract" || !currentDoc || !serverInfo || batchStatus === "RUNNING") return;
    let active = true;
    setPlanning(true);
    (async () => {
      const hits: number[] = [];
      for (const number of extractPages) {
        const page = currentDoc.pages.find((row) => row.number === number);
        if (!page?.text.trim()) continue;
        const fitted = fitPagesToLimits([page]).pages[0].text;
        const pageHash = await sha256Hex(fitted);
        const key = extractionCacheKey({
          pageHash,
          model: serverInfo.model,
          promptVersion: serverInfo.promptVersion,
          rulesVersion: serverInfo.rulesVersion,
          schemaVersion: serverInfo.schemaVersion,
        });
        if (await getCachedExtraction(key)) hits.push(number);
      }
      if (active) {
        setCacheHits(hits);
        setPlanning(false);
      }
    })().catch(() => {
      if (active) {
        setCacheHits([]);
        setPlanning(false);
      }
    });
    return () => {
      active = false;
    };
  }, [dialog, currentDoc, serverInfo, extractPages, batchStatus]);

  const extractPlan = useMemo(() => {
    if (!currentDoc)
      return {
        selected: 0,
        cachedCount: 0,
        pending: [] as number[],
        chars: 0,
        estimate: estimateBatch([]),
      };
    const textPages = currentDoc.pages.filter((page) => page.text.trim());
    const selected = extractPages.filter((number) =>
      textPages.some((page) => page.number === number),
    );
    const pendingPages = selected.filter((number) => {
      const status = pageStates[number]?.status;
      return status !== "COMPLETED" && status !== "EMPTY" && status !== "CACHED";
    });
    const paidPages = pendingPages.filter((number) => !cacheHits.includes(number));
    const charsPerPage = paidPages.map((number) => {
      const page = textPages.find((row) => row.number === number)!;
      return fitPagesToLimits([page]).pages[0].text.length;
    });
    return {
      selected: selected.length,
      cachedCount: pendingPages.length - paidPages.length,
      pending: pendingPages,
      chars: charsPerPage.reduce((sum, chars) => sum + chars, 0),
      estimate: estimateBatch(charsPerPage),
    };
  }, [currentDoc, extractPages, pageStates, cacheHits]);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setPdfUrl(null);
    if (!currentDoc) return;
    if (currentDoc.pdfPath) {
      setPdfUrl(currentDoc.pdfPath);
      return;
    }
    loadPdf(currentDoc.id)
      .then((blob) => {
        if (active && blob) {
          objectUrl = URL.createObjectURL(blob);
          setPdfUrl(objectUrl);
        }
      })
      .catch(() => {
        if (active)
          setError(t("Cannot open the stored PDF. The extracted page text is still available."));
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [currentDoc]);

  const refreshRuns = async () => {
    const loadId = ++runsLoadRef.current;
    const documentId = currentDoc?.id;
    if (!documentId) {
      setRuns([]);
      return;
    }
    try {
      const rows = await listExtractionRuns(80);
      if (loadId === runsLoadRef.current) {
        setRuns(rows.filter((run) => run.documentId === documentId));
      }
    } catch {
      if (loadId === runsLoadRef.current) setRuns([]);
    }
  };

  async function persistRun(run: ExtractionRun) {
    await appendExtractionRun(run);
    if (currentDoc?.id === run.documentId) {
      setRuns((previous) => [
        run,
        ...previous.filter((item) => item.runId !== run.runId),
      ].slice(0, 80));
    }
  }

  useEffect(() => {
    void refreshRuns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDoc?.id]);

  async function commit(
    next: Workspace,
    pdf?: { documentId: string; file: Blob },
  ) {
    if (!storageReady)
      throw new Error(t("Local storage is unavailable. Reload before editing to protect existing data."));
    const checked = validateWorkspace(next);
    await saveWorkspace(checked, pdf);
    setWorkspace(checked);
    // Keep the previous result visible but mark it stale: the workspace no
    // longer matches the snapshot the analysis ran against. The user can
    // re-run or clear it; nothing is silently presented as current.
    if (analysis) setAnalysisStale(true);
  }

  /** Append an audit entry (ids and counts only, never page text). */
  function recordAudit(action: AuditAction, detail: string) {
    setAuditLog((current) => {
      const next = appendAuditEntry(current, { action, detail });
      saveAuditLog(next, tenant.storagePrefix);
      return next;
    });
  }

  async function perform<T>(label: string, action: () => Promise<T>): Promise<T | undefined> {
    setBusy(label);
    setError("");
    setNotice("");
    try {
      return await action();
    } catch (reason) {
      setError(messageOf(reason, t("Something went wrong.")));
    } finally {
      setBusy("");
    }
  }

  /** Run opt-in OCR on the current page; the result is shown for confirmation
   *  first and is never written into the workspace automatically. */
  async function runOcrOnCurrentPage() {
    if (!currentDoc || !pdfUrl || ocrBusy) return;
    setOcrError("");
    setOcrPreview(null);
    setOcrBusy(t("Running OCR on this device…"));
    try {
      const result = await ocrPdfPage(pdfUrl, pageNumber, setOcrBusy);
      if (!result.text.trim()) {
        setOcrError(t("OCR found no readable text on this page. Try a clearer scan or enter the passage manually."));
        return;
      }
      setOcrPreview({
        documentId: currentDoc.id,
        page: pageNumber,
        text: result.text,
        confidence: result.confidence,
        engine: result.engine,
        needsReview: ocrNeedsReview(result),
        tables: result.tables,
      });
    } catch (reason) {
      setOcrError(
        `${t("OCR could not run in this browser.")} ${messageOf(reason, t("Something went wrong."))}`,
      );
    } finally {
      setOcrBusy("");
    }
  }

  async function acceptOcrPreview() {
    if (!ocrPreview) return;
    const preview = ocrPreview;
    await perform(t("Saving OCR text…"), async () => {
      const next: Workspace = {
        ...workspace,
        documents: workspace.documents.map((doc) =>
          doc.id === preview.documentId
            ? {
                ...doc,
                pages: doc.pages.map((page) =>
                  page.number === preview.page
                    ? {
                        ...page,
                        text: preview.text,
                        ocr: {
                          engine: preview.engine,
                          confidence: preview.confidence,
                          at: new Date().toISOString(),
                          needsReview: preview.needsReview,
                        },
                      }
                    : page,
                ),
              }
            : doc,
        ),
      };
      await commit(next);
      setOcrPreview(null);
      recordAudit("document.ocr", `doc=${preview.documentId} page=${preview.page} confidence=${preview.confidence}`);
      setNotice(
        preview.needsReview
          ? t("OCR text saved with a review flag (low confidence). Check it against the PDF before capturing claims.")
          : t("OCR text saved. Check it against the PDF before capturing claims."),
      );
    });
  }

  async function importPilot() {
    await perform(t("Loading AAHK documents…"), async () => {
      const response = await fetch("/pilot/workspace.json");
      if (!response.ok) throw new Error(t("The pinned pilot package could not be loaded."));
      const pilot = validateWorkspace(await response.json());
      if (
        workspace.documents.some((doc) =>
          pilot.documents.some((item) => item.sha256 === doc.sha256),
        )
      )
        throw new Error(t("These pinned pilot documents are already in your library."));
      const allIds = [...workspace.issuers, ...workspace.bonds, ...workspace.documents].map(
        (row) => row.id,
      );
      if (
        [...pilot.issuers, ...pilot.bonds, ...pilot.documents].some((row) =>
          allIds.includes(row.id),
        )
      )
        throw new Error(t("Pilot IDs conflict with records already in this workspace."));
      await commit({
        ...workspace,
        issuers: [...workspace.issuers, ...pilot.issuers],
        bonds: [...workspace.bonds, ...pilot.bonds],
        documents: [...workspace.documents, ...pilot.documents],
      });
      recordAudit("workspace.import", `pack=pilot documents=${pilot.documents.length}`);
      setNotice(
        t("Three pinned AAHK PDFs added. Publication dates and bond applicability await review."),
      );
    });
  }

  async function importDevPack() {
    await perform(t("Loading the AAHK DEV package…"), async () => {
      const response = await fetch("/pilot/workspace.dev.json");
      if (!response.ok) throw new Error(t("The pinned AAHK DEV package could not be loaded."));
      const pack = validateWorkspace(await response.json());
      const legacyResponse = await fetch("/pilot/workspace.json");
      if (!legacyResponse.ok) throw new Error(t("The pinned legacy pilot could not be verified."));
      const legacyPilot = validateWorkspace(await legacyResponse.json());
      // Pinned PDFs are static release assets checked over HTTP by product QA.
      // Do not preflight them with HEAD here: a preview server that re-compresses
      // large PDFs turns each HEAD into a multi-second stall. The page text in
      // the pack still lets the reviewer work if a PDF link later fails.
      for (const doc of pack.documents) {
        if (!doc.pdfPath) throw new Error(`${t("Pinned PDF path is missing for")} ${doc.id}.`);
      }
      const currentRows = [
        ...workspace.issuers,
        ...workspace.bonds,
        ...workspace.documents,
        ...workspace.documentBondLinks,
        ...workspace.claims,
        ...workspace.evidence,
        ...workspace.reviews,
      ];
      const incomingRows = [
        ...pack.issuers,
        ...pack.bonds,
        ...pack.documents,
        ...pack.documentBondLinks,
        ...pack.claims,
        ...pack.evidence,
        ...pack.reviews,
      ];
      const matchesLegacyPilot = stableJson(workspace) === stableJson(legacyPilot);
      if (matchesLegacyPilot) {
        if (!storageReady)
          throw new Error(t("Local storage is unavailable. Reload before loading the DEV package."));
        await replaceWorkspace(pack);
        setWorkspace(pack);
        setAnalysis(null);
        setBondId(pack.bonds[0]?.id ?? "all");
        recordAudit("workspace.import", `pack=DEV documents=${pack.documents.length} claims=${pack.claims.length}`);
        setNotice(t("Loaded the AAHK DEV sample: 5 documents, 16 claims."));
        return;
      }
      const matchesExistingDevPack = stableJson(workspace) === stableJson(pack);
      if (matchesExistingDevPack) {
        setBondId(pack.bonds[0]?.id ?? "all");
        setNotice(t("The AAHK DEV sample is already loaded: 5 documents, 16 claims."));
        return;
      }
      if (incomingRows.some((row) => currentRows.some((existing) => existing.id === row.id))) {
        throw new Error(
          t("AAHK DEV record IDs already exist. Clear the duplicate pack before loading it again."),
        );
      }
      await commit({
        schemaVersion: pack.schemaVersion,
        issuers: [...workspace.issuers, ...pack.issuers],
        bonds: [...workspace.bonds, ...pack.bonds],
        documents: [...workspace.documents, ...pack.documents],
        documentBondLinks: [...workspace.documentBondLinks, ...pack.documentBondLinks],
        claims: [...workspace.claims, ...pack.claims],
        evidence: [...workspace.evidence, ...pack.evidence],
        reviews: [...workspace.reviews, ...pack.reviews],
      });
      setBondId(pack.bonds[0]?.id ?? "all");
      recordAudit("workspace.import", `pack=DEV documents=${pack.documents.length} claims=${pack.claims.length}`);
      setNotice(t("Loaded the AAHK DEV sample: 5 documents, 16 claims."));
    });
  }

  async function importRecords(file: File) {
    await perform(t("Importing records…"), async () => {
      const imported = parseRecordPack(await file.text());
      let missingPdfs = 0;
      const retainedPdfIds = new Set<string>();
      for (const doc of imported.documents) {
        if (doc.pdfPath) continue;
        if (await hasMatchingPdf(doc.id, doc.sha256)) retainedPdfIds.add(doc.id);
        else missingPdfs += 1;
      }
      if (!storageReady)
        throw new Error(t("Local storage is unavailable. Reload before restoring records."));
      await replaceWorkspace(imported, retainedPdfIds);
      setWorkspace(imported);
      setAnalysis(null);
      setBondId("all");
      setNotice(
        `${t("Imported")} ${imported.documents.length} ${t("documents")}, ${imported.claims.length} ${t("claims")}, ${imported.reviews.length} ${t("review decisions.")}${missingPdfs ? ` ${missingPdfs} ${t("documents have metadata only and need the original PDF to verify.")}` : ""}`,
      );
    });
  }

  function startOwnDocuments() {
    // A real review does not need the bundled AAHK fixture. Create the bond
    // identity first when the browser workspace is empty; after that the same
    // action can open the PDF importer directly.
    setDialog(workspace.bonds.length ? "upload" : "bond");
  }

  async function runAnalysis(keepAgentView = false, consentOverride = false) {
    const completedResult = await perform(t("Running graph analysis…"), async () => {
      // Sending workspace text to a graph service is opt-in. The approved DEV
      // replay file stays local and never leaves the browser.
      if (graphConsent !== true && !consentOverride) {
        setConsentDialog("analysis");
        throw new Error(t("Graph analysis needs your permission before any workspace text is sent. Nothing was sent."));
      }
      const request = createAnalysisRequest(workspace, asOfDate || null);
      const base = import.meta.env.VITE_ANALYSIS_URL ?? "http://127.0.0.1:8787";
      const replayFile =
        !asOfDate || asOfDate === "2025-12-31"
          ? "/pilot/analysis_result_dev.json"
          : `/pilot/analysis_result_dev_${asOfDate}.json`;
      let isPinnedDevReplay = false;
      if (["2025-12-31", "2024-09-01", "2023-01-15"].includes(request.asOfDate ?? "")) {
        try {
          const pinnedResponse = await fetch("/pilot/workspace.dev.json", {
            signal: AbortSignal.timeout(3000),
          });
          if (pinnedResponse.ok) {
            const pinnedWorkspace = validateWorkspace(await pinnedResponse.json());
            const pinnedRequest = createAnalysisRequest(pinnedWorkspace, request.asOfDate);
            isPinnedDevReplay = stableJson(request.workspace) === stableJson(pinnedRequest.workspace);
          }
        } catch {
          // A missing or invalid local pack disables file replay but leaves HTTP analysis available.
        }
      }
      if (isPinnedDevReplay) request.requestId = `run-dev-replay-${request.asOfDate}`;
      // The approved DEV replay is pinned and local; otherwise only the
      // consented graph service is contacted. The local replay file is tried
      // first for the pinned DEV fixtures so the demo never depends on a cold
      // serverless start; user data never falls back to a replay file.
      const providers = isPinnedDevReplay
        ? [fileProvider(replayFile), httpProvider(base)]
        : [httpProvider(base)];
      let lastError: unknown;
      for (const provider of providers) {
        const controller = new AbortController();
        // Hosted serverless cold starts can exceed a few seconds; allow up to
        // 20s for the live graph, keeping 3s only for the local replay read.
        const timeoutMs = provider.name === "http" ? 20_000 : 3_000;
        const timer = window.setTimeout(() => controller.abort(), timeoutMs);
        try {
          const providerRequest =
            provider.name === "file" && isPinnedDevReplay
              ? { ...request, requestId: `run-dev-replay-${request.asOfDate}` }
              : request;
          const result = await provider.analyze(providerRequest, controller.signal);
          if (result.requestId !== providerRequest.requestId)
            throw new Error(t("AnalysisResult.requestId does not match the current request."));
          const source = provider.name;
          setAnalysis({ result, source });
          if (source === "http") setGraphEngine("connected");
          setAnalysisStale(false);
          recordAudit("analysis.run", `request=${result.requestId} findings=${result.findings.length} source=${source}`);
          // Persist the result locally with a canonical workspace hash so a
          // reload restores the last analysis instead of dropping it.
          let savedId: string | null = null;
          try {
            const [inputHash, reviewHash] = await Promise.all([
              sha256Hex(stableJson(request.workspace)),
              sha256Hex(stableJson(workspace.reviews)),
            ]);
            const resultId = newId("analysis");
            await appendAnalysis({
              resultId,
              at: new Date().toISOString(),
              source,
              inputHash,
              reviewHash,
              asOfDate: request.asOfDate,
              requestId: result.requestId,
              result,
            });
            savedId = resultId;
            setAnalysis({ result, source, recordId: resultId, inputHash });
            setStoredAnalyses(await listAnalyses(5));
          } catch {
            // Local persistence failure must not hide a valid in-memory result.
          }
          if (!keepAgentView) setView("findings");
          setNotice(
            `${t("Analysis loaded from")} ${t(source === "http" ? "graph service" : "approved file")}.`,
          );
          return {
            savedId,
            engineVersion: result.engine?.version ?? null,
            findings: result.findings.length,
            needsReview: result.findings.filter((finding) => finding.alertDecision === "NEEDS_REVIEW").length,
            requestId: result.requestId,
            source,
          };
        } catch (reason) {
          lastError = reason;
        } finally {
          window.clearTimeout(timer);
        }
      }
      throw new Error(
        `${t("No analysis result yet: the graph is not ready. The manual workflow still works.")} ${messageOf(lastError, t("Something went wrong."))}`,
      );
    });
    return completedResult ?? null;
  }

  async function checkGraphConnection() {
    const base = import.meta.env.VITE_ANALYSIS_URL ?? "http://127.0.0.1:8787";
    try {
      const response = await fetch(`${base.replace(/\/$/, "")}/health`, {
        signal: AbortSignal.timeout(3000),
      });
      setGraphEngine(response.ok ? "connected" : "unavailable");
    } catch {
      setGraphEngine("unavailable");
    }
  }

  async function runAgentCycle(consentOverride = false, automatic = false) {
    if (cycleActive.current || busy || !storageReady) return;
    if (!workspace.documents.length) {
      setAgentSteps([{ label: t("No source is loaded. Add your bond and import a PDF before starting a monitoring cycle."), state: "waiting" }]);
      setError(t("The agent needs at least one source document. DEV sample is optional."));
      return;
    }
    if (!workspace.claims.length) {
      setAgentSteps([
        { label: t("Source inventory found documents but no source-backed claims."), state: "done" },
        { label: t("Capture a claim from a PDF page or use Extract with AI; no finding was created."), state: "waiting" },
      ]);
      setNotice(t("No claims are available yet. The agent will not infer findings from document text alone."));
      return;
    }
    if (!graphConsent && !consentOverride) {
      setConsentDialog("agent");
      return;
    }
    cycleActive.current = true;
    setRunningCycle(true);
    setError("");
    setView("agent");
    let succeeded = false;
    try {
      succeeded = Boolean(await executeCycle(consentOverride));
    } finally {
      cycleActive.current = false;
      setRunningCycle(false);
      if (succeeded) {
        const next = markCycleCompleted(schedule);
        setAgentLastRun(next.lastRunAt!);
        setSchedule(next);
        saveSchedule(next, tenant.storagePrefix);
      } else if (automatic || schedule.autoRun) {
        // Leave the cycle due, but never repeat a failed paid request every minute.
        const paused = setAutoRun(schedule, false);
        setSchedule(paused);
        saveSchedule(paused, tenant.storagePrefix);
        setNotice(t("Auto-run paused after a failed cycle. Check the error and retry manually."));
      }
    }
  }

  async function executeCycle(consentOverride: boolean) {
    setAgentSteps([{ label: t("Agent is planning this cycle with the configured model."), state: "active" }]);
    let planResponse: Response;
    try {
      planResponse = await fetch("/api/agent-plan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          objective: agentGoal,
          inventory: { documents: workspace.documents.length, claims: workspace.claims.length, evidence: workspace.evidence.length },
          replayDate: asOfDate || null,
        }),
        signal: AbortSignal.timeout(35_000),
      });
    } catch (reason) {
      const timedOut = reason instanceof Error && (reason.name === "TimeoutError" || reason.name === "AbortError");
      setAgentSteps([{ label: t("Agent planning is unavailable. No review cycle was started."), state: "error" }]);
      setError(
        timedOut
          ? t("Agent planning timed out. No review cycle was started.")
          : t("Agent planning is unavailable."),
      );
      return;
    }
    const planPayload = await planResponse.json().catch(() => ({})) as {
      error?: string;
      summary?: string;
      steps?: { tool: string; reason: string }[];
      model?: string;
    };
    if (!planResponse.ok || !planPayload.steps?.length) {
      setAgentSteps([{ label: t("Agent planning is unavailable. No review cycle was started."), state: "error" }]);
      setError(planPayload.error ?? t("Agent planning is unavailable."));
      return;
    }

    const completed: { label: string; state: "done" | "active" | "waiting" | "error" }[] = [
      { label: `${t("Agent plan")} · ${planPayload.summary ?? ""}`, state: "done" },
    ];
    let analysisSummary: Awaited<ReturnType<typeof runAnalysis>> = null;
    const recordedSteps: AgentCycleRecord["steps"] = [];
    for (const step of planPayload.steps) {
      if (step.tool === "source_inventory") {
        completed.push({ label: `${t("Source inventory checked:")} ${workspace.documents.length} ${t("documents")}, ${workspace.claims.length} ${t("claims")}, ${workspace.evidence.length} ${t("evidence records")}. ${step.reason}`, state: "done" });
        recordedSteps.push({ tool: step.tool, reason: step.reason, state: "done" });
      } else if (step.tool === "evidence_check") {
        const issueCount = [...reconciliation.values()].reduce((sum, issues) => sum + issues.filter((issue) => issue.severity === "REVIEW").length, 0);
        completed.push({ label: `${t("Evidence checks complete:")} ${workspace.evidence.length} ${t("evidence records")}; ${issueCount} ${t("items need source review")}. ${step.reason}`, state: "done" });
        recordedSteps.push({ tool: step.tool, reason: step.reason, state: "done" });
      } else if (step.tool === "temporal_compare") {
        completed.push({ label: t("Temporal graph comparison is running for the selected replay date."), state: "active" });
        setAgentSteps([...completed]);
        const result = await runAnalysis(true, consentOverride);
        if (result === null) {
          completed[completed.length - 1] = { label: t("Graph analysis is unavailable. Keep the source checks; no finding was created."), state: "error" };
          recordedSteps.push({ tool: step.tool, reason: step.reason, state: "error" });
          setAgentSteps([...completed]);
          break;
        }
        analysisSummary = result;
        completed[completed.length - 1] = { label: `${t("Graph analysis produced")} ${result.findings} ${t("findings")}. ${step.reason}`, state: "done" };
        recordedSteps.push({ tool: step.tool, reason: step.reason, state: "done" });
      } else if (step.tool === "human_handoff") {
        const needsReview = analysisSummary?.needsReview ?? 0;
        completed.push({ label: `${t("Human handoff prepared:")} ${needsReview} ${t("findings need human review")}. ${step.reason}`, state: needsReview ? "waiting" : "done" });
        recordedSteps.push({ tool: step.tool, reason: step.reason, state: needsReview ? "waiting" : "done" });
      }
      setAgentSteps([...completed]);
    }
    if (!planPayload.steps.some((step) => step.tool === "human_handoff")) {
      completed.push({ label: t("No review decision was made automatically. Open the review queue to resolve any flagged item."), state: "waiting" });
      recordedSteps.push({ tool: "human_handoff", reason: "Not emitted by planner; review remains manual.", state: "waiting" });
    }
    setAgentSteps(completed);
    setView("agent");
    // Keep the cycle in the local workspace. The model only planned; the
    // deterministic graph produced the findings and no review was decided here.
    try {
      await appendAgentCycle({
        cycleId: newId("cycle"),
        at: new Date().toISOString(),
        goal: agentGoal,
        replayDate: asOfDate || null,
        plannerModel: planPayload.model ?? null,
        summary: planPayload.summary ?? "",
        steps: recordedSteps,
        analysisResultId: analysisSummary?.savedId ?? null,
        analysisRequestId: analysisSummary?.requestId ?? null,
        source: analysisSummary?.source ?? null,
        engineVersion: analysisSummary?.engineVersion ?? null,
        findingCount: analysisSummary?.findings ?? 0,
        needsHumanReview: (analysisSummary?.needsReview ?? 0) > 0,
      });
    } catch {
      // A storage quota error must not turn a completed planner cycle into a crash.
    }
    return analysisSummary !== null && !recordedSteps.some((step) => step.state === "error");
  }

  useEffect(() => {
    if (!ready || !storageReady || !schedule.autoRun || busy || runningCycle || consentDialog || dialog) return;
    const tick = () => {
      const due = shouldAutoRun(schedule, {
        active: cycleActive.current,
        hasSources: workspace.documents.length > 0 && workspace.claims.length > 0,
        graphConsent: graphConsent === true,
      });
      if (!due) return;
      setNotice(t("Scheduled review cycle due — starting one bounded cycle."));
      void runAgentCycle(false, true);
    };
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
    // runAgentCycle closes over current workspace/goal; re-arm when those or
    // the schedule change. The timer only exists while this tab is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, storageReady, schedule, graphConsent, workspace, agentGoal, asOfDate, busy, runningCycle, consentDialog, dialog]);

  function openExtraction() {
    if (!currentDoc || !currentPage) return;
    setExtractPages([currentPage.number]);
    setPageStates({});
    setBatchId(null);
    setBatchStatus("IDLE");
    setExtractError("");
    setServerInfo(null);
    setCacheHits([]);
    setPlanning(true);
    setDialog("extract");
  }

  /**
   * Batch extraction: each selected page is one bounded call through
   * /api/extract (well within 6 pages / 6,000 chars per page / 20,000 total).
   * The model only proposes; quotes are re-checked server-side, every claim
   * lands in the review queue, and every page attempt is persisted as a run
   * snapshot. Cache hits cost nothing; the run stops before exceeding the
   * budget or on auth / rate-limit / timeout / missing-credit errors.
   */
  async function runExtractionBatch() {
    if (!currentDoc || !storageReady) return;
    const info = serverInfo;
    if (!info) throw new Error(t("The extraction service is not configured or not reachable yet."));
    if (!info.configured) throw new Error(t("No model key is configured on the server."));
    if (!budgetValid) throw new Error(t("Enter a budget of 0 or more US dollars."));

    const textPages = currentDoc.pages.filter((page) => page.text.trim());
    const selected = extractPages.filter((number) =>
      textPages.some((page) => page.number === number),
    );
    const pendingPages = selected.filter((number) => {
      const status = pageStates[number]?.status;
      return status !== "COMPLETED" && status !== "EMPTY" && status !== "CACHED";
    });
    if (!pendingPages.length) {
      setNotice(t("Every selected page is already finished or cached. Nothing was sent."));
      return;
    }

    const doc = currentDoc;
    const id = batchId ?? newId("batch");
    setBatchId(id);
    setBatchStatus("RUNNING");
    setExtractError("");

    const links = workspace.documentBondLinks.filter(
      (link) => link.documentId === doc.id && link.status !== "REJECTED",
    );
    const linked =
      links.find((link) => link.status === "CONFIRMED") ??
      links.find((link) => link.status === "NEEDS_REVIEW") ??
      undefined;
    const bond =
      (linked && workspace.bonds.find((row) => row.id === linked.bondId)) ||
      (bondId !== "all" &&
        workspace.bonds.find((row) => row.id === bondId && row.issuerId === doc.issuerId)) ||
      undefined;

    const updatePage = (number: number, state: PageState) =>
      setPageStates((previous) => ({ ...previous, [number]: state }));

    let nextWorkspace = workspace;
    let spent = 0;
    let stopped = false;
    let stopMessage = "";
    let failedCount = 0;
    let finishedCount = 0;
    let stoppedRemaining = false;

    const stopWith = (message: string) => {
      stopped = true;
      stopMessage = message;
      setExtractError(message);
    };

    for (let index = 0; index < pendingPages.length; index += 1) {
      const number = pendingPages[index];
      const page = textPages.find((row) => row.number === number)!;
      const fitted = fitPagesToLimits([page]);
      const pageText = fitted.pages[0].text;
      const pageHash = await sha256Hex(pageText);
      const cacheKey = extractionCacheKey({
        pageHash,
        model: info.model,
        promptVersion: info.promptVersion,
        rulesVersion: info.rulesVersion,
        schemaVersion: info.schemaVersion,
      });

      if (stopped || stoppedRemaining) {
        updatePage(number, {
          status: "STOPPED",
          accepted: 0,
          rejected: 0,
          rejectedByCode: {},
          message: stopMessage,
        });
        continue;
      }

      const estimate = estimatePageTokens(pageText.length);
      const estimateUsd = estimateCostUsd(estimate);
      if (!budgetAllows(budgetUsd, spent, estimateUsd)) {
        const message = `${t("Budget limit")} US$${budgetUsd.toFixed(5)} ${t("would be exceeded by page")} ${number} (${t("estimated")} US$${estimateUsd.toFixed(5)}; ${t("estimated spend so far")} US$${spent.toFixed(5)}). ${t("Raise the budget or deselect pages, then retry the unfinished pages.")}`;
        updatePage(number, {
          status: "BUDGET_STOP",
          accepted: 0,
          rejected: 0,
          rejectedByCode: {},
          message,
        });
        stopWith(message);
        stoppedRemaining = true;
        continue;
      }

      updatePage(number, {
        status: "RUNNING",
        accepted: 0,
        rejected: 0,
        rejectedByCode: {},
      });

      const existingKeys = new Set<string>();
      const existingIds = new Map<string, string>();
      for (const existing of nextWorkspace.claims) {
        if (existing.documentId !== doc.id) continue;
        for (const ref of existing.evidenceIds) {
          const ev = nextWorkspace.evidence.find((row) => row.id === ref);
          if (!ev) continue;
          const key = `${ev.page}::${normalizeQuote(ev.quote)}::${existing.eventType}`;
          existingKeys.add(key);
          existingIds.set(key, existing.id);
        }
      }

      // Cache hit: replay stored accepted claims without a paid call.
      const cached = await getCachedExtraction(cacheKey);
      if (cached) {
        const runId = newId("run");
        const at = new Date().toISOString();
        const evidenceRows: Workspace["evidence"] = [];
        const claimRows: Claim[] = [];
        const claimIds: string[] = [];
        for (const claim of cached.accepted) {
          const key = `${claim.page}::${normalizeQuote(claim.quote)}::${claim.eventType}`;
          const already = existingIds.get(key);
          if (already) {
            claimIds.push(already);
            continue;
          }
          if (claim.scope === "BOND" && !bond) continue;
          const evidenceId = newId("evidence");
          const claimId = newId("claim");
          evidenceRows.push({ id: evidenceId, documentId: doc.id, page: claim.page, quote: claim.quote });
          claimRows.push({
            id: claimId,
            issuerId: doc.issuerId,
            bondId: claim.scope === "BOND" && bond ? bond.id : null,
            documentId: doc.id,
            evidenceIds: [evidenceId],
            text: claim.text,
            eventType: claim.eventType,
            scope: claim.scope,
            scopeDescription: claim.scopeDescription,
            basis: claim.basis,
            eventDate: claim.eventDate,
            reportingPeriod: claim.reportingPeriod || doc.reportingPeriod,
            metricName: claim.metricName,
            valueRaw: claim.valueRaw,
            unit: claim.unit,
            createdAt: at,
            extractionMethod: "LLM",
            extractionModel: cached.model,
            extractionPromptVersion: cached.promptVersion,
            extractionAt: at,
            extractionTokens: cached.tokens,
            extractionUncertainty: claim.uncertainty ?? null,
            extractionRunId: runId,
            extractionBatchId: id,
          });
          existingKeys.add(key);
          existingIds.set(key, claimId);
          claimIds.push(claimId);
        }
        if (claimRows.length) {
          nextWorkspace = {
            ...nextWorkspace,
            claims: [...nextWorkspace.claims, ...claimRows],
            evidence: [...nextWorkspace.evidence, ...evidenceRows],
          };
          await commit(nextWorkspace);
        }
        const run = recordExtractionRun({
          runId,
          documentId: doc.id,
          documentTitle: doc.title,
          page: number,
          model: cached.model,
          httpStatus: 200,
          acceptedCount: cached.accepted.length,
          rejectedByCode: cached.rejectedByCode,
          tokens: { prompt: 0, completion: 0 },
          ms: 0,
          status: "CACHED",
          batchId: id,
          claimIds,
          documentSha256: doc.sha256,
          pageTextSha256: pageHash,
          pageChars: pageText.length,
          promptVersion: cached.promptVersion,
          rulesVersion: cached.rulesVersion,
          schemaVersion: cached.schemaVersion,
          graphVersion: null,
          estimatedCostUsd: 0,
          cacheKey,
        });
        await persistRun(run);
        const updatedCache: CachedExtraction = {
          ...cached,
          materializedClaimIds: Array.from(
            new Set([...(cached.materializedClaimIds ?? []), ...claimRows.map((row) => row.id)]),
          ),
        };
        await putCachedExtraction(updatedCache).catch(() => {});
        updatePage(number, {
          status: "CACHED",
          accepted: cached.accepted.length,
          rejected: cached.rejectedCount,
          rejectedByCode: cached.rejectedByCode,
          runId,
          tokens: { prompt: 0, completion: 0 },
          costUsd: 0,
          cached: true,
          message: "Replayed from cache; no paid call.",
        });
        finishedCount += 1;
        continue;
      }

      const startedAt = Date.now();
      let response: Response;
      try {
        response = await fetch("/api/extract", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            document: {
              title: doc.title,
              type: doc.type,
              publisher: doc.publisher,
              reportingPeriod: doc.reportingPeriod,
              pages: [{ number, text: pageText }],
            },
            bonds: bond ? [{ id: bond.id, name: bond.name }] : [],
          }),
        });
      } catch (reason) {
        const timedOut = reason instanceof Error && reason.name === "TimeoutError";
        const verdict = classifyExtractionFailure({
          error: messageOf(reason, t("Something went wrong.")),
          timedOut,
        });
        const run = recordExtractionRun({
          documentId: doc.id,
          documentTitle: doc.title,
          page: number,
          model: info.model,
          httpStatus: 0,
          error: verdict.message,
          acceptedCount: 0,
          ms: Date.now() - startedAt,
          status: "FAILED",
          batchId: id,
          documentSha256: doc.sha256,
          pageTextSha256: pageHash,
          pageChars: pageText.length,
          promptVersion: info.promptVersion,
          rulesVersion: info.rulesVersion,
          schemaVersion: info.schemaVersion,
          graphVersion: null,
          estimatedCostUsd: 0,
          cacheKey,
        });
         await persistRun(run);
        updatePage(number, {
          status: "FAILED",
          accepted: 0,
          rejected: 0,
          rejectedByCode: {},
          message: verdict.message,
          runId: run.runId,
          tokens: { prompt: 0, completion: 0 },
          costUsd: 0,
        });
        failedCount += 1;
        if (verdict.stop) {
          stopWith(verdict.message);
          stoppedRemaining = true;
        }
        continue;
      }
      const ms = Date.now() - startedAt;
      const result = (await response.json().catch(() => ({}))) as ExtractResult;
      const tokens: TokenUsage = result.usage
        ? {
            prompt: result.usage.prompt_tokens ?? 0,
            completion: result.usage.completion_tokens ?? 0,
          }
        : { prompt: 0, completion: 0 };
      const costUsd = estimateCostUsd(tokens);
      spent += costUsd;
      const rejectedByCode: Record<string, number> = {};
      for (const item of result.rejected ?? [])
        rejectedByCode[item.code ?? "UNKNOWN"] = (rejectedByCode[item.code ?? "UNKNOWN"] ?? 0) + 1;

      if (!response.ok) {
        const verdict = classifyExtractionFailure({
          httpStatus: response.status,
          upstreamStatus: result.status,
          error: result.error,
          timedOut: result.timedOut,
        });
        const run = recordExtractionRun({
          documentId: doc.id,
          documentTitle: doc.title,
          page: number,
          model: result.model ?? info.model,
          httpStatus: response.status,
          error: verdict.message,
          acceptedCount: 0,
          rejectedByCode,
          tokens,
          ms,
          status: "FAILED",
          batchId: id,
          documentSha256: doc.sha256,
          pageTextSha256: pageHash,
          pageChars: pageText.length,
          promptVersion: info.promptVersion,
          rulesVersion: info.rulesVersion,
          schemaVersion: info.schemaVersion,
          graphVersion: null,
          estimatedCostUsd: costUsd,
          cacheKey,
        });
       await persistRun(run);
        updatePage(number, {
          status: "FAILED",
          accepted: 0,
          rejected: (result.rejected ?? []).length,
          rejectedByCode,
          message: verdict.message,
          runId: run.runId,
          tokens,
          costUsd,
        });
        failedCount += 1;
        if (verdict.stop) {
          stopWith(verdict.message);
          stoppedRemaining = true;
        }
        continue;
      }

      const accepted = (result.accepted ?? []).filter(
        (claim) => claim.scope !== "BOND" || bond !== undefined,
      );
      const runId = newId("run");
      const at = new Date().toISOString();
      const model = result.model ?? info.model;
      const promptVersion = result.promptVersion ?? info.promptVersion;
      const evidenceRows: Workspace["evidence"] = [];
      const claimRows: Claim[] = [];
      const claimIds: string[] = [];
      for (const claim of accepted) {
        const key = `${claim.page}::${normalizeQuote(claim.quote)}::${claim.eventType}`;
        const already = existingIds.get(key);
        if (already) {
          claimIds.push(already);
          continue;
        }
        if (claim.scope === "BOND" && !bond) continue;
        const evidenceId = newId("evidence");
        const claimId = newId("claim");
        evidenceRows.push({ id: evidenceId, documentId: doc.id, page: claim.page, quote: claim.quote });
        claimRows.push({
          id: claimId,
          issuerId: doc.issuerId,
          bondId: claim.scope === "BOND" && bond ? bond.id : null,
          documentId: doc.id,
          evidenceIds: [evidenceId],
          text: claim.text,
          eventType: claim.eventType,
          scope: claim.scope,
          scopeDescription: claim.scopeDescription,
          basis: claim.basis,
          eventDate: claim.eventDate,
          reportingPeriod: claim.reportingPeriod || doc.reportingPeriod,
          metricName: claim.metricName,
          valueRaw: claim.valueRaw,
          unit: claim.unit,
          createdAt: at,
          extractionMethod: "LLM",
          extractionModel: model,
          extractionPromptVersion: promptVersion,
          extractionAt: at,
          extractionTokens: tokens,
          extractionUncertainty: claim.uncertainty ?? null,
          extractionRunId: runId,
          extractionBatchId: id,
        });
        existingKeys.add(key);
        existingIds.set(key, claimId);
        claimIds.push(claimId);
      }
      if (claimRows.length) {
        nextWorkspace = {
          ...nextWorkspace,
          claims: [...nextWorkspace.claims, ...claimRows],
          evidence: [...nextWorkspace.evidence, ...evidenceRows],
        };
        await commit(nextWorkspace);
      }
      const run = recordExtractionRun({
        runId,
        documentId: doc.id,
        documentTitle: doc.title,
        page: number,
        model,
        httpStatus: response.status,
        acceptedCount: accepted.length,
        rejectedByCode,
        tokens,
        ms,
        status: accepted.length > 0 ? "COMPLETED" : "EMPTY",
        batchId: id,
        claimIds,
        documentSha256: doc.sha256,
        pageTextSha256: pageHash,
        pageChars: pageText.length,
        promptVersion,
        rulesVersion: result.rulesVersion ?? info.rulesVersion,
        schemaVersion: result.schemaVersion ?? info.schemaVersion,
        graphVersion: null,
        estimatedCostUsd: costUsd,
        cacheKey,
      });
      await persistRun(run);
      // Cache successful extractions (including genuinely empty pages) so an
      // identical page/model/prompt/rules never triggers a repeat paid call.
      await putCachedExtraction({
        cacheKey,
        documentId: doc.id,
        documentSha256: doc.sha256,
        page: number,
        pageTextSha256: pageHash,
        model,
        promptVersion,
        rulesVersion: result.rulesVersion ?? info.rulesVersion,
        schemaVersion: result.schemaVersion ?? info.schemaVersion,
        accepted,
        rejectedCount: (result.rejected ?? []).length,
        rejectedByCode,
        tokens,
        createdAt: at,
        runId,
        materializedClaimIds: claimRows.map((row) => row.id),
      }).catch(() => {});

      const noBondLink = (result.rejected ?? []).some((row) => row.code === "NO_BOND_LINK");
      const message = noBondLink
        ? t("Bond-scoped claims were dropped: this document is not linked to a bond yet. Use Link bond, then retry this page. Nothing bond-scoped was saved.")
        : !accepted.length
          ? result.rejected?.[0]?.reason
            ? `${t("No claim kept. First rejection:")} ${result.rejected[0].reason}`
            : t("No disclosure claim on this page. Nothing was invented to fill the gap.")
          : undefined;
      updatePage(number, {
        status: accepted.length > 0 ? "COMPLETED" : "EMPTY",
        accepted: accepted.length,
        rejected: (result.rejected ?? []).length,
        rejectedByCode,
        message,
        runId,
        tokens,
        costUsd,
      });
      finishedCount += 1;
    }

    const status: BatchStatus = stopped
      ? "STOPPED"
      : failedCount > 0
        ? finishedCount > 0
          ? "PARTIAL"
          : "FAILED"
        : "COMPLETED";
    setBatchStatus(status);
    await refreshRuns();
    if (stopped) {
      setNotice(
        `${t("Batch stopped:")} ${stopMessage} ${t("Accepted claims from finished pages were saved.")}`,
      );
    } else if (status === "FAILED") {
      setNotice(t("The batch failed. No claims were saved; check the message and retry the failed pages."));
    } else {
      setNotice(
        `${t("Batch")} ${t(status === "COMPLETED" ? "completed" : status === "PARTIAL" ? "partial" : status === "STOPPED" ? "stopped" : "failed")}: ${finishedCount} ${countLabel(finishedCount, "page finished", "pages finished")}${failedCount ? `, ${failedCount} ${countLabel(failedCount, "page failed", "pages failed")}` : ""}. ${t("Accepted claims are saved as review-pending; every page attempt is in the run history.")}`,
      );
    }
  }

  // A multi-claim comparison needs all its cited claims in the report scope.
  const reportFindings = analysisStale ? [] : analysis?.result.findings.filter((finding) =>
    finding.claimIds.length > 0 && finding.claimIds.every((id) =>
      reportSelection.includes(id) && claims.some((claim) => claim.id === id)),
  ) ?? [];

  async function generateReport() {
    if (!storageReady)
      throw new Error(t("Local storage is unavailable. Reload before generating a report."));
    const selected = claims.filter((claim) => reportSelection.includes(claim.id));
    if (!selected.length) throw new Error(t("Select at least one finding to generate a report."));
    if (selected.length > REPORT_MAX_FINDINGS)
      throw new Error(
        `${t("Select at most")} ${REPORT_MAX_FINDINGS} ${t("findings for one report.")}`,
      );
    const findings: ReportFindingInput[] = selected.map((claim) => {
      const doc = workspace.documents.find((row) => row.id === claim.documentId)!;
      const review = latestReview(workspace, claim);
      return {
        claimId: claim.id,
        text: claim.text,
        eventType: claim.eventType,
        scope: claim.scope,
        scopeDescription: claim.scopeDescription,
        basis: claim.basis,
        reportingPeriod: claim.reportingPeriod,
        metricName: claim.metricName,
        valueRaw: claim.valueRaw,
        unit: claim.unit,
        uncertainty: claim.extractionUncertainty ?? null,
        reviewDecision: review?.decision ?? null,
        reviewReason: review?.reason ?? null,
        reconciliation: (reconciliation.get(claim.id) ?? []).map((issue) => ({
          code: issue.code,
          severity: issue.severity,
          message: issue.message,
        })),
        evidence: claim.evidenceIds.map((ref) => {
          const evidence = workspace.evidence.find((row) => row.id === ref)!;
          return {
            documentTitle: doc.title,
            documentType: doc.type,
            publisher: doc.publisher,
            publicationDate: doc.publicationDate,
            page: evidence.page,
            quote: evidence.quote,
          };
        }),
      };
    });
    const request = {
      title: reportTitle.trim() || "Green bond disclosure review",
      asOfDate: reportAsOf || null,
      findings,
      ...(analysis && !analysisStale && reportFindings.length > 0
        ? {
            analysis: {
              requestId: analysis.result.requestId,
              source: analysis.source,
              ...(analysis.result.engine ? { engine: analysis.result.engine } : {}),
              findings: reportFindings.map((finding, index) => {
                const state = findingState(workspace, finding);
                return {
                  findingId: finding.id,
                  rule: /^F-([RG]+\d+)-/.exec(finding.id)?.[1] ?? `F${index + 1}`,
                  claimIds: finding.claimIds,
                  evidenceIds: finding.evidenceIds,
                  status: finding.status,
                  alertDecision: finding.alertDecision,
                  reason: finding.reason,
                  nextAction: finding.nextAction,
                  effectiveStatus: state.status,
                  effectiveAlertDecision: state.alertDecision,
                  reviewDecision: state.review?.decision ?? null,
                  reviewReason: state.review?.reason ?? null,
                };
              }),
            },
          }
        : {}),
    };
    const response = await fetch("/api/report", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(125_000),
    });
    const result = (await response.json().catch(() => ({}))) as {
      error?: string;
      model?: string;
      markdown?: string;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
      promptVersion?: string;
      schemaVersion?: string;
    };
    if (!response.ok) throw new Error(result.error || t("The report could not be generated."));
    const markdown = String(result.markdown ?? "");
    const check = validateReportOutput(markdown, findings, request.analysis);
    if (!check.ok) throw new Error(`${t("The generated report was rejected:")} ${check.problem}`);
    const model = result.model ?? "unknown";
    const promptVersion = result.promptVersion ?? REPORT_PROMPT_VERSION;
    const schemaVersion = result.schemaVersion ?? SCHEMA_VERSION;
    const tokens: TokenUsage = {
      prompt: result.usage?.prompt_tokens ?? 0,
      completion: result.usage?.completion_tokens ?? 0,
    };
    const inputHash = await sha256Hex(reportInputHash({ request, model, promptVersion }));
    const record: ReportRecord = {
      reportId: newId("report"),
      at: new Date().toISOString(),
      title: request.title,
      model,
      promptVersion,
      schemaVersion,
      inputHash,
      claimIds: selected.map((claim) => claim.id),
      markdown,
      tokens,
      estimatedCostUsd: estimateCostUsd(tokens),
      findingIds: reportFindings.map((finding) => finding.id),
      analysisRequestId: request.analysis?.requestId ?? null,
      engineVersion: request.analysis?.engine?.version ?? null,
    };
    await appendReport(record);
    recordAudit("report.generate", `findings=${selected.length} model=${model}`);
    setReportOutput({
      markdown,
      model,
      promptVersion,
      schemaVersion,
      at: record.at,
      inputHash,
      tokens,
      estimatedCostUsd: record.estimatedCostUsd,
    });
    setReportHistory(await listReports(15).catch(() => []));
    setNotice(
      `${t("Report generated from")} ${selected.length} ${t(selected.length === 1 ? "finding. Each finding is a machine proposal with its citations checked; unreviewed claims remain pending and are not verification conclusions." : "findings. Each finding is a machine proposal with its citations checked; unreviewed claims remain pending and are not verification conclusions.")}`,
    );
  }

  function switchView(value: View) {
    setView(value);
    if (value !== "documents") setReturnView(null);
    if (value === "report") {
      setReportSelection(claims.map((claim) => claim.id));
      listReports(15)
        .then(setReportHistory)
        .catch(() => setReportHistory([]));
    }
  }

  function openDocument(documentId: string, page = 1) {
    // Remember which tab the reader came from so "Back" returns to Findings
    // (with its filters/state intact) instead of always landing on Documents.
    if (view !== "documents") setReturnView(view);
    setDocId(documentId);
    setPageNumber(page);
    setSelection("");
    setView("documents");
    window.dispatchEvent(new Event("verigreen:document-opened"));
  }

  function returnToPreviousView() {
    setView(returnView ?? "documents");
    if (returnView !== "documents") setDocId(null);
    setReturnView(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (dialog === "extract") {
      await perform(t("Extracting selected pages…"), runExtractionBatch);
      return;
    }
    const data = new FormData(event.currentTarget);
    await perform(t("Saving…"), async () => {
      let nextDialog: DialogName = null;
      if (dialog === "bond") {
        const issuerName = field(data, "issuer");
        let issuer = workspace.issuers.find(
          (row) => row.legalName.toLowerCase() === issuerName.toLowerCase(),
        );
        const issuers = [...workspace.issuers];
        if (!issuer) {
          issuer = { id: newId("issuer"), legalName: issuerName };
          issuers.push(issuer);
        }
        const bond: Bond = {
          id: newId("bond"),
          issuerId: issuer.id,
          name: field(data, "name"),
          isin: field(data, "isin"),
          identityStatus: "NEEDS_REVIEW",
          identityNote: field(data, "note"),
        };
        await commit({ ...workspace, issuers, bonds: [...workspace.bonds, bond] });
        setBondId(bond.id);
        setNotice(t("Bond added. Identity awaits source review."));
        nextDialog = "upload";
      } else if (dialog === "upload") {
        const file = data.get("pdf");
        if (!(file instanceof File) || !file.size) throw new Error(t("Choose a PDF to import."));
        const result = await readPdf(file, setBusy);
        if (workspace.documents.some((doc) => doc.sha256 === result.sha256))
          throw new Error(
            t("This PDF is already in the library. A second copy is not an independent source."),
          );
        const publicationDate = field(data, "publicationDate") || null;
        const document: ProductDocument = {
          id: newId("doc"),
          issuerId: field(data, "issuerId"),
          title: field(data, "title") || file.name,
          type: field(data, "type") as ProductDocument["type"],
          publisher: field(data, "publisher"),
          sourceUrl: field(data, "sourceUrl"),
          filename: file.name,
          publicationDate,
          publicationPrecision: publicationDate ? "DAY" : "UNKNOWN",
          reportingPeriod: field(data, "period"),
          importedAt: new Date().toISOString(),
          origin: "UPLOAD",
          ...result,
        };
        await commit(
          { ...workspace, documents: [...workspace.documents, document] },
          { documentId: document.id, file },
        );
        recordAudit("document.import", `doc=${document.id} pages=${document.pages.length} textPages=${document.pages.filter((page) => page.text.trim()).length}`);
        openDocument(document.id);
        setNotice(
          result.pages.some((page) => page.text.trim())
            ? t("PDF saved with page text. Capture evidence to create a claim.")
            : t("PDF saved. No selectable text found; this document needs OCR before claims can be captured."),
        );
      } else if (dialog === "claim" && currentDoc && currentPage) {
        const evidence = {
          id: newId("evidence"),
          documentId: currentDoc.id,
          page: pageNumber,
          quote: field(data, "quote"),
        };
        const claim: Claim = {
          id: newId("claim"),
          issuerId: currentDoc.issuerId,
          bondId: field(data, "bondId") || null,
          documentId: currentDoc.id,
          evidenceIds: [evidence.id],
          text: field(data, "text"),
          eventType: field(data, "eventType") as Claim["eventType"],
          scope: claimScope,
          scopeDescription: field(data, "scopeDescription"),
          basis: field(data, "basis") as Claim["basis"],
          eventDate: field(data, "eventDate") || null,
          reportingPeriod: field(data, "period"),
          metricName: field(data, "metric"),
          valueRaw: field(data, "value"),
          unit: field(data, "unit"),
          createdAt: new Date().toISOString(),
          extractionMethod: "MANUAL",
        };
        await commit({
          ...workspace,
          claims: [...workspace.claims, claim],
          evidence: [...workspace.evidence, evidence],
        });
        recordAudit("claim.capture", `claim=${claim.id} doc=${claim.documentId} page=${evidence.page}`);
        setNotice(t("Evidence-backed claim saved. Human review pending."));
      } else if (dialog === "metadata" && currentDoc) {
        const publicationDate = field(data, "publicationDate") || null;
        await commit({
          ...workspace,
          documents: workspace.documents.map((doc) =>
            doc.id === currentDoc.id
              ? {
                  ...doc,
                  publicationDate,
                  publicationPrecision: publicationDate ? "DAY" : "UNKNOWN",
                  reportingPeriod: field(data, "period"),
                  publisher: field(data, "publisher"),
                  sourceUrl: field(data, "sourceUrl"),
                }
              : doc,
          ),
        });
        setNotice(t("Document metadata saved."));
      } else if (dialog === "link" && currentDoc) {
        const link: Workspace["documentBondLinks"][number] = {
          id: newId("link"),
          documentId: currentDoc.id,
          bondId: field(data, "bondId"),
          relationship: field(
            data,
            "relationship",
          ) as Workspace["documentBondLinks"][number]["relationship"],
          status: "NEEDS_REVIEW",
          page: pageNumber,
          quote: field(data, "quote"),
        };
        await commit({ ...workspace, documentBondLinks: [...workspace.documentBondLinks, link] });
        setNotice(t("Document–bond link proposed with source evidence. Confirmation pending."));
      } else if (dialog === "export") {
        const asOfDate = field(data, "asOfDate") || null;
        const request = createAnalysisRequest(workspace, asOfDate);
        download(
          `sentinel-${request.requestId}.json`,
          JSON.stringify(request, null, 2),
          "application/json",
        );
        setNotice(
          `${t("Analysis input exported:")} ${request.workspace.documents.length} ${countLabel(request.workspace.documents.length, "document", "documents")}. ${workspace.documents.length - request.workspace.documents.length} ${t("documents excluded by publication date.")} ${t("Human review decisions are excluded.")}`,
        );
      }
      setDialog(nextDialog);
    });
  }

  async function reviewClaim(event: FormEvent<HTMLFormElement>, selectedClaim?: Claim) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    await perform(t("Saving review…"), async () => {
      const claim = selectedClaim ?? workspace.claims.find((row) => row.id === field(data, "claimId"));
      if (!claim) throw new Error(t("Select a claim to review in this finding."));
      const review: Workspace["reviews"][number] = {
        id: newId("review"),
        claimId: claim.id,
        ...(field(data, "findingId") ? { findingId: field(data, "findingId"), findingReason: field(data, "findingReason") } : {}),
        decision: field(data, "decision") as Workspace["reviews"][number]["decision"],
        reason: field(data, "reason"),
        reviewedAt: new Date().toISOString(),
      };
      await commit({ ...workspace, reviews: [...workspace.reviews, review] });
      recordAudit("review.record", `claim=${claim.id} decision=${review.decision}${review.findingId ? ` finding=${review.findingId}` : ""}`);
      form.reset();
      setNotice(t("Human review recorded. Earlier decisions remain in the history."));
    });
  }

  const disabled = !ready || !!busy || runningCycle || !storageReady;
  return (
    <LocaleContext.Provider value={locale}>
    <div className="min-h-screen bg-bg text-fg">
      {tenant.anonymous && (
        <div role="alert" data-anonymous-tenant className="border-b border-amber-500/40 bg-amber-500/10 px-5 py-3 text-sm text-amber-200 lg:px-8">
          <span className="mx-auto block max-w-screen-2xl">
            {t("Sign in to open and save your workspace. Sign-in is enabled for this deployment, so a signed-out browser cannot read or change review records.")}
          </span>
        </div>
      )}
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center justify-between gap-4 px-5 py-5 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-xl border border-line bg-surface">
              <Leaf size={22} className="text-accent" />
            </div>
            <div>
              <h1 className="font-display text-3xl leading-none">VeriGreen</h1>
              <p className="mt-1 text-xs text-muted">{t("Green bond disclosure workspace")}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="flex items-center gap-2 text-sm text-muted">
              <span className="sr-only">{t("Language")}</span>
              <select className={inputClass} value={locale} onChange={(event) => chooseLanguage(event.target.value as Locale)}>
                {Object.entries(locales).map(([key, label]) => (
                  <option key={key} value={key} lang={key === "zh" ? "zh-HK" : key}>{label}</option>
                ))}
              </select>
            </label>
            <Button ref={guideButton} variant="ghost" onClick={() => setGuide("steps")}>
              <BookOpen size={16} />{t("Quick guide")}
            </Button>
            <Button disabled={disabled} onClick={() => setDialog("bond")}>
              <Plus size={16} />
              {t("Add bond")}
            </Button>
            <Button
              variant="primary"
              disabled={disabled || !workspace.issuers.length}
              onClick={() => setDialog("upload")}
            >
              <FilePlus2 size={16} />
              {t("Import PDF")}
            </Button>
          </div>
        </div>
      </header>
      {guide && (
        <QuickGuide
          locale={locale}
          asking={guide === "ask"}
          onStart={() => setGuide("steps")}
          onClose={closeGuide}
          onStepChange={changeGuideStep}
        />
      )}
      {guide !== "steps" && (
        <PassageHelper
          locale={locale}
          onDocumentAction={
            docId
              ? () => openDocument(docId, pageNumber)
              : documents.length
                ? () => {
                    const first = documents[0];
                    const evidence = workspace.evidence.find((item) => item.documentId === first.id);
                    openDocument(first.id, evidence?.page ?? 1);
                  }
                : undefined
          }
        />
      )}

      <div className="product-layout mx-auto max-w-screen-2xl">
        <aside className="product-sidebar border-b border-line p-5 lg:border-b-0 lg:border-r lg:p-6">
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-muted">{t("Watchlist")}</p>
          <Button
            variant="ghost"
            className={`mb-2 w-full justify-between ${bondId === "all" ? "bg-surface-2 text-fg" : ""}`}
            onClick={() => {
              setBondId("all");
              setDocId(null);
            }}
          >
            <span className="flex items-center gap-2">
              <FolderOpen size={16} />
              {t("All bonds")}
            </span>
            <span>{workspace.bonds.length}</span>
          </Button>
          <div className="flex flex-col gap-2">
            {workspace.bonds.map((bond) => (
              <Button
                key={bond.id}
                variant="ghost"
                onClick={() => {
                  setBondId(bond.id);
                  setDocId(null);
                }}
                className={`h-auto w-full justify-start whitespace-normal text-left ${bondId === bond.id ? "bg-surface-2 text-fg" : ""}`}
              >
                <span>
                  <span className="block text-sm">
                    {workspace.issuers.find((issuer) => issuer.id === bond.issuerId)?.legalName}
                  </span>
                  <span className="mt-1 block text-xs font-normal text-muted">{bond.name}</span>
                </span>
              </Button>
            ))}
          </div>
          <div className="mt-6 border-t border-line pt-5">
            <p className="hidden text-xs font-medium text-fg lg:block">{t("Your browser workspace")}</p>
            <p className="mt-2 hidden text-xs leading-relaxed text-muted lg:block">
              {t("PDFs and review notes are saved on this device. Export an evidence pack to keep a portable copy of the records.")}
            </p>
            <div className="flex flex-wrap gap-2 lg:mt-4 lg:flex-col">
              <div data-tour="source-choice" className="flex flex-col gap-2">
                <Button className="justify-start" disabled={disabled} onClick={startOwnDocuments}>
                  <FilePlus2 size={14} />
                  {t("Add my bond and source")}
                </Button>
                <Button
                  className="justify-start"
                  variant="primary"
                  disabled={disabled}
                  data-tour="load-dev"
                  onClick={importDevPack}
                >
                  <Plus size={14} />
                  {t("Load DEV sample (AAHK 2023)")}
                </Button>
              </div>
              {workspace.documents.length > 0 && (
                <Button
                  className="justify-start"
                  disabled={disabled}
                  onClick={() => {
                    download(
                      "sentinel-evidence-pack.json",
                      JSON.stringify(workspace, null, 2),
                      "application/json",
                    );
                    recordAudit("workspace.export", `documents=${workspace.documents.length} claims=${workspace.claims.length} reviews=${workspace.reviews.length}`);
                    setNotice(
                      t("Evidence pack exported with page text and review history. Original uploaded PDF bytes remain on this device."),
                    );
                  }}
                >
                  <ArrowDownToLine size={14} />
                  {t("Export records")}
                </Button>
              )}
              <label className="inline-flex min-h-11 cursor-pointer items-center justify-start gap-2 rounded-md border border-line bg-surface px-4 py-2 text-sm font-medium hover:bg-surface-2 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40">
                <ArrowDownToLine size={14} />
                {t("Import records (.json)")}
                <input
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  disabled={disabled}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    if (file) void importRecords(file);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
              <Button
                className="justify-start"
                disabled={disabled || !workspace.documents.length}
                onClick={() => setDialog("export")}
              >
                <Link2 size={14} />
                {t("Export analysis input")}
              </Button>
            </div>
            {auditLog.length > 0 && (
              <details className="mt-5 border-t border-line pt-4 text-xs" data-audit-log>
                <summary className="cursor-pointer text-muted">
                  {t("Audit log")} · {auditLog.length}
                </summary>
                <ul className="mt-2 flex max-h-60 flex-col gap-2 overflow-y-auto">
                  {auditLog.slice(-25).reverse().map((entry) => (
                    <li key={entry.id} className="flex flex-col gap-0.5">
                      <span className="font-mono text-[11px] text-fg">{entry.action}</span>
                      <span className="break-words text-muted">{entry.detail}</span>
                      <span className="text-[11px] text-muted">{new Date(entry.at).toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    variant="ghost"
                    className="min-h-9 border border-line px-2 text-xs"
                    onClick={() => download("verigreen-audit-log.json", auditExport(auditLog, "json"), "application/json")}
                  >
                    {t("Export audit log")}
                  </Button>
                </div>
              </details>
            )}
          </div>
        </aside>

        <main className="min-w-0 p-5 lg:p-8">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-accent">
                {view === "agent" ? t("Agent-led monitoring") : t("Disclosure monitoring")}
              </p>
              <h2 className="mt-2 font-display text-4xl">
                {view === "agent" ? t("Monitoring agent") : activeBond ? t("Bond workspace") : t("Evidence starts here.")}
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-muted">
                {activeBond
                  ? activeBond.name
                  : view === "agent" ? t("Set a monitoring objective, then let the agent coordinate the available review tools.") : t("Collect source documents, capture what they say, and keep each review tied to its evidence.")}
              </p>
            </div>
            <Badge>{t(view === "agent" ? "Agent workspace" : "Document review")}</Badge>
          </div>
          {activeBond && (
            <Panel className="mb-5">
              <div className="flex flex-wrap items-center gap-3">
              <Badge accent>{t(pretty(activeBond.identityStatus))}</Badge>
                <span className="break-words text-sm">
                  {activeBond.isin || t("ISIN not recorded")}
                </span>
              </div>
              <p className="mt-3 break-words text-xs text-muted">{activeBond.identityNote}</p>
              <p className="mt-2 text-xs text-muted">
                {t("Documents below belong to this issuer. Applicability to this bond needs its own source evidence.")}
              </p>
            </Panel>
          )}

          <div aria-live="polite">
            {busy && (
              <p className="mb-4 flex items-center gap-2 text-sm text-accent">
                <LoaderCircle size={16} className="animate-spin" />
                {t(busy)}
              </p>
            )}
            {notice && (
              <p
                role="status"
                className="mb-4 rounded-md border border-line bg-surface-2 p-3 text-sm"
              >
                {t(notice)}
              </p>
            )}
          </div>
          {error && (
            <p role="alert" className="mb-4 rounded-md border border-accent p-3 text-sm text-fg">
              {t(error)}
            </p>
          )}
          {!ready ? (
            <Panel>{t("Restoring your workspace…")}</Panel>
           ) : !workspace.documents.length && !currentDoc && view !== "agent" ? (
             <Panel className="py-10">
               <BookOpen size={28} className="mb-5 text-accent" />
               <h3 className="text-xl">{t("Start with your own source.")}</h3>
               <p className="mt-3 max-w-xl text-sm text-muted">
                 {t("A DEV sample is optional. Add the issuer and bond you actually monitor, then import a source PDF. Claims and review decisions start empty until you capture evidence.")}
               </p>
               <div className="mt-6 flex flex-wrap gap-3">
                 <Button variant="primary" disabled={disabled} onClick={startOwnDocuments}>
                   <Plus size={16} />
                   {t("Add my bond and source")}
                 </Button>
                 <Button disabled={disabled} data-tour="load-dev" onClick={importDevPack}>
                   {t("Load DEV sample (AAHK 2023)")}
                 </Button>
                 <Button disabled={disabled} onClick={importPilot}>{t("Load AAHK pilot")}</Button>
               </div>
               <p className="mt-5 text-xs text-muted">
                 {t("Your own source path: add bond → import PDF → capture or extract claims → run monitoring cycle")}
               </p>
            </Panel>
          ) : view === "documents" && currentDoc && currentPage ? (
            <>
              <Button
                variant="ghost"
                className="mb-4 pl-0"
                onClick={() => {
                  if (returnView) returnToPreviousView();
                  else setDocId(null);
                }}
              >
                <ArrowLeft size={16} />
                {returnView ? t("Back to previous view") : t("Back to library")}
              </Button>
              <Panel>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Badge>{t(pretty(currentDoc.type))}</Badge>
                    <h3 className="mt-3 text-xl">{currentDoc.title}</h3>
                    <p className="mt-2 text-xs text-muted">
                      {t("Published")} {" "}{currentDoc.publicationDate || t("UNKNOWN")} {" "}{t("· Reporting period")}{" "}
                      {currentDoc.reportingPeriod || t("not recorded")}
                    </p>
                  </div>
                  <Button disabled={disabled} onClick={() => setDialog("metadata")}>
                    {t("Edit metadata")}
                  </Button>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {pdfUrl && (
                    <a
                      className="source-link"
                      href={pdfReaderHref(pdfUrl, pageNumber)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t("Open PDF")} {" "}<ExternalLink size={13} />
                    </a>
                  )}
                  {currentDoc.sourceUrl && (
                    <a
                      className="source-link"
                      href={currentDoc.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t("Original source")} {" "}<ExternalLink size={13} />
                    </a>
                  )}
                  <span className="text-xs text-muted">
                    {currentDoc.pages.length} {" "}{t("pages ·")} {" "}{currentDoc.publisher}
                  </span>
                </div>
                <details className="mt-4 text-xs text-muted">
                  <summary className="min-h-11 cursor-pointer py-3">
                    {t("Source fingerprint & links")}
                  </summary>
                  <p className="break-all">SHA-256 {currentDoc.sha256}</p>
                  <p className="mt-2">
                    {currentDoc.id} · {currentDoc.filename}
                  </p>
                  {workspace.documentBondLinks
                    .filter((link) => link.documentId === currentDoc.id)
                    .map((link) => (
                      <p key={link.id} className="mt-2">
                        {t(pretty(link.relationship))} →{" "}
                        {workspace.bonds.find((bond) => bond.id === link.bondId)?.name} ·{" "}
                        {t(pretty(link.status))} · p.{link.page}
                      </p>
                    ))}
                </details>
                <details className="mt-4 text-xs text-muted">
                  <summary className="min-h-11 cursor-pointer py-3">
                    {t("Extraction runs on this document (")}{runs.length})
                  </summary>
                  {!runs.length ? (
                    <p>{t("No extraction runs recorded in this browser yet.")}</p>
                  ) : (
                    <ul className="space-y-2">
                      {runs.slice(0, 25).map((run) => (
                        <li
                          key={run.runId}
                          data-extraction-run={run.runId}
                          className="border-b border-line pb-2"
                        >
                          <span className="block break-words">
                            {run.at.slice(0, 19).replace("T", " ")} · p.{run.page} ·{" "}
                            {run.status ? t(pretty(run.status)) : `HTTP ${run.httpStatus}`} ·{" "}
                            {run.model ?? t("no model")} · {run.acceptedCount} {" "}{t("kept")}
                            {run.tokens.prompt + run.tokens.completion > 0
                              ? ` · ${run.tokens.prompt + run.tokens.completion} ${t("tokens")} · ${t("est.")} US$${(run.estimatedCostUsd ?? 0).toFixed(5)}`
                              : ""}
                            {run.error ? ` · ${run.error}` : ""}
                          </span>
                          <span className="block break-all">
                            {t("run")} {" "}{run.runId} {" "}{t("· prompt")} {" "}{run.promptVersion}
                            {run.rulesVersion ? ` · ${t("rules")} ${run.rulesVersion}` : ""}
                            {run.schemaVersion ? ` · ${t("schema")} ${run.schemaVersion}` : ""}
                            {run.batchId ? ` · ${t("batch")} ${run.batchId}` : ""}
                            {run.cacheKey ? ` · ${t("from cache")}` : ""}
                            {run.claimIds?.length ? ` · ${t("claims")} ${run.claimIds.length}` : ""}
                            {run.pageTextSha256
                              ? ` · ${t("page hash")} ${run.pageTextSha256.slice(0, 12)}…`
                              : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </details>
              </Panel>
              <Panel className="mt-4">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Button
                      aria-label={t("Previous page")}
                      disabled={pageNumber <= 1}
                      onClick={() => {
                        setPageNumber((page) => page - 1);
                        setSelection("");
                      }}
                    >
                      <ArrowLeft size={15} />
                    </Button>
                    <label className="flex items-center gap-2 text-sm">
                      {t("Page")}{" "}
                      <select
                        aria-label={t("PDF page")}
                        className={`${inputClass} w-20`}
                        value={pageNumber}
                        onChange={(event) => {
                          setPageNumber(Number(event.target.value));
                          setSelection("");
                        }}
                      >
                        {currentDoc.pages.map((page) => (
                          <option key={page.number} value={page.number}>
                            {page.number}
                          </option>
                        ))}
                      </select>
                      <span className="text-muted">/ {currentDoc.pages.length}</span>
                    </label>
                    <Button
                      aria-label={t("Next page")}
                      disabled={pageNumber >= currentDoc.pages.length}
                      onClick={() => {
                        setPageNumber((page) => page + 1);
                        setSelection("");
                      }}
                    >
                      <ArrowRight size={15} />
                    </Button>
                    {pdfUrl && (
                      <a
                        className="source-link rounded-lg border border-accent bg-surface-2 px-3 text-sm font-medium no-underline hover:bg-surface"
                        href={pdfReaderHref(pdfUrl, pageNumber)}
                        target="_blank"
                        rel="noreferrer"
                        data-tour="first-evidence-reader"
                      >
                        <FileText size={14} />
                        {t("Open PDF reader")}
                        <span className="text-xs text-muted">p.{pageNumber}</span>
                        <ExternalLink size={13} />
                      </a>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      disabled={
                        disabled ||
                        !workspace.bonds.some((bond) => bond.issuerId === currentDoc.issuerId)
                      }
                      onClick={() => setDialog("link")}
                    >
                      <Link2 size={14} />
                      {t("Link bond")}
                    </Button>
                    <Button
                      disabled={disabled || !currentPage.text.trim()}
                      onClick={openExtraction}
                    >
                      <Sparkles size={14} />
                      {t("Extract with AI")}
                    </Button>
                    <Button
                      variant="primary"
                      disabled={disabled || !currentPage.text.trim()}
                      onClick={() => {
                        setClaimScope("UNKNOWN");
                        setDialog("claim");
                      }}
                    >
                      <Plus size={16} />
                      {t("Capture claim")}
                    </Button>
                  </div>
                </div>
                <p className="mb-4 text-xs text-muted">
                  {t("Select a passage before capturing a claim. Page text preserves source wording; use the PDF to check table layout and footnotes. Extract with AI opens a batch plan: choose pages, see the page budget and estimated cost before any call, and retry only failed pages. Every extracted claim is re-checked against the text and still needs review.")}
                </p>
                <div
                  className="document-page whitespace-pre-wrap break-words text-sm leading-relaxed"
                  data-explainable
                  data-explain-kind="passage"
                  data-explain-title={currentDoc.title}
                  data-explain-page={pageNumber}
                  onMouseUp={() => {
                    const selected = window.getSelection();
                    if (
                      selected &&
                      selected.anchorNode &&
                      selected.focusNode &&
                      document.querySelector(".document-page")?.contains(selected.anchorNode) &&
                      document.querySelector(".document-page")?.contains(selected.focusNode)
                    )
                      setSelection(selected.toString());
                  }}
                >
                  {currentPage.text ||
                    t("No selectable text on this page. OCR is needed before capturing evidence.")}
                </div>
                {currentPage.ocr && (
                  <p className="mt-3 text-xs text-muted" data-ocr-source={currentPage.ocr.needsReview ? "review" : "ok"}>
                    {t("OCR text")} · {currentPage.ocr.engine} · {t("confidence")} {currentPage.ocr.confidence}% ·{" "}
                    {currentPage.ocr.needsReview ? t("flagged for review — check against the PDF") : t("check against the PDF")}
                  </p>
                )}
                <section className="mt-4 border-t border-line pt-4" aria-label={t("OCR for scanned pages")}>
                  {!currentPage.text.trim() && (
                    <div className="flex flex-wrap items-center gap-3">
                      <Button
                        disabled={disabled || !pdfUrl || !!ocrBusy}
                        onClick={() => void runOcrOnCurrentPage()}
                      >
                        <Sparkles size={14} />
                        {ocrBusy ? ocrBusy : t("OCR this page")}
                      </Button>
                      <p className="text-xs text-muted">
                        {t("Runs on this device only. The OCR text is shown for your confirmation before it is saved.")}
                      </p>
                    </div>
                  )}
                  {ocrError && (
                    <p role="alert" className="mt-2 text-xs text-amber-300">
                      {ocrError}
                    </p>
                  )}
                  {ocrPreview && ocrPreview.documentId === currentDoc.id && ocrPreview.page === pageNumber && (
                    <div
                      className="mt-3 rounded-md border border-line bg-surface-2 p-3"
                      data-ocr-preview
                      data-ocr-band={ocrConfidenceBand(ocrPreview.confidence)}
                    >
                      <p className="text-xs font-medium">
                        {t("OCR preview")} · {t("confidence")} {ocrPreview.confidence}% · {ocrPreview.engine}
                        {ocrPreview.needsReview && (
                          <span className="ml-2 text-amber-300">{t("Low confidence — review carefully")}</span>
                        )}
                      </p>
                      <pre className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-line bg-bg p-3 text-xs leading-relaxed">
                        {ocrPreview.text}
                      </pre>
                      {ocrPreview.tables.length > 0 && (
                        <div className="mt-3" data-ocr-tables>
                          <p className="text-xs font-medium text-amber-300">
                            {t("Detected table-like rows (check against the PDF):")} {ocrPreview.tables.length}
                          </p>
                          {ocrPreview.tables.map((table, tableIndex) => (
                            <div key={tableIndex} className="mt-2 overflow-x-auto rounded-md border border-line bg-bg p-2">
                              <table className="w-full text-left text-xs">
                                <tbody>
                                  {table.rows.map((row, rowIndex) => (
                                    <tr key={rowIndex} className="border-b border-line last:border-b-0">
                                      {row.map((cell, cellIndex) => (
                                        <td key={cellIndex} className="px-2 py-1 align-top">
                                          {cell}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                              <p className="mt-1 text-[11px] text-muted">
                                {t("Table confidence")}: {table.confidence}% · {t("requires human review")}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button variant="primary" disabled={disabled} onClick={() => void acceptOcrPreview()}>
                          {t("Use this OCR text")}
                        </Button>
                        <Button variant="ghost" className="border border-line" onClick={() => setOcrPreview(null)}>
                          {t("Discard")}
                        </Button>
                      </div>
                      <p className="mt-2 text-xs text-muted">
                        {t("OCR text is machine-generated and is not verified evidence. Confirm it against the PDF before capturing claims.")}
                      </p>
                    </div>
                  )}
                </section>
              </Panel>
            </>
          ) : (
            <Tabs.Root value={view} onValueChange={(value) => switchView(value as View)}>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
                <Tabs.List aria-label={t("Workspace sections")} className="flex flex-wrap gap-1">
                  {(
                    [
                      ["agent", t("Agent"), analysis?.result.findings.length ?? 0],
                      ["documents", t("Documents"), documents.length],
                       ["claims", t("Evidence"), claims.length],
                      ["reviews", t("Review queue"), pending.length],
                      ["findings", t("Findings"), analysis?.result.findings.length ?? 0],
                      ["report", t("Report"), reportHistory.length],
                    ] as const
                  ).map(([key, label, count]) => (
                     <Tabs.Trigger
                       key={key}
                       value={key}
                        data-tour={key === "agent" ? "agent-tab" : key === "findings" ? "findings-tab" : key === "claims" ? "evidence-tab" : undefined}
                       className="tab-trigger flex min-h-11 items-center gap-2 rounded-md px-3 text-sm text-muted"
                    >
                      {label}
                      <span className="text-xs">{count}</span>
                    </Tabs.Trigger>
                  ))}
                </Tabs.List>
                <label className="relative">
                  <Search size={15} className="absolute left-3 top-4 text-muted" />
                  <Input
                    aria-label={t("Search workspace")}
                    className="pl-9"
                    placeholder={t("Search documents or claims")}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </label>
              </div>
              <Tabs.Content value="agent">
                <Panel className="mb-4 border-accent/50">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="max-w-3xl">
                      <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-accent"><Sparkles size={15} />{t("Monitoring agent")}</p>
                      <h3 className="mt-2 font-display text-3xl">{t("What changed, and what needs attention?")}</h3>
                      <p className="mt-2 text-sm text-muted">{t("The agent checks the saved source workspace, verifies evidence references, compares reporting periods with the graph tool, and routes uncertain items to a person.")}</p>
                    </div>
                    <Badge accent>{workspace.documents.length ? t("Ready for a review cycle") : t("Waiting for sources")}</Badge>
                  </div>
                  <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
                    <Field label={t("Monitoring objective")} hint={t("This objective is sent with workspace counts to the configured planning model. Source discovery is not connected in this prototype.")}>
                      <Textarea data-tour="agent-objective" disabled={runningCycle} value={agentGoal} maxLength={500} onChange={(event) => setAgentGoal(event.target.value)} />
                    </Field>
                    <div className="flex flex-wrap gap-2">
                       {workspace.documents.length === 0 && <Button variant="primary" data-tour="source-start" disabled={disabled} onClick={startOwnDocuments}><FilePlus2 size={15} />{t("Add my bond and source")}</Button>}
                       {workspace.documents.length === 0 && <Button disabled={disabled} onClick={importDevPack}><Plus size={15} />{t("Load DEV sample (AAHK 2023)")}</Button>}
                      <Button variant="primary" data-tour="run-agent-cycle" disabled={disabled || agentSteps.some((step) => step.state === "active") || !workspace.documents.length || !agentGoal.trim()} onClick={() => void runAgentCycle()}><Sparkles size={15} />{t("Run monitoring cycle")}</Button>
                    </div>
                  </div>
                  <p role="status" className="mt-3 text-xs text-muted">{agentPlannerReady === null ? t("Checking agent model availability…") : agentPlannerReady ? t("Agent planner is connected. Each cycle makes one bounded model request.") : t("Agent planner is not configured on this server. Add a server-side SCNet key to run the agent.")}</p>
                  <div className="mt-5 border-t border-line pt-4" data-monitor-schedule>
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                        {t("Review reminder")}
                        <select
                          className={inputClass}
                          value={schedule.cadence}
                          disabled={disabled}
                          onChange={(event) => {
                            const next = setCadence(schedule, event.target.value as ScheduleCadence, Date.now());
                            setSchedule(next);
                            saveSchedule(next, tenant.storagePrefix);
                          }}
                        >
                          <option value="off">{t("Off")}</option>
                          <option value="daily">{t("Daily")}</option>
                          <option value="weekly">{t("Weekly")}</option>
                          <option value="monthly">{t("Monthly")}</option>
                        </select>
                      </label>
                      {(() => {
                        const status = scheduleStatus(schedule);
                        return (
                          <p className="text-xs text-muted" role="status" data-schedule-state={status.state}>
                            {status.state === "due" && (
                              <Badge tone="warning">{t("Review cycle due")}</Badge>
                            )}
                            {status.state === "scheduled" && status.nextAt !== null && (
                              <>
                                {t("Next reminder")}: {new Date(status.nextAt).toLocaleString()}
                              </>
                            )}
                            {status.state === "off" && t("Reminders are off.")}
                            {status.state === "unknown" && t("Run one cycle to start the reminder clock.")}
                          </p>
                        );
                      })()}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-xs text-muted">
                        <input
                          type="checkbox"
                          checked={schedule.autoRun}
                          disabled={disabled}
                          onChange={(event) => {
                            const next = setAutoRun(schedule, event.target.checked);
                            setSchedule(next);
                            saveSchedule(next, tenant.storagePrefix);
                          }}
                        />
                        {t("Run due review cycles automatically while this tab is open")}
                      </label>
                      {schedule.autoRun && graphConsent !== true && (
                        <span className="text-xs text-amber-500" role="status">
                          {t("Auto-run is waiting for graph consent. Allow graph analysis, or run cycles manually.")}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-muted">
                      {t("Local scheduler: reminders and opt-in auto-run work only while this tab is open; nothing runs in the background or when the tab is closed.")}
                    </p>
                  </div>
                  {!workspace.documents.length && <p className="mt-2 text-sm text-muted">{t("No DEV package is required. Add your bond and import a PDF to begin; the agent will not create a finding until source-backed claims exist.")}</p>}
                  {!!workspace.documents.length && !workspace.claims.length && (
                    <Panel className="mt-4 border-line bg-surface-2">
                      <p className="text-sm font-medium">{t("Your source is ready, but no claims have been captured yet.")}</p>
                      <p className="mt-2 text-sm text-muted">{t("Open the source library, read a page, then capture a source-backed claim or use Extract with AI. The monitoring cycle can inventory the document, but it will not invent findings from a PDF alone.")}</p>
                      <Button className="mt-4" onClick={() => setView("documents")}>{t("Open source library")}</Button>
                    </Panel>
                  )}
                </Panel>
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]">
                  <Panel>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-lg font-medium">{t("Agent activity")}</h3>
                      {agentLastRun && <span className="text-xs text-muted">{t("Last run")} · {new Date(agentLastRun).toLocaleString()}</span>}
                    </div>
                    {agentSteps.length ? <ol className="mt-5 flex flex-col gap-4">{agentSteps.map((step, index) => <li key={`${index}-${step.label}`} className="flex gap-3"><span className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-xs ${step.state === "done" ? "border-accent text-accent" : step.state === "error" ? "border-rose-500 text-rose-400" : "border-line text-muted"}`}>{step.state === "done" ? <Check size={14} /> : step.state === "active" ? <LoaderCircle size={14} className="animate-spin" /> : index + 1}</span><p className={`text-sm ${step.state === "waiting" ? "text-muted" : "text-fg"}`}>{step.label}</p></li>)}</ol> : <p className="mt-4 text-sm text-muted">{t("Set the monitoring objective and start a cycle. The agent will show each tool step and its result here.")}</p>}
                  </Panel>
                  <div className="flex flex-col gap-4">
                    <Panel>
                      <h3 className="text-lg font-medium">{t("Available tools")}</h3>
                      <ul className="mt-3 flex flex-col gap-3 text-sm">
                        <li><strong>{t("Source inventory")}</strong><span className="mt-1 block text-xs text-muted">{t("Counts documents and claims already in this workspace.")}</span></li>
                        <li><strong>{t("Evidence checks")}</strong><span className="mt-1 block text-xs text-muted">{t("Checks recorded values, units, periods and scopes against cited page text.")}</span></li>
                        <li><strong>{t("Temporal graph")}</strong><span className="mt-1 block text-xs text-muted">{t("Compares linked claims and returns validated, source-linked findings.")}</span></li>
                        <li><strong>{t("Human review")}</strong><span className="mt-1 block text-xs text-muted">{t("Keeps uncertain cases in the review queue for a person to decide.")}</span></li>
                      </ul>
                    </Panel>
                    <Panel>
                      <h3 className="text-lg font-medium">{t("Current handoff")}</h3>
                      <p className="mt-2 text-sm text-muted">{analysis ? `${analysis.result.findings.length} ${t("findings")} · ${analysis.result.findings.filter((finding) => findingState(workspace, finding).alertDecision === "YES").length} ${t("YES alerts")} · ${analysis.result.findings.filter((finding) => findingState(workspace, finding).alertDecision === "NEEDS_REVIEW").length} ${t("need human review")}` : t("No graph result is attached to this cycle yet.")}</p>
                      {analysis && <Button className="mt-4" onClick={() => setView("findings")}>{t("Open findings and review")}</Button>}
                    </Panel>
                  </div>
                </div>
              </Tabs.Content>
              <Tabs.Content value="findings">
                <Panel className="mb-4">
                  <div className="flex flex-wrap items-end gap-3">
                    <Field
                      label={t("Replay as-of date (optional)")}
                      hint={t("Unknown publication dates are excluded from historical replay.")}
                    >
                      <Input
                        data-tour="asof-date"
                        disabled={disabled}
                        type="date"
                        value={asOfDate}
                        onChange={(event) => {
                          setAsOfDate(event.target.value);
                          setAnalysis(null);
                        }}
                      />
                    </Field>
                    <Button
                      variant="primary"
                      disabled={disabled || !workspace.documents.length}
                      data-tour="run-analysis"
                      onClick={() => void runAnalysis()}
                    >
                      <Search size={15} />
                      {t("Run analysis")}
                    </Button>
                  </div>
                </Panel>
                <EngineStatusPanel
                  locale={locale}
                  agentPlannerReady={agentPlannerReady}
                  graphEngine={graphEngine}
                  analysis={analysis}
                  workspace={workspace}
                  onCheck={() => void checkGraphConnection()}
                />
                {analysis && analysisStale && (
                  <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-400/50 bg-amber-400/10 px-4 py-3 text-sm">
                    <Badge tone="warning">{t("Stale")}</Badge>
                    <p className="mr-auto">{t("Workspace changed since this analysis — re-run to refresh, or clear it.")}</p>
                    <Button disabled={disabled} onClick={() => void runAnalysis()}>{t("Re-run analysis")}</Button>
                    <Button variant="ghost" onClick={() => { setAnalysis(null); setAnalysisStale(false); }}>{t("Clear result")}</Button>
                  </div>
                )}
                {storedAnalyses.length > 0 && (
                  <details className="mb-4 rounded-xl border border-line bg-surface/40 px-4 py-3 text-sm">
                    <summary className="cursor-pointer text-muted">{t("Saved analysis history")} · {storedAnalyses.length}</summary>
                    <ul className="mt-3 flex flex-col gap-2">
                      {storedAnalyses.map((record) => (
                        <li key={record.resultId} className="flex flex-wrap items-center gap-2">
                          <span className="mr-auto text-xs text-muted">{new Date(record.at).toLocaleString()} · {record.source === "http" ? t("live graph service") : t("approved replay file")} · {record.result.engine?.version ?? "—"}</span>
                          <Button
                           
                            variant="ghost"
                            disabled={disabled || record.resultId === analysis?.recordId}
                            onClick={() => void perform(t("Load"), async () => {
                              const snapshot = await restoredSnapshot(record, workspace).catch(() => null);
                              if (!snapshot) throw new Error(t("This saved analysis does not match the current workspace and cannot be restored."));
                              setAnalysis(snapshot.analysis);
                              setAnalysisStale(snapshot.stale);
                              setAsOfDate(snapshot.date);
                            })}
                          >
                            {t("Load")}
                          </Button>
                          <Button
                           
                            variant="ghost"
                            onClick={() => {
                              void deleteAnalysisRecord(record.resultId).then(() => {
                                setStoredAnalyses((rows) => rows.filter((row) => row.resultId !== record.resultId));
                                if (analysis?.recordId === record.resultId) {
                                  setAnalysis(null);
                                  setAnalysisStale(false);
                                }
                              }).catch(() => {});
                            }}
                          >
                            {t("Delete")}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {!analysis ? (
                  <Empty text={t("No analysis results yet. Findings appear only when the graph returns results.")} />
                ) : analysis.result.findings.length === 0 ? (
                  <Empty text={t("No findings in this analysis result.")} />
                ) : (
                  <div className="flex flex-col gap-4">
                    {analysis.result.findings.length > 1 && (
                      <p className="text-xs text-muted">
                        {t("Machine proposals are ordered for triage: contradictions first, then items that need human review, then supported or no-alert findings. A human decision never changes this order.")}
                      </p>
                    )}
                    {sortFindingsForTriage(analysis.result.findings).map((finding) => {
                      const relatedClaims = finding.claimIds
                        .map((id) => workspace.claims.find((claim) => claim.id === id))
                        .filter((claim): claim is Claim => !!claim);
                      const relatedEvidence = finding.evidenceIds
                        .map((id) => workspace.evidence.find((item) => item.id === id))
                        .filter((item) => !!item);
                      const { review, status: effectiveStatus, alertDecision: effectiveAlert } = findingState(workspace, finding);
                      return (
                        <Panel key={finding.id} data-finding-id={finding.id} data-machine-status={finding.status} data-machine-alert={finding.alertDecision} data-human-decision={review?.decision ?? "none"}>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="mr-auto text-lg font-medium">{finding.id}</h3>
                            {ruleOfFinding(finding.id) && (
                              <Badge accent>{ruleOfFinding(finding.id)}</Badge>
                            )}
                            <Badge
                              tone={review ? "neutral" : "warning"}
                              title={t("Machine proposal - the rule engine's status; not a human decision")}
                            >
                              {t("Machine proposal")}
                            </Badge>
                            <Badge
                              tone={
                                effectiveStatus === "UNVERIFIED"
                                  ? "warning"
                                  : effectiveStatus === "CONTRADICTED"
                                    ? "danger"
                                    : effectiveStatus === "OUTDATED"
                                      ? "muted"
                                      : "neutral"
                              }
                              accent={effectiveStatus === "SUPPORTED"}
                              title={`${t("Machine signal")}: ${finding.status}`}
                              data-machine-status={finding.status}
                            >
                              {t(statusLabel(effectiveStatus))}
                              <span className="ml-1 font-mono text-[10px] opacity-60">{finding.status}</span>
                            </Badge>
                            <Badge
                              tone={effectiveAlert === "YES" ? "danger" : effectiveAlert === "NEEDS_REVIEW" ? "warning" : "neutral"}
                              accent={effectiveAlert === "NO"}
                              title={`${t("Machine signal")}: ${finding.alertDecision}`}
                              data-machine-alert={finding.alertDecision}
                            >
                              {t(
                                effectiveAlert === "YES"
                                  ? "Alert raised"
                                  : effectiveAlert === "NEEDS_REVIEW"
                                    ? "Needs human review"
                                    : "No alert",
                              )}
                              <span className="ml-1 font-mono text-[10px] opacity-60">{finding.alertDecision}</span>
                            </Badge>
                            {review && (
                              <Badge accent title={`${t("Human decision")}: ${review.decision}`} data-human-decision={review.decision}>
                                {t("Human decision")}: {t(statusLabel(review.decision))}
                                <span className="ml-1 font-mono text-[10px] opacity-60">{review.decision}</span>
                              </Badge>
                            )}
                          </div>
                          {review && <p className="mt-2 text-xs text-muted">{t("Original automated result")}: <s>{finding.status} · {finding.alertDecision}</s> · {review.reason}</p>}
                          <p className="mt-2 text-xs text-muted">{t("Findings source:")} {" "}{analysis.source === "http" ? t("live graph service") : t("approved replay file")}</p>
                            <p className="mt-4 text-sm leading-relaxed">{findingScope(translateFinding(locale, finding.reason), relatedClaims, locale)}</p>
                           <p className="mt-2 text-sm text-muted">{t("Next action:")} {" "}{translateFinding(locale, finding.nextAction)}</p>
                          <FindingDetails
                            finding={finding}
                            claims={relatedClaims}
                            workspace={workspace}
                            result={analysis.result}
                            source={analysis.source}
                            locale={locale}
                            onOpen={openDocument}
                          />
                          <div className="mt-4 flex flex-wrap gap-2" aria-label={t("Claims in finding")}>
                            {relatedClaims.map((claim) => {
                              const source = workspace.evidence.find((item) => claim.evidenceIds.includes(item.id));
                              return (
                                <Button
                                  key={claim.id}
                                  variant="ghost"
                                  className="border border-line"
                                  onClick={() => openDocument(claim.documentId, source?.page ?? 1)}
                                >
                                  <BookOpen size={14} />
                                  {claim.id}
                                </Button>
                              );
                            })}
                          </div>
                          {relatedEvidence.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              className="mt-3 block w-full rounded-md border border-line bg-bg p-3 text-left text-sm text-muted hover:bg-surface-2"
                              onClick={() => openDocument(item.documentId, item.page)}
                            >
                              <span className="mb-1 block text-xs font-medium">{item.documentId} · p.{item.page}</span>
                              “{item.quote}”
                            </button>
                          ))}
                          {relatedClaims.length > 0 && (
                            <form
                              className="mt-5 flex flex-col gap-4 border-t border-line pt-4"
                              onSubmit={(event) => reviewClaim(event)}
                            >
                              <input type="hidden" name="findingId" value={finding.id} />
                              <input type="hidden" name="findingReason" value={finding.reason} />
                              <p className="text-xs text-muted">{t("Record a human decision for a claim in this finding.")}</p>
                              <Field label={t("Claim to review")}>
                                <select name="claimId" className={inputClass} defaultValue={relatedClaims[0].id}>
                                  {relatedClaims.map((claim) => (
                                    <option key={claim.id} value={claim.id}>{claim.id}</option>
                                  ))}
                                </select>
                              </Field>
                              <Field label={t("Review decision")}>
                                <select name="decision" className={inputClass} defaultValue="UNVERIFIED">
                                  <option value="SUPPORTED">{t("Supported by the cited evidence")}</option>
                                  <option value="CONTRADICTED">{t("Contradicted — comparable counter-evidence")}</option>
                                  <option value="UNVERIFIED">{t("Unverified — insufficient evidence")}</option>
                                  <option value="OUTDATED">{t("Outdated — explicit correction or replacement")}</option>
                                </select>
                              </Field>
                              <Field label={t("Reason and source references")}>
                                <Textarea name="reason" required maxLength={5000} placeholder={t("Explain the evidence and any remaining uncertainty.")} />
                              </Field>
                              <Button disabled={disabled} type="submit" className="self-start">
                                <Check size={15} /> {" "}{t("Record human review")}
                              </Button>
                            </form>
                          )}
                        </Panel>
                      );
                    })}
                  </div>
                )}
              </Tabs.Content>
              <Tabs.Content value="documents">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-muted">
                    {t("Source library ·")} {" "}{documents.length} {" "}{t("documents")}
                  </p>
                  {!workspace.documents.some((doc) => doc.origin === "PINNED_PILOT") && (
                    <div className="flex flex-wrap gap-2">
                      <Button disabled={disabled} onClick={importPilot}>{t("Load AAHK pilot")}</Button>
                      <Button disabled={disabled} onClick={importDevPack}>{t("Load DEV sample (AAHK 2023)")}</Button>
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-3">
                  {!documents.length && (
                    <Empty text={t("No matching documents. Import a PDF or adjust your search.")} />
                  )}
                  {documents.map((doc) => (
                    <Panel key={doc.id}>
                      <div className="flex flex-col items-start gap-4 sm:flex-row sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap gap-2">
                            <Badge>{t(pretty(doc.type))}</Badge>
                            {!doc.publicationDate && <Badge accent>{t("Date unknown")}</Badge>}
                          </div>
                          <h3 className="mt-3 text-lg font-medium">{doc.title}</h3>
                          <p className="mt-2 text-xs text-muted">
                            {doc.publisher} · {doc.pages.length} {" "}{t("pages ·")}{" "}
                            {workspace.claims.filter((claim) => claim.documentId === doc.id).length}{" "}
                            {t("claims")}
                          </p>
                        </div>
                        <Button
                          onClick={() => {
                            const firstEvidence = workspace.evidence.find((item) => item.documentId === doc.id);
                            openDocument(doc.id, firstEvidence?.page ?? 1);
                          }}
                        >
                          <BookOpen size={16} />
                          {t("Read document")}
                        </Button>
                      </div>
                    </Panel>
                  ))}
                </div>
              </Tabs.Content>
              <Tabs.Content value="claims">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-muted">
                    {t("Manually captured claims with source evidence")}
                  </p>
                  <Button
                    disabled={!claims.length}
                    onClick={() =>
                      download(
                        "sentinel-disclosure-review.md",
                        renderReport({ ...workspace, claims }, reconciliation, analysisStale ? null : analysis),
                        "text/markdown",
                      )
                    }
                  >
                    <ArrowDownToLine size={14} />
                    {t("Export report")}
                  </Button>
                </div>
                <div className="flex flex-col gap-3">
                  {!claims.length && (
                    <Empty text={t("Open a source document and capture a claim with its exact passage and page.")} />
                  )}
                  {claims.map((claim, index) => (
                    <ClaimCard
                      key={claim.id}
                      claim={claim}
                      workspace={workspace}
                      issues={reconciliation.get(claim.id)}
                      openDocument={openDocument}
                      evidenceTourTarget={index === 0 ? "first-evidence" : undefined}
                    />
                  ))}
                </div>
              </Tabs.Content>
              <Tabs.Content value="reviews">
                <p className="mb-4 text-sm text-muted">
                  {t("Human review · decisions keep their reason and history")}
                </p>
                <div className="flex flex-col gap-4">
                  {!claims.length && (
                    <Empty text={t("Captured claims will appear here for review. No analysis findings have been generated.")} />
                  )}
                  {claims.map((claim) => (
                    <ClaimCard
                      key={claim.id}
                      claim={claim}
                      workspace={workspace}
                      issues={reconciliation.get(claim.id)}
                      openDocument={openDocument}
                    >
                      <form
                        className="mt-5 flex flex-col gap-4 border-t border-line pt-4"
                        onSubmit={(event) => reviewClaim(event, claim)}
                      >
                        <Field label={t("Review decision")}>
                          <select name="decision" className={inputClass} defaultValue="UNVERIFIED">
                            <option value="UNVERIFIED">{t("Unverified — insufficient evidence")}</option>
                            <option value="SUPPORTED">{t("Supported by the cited evidence")}</option>
                            <option value="CONTRADICTED">
                              {t("Contradicted — comparable counter-evidence")}
                            </option>
                            <option value="OUTDATED">
                              {t("Outdated — explicit correction or replacement")}
                            </option>
                          </select>
                        </Field>
                        <Field
                          label={t("Reason and source references")}
                          hint={t("For contradiction or replacement, record the comparable sources and their locations.")}
                        >
                          <Textarea
                            name="reason"
                            required
                            maxLength={5000}
                            placeholder={t("Explain what the evidence establishes and any remaining uncertainty.")}
                          />
                        </Field>
                        <Button disabled={disabled} type="submit" className="self-start">
                          <Check size={15} />
                          {t("Record human review")}
                        </Button>
                      </form>
                    </ClaimCard>
                  ))}
                </div>
              </Tabs.Content>
              <Tabs.Content value="report">
                <div className="flex flex-col gap-4">
                  <Panel>
                    <h3 className="text-lg">{t("Generate report from selected claims and analysis findings")}</h3>
                    <p className="mt-2 max-w-3xl text-xs leading-relaxed text-muted">
                      {t("The model writes only from the selected claims, their source quotes and — when present — the automated graph findings shown above. Every factual statement is cited with document and page; reported facts, commitments, estimates and reviewer opinions stay distinct. A finding without human review stays pending and is never turned into a verification conclusion.")}
                    </p>
                    {analysis && analysisStale && <p role="status" className="mt-3 text-sm text-muted">{t("Stale findings are excluded. Re-run analysis to include them.")}</p>}
                    {analysis && !analysisStale && (
                      <p className="mt-3 text-xs text-muted">
                        {t("Only findings with all cited claims selected are included.")} {" "}
                        {t("Attached analysis:")} {" "}{reportFindings.length} {" "}{t("findings")} ·{" "}
                        {reportFindings.filter((finding) => findingState(workspace, finding).alertDecision === "NEEDS_REVIEW").length}{" "}
                        {t("pending human review")} ·{" "}{analysis.result.engine?.version ?? "—"} ·{" "}
                        {analysis.source === "http" ? t("live graph service") : t("approved replay file")}
                      </p>
                    )}
                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field label={t("Report title")}>
                        <Input
                          value={reportTitle}
                          maxLength={200}
                          onChange={(event) => setReportTitle(event.target.value)}
                        />
                      </Field>
                      <Field
                        label={t("Replay as-of date (optional)")}
                        hint={t("A label for the report only; the findings selected below are what is sent.")}
                      >
                        <Input
                          type="date"
                          value={reportAsOf}
                          onChange={(event) => setReportAsOf(event.target.value)}
                        />
                      </Field>
                    </div>
                    <div className="mt-4">
                      <p
                        data-report-selection-count
                        className="text-sm font-medium"
                      >
                        {t("Findings ·")} {" "}{reportSelection.length} {" "}{t("of")} {" "}{claims.length} {" "}{t("selected")}
                        {reportSelection.length > REPORT_MAX_FINDINGS
                          ? ` (${t("max")} ${REPORT_MAX_FINDINGS})`
                          : ""}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button
                          disabled={disabled || !claims.length}
                          onClick={() => setReportSelection(claims.map((claim) => claim.id))}
                        >
                          {t("Select all shown")}
                        </Button>
                        <Button
                          disabled={disabled || !reportSelection.length}
                          onClick={() => setReportSelection([])}
                        >
                          {t("Clear selection")}
                        </Button>
                      </div>
                      <div className="mt-3 flex max-h-72 flex-col gap-2 overflow-y-auto">
                        {!claims.length && (
                          <p className="text-xs text-muted">
                            {t("No claims yet. Capture or extract claims first.")}
                          </p>
                        )}
                        {claims.map((claim) => {
                          const review = latestReview(workspace, claim);
                          const issues = reconciliation.get(claim.id) ?? [];
                          return (
                            <label
                              key={claim.id}
                              className="flex items-start gap-3 rounded-md border border-line p-3 text-sm"
                            >
                              <input
                                type="checkbox"
                                className="mt-1"
                                disabled={disabled}
                                checked={reportSelection.includes(claim.id)}
                                onChange={(event) =>
                                  setReportSelection((previous) =>
                                    event.target.checked
                                      ? Array.from(new Set([...previous, claim.id]))
                                      : previous.filter((item) => item !== claim.id),
                                  )
                                }
                              />
                              <span className="min-w-0">
                                <span className="block">{claim.text}</span>
                                <span className="mt-1 block text-xs text-muted">
                                  {t(pretty(claim.basis))} ·{" "}
                                  {review ? t(pretty(review.decision)) : t("Review pending")} ·{" "}
                                  {claim.valueRaw
                                    ? `${claim.valueRaw} ${claim.unit}`.trim()
                                    : t("no figure")}
                                  {issues.length
                                    ? ` · ${issues.length} ${countLabel(issues.length, "reconciliation issue", "reconciliation issues")}`
                                    : ""}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <Button
                        variant="primary"
                        disabled={
                          disabled ||
                          !reportSelection.length ||
                          reportSelection.length > REPORT_MAX_FINDINGS
                        }
                        onClick={() => perform(t("Generating report…"), generateReport)}
                      >
                        <Sparkles size={14} />
                        {t("Generate report")}
                      </Button>
                      <span className="text-xs text-muted">
                        {t("Report prompt")} {" "}{REPORT_PROMPT_VERSION} {" "}{t("· server model · snapshot saved with input hash and output time")}
                      </span>
                    </div>
                  </Panel>
                  {reportOutput && (
                    <Panel>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-lg">{t("Generated report")}</h3>
                          <p className="mt-1 text-xs text-muted">
                            {reportOutput.at.slice(0, 19).replace("T", " ")} · {reportOutput.model}{" "}
                            · {reportOutput.promptVersion} · {reportOutput.schemaVersion} ·{" "}
                            {reportOutput.tokens.prompt + reportOutput.tokens.completion} {" "}{t("tokens · est. US$")}{reportOutput.estimatedCostUsd.toFixed(5)} {" "}{t("(not settled billing)")}
                          </p>
                          <p className="mt-1 break-all text-xs text-muted">
                            {t("Input hash")} {" "}{reportOutput.inputHash.slice(0, 16)}…
                          </p>
                        </div>
                        <Button
                          onClick={() =>
                            download(
                              "sentinel-generated-report.md",
                              reportOutput.markdown,
                              "text/markdown",
                            )
                          }
                        >
                          <ArrowDownToLine size={14} />
                          {t("Export Markdown")}
                        </Button>
                      </div>
                      <pre className="mt-4 whitespace-pre-wrap break-words text-sm leading-relaxed">
                        {reportOutput.markdown}
                      </pre>
                    </Panel>
                  )}
                  {reportHistory.length > 0 && (
                    <Panel>
                      <h3 className="text-lg">{t("Saved report snapshots")}</h3>
                      <ul className="mt-3 space-y-2 text-xs text-muted">
                        {reportHistory.map((record) => (
                          <li
                            key={record.reportId}
                            className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2"
                          >
                            <span className="min-w-0">
                              <span className="block text-fg">{record.title}</span>
                              <span className="block break-all">
                                {record.at.slice(0, 19).replace("T", " ")} ·{" "}
                                {record.model ?? t("unknown model")} · {record.promptVersion} ·{" "}
                                {record.claimIds.length} {countLabel(record.claimIds.length, "claim", "claims")} ·{" "}
                                {(record.findingIds?.length ?? 0)} {countLabel(record.findingIds?.length ?? 0, "finding", "findings")}
                                {record.engineVersion ? ` · ${record.engineVersion}` : ""} ·{" "}
                                {t("hash")} {" "}{record.inputHash.slice(0, 12)}…
                              </span>
                            </span>
                            <Button
                              variant="ghost"
                              onClick={() =>
                                download(
                                  `sentinel-report-${record.reportId}.md`,
                                  record.markdown,
                                  "text/markdown",
                                )
                              }
                            >
                              <ArrowDownToLine size={14} />
                              {t("Export")}
                            </Button>
                          </li>
                        ))}
                      </ul>
                    </Panel>
                  )}
                </div>
              </Tabs.Content>
            </Tabs.Root>
          )}
          <footer className="mt-8 flex items-start gap-2 border-t border-line pt-4 text-xs text-muted">
            <ShieldCheck size={15} className="shrink-0" />
            <p>
              {t("Claims stay unverified until reviewed — including claims proposed by the model, whose quotes are re-checked against the page. Automated analysis runs only when the graph service answers; an empty result is shown as empty. A publication date is required for historical replay.")}
            </p>
          </footer>
        </main>
      </div>

      <Modal
        open={dialog !== null}
        closeLabel={t("Close dialog")}
        onOpenChange={(open) => {
          if (!busy && !open) {
            setDialog(null);
            setError("");
          }
        }}
        title={
          dialog === "extract"
            ? t("Batch extraction plan")
            : dialog === "bond"
              ? t("Add a green bond")
              : dialog === "upload"
                ? t("Import a source PDF")
                : dialog === "claim"
                  ? t("Capture a source-backed claim")
                  : dialog === "metadata"
                    ? t("Document metadata")
                    : dialog === "link"
                      ? t("Propose a document–bond link")
                      : t("Export analysis input")
        }
        description={
          dialog === "extract"
            ? t("Choose pages and review the page budget, cache hits and estimated cost before starting. No call is made on page load.")
            : dialog === "claim"
              ? `${t("PDF page")} ${pageNumber}. ${t("Keep the quote, scope and claim basis faithful to the source.")}`
              : dialog === "upload"
                ? t("Read and save the PDF in this browser. Up to 25 MB and 250 pages; text extraction does not run OCR.")
                : dialog === "export"
                  ? t("Download a versioned input package for the analysis integration. Leave the date blank for document review.")
                  : t("Record only what the source establishes. Unknown fields can stay empty.")
        }
      >
        <form className="flex flex-col gap-4" onSubmit={submit}>
          {dialog === "extract" && currentDoc && (
            <>
              <div className="rounded-md border border-line bg-surface-2 p-3 text-xs">
                {serverInfo ? (
                  <p className="break-words">
                    {t("Model:")} {" "}{serverInfo.model} {" "}{t("· prompt")} {" "}{serverInfo.promptVersion} {" "}{t("· rules")}{" "}
                    {serverInfo.rulesVersion} {" "}{t("· schema")} {" "}{serverInfo.schemaVersion}
                  </p>
                ) : (
                  <p>{t("Checking the extraction service…")}</p>
                )}
                {serverInfo && !serverInfo.configured && (
                  <p role="alert" className="mt-2 text-accent">
                    {t("No model key is configured on the server. Set SCNET_API_KEY (deploy) or .grok/scnet.local.json (local), then reopen this dialog.")}
                  </p>
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">
                    {t("Pages to extract ·")} {" "}{extractPages.length} {" "}{t("selected")}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      disabled={batchStatus === "RUNNING"}
                      onClick={() =>
                        setExtractPages(
                          currentDoc.pages.filter((page) => page.text.trim()).map((page) => page.number),
                        )
                      }
                    >
                      {t("Select all text pages")}
                    </Button>
                    <Button
                      disabled={batchStatus === "RUNNING" || !currentPage}
                      onClick={() => currentPage && setExtractPages([currentPage.number])}
                    >
                      {t("Only page")} {" "}{currentPage?.number}
                    </Button>
                    <Button
                      disabled={batchStatus === "RUNNING"}
                      onClick={() => setExtractPages([])}
                    >
                      {t("Clear")}
                    </Button>
                  </div>
                </div>
                <div className="mt-2 flex max-h-56 flex-col gap-1 overflow-y-auto rounded-md border border-line p-2">
                  {currentDoc.pages.map((page) => {
                    const state = pageStates[page.number];
                    const hasText = Boolean(page.text.trim());
                    const cached = cacheHits.includes(page.number);
                    const selected = extractPages.includes(page.number);
                    return (
                      <label
                        key={page.number}
                        className={`flex items-start gap-3 rounded p-1.5 text-sm ${hasText ? "" : "opacity-50"}`}
                      >
                        <input
                          type="checkbox"
                          className="mt-1"
                          disabled={!hasText || batchStatus === "RUNNING"}
                          checked={selected}
                          onChange={(event) =>
                            setExtractPages((previous) =>
                              event.target.checked
                                ? Array.from(new Set([...previous, page.number])).sort((a, b) => a - b)
                                : previous.filter((item) => item !== page.number),
                            )
                          }
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span>{t("Page")} {" "}{page.number}</span>
                            <span className="text-xs text-muted">
                              {hasText
                                ? `${Math.min(page.text.length, EXTRACTION_PAGE_CHAR_LIMIT)} ${t("chars")}${page.text.length > EXTRACTION_PAGE_CHAR_LIMIT ? ` ${t("of")} ${page.text.length} (${t("truncated to")} ${EXTRACTION_PAGE_CHAR_LIMIT})` : ""}`
                                : t("no text")}
                            </span>
                            {cached && !state && selected && (
                              <Badge title={t("Same page text, model, prompt and rules: no paid call needed")}>
                                {t("Cached")}
                              </Badge>
                            )}
                            {state && (
                              <Badge
                                accent={
                                  state.status === "FAILED" ||
                                  state.status === "BUDGET_STOP" ||
                                  state.status === "STOPPED"
                                }
                              >
                                {t(pageStatusLabel(state.status))}
                              </Badge>
                            )}
                          </span>
                          {state && (state.accepted > 0 || state.rejected > 0 || state.message) && (
                            <span className="mt-1 block break-words text-xs text-muted">
                              {state.accepted > 0 ? `${state.accepted} ${t("kept")}` : ""}
                              {state.accepted > 0 && state.rejected > 0 ? " · " : ""}
                              {state.rejected > 0
                                ? `${state.rejected} ${t("rejected")}${
                                    Object.keys(state.rejectedByCode).length
                                      ? ` (${Object.entries(state.rejectedByCode)
                                          .map(([code, count]) => `${code}:${count}`)
                                          .join(", ")})`
                                      : ""
                                  }`
                                : ""}
                              {state.message ? ` ${t(state.message)}` : ""}
                            </span>
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  {t("Each selected page is sent as its own bounded request (API limits: max")}{" "}
                  {EXTRACTION_MAX_PAGES} {t("pages per call,")} {EXTRACTION_PAGE_CHAR_LIMIT.toLocaleString()}{" "}
                  {t("characters per page,")} {EXTRACTION_MAX_CHARS.toLocaleString()} {t("total). Per-page calls keep failures isolated and let you retry only failed pages. Image-only pages are skipped. Bond-scoped claims are still dropped unless this document is linked to a bond.")}
                </p>
              </div>
              <div className="rounded-md border border-line p-3">
                <p className="text-sm font-medium">{t("Budget before running")}</p>
                {planning ? (
                  <p className="mt-1 text-xs text-muted">{t("Checking cache…")}</p>
                ) : (
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
                    <div>
                      <dt className="text-muted">{t("Pages to call")}</dt>
                      <dd data-extraction-pages-to-call={String(extractPlan.pending.length - extractPlan.cachedCount)}>
                        {extractPlan.pending.length - extractPlan.cachedCount} {" "}{t("of")}{" "}
                        {extractPlan.selected} {" "}{t("selected")}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">{t("Cache hits (no paid call)")}</dt>
                      <dd>{extractPlan.cachedCount}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">{t("Characters to send")}</dt>
                      <dd>{extractPlan.chars.toLocaleString()}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">{t("Est. tokens in / out")}</dt>
                      <dd>
                        {extractPlan.estimate.tokens.prompt.toLocaleString()} /{" "}
                        {extractPlan.estimate.tokens.completion.toLocaleString()}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">{t("Est. cost (USD)")}</dt>
                      <dd>${extractPlan.estimate.costUsd.toFixed(5)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">{t("Budget remaining (USD)")}</dt>
                      <dd>
                        ${Math.max(0, (budgetValid ? budgetUsd : 0) - spentSoFar).toFixed(5)}
                      </dd>
                    </div>
                  </dl>
                )}
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  {t("Estimate only, using assumed price")} US${EXTRACTION_PRICE_ASSUMPTION.in}/M{" "}
                  {t("input tokens and")} US${EXTRACTION_PRICE_ASSUMPTION.out}/M{" "}
                  {t("output tokens. Per-page usage is recorded as an estimated cost; settled billing comes from the provider invoice.")}
                </p>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field
                    label={t("Budget for this batch (USD)")}
                    hint={t("The run stops before any call that would exceed this budget.")}
                  >
                    <Input
                      type="number"
                      min="0"
                      step="0.001"
                      value={budgetInput}
                      disabled={batchStatus === "RUNNING"}
                      onChange={(event) => setBudgetInput(event.target.value)}
                    />
                  </Field>
                  <div className="text-xs text-muted">
                    <p>
                      {t("Batch status:")} {" "}<strong className="text-fg">{t(pretty(batchStatus))}</strong>
                    </p>
                    {batchId && <p className="mt-1 break-all">{t("Batch")} {" "}{batchId}</p>}
                    {spentSoFar > 0 && (
                      <p className="mt-1">{t("Estimated spend so far: US$")}{spentSoFar.toFixed(5)}</p>
                    )}
                    {extractPlan.pending.length > 0 && !planning && (
                      <p className="mt-1">
                        {extractPlan.pending.length} {countLabel(extractPlan.pending.length, "page", "pages")} {t("pending in this batch.")}
                      </p>
                    )}
                  </div>
                </div>
              </div>
              {extractError && (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-accent p-3 text-sm text-fg"
                >
                  <AlertTriangle size={16} className="mt-0.5 shrink-0 text-accent" />
                  <span>{extractError}</span>
                </p>
              )}
            </>
          )}
          {dialog === "bond" && (
            <>
              <Field label={t("Legal issuer name")}>
                <Input name="issuer" required maxLength={250} placeholder={t("Issuer legal entity")} />
              </Field>
              <Field label={t("Bond name")}>
                <Input
                  name="name"
                  required
                  maxLength={300}
                  placeholder={t("Issue, currency, amount, maturity")}
                />
              </Field>
              <Field label={t("ISIN, if sourced")}>
                <Input name="isin" maxLength={100} />
              </Field>
              <Field label={t("Identity source / items to confirm")}>
                <Textarea name="note" maxLength={2000} />
              </Field>
            </>
          )}
          {dialog === "upload" && (
            <>
              <Field label={t("PDF file")}>
                <Input name="pdf" type="file" accept="application/pdf,.pdf" required />
              </Field>
              <Field label={t("Issuer")}>
                <select
                  name="issuerId"
                  className={inputClass}
                  defaultValue={activeBond?.issuerId || workspace.issuers[0]?.id}
                >
                  {workspace.issuers.map((issuer) => (
                    <option key={issuer.id} value={issuer.id}>
                      {issuer.legalName}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("Document title")}>
                <Input name="title" maxLength={500} placeholder={t("Uses the filename if left empty")} />
              </Field>
              <Field label={t("Document type")}>
                <select name="type" className={inputClass} defaultValue="OTHER">
                  {documentTypes.map((type) => (
                    <option key={type} value={type}>
                      {t(pretty(type))}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}
          {(dialog === "metadata" || dialog === "upload") && (
            <>
              <Field label={t("Publisher")}>
                <Input
                  name="publisher"
                  maxLength={250}
                  defaultValue={dialog === "metadata" ? currentDoc?.publisher : ""}
                />
              </Field>
              <Field label={t("Original source URL")}>
                <Input
                  name="sourceUrl"
                  type="url"
                  pattern="https?://.*"
                  defaultValue={dialog === "metadata" ? currentDoc?.sourceUrl : ""}
                />
              </Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field
                  label={t("Publication date")}
                  hint={t("Leave blank if unknown; not the assurance signing date.")}
                >
                  <Input
                    name="publicationDate"
                    type="date"
                    defaultValue={dialog === "metadata" ? currentDoc?.publicationDate || "" : ""}
                  />
                </Field>
                <Field label={t("Reporting period")}>
                  <Input
                    name="period"
                    maxLength={250}
                    defaultValue={dialog === "metadata" ? currentDoc?.reportingPeriod : ""}
                    placeholder={t("As stated in the source")}
                  />
                </Field>
              </div>
            </>
          )}
          {dialog === "claim" && (
            <>
              <Field label={t("Claim")}>
                <Textarea
                  name="text"
                  required
                  maxLength={5000}
                  placeholder={t("A single checkable statement, preserving estimated/reported wording")}
                />
              </Field>
              <Field label={t("Monitoring category")}>
                <select name="eventType" className={inputClass}>
                  {eventTypes.map((type) => (
                    <option key={type} value={type}>
                      {t(pretty(type))}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label={t("Scope")}>
                  <select
                    className={inputClass}
                    name="scope"
                    value={claimScope}
                    onChange={(event) => setClaimScope(event.target.value as Claim["scope"])}
                  >
                    {scopeLevels.map((scope) => (
                      <option key={scope} value={scope}>{t(pretty(scope))}</option>
                    ))}
                  </select>
                </Field>
                <Field label={t("Claim basis")}>
                  <select name="basis" className={inputClass} defaultValue="UNKNOWN">
                    {claimBases.map((basis) => (
                      <option key={basis} value={basis}>
                        {t(pretty(basis))}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label={t("Scope description")}>
                <Input
                  name="scopeDescription"
                  required
                  maxLength={1000}
                  placeholder={t("Name the bond, portfolio or project covered")}
                />
              </Field>
              <BondSelect
                workspace={workspace}
                issuerId={currentDoc?.issuerId}
                required={claimScope === "BOND"}
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label={t("Event / effective date")}>
                  <Input name="eventDate" type="date" />
                </Field>
                <Field label={t("Reporting period")}>
                  <Input name="period" maxLength={250} />
                </Field>
              </div>
              <details>
                <summary className="min-h-11 cursor-pointer py-3 text-sm text-muted">
                  {t("Optional metric fields")}
                </summary>
                <div className="flex flex-col gap-3">
                  <Field label={t("Metric name")}>
                    <Input name="metric" maxLength={250} />
                  </Field>
                  <Field label={t("Value as reported")}>
                    <Input name="value" maxLength={250} />
                  </Field>
                  <Field label={t("Unit / currency")}>
                    <Input name="unit" maxLength={100} />
                  </Field>
                </div>
              </details>
            </>
          )}
          {dialog === "link" && (
            <>
              <BondSelect workspace={workspace} issuerId={currentDoc?.issuerId} required />
              <Field label={t("Relationship")}>
                <select name="relationship" className={inputClass}>
                  {["TERMS_FOR", "FRAMEWORK_APPLIES_TO", "REVIEW_COVERS", "REPORT_COVERS"].map(
                    (relationship) => (
                      <option key={relationship} value={relationship}>{t(pretty(relationship))}</option>
                    ),
                  )}
                </select>
              </Field>
            </>
          )}
          {(dialog === "claim" || dialog === "link") && (
            <Field
              label={`${t("Exact source passage")} · PDF p.${pageNumber}`}
              hint={t("The quote must occur on this source page. Include the necessary table headings and units.")}
            >
              <Textarea name="quote" required maxLength={20000} defaultValue={selection} rows={5} />
            </Field>
          )}
          {dialog === "export" && (
            <Field
              label={t("Replay as-of date (optional)")}
              hint={t("Only documents published on or before this day are included. UNKNOWN dates are excluded from replay. Human review decisions are never sent to analysis.")}
            >
              <Input name="asOfDate" type="date" />
            </Field>
          )}
          {error && (
            <p role="alert" className="text-sm text-accent">
              {error}
            </p>
          )}
          {busy && (
            <p role="status" className="text-sm text-muted">
              {busy}
            </p>
          )}
          <Button
            variant="primary"
            type="submit"
            disabled={
              disabled ||
              (dialog === "extract" &&
                (planning ||
                  !serverInfo?.configured ||
                  !budgetValid ||
                  extractPlan.pending.length === 0))
            }
          >
            {busy
              ? t("Working…")
              : dialog === "extract"
                ? batchStatus === "STOPPED" || batchStatus === "PARTIAL" || batchStatus === "FAILED"
                  ? `${t("Retry unfinished pages")} (${extractPlan.pending.length})`
                  : `${t("Start extraction")} (${extractPlan.pending.length} ${countLabel(extractPlan.pending.length, "page", "pages")})`
                : dialog === "export"
                  ? t("Download input package")
                  : dialog === "upload"
                    ? t("Read and save PDF")
                    : t("Save")}
          </Button>
        </form>
      </Modal>

      <Modal
        open={consentDialog !== null}
        closeLabel={t("Close dialog")}
        onOpenChange={(open) => {
          if (!open) setConsentDialog(null);
        }}
        title={t("Allow graph analysis?")}
        description={t("Graph analysis sends only the claim text, evidence quotes, cited page text and metadata described below to the configured graph service. Nothing is sent until you allow it.")}
      >
        <div className="flex flex-col gap-4 text-sm">
          <ul className="flex list-disc flex-col gap-2 pl-5 text-muted">
            <li>{t("What is sent: claim text, evidence quotes and the text of the pages those quotes cite, plus issuer/bond/document metadata.")}</li>
            <li>{t("What stays local: PDF bytes, the local browser database and your review decisions.")}</li>
            <li>{t("Where: the configured graph endpoint")} — <code className="break-all">{import.meta.env.VITE_ANALYSIS_URL ?? "http://127.0.0.1:8787"}</code>.</li>
            <li>{t("Purpose: deterministic rule analysis produces findings for you to review; it never makes the final decision.")}</li>
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              onClick={() => {
                setGraphConsent(true);
                try { localStorage.setItem(graphConsentKey, "allowed"); } catch { /* session consent still applies */ }
                setConsentDialog(null);
                if (consentDialog === "agent") void runAgentCycle(true);
                else void runAnalysis(false, true);
              }}
            >
              {t("I understand — allow graph analysis")}
            </Button>
            <Button
              onClick={() => {
                setGraphConsent(false);
                try { localStorage.setItem(graphConsentKey, "declined"); } catch { /* session consent still applies */ }
                setConsentDialog(null);
              }}
            >
              {t("Not now — keep manual workflow")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
    </LocaleContext.Provider>
  );
}

function BondSelect({
  workspace,
  issuerId,
  required,
}: {
  workspace: Workspace;
  issuerId?: string;
  required: boolean;
}) {
  const locale = useContext(LocaleContext);
  const t = (text: string) => translate(locale, text);
  return (
    <Field
      label={`${t("Related bond")} ${required ? t("(required)") : t("(optional)")}`}
      hint={t("A related bond does not turn project or portfolio figures into bond figures.")}
    >
      <select name="bondId" className={inputClass} required={required} defaultValue="">
        <option value="">{t("Not assigned")}</option>
        {workspace.bonds
          .filter((bond) => bond.issuerId === issuerId)
          .map((bond) => (
            <option key={bond.id} value={bond.id}>
              {bond.name}
            </option>
          ))}
      </select>
    </Field>
  );
}

function Empty({ text }: { text: string }) {
  return <Panel className="border-dashed py-8 text-sm text-muted">{text}</Panel>;
}

function ClaimCard({
  claim,
  workspace,
  openDocument,
  issues,
  children,
  evidenceTourTarget,
}: {
  claim: Claim;
  workspace: Workspace;
  openDocument: (id: string, page: number) => void;
  issues?: ReconciliationIssue[];
  children?: ReactNode;
  evidenceTourTarget?: string;
}) {
  const locale = useContext(LocaleContext);
  const t = (text: string) => translate(locale, text);
  const review = latestReview(workspace, claim);
  const history = workspace.reviews.filter((row) => row.claimId === claim.id);
  return (
    <Panel>
      <div className="flex flex-wrap gap-2">
        <Badge accent={!review}>{review ? t(pretty(review.decision)) : t("Review pending")}</Badge>
        <Badge>{claim.scope}</Badge>
        <Badge>{t(pretty(claim.basis))}</Badge>
        <Badge
          title={
            claim.extractionMethod === "LLM" && claim.extractionModel
              ? `${t("Extracted by")} ${claim.extractionModel} · ${claim.extractionPromptVersion ?? "extraction-v1"} · ${claim.extractionAt?.slice(0, 19).replace("T", " ")}`
              : t("Captured manually by an analyst")
          }
        >
          {claim.extractionMethod === "LLM" ? t("AI-extracted") : t("Manual")}
        </Badge>
        {claim.extractionUncertainty && (
          <Badge title={t("Extraction ambiguity only — not a verification confidence")}>
            {t("Extraction uncertainty:")} {" "}{t(pretty(claim.extractionUncertainty.kind))}
          </Badge>
        )}
      </div>
      {claim.extractionMethod === "LLM" &&
        (claim.extractionRunId || claim.extractionBatchId) && (
          <p data-extraction-claim={claim.id} className="mt-2 break-all text-xs text-muted">
            {t("Run")} {" "}{claim.extractionRunId ?? t("not recorded")}
            {claim.extractionBatchId ? ` · ${t("batch")} ${claim.extractionBatchId}` : ""} ·{" "}
            {claim.extractionModel ?? t("model unknown")} ·{" "}
            {claim.extractionPromptVersion ?? t("prompt unknown")}
          </p>
        )}
      <h3
        className="mt-3 text-lg"
        data-explainable
        data-explain-kind="claim"
        data-explain-title={claim.documentId}
      >
        {claim.text}
      </h3>
      <p className="mt-2 text-xs text-muted">
        {claim.scopeDescription} · {t(pretty(claim.eventType))} ·{" "}
        {claim.reportingPeriod || t("Period not recorded")}
      </p>
      {claim.extractionUncertainty && (
        <p className="mt-3 rounded-md border border-line bg-surface-2 p-3 text-xs">
          <span className="font-medium">{t("Extraction uncertainty:")}</span>{" "}
          {claim.extractionUncertainty.reason}{" "}
          <span className="text-muted">
            {t("Describes source ambiguity only; it is not a verification confidence or review decision.")}
          </span>
        </p>
      )}
      {issues && issues.length > 0 && (
        <div className="mt-3 rounded-md border border-line p-3 text-xs">
          <p className="font-medium">{t("Reconciliation — for human review (claim unchanged)")}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted">
            {issues.map((issue, index) => (
              <li key={`${issue.code}-${index}`}>
                <span className="text-fg">{issue.code}</span>: {issue.message}
              </li>
            ))}
          </ul>
        </div>
      )}
      {claim.evidenceIds.map((ref) => {
        const evidence = workspace.evidence.find((row) => row.id === ref)!;
        const doc = workspace.documents.find((row) => row.id === evidence.documentId)!;
        return (
          <div key={ref} className="mt-4 border-l-2 border-accent pl-4">
            <blockquote
              className="whitespace-pre-wrap break-words text-sm text-muted"
              data-explainable
              data-explain-kind="quote"
              data-explain-title={doc.title}
              data-explain-page={evidence.page}
            >
              {evidence.quote}
            </blockquote>
            <Button
              variant="ghost"
              className="mt-2 h-auto justify-start px-0 text-left"
              data-tour={evidenceTourTarget}
              onClick={() => openDocument(doc.id, evidence.page)}
            >
              <FileText size={14} />
              <span>
                {doc.title} · p.{evidence.page}
              </span>
            </Button>
          </div>
        );
      })}
      {review && <p className="mt-3 text-sm">{t("Review:")} {" "}{review.reason}</p>}
      {history.length > 0 && (
        <details className="mt-3 text-xs text-muted">
          <summary className="min-h-11 cursor-pointer py-3">
            {t("Review history (")}{history.length})
          </summary>
          {history.map((item) => (
            <p key={item.id} className="mb-2">
              {item.reviewedAt} · {item.decision} · {item.reason}
            </p>
          ))}
        </details>
      )}
      {children}
    </Panel>
  );
}
