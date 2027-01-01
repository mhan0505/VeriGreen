import { createContext, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { locales, translate, translateFinding, type Locale } from "./messages";
import { QuickGuide } from "./quick-guide";
import { PassageHelper } from "./passage-helper";
import { IssuerQuestions } from "./issuer-questions";
import { RestoreRecords, StartReview } from "./start-review";
import { ReviewQuestion, type QuestionMemory } from './review-question';
import { MonitoringOverview } from './monitoring-overview';
import type { HkexResults } from '@/lib/product/hkex';
import { ObjectiveHelp } from './objective-help';
import { isGreeting, validObjective } from '@/lib/product/objective';
import { routeQuestion } from '@/lib/product/conversation';
import { findingTopic } from "./finding-topic";
import { ReportBrief } from "./report-brief";
import type { AgentAnalyze } from "@/lib/product/agent-cycle";
import { lazy, Suspense } from "react";
import { localizedValue, localizedMetric, shortId } from "./local-values";
import { repeatedSignal } from "@/lib/product/follow-up";
import { ReaderPage } from "./reader";
import { useReaderNavigation, useReviewSession } from "./reader-navigation";
import { ReviewQueue } from "./reader-review";
import { useDeskLocation, destinations, groupName, type View } from "./desk-location";
import { DeskNav } from './desk-nav';
import { SavedReports, ReportScopePanel } from './report-tools';
import { AuditTrail } from './audit-trail';
import { StorageBackup } from './storage-backup';
import { SystemStatus } from './system-status';
import { serviceFetch } from '@/lib/product/service-status';
import { WorkspaceOverview, BondWatchlist } from "./workspace-overview";
import { ComparisonOverview, HistoricalScope, SavedResults, AttemptStatus, type Attempt } from './comparison-views';
import { comparisonScope, comparisonTime, previousComparison, savedDate, type Comparison } from '@/lib/product/comparisons';
import { SavedCycles } from './saved-cycles';
import { EvidenceStatus } from "./evidence-status";
import { evidenceText } from '@/lib/product/evidence-status';
import { validDay, validInstant } from '@/lib/product/monitor-source';
import { LibraryFilters, TextCoverage } from "./library-filters";
import { emptyFilters, filterDocuments } from "@/lib/product/library-filter";
import { reviewScope } from "@/lib/product/overview";
import { PageSuggestions } from "./page-rank";
import { pdfReaderHref } from "@/lib/product/links";
import { ocrNeedsReview, type OcrLanguage, type OcrResult } from "@/lib/product/ocr";
import { OcrPanel } from "./ocr-panel";
import { authEnabled } from "@/lib/auth/client";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { resolveTenant } from "@/lib/product/tenant";
import { hongKongDay, monitorKey, restoreMonitor } from "@/lib/product/monitoring";
import { kpiSummary, monitoringSummary } from "@/lib/product/monitoring-summary";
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
  readAuditLog,
  saveAuditLog,
  type AuditAction,
  type AuditEntry,
} from "@/lib/product/audit";
import { findingScope, findingState, sortFindingsForTriage, validateAnalysisResult } from "@/lib/product/analysis";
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
  House,
  Leaf,
  Link2,
  LoaderCircle,
  Moon,
  Sun,
  Plus,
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
  validateWorkspace,
} from "@/lib/product/workspace";
import {
  configureStorageTenant,
  loadPdf,
  hasMatchingPdf,
  loadWorkspace,
  StorageUnavailable,
  restoreWithin,
  replaceWorkspace,
  saveWorkspace,
  appendExtractionRun,
  recordExtractionRun,
  listExtractionRuns,
  getCachedExtraction,
  putCachedExtraction,
  appendReport,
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
  REPORT_MAX_CLAIMS,
  REPORT_MAX_GRAPH_FINDINGS,
  REPORT_GENERATION_VERSION,
  reportInputHash,
} from "@/lib/product/report";
import { reportText } from "@/lib/product/report-locales";
import { exportEvidenceReport, reportScope, scopedReportRequest, decisionAppendix } from "@/lib/product/report-scope";
import { EvidenceQA } from "@/components/product/evidence-qa";
import { printReport } from "./print-report";
import { relatedComparison, comparisonReference } from "@/lib/product/related-comparison";
import { validateGeneratedReport } from "@/lib/product/report-audit";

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
const MonitoringHub = lazy(() => import("./monitoring-hub").then(({ MonitoringHub }) => ({ default: MonitoringHub })));
const pageLabel = (locale: Locale, page: number) => locale === "zh" ? `第 ${page} 頁` : locale === "vi" ? `tr. ${page}` : `p.${page}`;
const localDate = (locale: Locale, date: string) => locale === "vi" ? date.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1") : date;
const guideKey = "verigreen.guide-seen";
async function restoredSnapshot(record: AnalysisRecord, workspace: Workspace) {
  const date = savedDate(record);
  // Reconstruct the same date-filtered, cited-pages-only input the graph saw.
  // A legacy live result with no recoverable cutoff cannot be treated as current.
  const request = createAnalysisRequest(workspace, date ?? null);
  const [inputHash, reviewHash] = await Promise.all([
    sha256Hex(stableJson(request.workspace)), sha256Hex(stableJson(workspace.reviews)),
  ]);
  // IDs can be reused after replacing a pack. Only attach findings to the exact
  // cited input. The original history stays available in the browser.
  if (record.inputHash !== inputHash) return null;
  const result = validateAnalysisResult(record.result, request.workspace);
  if (result.requestId !== record.requestId) throw new Error("Mismatched snapshot");
  return {
    date: date ?? "",
    analysis: { result, source: record.source, recordId: record.resultId, inputHash: record.inputHash,
      date, at: record.at, documents: request.workspace.documents.length, claims: request.workspace.claims.length },
    stale: date === undefined || (record.reviewHash === undefined ? workspace.reviews.length > 0 : record.reviewHash !== reviewHash),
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
    <details className="text-sm" data-engine-status>
      <summary className="cursor-pointer py-3 text-muted">
        {t("Engine status")} · {t("Evidence integrity")}: <span className="text-fg">{integrity}</span>
        {engine && <> · {engine.name} {engine.version}</>}
      </summary>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-medium">{t("Engine status")}</h3>
        <Button onClick={onCheck}>
          <Search size={14} />
          {t("Check graph connection")}
        </Button>
      </div>
      <dl className="my-3 grid gap-2 text-sm sm:grid-cols-2">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-3 bg-bg px-3 py-2"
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
    </details>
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
  onOpen: (documentId: string, page: number, quote?: string) => void;
}) {
  const t = (text: string) => translate(locale, text);
  const rule = ruleOfFinding(finding.id);
  const commitmentGap = rule === "G8" && claims.length === 2 &&
    claims.some(c => c.basis === "COMMITMENT") && claims.some(c => c.basis === "REPORTED_ACTUAL");
  const ordered = [...claims].sort((left, right) => {
    if (commitmentGap) return Number(right.basis === "COMMITMENT") - Number(left.basis === "COMMITMENT");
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
    : localizedValue(locale, { valueRaw: `${delta.startsWith("-") ? "" : "+"}${delta}`, unit: last.unit });
  const formattedPercent = change?.percent
    ? `${change.percent.startsWith("-") ? "" : "+"}${formatDecimalLocalized(change.percent, locale)}`
    : null;
  const formatValue = (claim: Claim) => localizedValue(locale, claim);
  const period = (claim: Claim) => localDate(locale, claim.eventDate || claim.reportingPeriod || shortId(claim.id));
  const state = findingState(workspace, finding);
  const conclusion =
    state.review?.decision === "SUPPORTED"
      ? `${t("Resolved")}: ${t("Supported")}`
      : state.review?.decision === "OUTDATED"
        ? evidenceText[locale].OUTDATED
        : state.alertDecision === "YES"
      ? t("Contradiction — alert raised")
      : state.alertDecision === "NEEDS_REVIEW"
        ? t("Uncertain — human review required")
        : finding.id.startsWith("F-R1-") ? t("Status update — no alert")
        : finding.id.startsWith("F-R2-") ? t("Allocation changed — no alert")
        : finding.id.startsWith("F-R3-") ? t("Estimate revised — no alert")
        : t("Value changed — no alert");
  const latest = state.review;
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
          className="mt-4 rounded-lg bg-bg p-4 tabular-nums"
          data-story
          data-explainable
          data-explain-kind="finding"
          data-explain-title={rule || finding.id}
        >
          <p className="font-semibold text-accent">{locale === "vi" ? "Đối chiếu nguồn" : locale === "zh" ? "來源比對" : "Source comparison"}</p>
          {ordered.length > 1 && sameMetric && first && last ? (
            <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">{t(commitmentGap ? "Commitment" : "Before")}</dt>
                <dd className="mt-0.5">
                  {period(first)} · {formatValue(first)} · {shortId(first.id)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t(commitmentGap ? "Reported" : "After")}</dt>
                <dd className="mt-0.5">
                  {period(last)} · {formatValue(last)} · {shortId(last.id)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("Change")}</dt>
                <dd className="mt-0.5">
                  {formattedDelta !== null
                    ? `${formattedDelta}${formattedPercent !== null ? ` (${formattedPercent}%)` : ""}`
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
                    {period(claim)} · {formatValue(claim)} ·{" "}
                    {localizedMetric(locale, claim.metricName || shortId(claim.id))}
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
                    {period(claim)} · {shortId(claim.id)}
                  </span>
                </li>
              ))}
            </ol>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            {lastClaim && lastEvidence && (
              <Button onClick={() => onOpen(lastClaim.documentId, lastEvidence.page, lastEvidence.quote)}>
                <BookOpen size={14} />
                {t("Open cited page")}
              </Button>
            )}
            <p className="text-muted">
              {`${t("Status")}: `}
              {latest
                ? `${evidenceText[locale][latest.decision]} · ${localDate(locale, latest.reviewedAt.slice(0, 10))} · ${latest.reason}`
                : t("Pending human review")}
            </p>
          </div>
        </div>
      )}
      <details className="mt-4 rounded-lg border border-line bg-bg p-4" data-audit>
        <summary className="cursor-pointer text-sm font-medium">{t("Audit trail")}</summary>
        <p className="mt-2 break-all font-mono text-xs text-muted">{finding.id} · {t("Machine signal")}: {finding.status} / {finding.alertDecision}</p>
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
            const claimDecisions = workspace.reviews.filter((review) => review.claimId === claim.id &&
              (!review.findingId || (review.findingId === finding.id && (!review.findingReason || review.findingReason === finding.reason))));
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
                             .map((review) => `${review.findingId ?? claim.id} · ${evidenceText[locale][review.decision]} · ${comparisonTime(review.reviewedAt)} · ${review.reason}`)
                            .join(" | ")
                        : t("No human decision yet")}
                    </dd>
                  </div>
                </dl>
                {claimEvidence.map((item) => (
                  <div key={item.id} className="mt-2 flex flex-wrap gap-2 border-t border-line pt-2">
                    <span className="text-muted">
                      {t("Evidence quote")} · {item.documentId} {pageLabel(locale, item.page)} · {t("Quote SHA-256")}:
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
  const [dark, setDark] = useState(false);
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
  // Restoring browser data must never navigate away from the landing page.
  const [home, setHome] = useState(true);
  const [hasMonitorRecords, setHasMonitorRecords] = useState(false);
  const [ready, setReady] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const [restoreProblem, setRestoreProblem] = useState<"blocked" | "failed" | null>(null);
  const [historyProblem, setHistoryProblem] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [pdfMissing, setPdfMissing] = useState(false);
  const [filters, setFilters] = useState(emptyFilters);
  const [claimFilter, setClaimFilter] = useState("all");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  // Keep translation keys for static notices so changing language updates
  // the visible status without replaying the action or translating source text.
  const [notice, setNotice] = useState("");
  const [view, setView] = useState<View>("overview");
  const [bondId, setBondId] = useState("all");
  const [showLibrary, setShowLibrary] = useState(false);
  const [query, setQuery] = useState("");
  const [docId, setDocId] = useState<string | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [selection, setSelection] = useState("");
  const [dialog, setDialog] = useState<DialogName>(null);
  const [homePdf, setHomePdf] = useState<File | null>(null);
  const [lookupCode, setLookupCode] = useState('');
  const [recentLookup, setRecentLookup] = useState<HkexResults>();
  const [questionMemory, setQuestionMemory] = useState<QuestionMemory>();
  const [localDraft,setLocalDraft] = useState('');
  const [focusObjective, setFocusObjective] = useState(false);
  const [claimScope, setClaimScope] = useState<Claim["scope"]>("UNKNOWN");
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [ocrLanguage, setOcrLanguage] = useState<OcrLanguage>("eng");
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
  const [reportTitle, setReportTitle] = useState("");
  const [reportAsOf, setReportAsOf] = useState("");
  const [reportSelection, setReportSelection] = useState<string[] | null>(null);
  const [reportOutput, setReportOutput] = useState<{
    scopeKey: string;
    locale: Locale;
    markdown: string;
    model: string;
    promptVersion: string;
    schemaVersion: string;
    at: string;
    inputHash: string;
    tokens: TokenUsage;
    estimatedCostUsd: number;
  } | null>(null);
  const [reportRevision, setReportRevision] = useState(0);
  const [pendingReport, setPendingReport] = useState<ReportRecord | null>(null);
  const reportTenant = useRef(tenant.tenantKey);
  type ActiveResult = Omit<Comparison, 'stale'> & {
    inputHash?: string;
    pendingSave?: () => Promise<AnalysisRecord>;
  };
  const [analysis, setAnalysis] = useState<ActiveResult | null>(null);
  const [latest, setLatest] = useState<Comparison | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [cycleRevision, setCycleRevision] = useState('');
  const [questionDrafts, setQuestionDrafts] = useState<Record<string,string>>({});
  const [analysisStale, setAnalysisStale] = useState(false);
  const unsavedAnalysis = Boolean(analysis?.pendingSave);
  useEffect(() => {
    if (!unsavedAnalysis && !pendingReport) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsavedAnalysis, pendingReport]);
  const [graphConsent, setGraphConsent] = useState<boolean | null>(null);
  const graphConsentKey = tenant.storagePrefix + "verigreen.graph-consent.v1";
  const [consentDialog, setConsentDialog] = useState<"agent" | "analysis" | null>(null);
  const [storedAnalyses, setStoredAnalyses] = useState<AnalysisRecord[]>([]);
  const [asOfDate, setAsOfDate] = useState("");
  const previousRun = previousComparison(storedAnalyses, analysis?.recordId);
  const dateChanged = !!analysis && (analysis.date ?? '') !== asOfDate;
  const [returnView, setReturnView] = useState<View | null>(null);
  const [citation, setCitation] = useState<{ documentId: string; page: number; quote?: string } | null>(null);
  const readerNavigation = useReaderNavigation(view === "documents" && !!docId);
  const reviewSession = useReviewSession(tenant.tenantKey);
  const [agentUI, setAgentUI] = useState<typeof import("./agent-activity")>();
  useEffect(() => {
    if (view === "agent" && !agentUI) {
      void import("./agent-activity").then(setAgentUI).catch(() => setError("Agent planning is unavailable."));
    }
  }, [view, agentUI]);
  const agentText = agentUI?.agentCopy(locale);
  const [customGoal, setAgentGoal] = useState<string | null>(null);
  const agentGoal = customGoal ?? agentText?.goal ?? "";
  const greeting = isGreeting(agentGoal);
  const localIntent = customGoal !== null ? routeQuestion(agentGoal) : null;
  const unsupportedGoal = !!localIntent && !['help','answer','setup','why'].includes(localIntent.kind);
  const objectiveReady = validObjective(agentGoal) && !unsupportedGoal;
  const [agentSteps, setAgentSteps] = useState<import("./agent-activity").AgentProgress | []>([]);
  const agentRun = Array.isArray(agentSteps) ? null : agentSteps;
  const agentGraph = agentRun?.steps.find((step) => step.graph)?.graph;
  const currentHandoff = !analysisStale && !dateChanged && analysis && agentGraph && agentRun?.replayDate === (asOfDate || null)
    && analysis.result.requestId === agentGraph.requestId && (analysis.recordId ?? null) === agentGraph.savedId ? analysis : null;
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
  useEffect(() => {
    if (home || view !== 'monitor') setLookupCode('');
    if (!focusObjective) return;
    if (home || view !== 'agent' || !optionsOpen) {
      setFocusObjective(false);
    } else if (agentUI && !busy) {
      const field = document.querySelector<HTMLTextAreaElement>('[data-tour="agent-objective"]');
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ block: 'center', behavior: 'instant' });
      setFocusObjective(false);
    }
  }, [home, view, optionsOpen, agentUI, focusObjective, busy]);
  // Load the audit log and schedule after mount: reading localStorage during
  // render would differ between the server HTML and the first client render.
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);
  const [auditProblem, setAuditProblem] = useState(false);
  const pendingAudit = useRef<AuditEntry[]>([]);
  const [auditSession] = useState(() => new Map<string,string>());
  const auditPrefix = useRef(tenant.storagePrefix);
  const [lastExport, setLastExport] = useState<string | null>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (view !== 'storage' || !storageReady) return;
    let active = true;
    setLastExport(null);
    if (auditLog.some(entry => entry.action === 'workspace.export')) {
      void sha256Hex(stableJson(workspace)).then(hash => {
        const match = [...auditLog].reverse().find(entry => entry.action === 'workspace.export' && entry.detail.endsWith(` sha256=${hash}`));
        if (active) setLastExport(match?.at ?? null);
      }).catch(() => { /* An unmatched export date must remain unknown. */ });
    }
    return () => { active = false; };
  }, [view,storageReady,workspace,auditLog]);
  const [graphEngine, setGraphEngine] = useState<"unknown" | "connected" | "unavailable">("unknown");

  useEffect(() => {
    try {
      const savedLanguage = localStorage.getItem(tenant.storagePrefix + languageKey);
      setDark(localStorage.getItem(tenant.storagePrefix + "verigreen-theme") === "dark");
      setLocale(savedLanguage === 'vi' || savedLanguage === 'zh' ? savedLanguage : 'en');
      const savedConsent = localStorage.getItem(graphConsentKey);
      setGraphConsent(savedConsent === "allowed" ? true : savedConsent === "declined" ? false : null);
      setGuide(localStorage.getItem(tenant.storagePrefix + guideKey) === '1' ? null : 'ask');
    } catch {
      setGraphConsent(null);
      setGuide("ask");
    }
    const savedSchedule = loadSchedule(tenant.storagePrefix);
    setSchedule(savedSchedule);
    setAgentLastRun(savedSchedule.lastRunAt ?? "");
    auditPrefix.current = tenant.storagePrefix;
    pendingAudit.current = [];
    const log = readAuditLog(tenant.storagePrefix);
    setAuditLog(log.entries);
    setAuditProblem(log.problem);
  }, [graphConsentKey, tenant.storagePrefix]);

  useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-HK" : locale;
  }, [locale]);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);

  useEffect(() => {
    let active = true;
    serviceFetch("/api/agent-plan")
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
    try { localStorage.setItem(tenant.storagePrefix + languageKey, value); } catch { /* Session preference still works. */ }
  }

  useEffect(() => {
    if (!home && view !== "overview") return;
    try {
      const saved = !tenant.anonymous && localStorage.getItem(monitorKey(tenant.storagePrefix));
      setHasMonitorRecords(!!saved && restoreMonitor(saved).entries.length > 0);
    } catch {
      // The monitoring hub handles unavailable or invalid storage on opening.
      setHasMonitorRecords(false);
    }
  }, [home, view, tenant.anonymous, tenant.storagePrefix]);

  function navigateHome(next: boolean) {
    setHome(next);
    window.scrollTo({ top: 0, behavior: "instant" });
    document.getElementById("review-workspace")?.focus({ preventScroll: true });
  }

  function goHome() {
    if (guide === "steps") closeGuide();
    if (!home) {
      setNotice("");
      setError("");
      setShowLibrary(false);
    }
    navigateHome(true);
  }

  function startGuide() {
    setDocId(null);
    setHome(false);
    setGuide("steps");
  }

  function enterLibrary() {
    setQuery("");
    setFilters(emptyFilters);
    setClaimFilter("all");
    setDocId(null);
    setReturnView(null);
    setCitation(null);
    setView("documents");
    navigateHome(false);
  }

  function closeGuide() {
    setGuide(null);
    try { localStorage.setItem(tenant.storagePrefix + guideKey, "1"); } catch { /* Closing still works for this visit. */ }
    guideButton.current?.focus();
  }

  function changeGuideStep(step: number) {
    // Keep each highlighted agent control mounted before QuickGuide measures it.
    if (step >= 1 && step <= 3) { setOptionsOpen(true); setView("agent"); }
    if (step === 4) setView("findings");
    if (step >= 5) setView("claims");
  }

  const historyGeneration = useRef(0);
  async function retryAnalysisSave(save: () => Promise<AnalysisRecord>) {
    const record = await save();
    setAnalysis(current => current?.pendingSave === save ? {
      ...current, pendingSave: undefined, inputHash: record.inputHash, recordId: record.resultId,
    } : current);
    setLatest(current => current?.at === record.at ? { ...current, recordId: record.resultId } : current);
    if (currentHandoff && agentRun && agentGraph) {
      setAgentSteps({ ...agentRun, steps: agentRun.steps.map(step => step.graph === agentGraph
        ? { ...step, graph: { ...agentGraph, savedId: record.resultId }, missingSnapshot: false } : step) });
    }
    await restoreHistory(workspace, false);
  }

  async function restoreHistory(saved: Workspace, attach = !analysis, refreshLatest = false) {
    const generation = ++historyGeneration.current;
    const current = () => historyGeneration.current === generation;
    try {
      const records = await restoreWithin(listAnalyses(5));
      if (!current()) return;
      // A damaged entry must not hide an older usable comparison. Leave the
      // original store untouched and show a warning for a partial read.
      const ids = (values: unknown) => Array.isArray(values) && values.every(id => typeof id === "string");
      const readable = records.filter(record => typeof record?.resultId === "string" &&
        validInstant(record.at) &&
        (record.source === "http" || record.source === "file") &&
        typeof record.requestId === "string" && record.result?.requestId === record.requestId &&
        (savedDate(record) == null || validDay(savedDate(record))) &&
        record.result.contractVersion === 'sentinel-analysis-v1' &&
        typeof record.inputHash === "string" && Array.isArray(record.result?.findings) &&
        record.result.findings.every(finding => ids(finding?.claimIds) && ids(finding.evidenceIds) &&
          typeof finding.id === "string" && typeof finding.reason === "string" && typeof finding.nextAction === "string" &&
          ['SUPPORTED','CONTRADICTED','UNVERIFIED','OUTDATED'].includes(finding.status) && ['NO','YES','NEEDS_REVIEW'].includes(finding.alertDecision)) &&
        (!record.result.engine || typeof record.result.engine.version === "string"));
      let incomplete = readable.length !== records.length;
      setStoredAnalyses(readable);
      if (attach || refreshLatest) {
        // Imports share the browser's history. Walk the five visible entries in
        // descending order; never attach a result based on a reused ID alone.
        const snapshot = await restoreWithin((async () => {
          for (const record of readable) {
            if (!current()) break;
            try {
              const match = await restoredSnapshot(record, saved);
              if (match) return match;
            } catch {
              incomplete = true;
            }
          }
        })());
        if (!current()) return;
        if (snapshot) {
          setLatest({ ...snapshot.analysis, stale: snapshot.stale });
          if (attach) {
            setAsOfDate(snapshot.date);
            setAnalysis(snapshot.analysis);
            setAnalysisStale(snapshot.stale);
          }
        }
      }
      setHistoryProblem(incomplete);
    } catch {
      if (current()) setHistoryProblem(true);
    }
  }

  useEffect(() => {
    let active = true;
    const generation = historyGeneration;
    generation.current++;
    configureStorageTenant(tenant);
    reportTenant.current = tenant.tenantKey;
    setReady(false);
    setRestoreProblem(null);
    setHistoryProblem(false);
    setSaveState("idle");
    setError("");
    setNotice("");
    setDocId(null);
    setBondId("all");
    setView("overview");
    setFilters(emptyFilters);
    setClaimFilter("all");
    setQuery("");
    setPendingReport(null);
    auditSession.clear();
    setReportAsOf('');
    setReportTitle('');
    setReportSelection(null);
    setReportOutput(null);
    setHome(true);
    setHomePdf(null);
    setAgentGoal(null);
    setLookupCode('');
    setRecentLookup(undefined);
    setQuestionMemory(undefined);
    setLocalDraft('');
    setStorageReady(false);
    setAnalysis(null);
    setLatest(null);
    setAttempt(null);
    setOptionsOpen(false);
    setQuestionDrafts({});
    setAnalysisStale(false);
    setStoredAnalyses([]);
    setWorkspace(emptyWorkspace);
    setAsOfDate("");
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
    restoreWithin(loadWorkspace())
      .then(async (saved) => {
        if (!active) return;
        if (saved) {
          setWorkspace(saved);
          if (saved.documents.length === 5 && saved.documents.every(doc => doc.origin === "PINNED_PILOT") && saved.claims.length === 16)
            setAsOfDate("2025-12-31");
          await restoreHistory(saved, true);
          if (!active) return;
        }
        setStorageReady(true);
      })
      .catch((reason) => {
        if (active) setRestoreProblem(reason instanceof StorageUnavailable ? "blocked" : "failed");
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
      generation.current++;
    };
    // Re-scope storage whenever the tenant changes (sign-in/out or user switch).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant.tenantKey, tenant.anonymous, restoreAttempt]);

  const activeBond = workspace.bonds.find((bond) => bond.id === bondId);
  const scopedDocuments = useMemo(() => workspace.documents.filter((doc) =>
    !activeBond || doc.issuerId === activeBond.issuerId), [workspace.documents, activeBond]);
  const documents = useMemo(() => filterDocuments(scopedDocuments, filters).filter((doc) =>
    `${doc.title} ${doc.publisher} ${doc.type} ${translate(locale, pretty(doc.type))}`.toLowerCase().includes(query.trim().toLowerCase())),
    [scopedDocuments, filters, query, locale]);
  const currentDoc = workspace.documents.find((doc) => doc.id === docId);
  const currentPage = currentDoc?.pages.find((page) => page.number === pageNumber);
  const scopedClaims = useMemo(() => workspace.claims.filter((claim) => !activeBond ||
    (claim.issuerId === activeBond.issuerId && (!claim.bondId || claim.bondId === activeBond.id))), [workspace.claims, activeBond]);
  const claims = scopedClaims.filter((claim) =>
    `${claim.id} ${claim.text} ${claim.scopeDescription}`.toLowerCase().includes(query.trim().toLowerCase()));
  const { pending: scopedPending, unassessed, insufficient, open } = useMemo(
    () => reviewScope(workspace, scopedClaims, dateChanged ? undefined : analysis?.result.findings), [workspace, scopedClaims, analysis, dateChanged]);
  const visibleIds = new Set(claims.map(claim => claim.id));
  const pending = scopedPending.filter(claim => visibleIds.has(claim.id));
  const openAlerts = (claim: Claim) => open.get(claim.id) ?? [];
  const shownClaims = claims.filter(claim => {
    if (claimFilter === "pending") return unassessed.has(claim.id);
    if (claimFilter === "more") return insufficient.has(claim.id);
    if (claimFilter === "alerts") return openAlerts(claim).length > 0;
    return true;
  });
  const reconciliation = useMemo(() => workspaceReconciliation(workspace), [workspace]);
  const budgetUsd = Number(budgetInput);
  const budgetValid = Number.isFinite(budgetUsd) && budgetUsd >= 0;
  const spentSoFar = Object.values(pageStates).reduce((sum, state) => sum + (state.costUsd ?? 0), 0);

  useEffect(() => {
    if (dialog !== "extract") return;
    let active = true;
    serviceFetch("/api/extract")
      .then(async (response) => {
        if (!response.ok) throw new Error("The extraction service is not available right now.");
        const info = (await response.json()) as ServerInfo;
        if (active) setServerInfo(info);
      })
      .catch((reason) => {
        if (active) {
          setExtractError(messageOf(reason, "Something went wrong."));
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
    setPdfMissing(false);
    if (!currentDoc) return;
    if (currentDoc.pdfPath) {
      setPdfUrl(currentDoc.pdfPath);
      return;
    }
    loadPdf(currentDoc.id)
      .then((blob) => {
        if (active && !blob) setPdfMissing(true);
        if (active && blob) {
          objectUrl = URL.createObjectURL(blob);
          setPdfUrl(objectUrl);
        }
      })
      .catch(() => {
        if (active)
          setError("Cannot open the stored PDF. The extracted page text is still available.");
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
    setSaveState("saving");
    try {
      await saveWorkspace(checked, pdf);
      setSaveState("saved");
    } catch (reason) {
      setSaveState("failed");
      throw new Error(`${t("Could not save. Check browser storage and retry.")} ${messageOf(reason, "")}`);
    }
    historyGeneration.current++;
    setWorkspace(checked);
    setReportOutput(null);
    // Keep the previous result visible but mark it stale: the workspace no
    // longer matches the snapshot the analysis ran against. The user can
    // re-run or clear it; nothing is silently presented as current.
    if (analysis) setAnalysisStale(true);
    setLatest(current => current && { ...current, stale: true });
  }

  // Never overwrite an unreadable log. Re-read before retrying so that events
  // saved in another tab while storage was blocked are also retained.
  function flushAudit() {
    if (auditPrefix.current !== tenant.storagePrefix) return;
    const saved = readAuditLog(tenant.storagePrefix);
    const next = [...saved.entries, ...pendingAudit.current].slice(-500);
    const failed = saved.problem || (pendingAudit.current.length > 0 && !saveAuditLog(next, tenant.storagePrefix));
    if (!failed) pendingAudit.current = [];
    const ids = new Set(next.map(row=>row.id));
    setAuditLog(current => saved.problem && !saved.entries.length
      ? [...current.filter(row => !ids.has(row.id)), ...next].slice(-500) : next);
    setAuditProblem(failed);
  }
  function recordAudit(action: AuditAction, detail: string) {
    if (auditPrefix.current !== tenant.storagePrefix) return;
    pendingAudit.current = appendAuditEntry(pendingAudit.current, { action, detail });
    flushAudit();
  }
  function downloadAudit() {
    download('verigreen-audit-log.json', auditExport(auditLog), 'application/json');
  }
  async function exportRecords() {
    const digest = await sha256Hex(stableJson(workspace)).catch(() => null);
    download('sentinel-evidence-pack.json', JSON.stringify(workspace, null, 2), 'application/json');
    recordAudit('workspace.export', `documents=${workspace.documents.length} claims=${workspace.claims.length} reviews=${workspace.reviews.length}${digest ? ` sha256=${digest}` : ''}`);
    setNotice('Download requested. Keep your original PDFs separately.');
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

  async function acceptOcrPreview(preview: OcrResult) {
    if (disabled || !currentDoc || !currentPage || currentPage.text.trim() || currentPage.ocr || !preview.text.trim()) return;
    const needsReview = ocrNeedsReview(preview);
    await perform(t("Saving OCR text…"), async () => {
      const next: Workspace = {
        ...workspace,
        documents: workspace.documents.map((doc) =>
          doc.id === currentDoc.id
            ? {
                ...doc,
                pages: doc.pages.map((page) =>
                  page.number === currentPage.number
                    ? {
                        ...page,
                        text: preview.text,
                        ocr: {
                          engine: preview.engine,
                          confidence: preview.confidence,
                          at: new Date().toISOString(),
                          needsReview,
                        },
                      }
                    : page,
                ),
              }
            : doc,
        ),
      };
      await commit(next);
      recordAudit("document.ocr", `doc=${currentDoc.id} page=${currentPage.number} confidence=${preview.confidence}`);
      setNotice(
        needsReview
          ? "OCR text saved with a review flag (low confidence). Check it against the PDF before capturing claims."
          : "OCR text saved. Check it against the PDF before capturing claims.",
      );
    });
  }

  function hasPinnedSources(pack: Workspace) {
    return pack.documents.length > 0 && pack.documents.every(source => workspace.documents.some(doc =>
      doc.origin === "PINNED_PILOT" && doc.id === source.id && doc.sha256 === source.sha256,
    ));
  }

  async function importPilot() {
    await perform(t("Loading AAHK documents…"), async () => {
      const response = await fetch("/pilot/workspace.json");
      if (!response.ok) throw new Error(t("The pinned pilot package could not be loaded."));
      const pilot = validateWorkspace(await response.json());
      if (hasPinnedSources(pilot)) {
        setBondId(pilot.bonds[0]?.id ?? "all");
        enterLibrary();
        return;
      }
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
      if (home) setBondId(pilot.bonds[0]?.id ?? "all");
      enterLibrary();
      setNotice(
        "Three pinned AAHK PDFs added. Publication dates and bond applicability await review.",
      );
    });
  }

  async function importDevPack() {
    await perform(t("Loading the AAHK DEV package…"), async () => {
      const response = await fetch("/pilot/workspace.dev.json");
      if (!response.ok) throw new Error(t("The pinned AAHK DEV package could not be loaded."));
      const pack = validateWorkspace(await response.json());
      // Reopen the existing example, including added decisions and other bonds.
      if (hasPinnedSources(pack)) {
        setBondId(pack.bonds[0]?.id ?? "all");
        enterLibrary();
        return;
      }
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
        if (!await confirmReplacement(pack, new Set(), 0)) return;
        await applyReplacement(pack);
        setAsOfDate("2025-12-31");
        setBondId(pack.bonds[0]?.id ?? "all");
        recordAudit("workspace.import", `pack=DEV documents=${pack.documents.length} claims=${pack.claims.length}`);
        setNotice("Loaded the AAHK DEV sample: 5 documents, 16 claims.");
        return;
      }
      const matchesExistingDevPack = stableJson(workspace) === stableJson(pack);
      if (matchesExistingDevPack) {
        enterLibrary();
        setBondId(pack.bonds[0]?.id ?? "all");
        setNotice("The AAHK DEV sample is already loaded: 5 documents, 16 claims.");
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
      if (workspace.documents.length === 0) setAsOfDate("2025-12-31");
      if (!home && view === 'agent' && customGoal && !workspace.documents.length && guide !== 'steps') {
        setOptionsOpen(true);
        setFocusObjective(true);
      } else enterLibrary();
      setBondId(pack.bonds[0]?.id ?? "all");
      recordAudit("workspace.import", `pack=DEV documents=${pack.documents.length} claims=${pack.claims.length}`);
      setNotice("Loaded the AAHK DEV sample: 5 documents, 16 claims.");
    });
  }

  async function applyReplacement(next: Workspace, retainedPdfIds?: ReadonlySet<string>) {
    setSaveState("saving");
    try {
      await replaceWorkspace(next, retainedPdfIds);
    } catch (reason) {
      setSaveState("failed");
      throw reason;
    }
    historyGeneration.current++;
    setSaveState("saved");
    resetPages();
    reviewSession.drafts.clear();
    auditSession.clear();
    reviewSession.setClaimId("");
    reviewSession.setSourceId("");
    setSelection("");
    setReportTitle("");
    setReportSelection(null);
    setReportOutput(null);
    setAgentSteps([]);
    setAgentGoal(null);
    setQuestionMemory(undefined);
    setLocalDraft('');
    setAnalysisStale(false);
    setWorkspace(next);
    enterLibrary();
    setAnalysis(null);
    setLatest(null);
    setAttempt(null);
    setOptionsOpen(false);
    setQuestionDrafts({});
    setBondId("all");
    setAsOfDate("");
  }

  async function confirmReplacement(imported: Workspace, retainedPdfIds: ReadonlySet<string>, missingPdfs: number) {
    if (pendingReport) throw new Error(t('Report ready but not saved. Retry saving or export it before reloading.'));
    if (unsavedAnalysis) throw new Error(t("Save or discard the unsaved analysis before replacing records."));
    if (!hasPortfolio) return true;
    const removed = await Promise.all(workspace.documents.filter(doc => !doc.pdfPath && !retainedPdfIds.has(doc.id)).map(async doc => Boolean(await loadPdf(doc.id))));
    const summary = `${imported.documents.length} ${t("documents")} · ${imported.claims.length} ${t("claims")} · ${imported.reviews.length} ${t("review decisions.")}\n${t("Uploaded PDFs retained:")} ${retainedPdfIds.size} · ${t("Missing:")} ${missingPdfs} · ${t("Uploaded PDFs to remove:")} ${removed.filter(Boolean).length}`;
    return window.confirm(`${t("Replace the current bond records and review decisions? Uploaded PDFs that do not match the imported records will be removed. Cancel to keep your workspace.")}\n\n${summary}`);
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
      if (!await confirmReplacement(imported, retainedPdfIds, missingPdfs)) return;
      await applyReplacement(imported, retainedPdfIds);
      recordAudit("workspace.import", `documents=${imported.documents.length} claims=${imported.claims.length}`);
      setNotice(
        `${t("Imported")} ${imported.documents.length} ${t("documents")}, ${imported.claims.length} ${t("claims")}, ${imported.reviews.length} ${t("review decisions.")}${missingPdfs ? ` ${missingPdfs} ${t("documents have metadata only and need the original PDF to verify.")}` : ""}`,
      );
    });
  }

  function startOwnDocuments() {
    // The bond form chains into upload. Existing instruments use Import PDF.
    setDialog("bond");
  }

  function setupMonitoring(objective: string) {
    // An existing timer must never send a newly entered draft for review.
    if (schedule.autoRun) {
      if (!window.confirm(t('Pause automatic reviews before changing the monitoring objective?'))) return;
      const paused = setAutoRun(schedule, false);
      setSchedule(paused);
      saveSchedule(paused, tenant.storagePrefix);
    }
    setAgentGoal(objective);
    setLocalDraft('');
    switchView('agent');
    setOptionsOpen(true);
    navigateHome(false);
    setFocusObjective(true);
  }

  async function runAnalysis(keepAgentView = false, consentOverride = false, agentAnalyze?: AgentAnalyze) {
    if (unsavedAnalysis) return null;
    if (graphConsent !== true && !consentOverride) {
      setConsentDialog('analysis');
      return null;
    }
    setAttempt({ state: 'running', date: asOfDate });
    const completedResult = await perform(t("Running graph analysis…"), async () => {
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
          const result = agentAnalyze
            ? await agentAnalyze(provider, providerRequest, controller.signal)
            : await provider.analyze(providerRequest, controller.signal);
          if (result.requestId !== providerRequest.requestId)
            throw new Error(t("AnalysisResult.requestId does not match the current request."));
          const source = provider.name;
          historyGeneration.current++;
          if (source === "http") setGraphEngine("connected");
          setAnalysisStale(false);
          recordAudit("analysis.run", `request=${result.requestId} findings=${result.findings.length} source=${source}`);
          // Persist the result locally with a canonical workspace hash so a
          // reload restores the last analysis instead of dropping it.
          const resultId = newId("analysis");
          const at = new Date().toISOString();
          const comparison = { at, result, source, date: request.asOfDate,
            documents: request.workspace.documents.length, claims: request.workspace.claims.length };
          setAttempt(null);
          // Capture the original input and decisions. Retrying never re-runs the
          // graph or incorporates reviews recorded after the comparison.
          const save = async (): Promise<AnalysisRecord> => {
            const [inputHash, reviewHash] = await Promise.all([
              sha256Hex(stableJson(request.workspace)),
              sha256Hex(stableJson(workspace.reviews)),
            ]);
            const record: AnalysisRecord = {
              resultId,
              at,
              source,
              inputHash,
              reviewHash,
              asOfDate: request.asOfDate,
              requestId: result.requestId,
              result,
            };
            await appendAnalysis(record);
            return record;
          };
          let savedId: string | null = null;
          try {
            const { inputHash } = await save();
            savedId = resultId;
            setAnalysis({ ...comparison, recordId: resultId, inputHash });
            setLatest({ ...comparison, recordId: resultId, stale: false });
            await restoreHistory(workspace, false);
          } catch {
            setAnalysis({ ...comparison, pendingSave: save });
            setLatest({ ...comparison, stale: false });
          }
          if (!keepAgentView) setView("findings");
          setNotice(source === "http" ? "Analysis loaded from graph service." : "Analysis loaded from approved file.");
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
      const summary = analysis ? t('Previous result retained') : t('No analysis result yet: the graph is not ready. The manual workflow still works.');
      throw new Error(`${summary} · ${messageOf(lastError, t("Something went wrong."))}`);
    });
    if (!completedResult) {
      setAttempt({ state: 'failed', date: asOfDate });
      setGraphEngine('unavailable');
    }
    return completedResult ?? null;
  }

  async function checkGraphConnection() {
    const base = import.meta.env.VITE_ANALYSIS_URL ?? "http://127.0.0.1:8787";
    try {
      const response = await serviceFetch(`${base.replace(/\/$/, "")}/health`, {
        signal: AbortSignal.timeout(3000),
      });
      setGraphEngine(response.ok ? "connected" : "unavailable");
    } catch {
      setGraphEngine("unavailable");
    }
  }

  async function runAgentCycle(consentOverride = false, automatic = false) {
    if (cycleActive.current || busy || !storageReady || unsavedAnalysis) return;
    if (customGoal !== null && !objectiveReady) return;
    if (!workspace.documents.length) {
      setAgentSteps([]);
      setError(t("The agent needs at least one source document. DEV sample is optional."));
      return;
    }
    if (workspace.claims.length && !graphConsent && !consentOverride) {
      setConsentDialog("agent");
      return;
    }
    cycleActive.current = true;
    setOptionsOpen(true);
    setRunningCycle(true);
    setError("");
    setNotice("");
    setAgentSteps([]);
    setView("agent");
    let outcome: Awaited<ReturnType<typeof executeCycle>> | undefined;
    try {
      outcome = await executeCycle(consentOverride, automatic);
    } catch {
      recordAudit("agent.cycle", `mode=${automatic ? "auto" : "manual"} ok=false stop=tool cadenceComplete=false`);
      setError(agentText?.stops.tool ?? t("Agent planning is unavailable."));
    } finally {
      cycleActive.current = false;
      setRunningCycle(false);
      if (outcome?.cadenceComplete) {
        const next = markCycleCompleted(schedule);
        setAgentLastRun(next.lastRunAt!);
        setSchedule(next);
        saveSchedule(next, tenant.storagePrefix);
      } else if (automatic || schedule.autoRun) {
        // Keep the previous timestamp. A non-graph objective would remain due
        // and repeatedly consume paid calls if the timer re-armed here.
        const paused = setAutoRun(schedule, false);
        setSchedule(paused);
        saveSchedule(paused, tenant.storagePrefix);
        setNotice(outcome?.pauseMessage ?? t("Auto-run paused after a failed cycle. Check the error and retry manually."));
      }
    }
  }

  async function executeCycle(consentOverride: boolean, automatic: boolean) {
    // Scheduled runs can start on another tab before the Agent UI has loaded.
    const agent = agentUI ?? await import("./agent-activity");
    const text = agent.agentCopy(locale);
    const cycle = await agent.runFeedbackCycle({
      workspace, objective: customGoal ?? text.goal, replayDate: asOfDate || null,
      compare: (analyze) => runAnalysis(true, consentOverride, analyze),
      readAnalyses: () => listAnalyses(5),
      progress: setAgentSteps,
    });
    if (!cycle.ok) setError(text.stops[cycle.stop]);
    else if (!cycle.cadenceComplete) setNotice(text.skippedGraph);
    const cycleId = newId("cycle");
    recordAudit("agent.cycle", agent.cycleAudit(cycleId, cycle, automatic));
    const analysisSummary = cycle.graph;
    const recordedSteps: AgentCycleRecord["steps"] = cycle.steps.map((step) => ({
      tool: step.tool, state: step.state,
      reason: [step.model ?? (step.stop ? text.guard : text.local), agent.agentReasonText(locale, step),
        agent.agentAttemptText(locale, step), text.result(step), ...(step.details ?? []),
        ...(step.pages ?? []).map((page) => `${page.documentId}:${page.page}`)].filter(Boolean).join(" · "),
    }));
    try {
      await appendAgentCycle({
        cycleId,
        at: new Date().toISOString(),
        goal: cycle.objective,
        replayDate: cycle.replayDate,
        plannerModel: cycle.steps.find((step) => step.model)?.model ?? null,
        summary: `${text.stops[cycle.stop]} ${text.calls}: ${cycle.calls}`,
        steps: recordedSteps,
        analysisResultId: analysisSummary?.savedId ?? null,
        analysisRequestId: analysisSummary?.requestId ?? null,
        source: analysisSummary?.source ?? null,
        engineVersion: analysisSummary?.engineVersion ?? null,
        findingCount: analysisSummary?.findings ?? 0,
        needsHumanReview: cycle.needsReview,
      });
      setCycleRevision(cycleId);
    } catch {
      setNotice(text.unsaved);
    }
    return { cadenceComplete: cycle.cadenceComplete, pauseMessage: cycle.ok ? text.paused : undefined };
  }

  useEffect(() => {
    if (!ready || !storageReady || !schedule.autoRun || analysis?.pendingSave || busy || runningCycle || consentDialog || dialog) return;
    // The default objective loads lazily, but an incomplete user draft must never run.
    if (customGoal !== null && !objectiveReady) return;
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
  }, [ready, storageReady, schedule, graphConsent, workspace, agentGoal, customGoal, objectiveReady, asOfDate, busy, runningCycle, consentDialog, dialog, analysis?.pendingSave]);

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
          recordAudit('claim.extract', `doc=${doc.id} page=${number} claims=${claimRows.length} run=${runId} cached=true`);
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
        response = await serviceFetch("/api/extract", {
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
        recordAudit('claim.extract', `doc=${doc.id} page=${number} claims=${claimRows.length} run=${runId}`);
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

  const reportLabels = reportText[locale];
  const snapshot = analysis && storedAnalyses.find((row) => row.resultId === analysis.recordId);
  const analysisCutoff = analysis ? analysis.date ?? null : asOfDate || null;
  const reporting = view === 'report' || view === 'export';
  const scope = reportScope(
    workspace, view === "claims" ? shownClaims : claims, reporting ? reportAsOf || null : asOfDate || null,
    reporting ? reportSelection : null,
    analysis && {
      ...analysis,
      cutoff: analysisCutoff,
      stale: analysisStale || Boolean(snapshot && !snapshot.reviewHash && workspace.reviews.length),
    },
  );
  const { eligible: reportClaims, selected, findings: reportFindings } = scope;
  // A request may finish after navigation or a filter change. Keep its original
  // snapshot, but only offer it as the current result under the same selection.
  const reportScopeKey = reporting ? JSON.stringify([
    bondId, query, scope.cutoff, reportTitle, locale, scope.state, scope.graph.analysis?.requestId,
    selected.map(row => row.id), reportFindings.map(row => row.id),
  ]) : '';
  const reportProblem = !selected.length ? reportLabels.select
    : selected.length > REPORT_MAX_CLAIMS ? reportLabels.max(REPORT_MAX_CLAIMS)
    : reportFindings.length > REPORT_MAX_GRAPH_FINDINGS ? reportLabels.limit(REPORT_MAX_GRAPH_FINDINGS)
    : "";

  async function generateReport() {
    if (!storageReady)
      throw new Error(t("Local storage is unavailable. Reload before generating a report."));
    if (reportProblem) throw new Error(reportProblem);
    const request = scopedReportRequest(workspace, reconciliation, scope, reportTitle, locale);
    const response = await serviceFetch("/api/report", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(125_000),
    });
    const result = (await response.json().catch(() => ({}))) as {
      error?: string;
      model?: string;
      markdown?: string;
      usage?: { prompt?: number; completion?: number; prompt_tokens?: number; completion_tokens?: number };
      promptVersion?: string;
      schemaVersion?: string;
    };
    if (!response.ok) throw new Error(result.error || t("The report could not be generated."));
    const generated = String(result.markdown ?? "");
    const check = validateGeneratedReport(generated, request);
    if (!check.ok) throw new Error(reportLabels.rejected);
    const model = result.model ?? "unknown";
    const promptVersion = result.promptVersion ?? REPORT_GENERATION_VERSION;
    const schemaVersion = result.schemaVersion ?? SCHEMA_VERSION;
    const tokens: TokenUsage = {
      prompt: result.usage?.prompt ?? result.usage?.prompt_tokens ?? 0,
      completion: result.usage?.completion ?? result.usage?.completion_tokens ?? 0,
    };
    const history = decisionAppendix(workspace,scope,locale);
    const markdown = generated + history;
    const inputHash = await sha256Hex(reportInputHash({ request, model, promptVersion }) + history);
    const record: ReportRecord = {
      locale,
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
    if (reportTenant.current !== tenant.tenantKey) return;
    setReportOutput({ ...record, model, locale, scopeKey: reportScopeKey });
    await storeReport(record);
  }

  async function storeReport(record: ReportRecord) {
    if (reportTenant.current !== tenant.tenantKey) return;
    try { await appendReport(record); }
    catch {
      if (reportTenant.current === tenant.tenantKey) setPendingReport(record);
      return;
    }
    if (reportTenant.current !== tenant.tenantKey) return;
    setPendingReport(null);
    setReportRevision(n => n + 1);
    const count = record.findingIds?.length ?? 0;
    recordAudit('report.generate', `id=${record.reportId} claims=${record.claimIds.length} findings=${count} model=${record.model}`);
    setNotice(record.analysisRequestId ? reportLabels.generated(record.claimIds.length, count) : 'Report saved without an attached analysis.');
  }

  function switchView(value: View) {
    setNotice("");
    setView(value);
    setDocId(null);
    setCitation(null);
    setShowLibrary(false);
    if (value !== "documents") setReturnView(null);
    if ((value === 'report' || value === 'export') && !reporting) {
      setReportAsOf(asOfDate);
      setReportSelection(null);
      setReportOutput(null);
    }
  }

  const resetPages = useDeskLocation(tenant.tenantKey, storageReady, home, view,
    view === "documents" && docId ? { docId, pageNumber, citation, returnView } : null,
    { bondId, query, filters, claimFilter, claimId: reviewSession.claimId, sourceId: reviewSession.sourceId, reportSelection, reportAsOf, reportTitle },
    (target, page, invalid, savedScope) => {
      if (!target) {
        if (!home) goHome();
        if (invalid) setNotice("Unknown workspace section. Choose a starting point below.");
        return;
      }
      if (!page && docId && !home) readerNavigation.restore();
      if (savedScope) {
        setBondId(savedScope.bondId);
        setQuery(savedScope.query);
        setFilters(savedScope.filters);
        setClaimFilter(savedScope.claimFilter);
        reviewSession.setClaimId(savedScope.claimId);
        reviewSession.setSourceId(savedScope.sourceId);
      }
      switchView(target);
      if (savedScope && (target === 'report' || target === 'export')) {
        setReportSelection(savedScope.reportSelection);
        setReportAsOf(savedScope.reportAsOf);
        setReportTitle(savedScope.reportTitle);
        setReportOutput(null);
      }
      setHome(false);
      if (page && workspace.documents.some(doc => doc.id === page.docId)) {
        readerNavigation.remember();
        setDocId(page.docId);
        setPageNumber(page.pageNumber);
        setReturnView(page.returnView);
        setCitation(page.citation);
      } else if (!docId || home) {
        document.getElementById("review-workspace")?.focus({ preventScroll: true });
      }
    });

  function openQueue(claim?: Claim) {
    if (!claim) setQuery("");
    reviewSession.setClaimId(claim?.id ?? scopedPending[0]?.id ?? "");
    reviewSession.setSourceId("");
    switchView("reviews");
    navigateHome(false);
  }

  function openDocument(documentId: string, page = 1, quote?: string) {
    readerNavigation.remember();
    if (view !== "documents" || !docId) {
      setReturnView(view === "documents" ? null : view);
      setCitation({ documentId, page, quote });
    }
    setDocId(documentId);
    setPageNumber(page);
    setSelection("");
    setView("documents");
    window.dispatchEvent(new Event("verigreen:document-opened"));
  }

  function returnToPreviousView() {
    readerNavigation.restore();
    setCitation(null);
    setView(returnView ?? "documents");
    setDocId(null);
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
        enterLibrary();
        setNotice("Bond added. Identity awaits source review.");
        nextDialog = "upload";
      } else if (dialog === "upload") {
        const file = homePdf ?? data.get("pdf");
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
        if (home) navigateHome(false);
        setHomePdf(null);
        openDocument(document.id);
        setNotice(
          result.pages.some((page) => page.text.trim())
            ? "PDF saved with page text. Capture evidence to create a claim."
            : "PDF saved. No selectable text found; this document needs OCR before claims can be captured.",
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
        setNotice("Evidence-backed claim saved. Human review pending.");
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
        recordAudit('document.update', `doc=${currentDoc.id}`);
        setNotice("Document metadata saved.");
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
        recordAudit('document.link', `doc=${currentDoc.id} bond=${link.bondId} page=${pageNumber} link=${link.id}`);
        setNotice("Document–bond link proposed with source evidence. Confirmation pending.");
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
      if (!field(data, "decision")) throw new Error(t("Select a review decision"));
      if (!field(data, "reason").trim()) throw new Error(t("Enter a reason and source references."));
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
      setNotice("Human review recorded. Earlier decisions remain in the history.");
    });
  }

  const disabled = !ready || !!busy || runningCycle || !storageReady;
  function chooseDate(date: string) {
    if (disabled || unsavedAnalysis) return;
    setAsOfDate(date);
    setAttempt(null);
    setError('');
    setNotice('');
  }
  function loadComparison(record: AnalysisRecord) {
    if (disabled || unsavedAnalysis) return;
    void perform(t('Load'), async () => {
      const restored = await restoredSnapshot(record, workspace).catch(() => null);
      if (!restored) throw new Error(t('This saved analysis does not match the current workspace and cannot be restored.'));
      setAnalysis(restored.analysis);
      setAnalysisStale(restored.stale);
      setAsOfDate(restored.date);
      setAttempt(null);
      setView('findings');
    });
  }
  const savedResults = (view === 'findings' || view === 'history') && <SavedResults locale={locale}
    records={storedAnalyses} selected={dateChanged ? undefined : analysis?.recordId} disabled={disabled}
    locked={unsavedAnalysis} load={loadComparison}
    remove={record => void perform(t('Delete'), async () => {
      await deleteAnalysisRecord(record.resultId);
      setStoredAnalyses(rows => rows.filter(row => row.resultId !== record.resultId));
      if (analysis?.recordId === record.resultId) {
        setAnalysis(null);
        setAnalysisStale(false);
      }
      const refreshLatest = latest?.recordId === record.resultId;
      if (refreshLatest) setLatest(null);
      await restoreHistory(workspace, refreshLatest && (!analysis || analysis.recordId === record.resultId), refreshLatest);
    })} />;
  const comparisonControls = (view === 'history' || view === 'findings') && <>
    <div className="mb-2 flex flex-wrap items-end gap-3">
      <Field label={t('Replay as-of date (optional)')}>
        <Input data-tour="asof-date" disabled={disabled || unsavedAnalysis} type="date" value={asOfDate}
          onChange={event => chooseDate(event.target.value)} />
      </Field>
      <Button variant="primary" disabled={disabled || unsavedAnalysis || !comparisonScope(workspace, asOfDate).included.size}
        data-tour="run-analysis" onClick={() => void runAnalysis()}><Search size={15} />{t('Run analysis')}</Button>
      <p className="max-w-xs self-center text-xs leading-relaxed text-muted sm:self-end sm:pb-1">{t('Unknown publication dates are excluded from historical replay.')}</p>
    </div>
    <AttemptStatus attempt={attempt} locale={locale} />
    {analysis && !dateChanged && view === 'findings' && <p className="text-sm text-muted tabular-nums" data-selected-comparison>
      {t('Selected result')} · {analysis.date ?? t(analysis.date === undefined ? 'Date unknown' : 'Document review')} · {comparisonTime(analysis.at)}
    </p>}
    {dateChanged && analysis && <div className="flex flex-wrap items-center gap-2 text-sm" data-retained-comparison>
      <p>{t('Previous result retained')} · {analysis.date ?? t(analysis.date === undefined ? 'Date unknown' : 'Document review')} · {comparisonTime(analysis.at)}</p>
      <Button disabled={disabled} variant="ghost" onClick={() => { chooseDate(analysis.date ?? ''); setView('findings'); }}>{t('Open findings')}</Button>
    </div>}
  </>;
  const hasPortfolio = workspace.bonds.length > 0 || workspace.documents.length > 0;
  function openSection(target: View) {
    switchView(target);
    setHome(false);
    requestAnimationFrame(() => {
      document.getElementById('desk-heading')?.focus({preventScroll:true});
      window.scrollTo({top:0,behavior:'instant'});
    });
  }
  const reportScopePanel = reporting && !home && <ReportScopePanel locale={locale} scope={scope} query={query}
    bond={activeBond && [activeBond.name, activeBond.isin].filter(Boolean).join(' · ')} disabled={disabled} open={openSection} download={download}
    markdown={view==='export' ? exportEvidenceReport(workspace,reconciliation,scope,locale) : undefined} />;
  const canResume = home && storageReady && (hasPortfolio || hasMonitorRecords);
  const openLookup = (code:string) => { setLocalDraft(''); setLookupCode(code); openSection('monitor'); };
  const rememberLookup = (batch?:HkexResults) => {
    setRecentLookup(batch);
    if(batch) setQuestionMemory(undefined);
  };
  const openSchedule = () => {
    setOptionsOpen(true);
    openSection('agent');
    requestAnimationFrame(()=>{
      const el = document.querySelector<HTMLDetailsElement>('[data-monitor-schedule]');
      if(el){el.open=true;el.querySelector('summary')?.focus();el.scrollIntoView({block:'center'});}
    });
  };
  const reviewDay = home && reporting ? reportAsOf : asOfDate;
  const reviewClaims = home && reporting && reportSelection ? shownClaims.filter(c=>reportSelection.includes(c.id)) : shownClaims;
  const eligibleIds = comparisonScope(workspace,reviewDay || null).included;
  const datedPending = scopedPending.filter(c=>eligibleIds.has(c.documentId));
  const summary = monitoringSummary(workspace, scopedClaims.filter(c=>eligibleIds.has(c.documentId)), reviewDay,
    analysis ? {...analysis,stale:analysisStale} : undefined);
  function openFinding(id?:string) {
    if (reviewDay !== asOfDate) chooseDate(reviewDay);
    openSection('findings');
    if (id) requestAnimationFrame(()=>{
      const heading = document.getElementById(`finding-${id}`);
      heading?.focus({preventScroll:true});
      heading?.scrollIntoView({block:'start'});
    });
  }
  function savedKpis() {
    if (tenant.anonymous) return null;
    try {
      const raw = localStorage.getItem(monitorKey(tenant.storagePrefix));
      return kpiSummary(raw ? restoreMonitor(raw).entries : [], hongKongDay());
    } catch { return null; }
  }
  const monitorOverview = storageReady && (hasPortfolio || hasMonitorRecords || recentLookup) ? <MonitoringOverview
    {...{locale,workspace,bondId,latest,attempt,schedule,hasMonitorRecords,disabled}} storagePrefix={tenant.storagePrefix} claims={scopedClaims} pending={datedPending}
    summary={summary} openFinding={openFinding} cutoff={reviewDay} lookup={recentLookup} consent={graphConsent===true}
    running={runningCycle} objectiveReady={customGoal===null || objectiveReady} open={openSection} scheduleOpen={openSchedule} review={()=>{setQuery('');openQueue(datedPending[0]);}} reopen={openLookup}/> : null;
  const question = <ReviewQuestion key={JSON.stringify([tenant.tenantKey,bondId,reviewDay,workspace.reviews.length,workspace.claims.length,query,claimFilter])}
    {...{locale,workspace,disabled,bondId,recentLookup}} claims={reviewClaims} cutoff={reviewDay} memory={questionMemory} remember={setQuestionMemory}
    draft={localDraft} setDraft={setLocalDraft}
    pending={datedPending.length} summary={summary} openFinding={openFinding} savedKpis={savedKpis}
    storagePrefix={tenant.storagePrefix} system={()=>openSection('system')}
    setup={setupMonitoring} lookup={openLookup} monitor={()=>openSection('monitor')} schedules={openSchedule} review={claim=>openQueue(claim??datedPending[0])}
    open={(claim,source)=>{openDocument(claim.documentId,source.page,source.quote);navigateHome(false);}}
    sample={importDevPack} documents={()=>openSection('documents')}/>;
  // During the guide, keep its first target above the expanding bond and section lists.
  const sourceChoice = <div data-tour="source-choice" className="flex flex-col gap-1">
    <Button variant="ghost" className="justify-start" disabled={disabled} onClick={startOwnDocuments}>
      <FilePlus2 size={14} />{t("Add my bond and source")}
    </Button>
    <Button className="justify-start" variant="ghost" disabled={disabled} data-tour="load-dev" onClick={importDevPack}>
      <BookOpen size={15} />{t("Explore AAHK example")}
    </Button>
  </div>;
  const themeLabel = locale === "vi" ? "Chế độ tối" : locale === "zh" ? "深色模式" : "Dark mode";
  return (
    <LocaleContext.Provider value={locale}>
    <div className="min-h-screen bg-surface text-fg">
      {tenant.anonymous && (
        <div role="alert" data-anonymous-tenant className="border-b border-amber-500/40 bg-amber-500/10 px-5 py-3 text-sm text-amber-200 lg:px-8">
          <span className="mx-auto block max-w-screen-2xl">
            {t("Sign in to open and save your workspace. Sign-in is enabled for this deployment, so a signed-out browser cannot read or change review records.")}
          </span>
        </div>
      )}
      <a href="#review-workspace" className="sr-only focus:not-sr-only focus:block focus:bg-surface focus:p-3 focus:text-accent">{locale === "vi" ? "Tới nội dung chính" : locale === "zh" ? "跳至主要內容" : "Skip to workspace"}</a>
      <header className="bg-surface">
        <div className={`mx-auto flex flex-wrap items-center justify-between gap-2 px-4 py-3 lg:px-6 ${home ? "max-w-6xl" : "max-w-screen-2xl"}`}>
          <h1 className="font-display text-xl font-semibold leading-none tracking-tight sm:text-2xl">
            <button type="button" translate="no" data-brand-home onClick={goHome} aria-label={`VeriGreen · ${t("Home")}`}
              className="flex min-h-11 items-center gap-2 transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              <Leaf size={28} strokeWidth={1.8} className="text-accent" aria-hidden />
              VeriGreen
            </button>
          </h1>
          <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
          <div className="flex items-center">
            <Button variant="ghost" aria-label={themeLabel} aria-pressed={dark} title={themeLabel} className="w-11 px-0" onClick={() => {
              setDark(!dark);
              try { localStorage.setItem(tenant.storagePrefix + "verigreen-theme", dark ? "light" : "dark"); } catch { /* Keep this session's choice. */ }
            }}>{dark ? <Sun size={18} /> : <Moon size={18} />}</Button>
            <label className="relative flex items-center gap-2 text-sm text-muted">
              <span className="sr-only">{t("Language")}</span>
              <span className="flex size-11 items-center justify-center font-semibold uppercase text-accent sm:hidden" aria-hidden>{locale === "zh" ? "繁中" : locale}</span>
              <select className={`${inputClass} max-w-40 border-transparent max-sm:absolute max-sm:inset-0 max-sm:cursor-pointer max-sm:opacity-0`} value={locale} onChange={(event) => chooseLanguage(event.target.value as Locale)}>
                {Object.entries(locales).map(([key, label]) => (
                  <option key={key} value={key} lang={key === "zh" ? "zh-HK" : key}>{label}</option>
                ))}
              </select>
            </label>
            <Button ref={guideButton} disabled={!storageReady} variant="ghost" className="px-3" aria-label={t("Quick guide")} title={t("Quick guide")} onClick={startGuide}>
              <BookOpen size={17} /><span className="hidden sm:inline">{t("Quick guide")}</span>
            </Button>
          </div>
          {!home && <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>button]:grow">
            <Button variant="ghost" data-workspace-home onClick={goHome} className="px-3 max-sm:px-2" aria-label={t("Home")} title={t("Home")}>
              <House size={17} aria-hidden /><span className="max-sm:sr-only">{t("Home")}</span>
            </Button>
            <Button disabled={disabled} onClick={() => setDialog("bond")}>
              <Plus size={16} />
              {t("Add bond")}
            </Button>
            {!!workspace.issuers.length && <Button
              variant="primary"
              disabled={disabled || !workspace.issuers.length}
              onClick={() => setDialog("upload")}
            >
              <FilePlus2 size={16} />
              {t("Import PDF")}
            </Button>}
          </div>}
          </div>
        </div>
      </header>
      {guide && storageReady && (
        <QuickGuide
          locale={locale}
          objectiveReady={objectiveReady}
          asking={guide === "ask"}
          onStart={startGuide}
          onClose={closeGuide}
          onStepChange={changeGuideStep}
        />
      )}
      <div className={home ? "home-layout" : "product-layout mx-auto max-w-screen-2xl"}>
        {!home && <aside onKeyDown={event => {
          if (showLibrary && event.key==='Escape' && !event.defaultPrevented) {
            setShowLibrary(false); menuButton.current?.focus();
          }
        }} className="product-sidebar flex min-w-0 flex-wrap items-center justify-between bg-bg lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:flex-nowrap lg:items-stretch lg:self-start">
      {guide !== "steps" && (
        <div className="order-2 px-4 py-1 lg:order-last lg:py-3">
        <PassageHelper
          locale={locale}
          onDocumentAction={
            docId
              ? () => openDocument(docId, pageNumber)
              : documents.length
                ? () => {
                    const first = documents[0];
                    const evidence = workspace.evidence.find((item) => item.documentId === first.id);
                    openDocument(first.id, evidence?.page ?? 1, evidence?.quote);
                  }
                : undefined
          }
        />
        </div>
      )}
        <div className="flex flex-wrap gap-2 px-4 py-1 lg:hidden">
          <Button ref={menuButton} data-section-menu variant="ghost" className="px-0 text-left" aria-expanded={showLibrary} aria-controls="portfolio-nav" onClick={() => setShowLibrary(!showLibrary)}><FolderOpen size={16}/>{t(groupName(view))} · {t(destinations[view])}</Button>
          {currentDoc && <Button onClick={() => { setDocId(null); switchView("monitor"); setShowLibrary(false); }}>SLL & ESG</Button>}
        </div>
        {guide === 'steps' && <div className="w-full shrink-0 px-4 py-3">{sourceChoice}</div>}
        <div id="portfolio-nav" className={`${showLibrary ? "block" : "hidden"} order-3 min-h-0 w-full p-4 lg:block lg:flex-1 lg:overflow-y-auto lg:p-5`}>
          <p className="mb-1 px-2 text-sm font-semibold">{t('Workspace')}</p>
          <Button data-destination="overview" className="w-full justify-start" variant="ghost" aria-current={view === "overview" ? "page" : undefined} onClick={() => openSection('overview')}>{t("Overview")}</Button>
          <Button data-destination="bonds" className="mb-2 w-full justify-start text-left" variant="ghost" aria-current={view === "bonds" ? "page" : undefined} onClick={() => openSection('bonds')}>{t("Bonds & Watchlist")}</Button>
          <Button
            variant="ghost"
            aria-pressed={bondId === "all"}
            className="mb-1 w-full justify-between"
            onClick={() => {
              setBondId("all");
              setReportOutput(null);
              setDocId(null);
              if (!hasPortfolio) goHome();
              if (view === "monitor") switchView("documents");
              setShowLibrary(false);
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
                  setReportOutput(null);
                  setDocId(null);
                  if (view === "monitor") switchView("documents");
                  setShowLibrary(false);
                }}
                aria-pressed={bondId === bond.id}
                className="h-auto w-full justify-start whitespace-normal text-left"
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
          <Button variant="ghost" className="mt-2 hidden w-full justify-start lg:inline-flex" data-monitor-open onClick={() => { setDocId(null); switchView("monitor"); }}>
            <Leaf size={16} className="text-accent" />{locale === "vi" ? "Cam kết SLL và ESG" : locale === "zh" ? "SLL 與 ESG 承諾" : "SLL & ESG commitments"}
          </Button>
          <DeskNav view={view} locale={locale} open={openSection} />
          <div className="mt-7">
            <p className="hidden px-2.5 text-sm font-semibold text-muted lg:block">{t("Your browser workspace")}</p>
            {guide !== 'steps' && <div className="flex flex-wrap gap-1 lg:mt-2 lg:flex-col">{sourceChoice}</div>}
            <p className="mt-3 px-2.5 text-xs leading-relaxed text-muted">{t("This browser only. Clearing site data can erase your records. Keep original PDFs separately.")}</p>
            {auditLog.length > 0 && (
              <details className="mt-4 px-2.5 text-xs" data-audit-log>
                <summary className="cursor-pointer text-muted">
                  {t("Audit log")} · {auditLog.length}
                </summary>
                <p className="mt-2">{t('Browser activity across workspaces. Up to 500 events, with IDs and counts only.')}</p>
                <ul className="mt-2 flex max-h-60 flex-col gap-2 overflow-y-auto">
                  {auditLog.slice(-25).reverse().map((entry) => (
                    <li key={entry.id} className="flex flex-col gap-0.5">
                      <span className="font-mono text-[11px] text-fg">{entry.action}</span>
                      <span className="break-words text-muted">{entry.detail}</span>
                      <span className="text-[11px] text-muted">{comparisonTime(entry.at)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    variant="ghost"
                    className="min-h-9 border border-line px-2 text-xs"
                    onClick={downloadAudit}
                  >
                    {t("Export audit log")}
                  </Button>
                </div>
              </details>
            )}
          </div>
        </div>
        </aside>}

        <main id="review-workspace" tabIndex={-1} className={`min-w-0 p-4 ${home ? "lg:px-6" : "lg:px-8"}`}>
          {!home && <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 id="desk-heading" tabIndex={-1} className="break-words text-xl font-semibold leading-tight tracking-tight lg:text-2xl">
                {view === 'data' ? t('Settings') : ['documents','reviews','claims'].includes(view) ? activeBond?.name || t(workspace.documents.length ? 'Disclosure monitoring' : 'Evidence starts here.') : t(destinations[view])}
              </h2>
            </div>
            {workspace.documents.length > 0 && !currentDoc && ["documents", "claims", "reviews", "report"].includes(view) && (
              <label className="relative w-full sm:w-80">
                <Search size={16} aria-hidden className="absolute left-3 top-3.5 text-muted" />
                <Input type="search" autoComplete="off" name="search" aria-label={t("Search workspace")} className="border-0 bg-bg pl-9" placeholder={t("Search documents or claims")} value={query} onChange={(event) => setQuery(event.target.value)} />
              </label>
            )}
          </div>}
          {!home && activeBond && ["documents", "claims", "reviews", "report"].includes(view) && (
            <details className="mb-2 text-sm">
              <summary className="cursor-pointer py-1.5 text-muted">
              <Badge accent>{t(pretty(activeBond.identityStatus))}</Badge>
                <span className="ml-2 break-words text-xs">
                  {activeBond.isin || t("ISIN not recorded")}
                </span>
              </summary>
              <p className="mt-3 break-words text-xs text-muted">{activeBond.identityNote}</p>
              <p className="mt-2 text-xs text-muted">
                {t("Documents below belong to this issuer. Applicability to this bond needs its own source evidence.")}
              </p>
            </details>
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
                className="mb-2 py-1 text-sm text-accent"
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
          {!ready && <p role="status" className="text-sm text-muted">{t("Restoring your workspace…")}</p>}
          {restoreProblem && <div role="alert" className="flex flex-wrap items-center gap-3 py-2 text-sm">
            <p>{t(restoreProblem === "blocked" ? "Could not open records. Close other VeriGreen tabs and retry." : "Could not restore the records in this browser.")} {t("Existing data has not been overwritten.")}</p>
            <Button data-retry-workspace onClick={() => setRestoreAttempt(n => n + 1)}>{t("Retry opening workspace")}</Button>
            <details><summary className="cursor-pointer py-2">{t('System status')}</summary>
              <SystemStatus locale={locale} storageReady={false} historyProblem={historyProblem} auditProblem={auditProblem}
                onRetry={()=>setRestoreAttempt(n=>n+1)} onStorage={()=>document.querySelector<HTMLButtonElement>('[data-retry-workspace]')?.focus()} />
            </details>
          </div>}
          {!home && auditProblem && view!=='audit' && <p role="alert" data-audit-warning className="mb-3 text-sm">{t('The activity log may be incomplete. Open Audit trail to retry.')} <Button onClick={()=>openSection('audit')}>{t('Audit trail')}</Button></p>}
          {pendingReport && <div data-unsaved-report role="alert" className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            {t('Report ready but not saved. Retry saving or export it before reloading.')}
            <Button disabled={disabled} onClick={()=>void perform(t('Retry saving report'),()=>storeReport(pendingReport))}>{t('Retry saving report')}</Button>
            <Button onClick={()=>download('sentinel-unsaved-report.md',pendingReport.markdown,'text/markdown')}>{t('Export Markdown')}</Button>
            <Button variant="ghost" onClick={()=>{if (window.confirm(t('Discard this unsaved report? You cannot restore it.'))) {setPendingReport(null); setReportOutput(null);}}}>{t('Discard unsaved report')}</Button>
          </div>}
          {analysis?.pendingSave ? <div role="alert" className="flex flex-wrap items-center gap-3 py-2 text-sm">
            {t("Analysis not saved. Retry before reloading or changing the result.")}
            <Button disabled={disabled} onClick={() => void perform(t("Retry saving analysis"), () => retryAnalysisSave(analysis.pendingSave!))}>{t("Retry saving analysis")}</Button>
            <Button disabled={disabled} variant="ghost" onClick={() => {
              if (!window.confirm(t("Discard this unsaved analysis? Your records and review decisions will be kept."))) return;
              setAnalysis(null);
              setLatest(null);
              void restoreHistory(workspace, true);
              setAnalysisStale(false);
              setError("");
            }}>{t("Discard unsaved analysis")}</Button>
          </div> : historyProblem && <div role="alert" className="flex flex-wrap items-center gap-3 py-2 text-sm">
            {t(analysis ? "The analysis is available for this visit. Its saved history could not be confirmed." : "Records opened. The latest analysis could not be restored.")}
            <Button disabled={disabled} onClick={() => void perform(t("Retry history"), () => restoreHistory(workspace))}>{t("Retry history")}</Button>
          </div>}
          {!home && saveState !== "idle" && <p role="status" data-workspace-save={saveState} className="my-1 text-xs text-muted">{t(saveState === "saving" ? "Saving records…" : saveState === "saved" ? "Records saved in this browser" : "Could not save. Check browser storage and retry.")}</p>}
          {home ? (
            <StartReview key={tenant.tenantKey} locale={locale} disabled={disabled} add={startOwnDocuments} sample={importDevPack} pilot={importPilot}
              question={question} overview={monitorOverview}
              attach={file => { setHomePdf(file); setDialog(workspace.issuers.length ? 'upload' : 'bond'); }}
              restore={home ? importRecords : undefined}
              resume={canResume ? () => {
                if (!hasPortfolio) switchView("monitor");
                navigateHome(false);
              } : undefined}
              monitor={() => { setDocId(null); switchView("monitor"); navigateHome(false); }} />
          ) : view === "documents" && currentDoc && currentPage ? (
            <>
              <div className="sticky top-0 z-20 mb-4 bg-bg py-1.5">
                <Button variant="ghost" className="pl-0" onClick={returnToPreviousView}>
                  <ArrowLeft size={16} />
                  {returnView ? t("Back to previous view") : t("Back to library")}
                </Button>
                {customGoal && returnView !== 'agent' && <Button onClick={() => {
                  switchView('agent'); setOptionsOpen(true); setFocusObjective(true);
                }}>{t('Monitoring objective')} <ArrowRight size={16} aria-hidden /></Button>}
              </div>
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
                  {pdfMissing && <span role="status" className="text-sm">{t("Original PDF missing. Only saved page text is available.")}</span>}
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
                  <div className="flex flex-wrap items-center gap-2">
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
                    <label className="flex shrink-0 items-center gap-2 text-sm whitespace-nowrap">
                      {t("Page")}{" "}
                      <select
                        aria-label={t("PDF page")}
                        className={`${inputClass} w-20!`}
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
                <ReaderPage
                  doc={currentDoc}
                  page={currentPage}
                  locale={locale}
                  pdfUrl={pdfUrl}
                  quote={citation?.documentId === currentDoc.id && citation.page === pageNumber ? citation.quote : undefined}
                  onSelection={setSelection}
                />
                {currentPage.ocr && (
                  <p className="mt-3 text-xs text-muted" data-ocr-source={currentPage.ocr.needsReview ? "review" : "ok"}>
                    {t("OCR text")} · {currentPage.ocr.engine} · {t("confidence")} {currentPage.ocr.confidence}% ·{" "}
                    {currentPage.ocr.needsReview ? t("flagged for review — check against the PDF") : t("check against the PDF")}
                  </p>
                )}
                {!currentPage.text.trim() && !currentPage.ocr && (
                  <OcrPanel
                    key={`${tenant.tenantKey}:${currentDoc.id}:${currentDoc.sha256}:${pageNumber}`}
                    locale={locale}
                    pdfUrl={pdfUrl}
                    page={pageNumber}
                    disabled={disabled}
                    language={ocrLanguage}
                    onLanguage={setOcrLanguage}
                    onConfirm={acceptOcrPreview}
                  />
                )}
              </Panel>
            </>
          ) : (
            <Tabs.Root activationMode="manual" value={view} onValueChange={(value) => switchView(value as View)}>
              <div className="mb-5">
                <Tabs.List aria-label={t("Workspace sections")} className="flex flex-wrap gap-x-3 gap-y-1 lg:gap-x-5">
                  {(
                    [
                      ["documents", t("Documents"), scopedDocuments.length],
                      ["claims", t("Evidence"), scopedClaims.length],
                      ["reviews", t("Review queue"), scopedPending.length],
                      ["agent", t("Monitoring"), null],
                      ["findings", t("Findings"), dateChanged ? null : analysis?.result.findings.length ?? null],
                      ["history", t("History"), null],
                      ["monitor", "SLL & ESG", null],
                      ["report", t("Report"), null],
                    ] as const
                  ).map(([key, label, count]) => (
                     <Tabs.Trigger
                       key={key}
                       value={key}
                        data-tour={key === "agent" ? "agent-tab" : key === "findings" ? "findings-tab" : key === "claims" ? "evidence-tab" : undefined}
                       className="tab-trigger flex min-h-11 items-center gap-1.5 text-sm text-muted"
                    >
                      {label}
                      {count !== null && <span className="text-xs tabular-nums">{count}</span>}
                    </Tabs.Trigger>
                  ))}
                </Tabs.List>
              </div>
              {view === 'overview' && <div className="space-y-4 py-3">{question}{monitorOverview}</div>}
              {view === "overview" && <WorkspaceOverview workspace={workspace} bondId={bondId} documents={scopedDocuments}
                claims={scopedClaims} pending={scopedPending} locale={locale} disabled={disabled} hasMonitorRecords={hasMonitorRecords}
                findings={dateChanged ? null : analysis?.result.findings.length ?? null} stale={!dateChanged && analysisStale} cutoff={analysis && !dateChanged ? analysisCutoff ?? "" : ""}
                source={dateChanged ? undefined : analysis?.source} historyProblem={historyProblem}
                onAction={action => {
                  if (action === "bond" || action === "upload") return setDialog(action);
                  if (action === "sample") return void importDevPack();
                  if (action === "pilot") return void importPilot();
                  if (action === "reviews") return openQueue();
                  setQuery("");
                  if (action === "documents") setFilters(emptyFilters);
                  if (action === "claims") setClaimFilter("all");
                  switchView(action);
                  navigateHome(false);
                }} />}
              {view === "bonds" && <BondWatchlist workspace={workspace} bondId={bondId} locale={locale} disabled={disabled}
                onChoose={id => { setBondId(id); switchView("overview"); navigateHome(false); }} onAdd={startOwnDocuments} />}
              {view === 'export' && reportScopePanel}
              {view === 'audit' && <div data-audit-panel><AuditTrail session={auditSession} workspace={workspace} locale={locale} log={auditLog} problem={auditProblem}
                onRetry={flushAudit} onExport={downloadAudit} onOpen={openDocument} /></div>}
              {view === 'storage' && <StorageBackup workspace={workspace} locale={locale} prefix={tenant.storagePrefix} auditProblem={auditProblem}
                historyProblem={historyProblem} unsavedAnalysis={unsavedAnalysis} lastExport={lastExport} onData={()=>openSection('data')}
                onAudit={()=>openSection('audit')} onMonitor={()=>openSection('monitor')} onSystem={()=>openSection('system')} />}
              {view === 'system' && <SystemStatus locale={locale} storageReady={storageReady} historyProblem={historyProblem} auditProblem={auditProblem}
                onStorage={()=>openSection('storage')} onRetry={()=>{flushAudit(); if (historyProblem && !disabled && !unsavedAnalysis) void perform(t('Retry history'),()=>restoreHistory(workspace));}} />}
              {view === "data" && <section className="max-w-2xl space-y-4 py-3">
                <h3 className="font-display text-2xl font-semibold">{t("Data import / export")}</h3>
                <p className="text-muted">{t("This browser only. Clearing site data can erase your records. Keep original PDFs separately.")}</p>
                <p>{workspace.documents.length} {t("documents")} · {workspace.claims.length} {t("claims")} · {workspace.reviews.length} {t("review decisions.")}</p>
                <p className="text-sm text-muted">{t("JSON includes page text and decisions for all bonds. PDFs, analysis runs, audit logs, reports and SLL records are separate.")}</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" disabled={disabled || !hasPortfolio} onClick={() => void perform(t('Export records'),exportRecords)}><ArrowDownToLine size={15} />{t("Export records")}</Button>
                  <RestoreRecords locale={locale} disabled={disabled || unsavedAnalysis || !!pendingReport} restore={importRecords} />
                  <Button variant="ghost" onClick={()=>openSection('storage')}>{t('Storage & backup')}</Button>
                </div>
                <p className="pt-4 text-sm text-muted">{t("Analysis input contains cited pages only. It excludes reviewer decisions and cannot restore your workspace.")}</p>
                <Button disabled={disabled || !workspace.documents.length} onClick={() => setDialog("export")}>
                  <Link2 size={14} />{t("Export analysis input")}
                </Button>
                <p className="pt-4 text-sm text-muted">{t('SLL & ESG imports add records and skip duplicates. Check conflicts and the separate publication cutoff there.')}</p>
                <Button onClick={()=>openSection('monitor')}>SLL & ESG</Button>
              </section>}
              <Tabs.Content value="monitor">
                <Suspense fallback={<Panel role="status">{t("Restoring your workspace…")}</Panel>}>
                  {/* Live monitoring has its own Hong Kong cutoff; a historical bond replay must not hide new releases. */}
                  <MonitoringHub locale={locale} workspace={workspace} storagePrefix={tenant.storagePrefix} initialCode={lookupCode || recentLookup?.code} recent={recentLookup} remember={rememberLookup} />
                </Suspense>
              </Tabs.Content>
              <Tabs.Content value="agent">
                <ComparisonOverview locale={locale} latest={latest} workspace={workspace} records={storedAnalyses}
                  attempt={attempt} disabled={disabled || unsavedAnalysis} cutoff={asOfDate} history={() => switchView('history')}
                  run={() => void runAnalysis()} add={startOwnDocuments} sample={() => void importDevPack()}
                  open={() => {
                    if (!latest) return;
                    if (analysis && latest.at === analysis.at && latest.recordId === analysis.recordId) {
                      chooseDate(analysis.date ?? '');
                      switchView('findings');
                      return;
                    }
                    const row = storedAnalyses.find(record => record.resultId === latest.recordId);
                    if (row) loadComparison(row);
                    else {
                      setAnalysis(latest);
                      setAnalysisStale(latest.stale);
                      chooseDate(latest.date ?? '');
                      switchView('findings');
                    }
                  }} />
                <details data-run-options open={optionsOpen} onToggle={event => setOptionsOpen(event.currentTarget.open)} className="border-t border-line">
                <summary className="cursor-pointer py-4 text-base font-semibold text-accent">{t('Run options and schedule')}</summary>
                <Panel className="mb-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="max-w-3xl">
                      <h3 className="font-display text-xl font-semibold sm:text-2xl">{t("What changed, and what needs attention?")}</h3>
                      <p className="mt-2 text-sm text-muted">{agentText?.intro}</p>
                    </div>
                    <Badge accent>{workspace.documents.length ? t("Ready for a review cycle") : t("Waiting for sources")}</Badge>
                  </div>
                  <div className={`mt-5 grid gap-4 ${workspace.documents.length ? 'lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end' : ''}`}>
                    <Field label={t("Monitoring objective")} hint={agentText?.privacy}>
                      <Textarea data-tour="agent-objective" disabled={runningCycle || !agentUI} value={agentGoal} minLength={8} maxLength={500} aria-invalid={!!agentUI && !objectiveReady} aria-describedby={greeting ? 'objective-reply' : undefined} onChange={(event) => setAgentGoal(event.target.value)} />
                    </Field>
                    <div className="flex flex-wrap gap-2">
                       {workspace.documents.length === 0 && <Button variant="primary" data-tour="source-start" disabled={disabled} onClick={startOwnDocuments}><FilePlus2 size={15} />{t("Add my bond and source")}</Button>}
                       {workspace.documents.length === 0 && <Button disabled={disabled} onClick={importDevPack}><Plus size={15} />{t("Explore AAHK example")}</Button>}
                      <Button variant="primary" data-tour="run-agent-cycle" disabled={disabled || unsavedAnalysis || !agentUI || !workspace.documents.length || !objectiveReady} onClick={() => void runAgentCycle()}>{runningCycle ? <LoaderCircle size={15} className="motion-safe:animate-spin" /> : <Sparkles size={15} />}{t("Run monitoring cycle")}</Button>
                    </div>
                  </div>
                  {greeting && <ObjectiveHelp locale={locale} disabled={disabled} choose={setupMonitoring} />}
                  {localIntent && ['answer','why','choose','queue','year','lookup','scope','limit'].includes(localIntent.kind) && <button className="source-link text-sm" disabled={disabled} onClick={()=>{goHome();requestAnimationFrame(()=>{
                    const field = document.getElementById('home-objective');
                    field?.focus();
                  });setLocalDraft(agentGoal);}}>{locale==='vi'?'Kiểm tra trên Trang chủ':locale==='zh'?'在首頁核對':'Check on Home'}</button>}
                  {unsupportedGoal && <p className="mt-2 text-sm text-amber-300" role="status">{locale==='vi'?'Hãy chọn mục tiêu kiểm tra công bố hoặc bằng chứng. Bạn tự duyệt từng mục; lịch chỉ chạy khi tab mở.':locale==='zh'?'請設定核對披露或證據的目標。決定須由人手覆核，排程只在分頁開啟時運作。':'Choose a disclosure or evidence check. Decisions require human review. Scheduled checks need this tab open.'}</p>}
                  <p role="status" className="mt-3 text-xs text-muted">{agentPlannerReady === null ? t("Checking agent model availability…") : agentPlannerReady ? agentText?.limits : t("Agent planner is not configured on this server. Add a server-side SCNet key to run the agent.")} · {asOfDate || t("Document review")}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    {t(graphConsent ? 'Graph access allowed' : 'Graph access requires permission')}
                    {graphConsent && <Button variant="ghost" disabled={disabled} onClick={() => {
                       setGraphConsent(false);
                       const paused = setAutoRun(schedule, false);
                       setSchedule(paused);
                       saveSchedule(paused, tenant.storagePrefix);
                      try { localStorage.setItem(graphConsentKey, 'declined'); } catch { setError(t('Could not save. Check browser storage and retry.')); }
                    }}>{t('Withdraw permission')}</Button>}
                  </div>
                  <details className="mt-3 text-sm" data-monitor-schedule open={schedule.autoRun || schedule.cadence !== "off" || undefined}>
                    <summary className="pt-3 font-medium text-accent">{t("Review reminder")} · {schedule.cadence === "off" ? t("Off") : t(schedule.cadence[0].toUpperCase() + schedule.cadence.slice(1))}</summary>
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
                                {t("Next reminder")}: {comparisonTime(new Date(status.nextAt).toISOString())}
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
                  </details>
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
                      {agentLastRun && <span className="text-xs text-muted">{agentText?.lastGraph} · {comparisonTime(agentLastRun)}</span>}
                    </div>
                    {agentUI && agentRun ? (
                      <agentUI.AgentActivity cycle={agentRun} locale={locale} openPage={openDocument} disabled={disabled} />
                    ) : <p className="mt-4 text-sm text-muted">{t("Set the monitoring objective and start a cycle. The agent will show each tool step and its result here.")}</p>}
                  </Panel>
                  <div className="flex flex-col gap-4">
                    <details className="bg-bg px-5 py-2" open={!agentRun || undefined}>
                      <summary className="font-semibold">{t("Available tools")}</summary>
                      <ul className="mt-3 flex flex-col gap-3 text-sm">
                        <li><strong>{t("Source inventory")}</strong><span className="mt-1 block text-xs text-muted">{t("Counts documents and claims already in this workspace.")}</span></li>
                        <li><strong>{t("Evidence checks")}</strong><span className="mt-1 block text-xs text-muted">{t("Checks recorded values, units, periods and scopes against cited page text.")}</span></li>
                        <li><strong>{t("Temporal graph")}</strong><span className="mt-1 block text-xs text-muted">{t("Compares linked claims and returns validated, source-linked findings.")}</span></li>
                        <li><strong>{agentText?.names.source_search}</strong><span className="mt-1 block text-xs text-muted">{agentText?.search}</span></li>
                        <li><strong>{agentText?.names.draft_followup}</strong><span className="mt-1 block text-xs text-muted">{agentText?.followup}</span></li>
                        <li><strong>{t("Human review")}</strong><span className="mt-1 block text-xs text-muted">{t("Keeps uncertain cases in the review queue for a person to decide.")}</span></li>
                      </ul>
                    </details>
                    <Panel className={currentHandoff ? "order-first bg-surface-2" : undefined}>
                      <h3 className="text-lg font-semibold">{t("Current handoff")}</h3>
                      <p className="mt-2 text-sm text-muted">{currentHandoff ? `${currentHandoff.result.findings.length} ${t("findings")} · ${currentHandoff.result.findings.filter((finding) => findingState(workspace, finding).alertDecision === "YES").length} ${t("YES alerts")} · ${currentHandoff.result.findings.filter((finding) => findingState(workspace, finding).alertDecision === "NEEDS_REVIEW").length} ${t("need human review")}` : t("No graph result is attached to this cycle yet.")}</p>
                      {currentHandoff && <Button className="mt-4" onClick={() => setView("findings")}>{t("Open findings and review")}</Button>}
                    </Panel>
                  </div>
                </div>
                {optionsOpen && storageReady && <SavedCycles key={tenant.tenantKey} locale={locale} refreshKey={cycleRevision} />}
                </details>
              </Tabs.Content>
              <Tabs.Content value="history">
                {comparisonControls}
                {savedResults}
                <HistoricalScope workspace={workspace} cutoff={asOfDate} locale={locale} choose={chooseDate}
                  disabled={disabled || unsavedAnalysis} read={openDocument} />
              </Tabs.Content>
              <Tabs.Content value="findings">
                {comparisonControls}
                <div className="analysis-tools grid items-start gap-x-2">
                <EngineStatusPanel
                  locale={locale}
                  agentPlannerReady={agentPlannerReady}
                  graphEngine={graphEngine}
                  analysis={dateChanged ? null : analysis}
                  workspace={workspace}
                  onCheck={() => void checkGraphConnection()}
                />
                {analysis && !analysisStale && !dateChanged && <IssuerQuestions key={analysis.recordId ?? analysis.result.requestId}
                  drafts={questionDrafts} edit={setQuestionDrafts} run={analysis.at}
                  workspace={workspace} locale={locale} findings={analysis.result.findings}
                  onExport={text => {
                    download("verigreen-questions.txt", text, "text/plain;charset=utf-8");
                    recordAudit("questions.export", `request=${analysis.result.requestId}`);
                  }} />}
                </div>
                {analysis && analysisStale && !dateChanged && (
                  <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-400/50 bg-amber-400/10 px-4 py-3 text-sm">
                    <Badge tone="warning">{t("Stale")}</Badge>
                    <p className="mr-auto">{t("Workspace changed since this analysis — re-run to refresh, or clear it.")}</p>
                    <Button disabled={disabled || unsavedAnalysis} onClick={() => void runAnalysis()}>{t("Re-run analysis")}</Button>
                    <Button disabled={disabled || unsavedAnalysis} variant="ghost" onClick={() => { setAnalysis(null); setAnalysisStale(false); }}>{t("Clear result")}</Button>
                  </div>
                )}
                {savedResults}
                {dateChanged ? <Empty text={t('No result for this cutoff')} /> : !analysis ? (
                  <Empty text={t("No analysis results yet. Findings appear only when the graph returns results.")} />
                ) : analysis.result.findings.length === 0 ? (
                  <Empty text={t("No findings in this analysis result.")} />
                ) : (
                  <div className="flex flex-col gap-4">
                    {analysis.result.findings.length > 1 && (
                      <nav className="flex flex-wrap items-center gap-1" aria-label={t("Findings")}>
                        {sortFindingsForTriage(analysis.result.findings).map((row, i) => (
                          <Button key={row.id} title={row.id} variant="ghost" className="px-2 text-sm" onClick={() => {
                            const heading = document.getElementById(`finding-${row.id}`);
                            heading?.focus({ preventScroll: true });
                            heading?.scrollIntoView({ block: "start" });
                          }}>
                            <span className="text-xs tabular-nums text-accent">{i + 1}.</span>{findingTopic(row.id, locale)}
                            {findingState(workspace, row).alertDecision !== "NO" && <AlertTriangle aria-label={t("Needs human review")} size={14} className="text-amber-300"/>}
                          </Button>
                        ))}
                      </nav>
                    )}
                    {sortFindingsForTriage(analysis.result.findings).map((finding) => {
                      const relatedClaims = finding.claimIds
                        .map((id) => workspace.claims.find((claim) => claim.id === id))
                        .filter((claim): claim is Claim => !!claim);
                      const relatedEvidence = finding.evidenceIds
                        .map((id) => workspace.evidence.find((item) => item.id === id))
                        .filter((item) => !!item);
                      const { review } = findingState(workspace, finding);
                       const { status: machineStatus, alertDecision: machineAlert } = finding;
                       const related = relatedComparison(finding, analysis.result.findings);
                      return (
                        <Panel key={finding.id} className="px-0 pt-3 pb-8" data-finding-id={finding.id} data-machine-status={finding.status} data-machine-alert={finding.alertDecision} data-human-decision={review?.decision ?? "none"}>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 tabIndex={-1} id={`finding-${finding.id}`} title={finding.id} className="mr-auto scroll-mt-8 font-display text-xl font-semibold tracking-tight sm:text-2xl">{findingTopic(finding.id, locale)}</h3>
                            {previousRun && !analysisStale && repeatedSignal(finding, previousRun.result.findings) && (
                              <Badge data-repeat-signal>{locale === "vi" ? "Không đổi so với lần trước" : locale === "zh" ? "與上次相同" : "Unchanged since prior run"}</Badge>
                            )}
                            <span className="text-xs text-muted"
                              title={t("Machine proposal - the rule engine's status; not a human decision")}
                            >
                              {t("Machine proposal")}
                            </span>
                            <Badge
                              tone={
                                machineStatus === "UNVERIFIED"
                                  ? "warning"
                                  : machineStatus === "CONTRADICTED"
                                    ? "danger"
                                    : machineStatus === "OUTDATED"
                                      ? "muted"
                                      : "neutral"
                              }
                              accent={false}
                              title={`${t("Machine signal")}: ${finding.status}`}
                              data-machine-status={finding.status}
                            >
                              {machineStatus === "SUPPORTED" ? (locale === "vi" ? "Khớp theo quy tắc" : locale === "zh" ? "符合規則比對" : "Rule match") : statusLabel(machineStatus)}
                            </Badge>
                            <Badge
                              tone={machineAlert === "YES" ? "danger" : machineAlert === "NEEDS_REVIEW" ? "warning" : "neutral"}
                              title={`${t("Machine signal")}: ${finding.alertDecision}`}
                              data-machine-alert={finding.alertDecision}
                            >
                              {t(
                                machineAlert === "YES"
                                  ? "Alert raised"
                                  : machineAlert === "NEEDS_REVIEW"
                                    ? "Needs human review"
                                    : "No alert",
                              )}
                            </Badge>
                            {review && (
                              <Badge accent title={`${t("Human decision")}: ${review.decision}`} data-human-decision={review.decision}>
                                {t("Human decision")}: {evidenceText[locale][review.decision]}
                              </Badge>
                            )}
                          </div>
                          {review && <p className="mt-2 break-words text-sm">{t("Human decision")}: {review.reason} · {comparisonTime(review.reviewedAt)}</p>}
                          <p className="mt-1 text-xs text-muted">{t("Findings source:")} {" "}{analysis.source === "http" ? t("live graph service") : t("approved replay file")} · {shortId(finding.id)}</p>
                          {related ? <button className="mt-4 min-h-11 text-left text-sm text-accent underline" onClick={() => document.getElementById(`finding-${related.id}`)?.focus()}>{comparisonReference(related.id, locale)}</button>
                            : <p className="mt-4 max-w-prose leading-relaxed">{findingScope(translateFinding(locale, finding.reason), relatedClaims, locale)}</p>}
                          <details open={!related || !!review} className="group" key={`${finding.id}:${!!related}`}>
                          <summary className={related ? "mt-2 py-2 text-sm text-muted" : "hidden"}>{t("Audit trail")} · {t("Review decision")}</summary>
                          <p className="mt-3 border-l-2 border-accent pl-3 text-sm leading-relaxed"><strong className="font-semibold text-accent">{t("Next action:")}</strong> {translateFinding(locale, finding.nextAction)}</p>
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
                                  onClick={() => openDocument(claim.documentId, source?.page ?? 1, source?.quote)}
                                >
                                  <BookOpen size={14} />
                                  <span title={claim.id}>{shortId(claim.id)}</span>
                                </Button>
                              );
                            })}
                          </div>
                          {relatedEvidence.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              className="mt-3 block w-full rounded-md border border-line bg-bg p-3 text-left text-sm text-muted hover:bg-surface-2"
                              onClick={() => openDocument(item.documentId, item.page, item.quote)}
                            >
                              <span className="mb-1 block text-xs font-medium">{shortId(item.documentId)} · {pageLabel(locale, item.page)}</span>
                              “{item.quote}”
                            </button>
                          ))}
                          <div className="mt-2 flex flex-wrap gap-x-4">
                            {relatedClaims.map(claim => <Button variant="ghost" key={claim.id} data-finding-claim={claim.id}
                              className="px-0 text-accent" onClick={() => {
                                setQuery('');
                                if (!scopedClaims.some(row => row.id === claim.id)) setBondId('all');
                                openQueue(claim);
                              }}>{t('Review claim')} · {shortId(claim.id)}</Button>)}
                          </div>
                          {relatedClaims.length > 0 && (
                            <form
                              className="mt-5 flex flex-col gap-4 border-t border-line pt-4"
                              onSubmit={(event) => reviewClaim(event)}
                            >
                              <input type="hidden" name="findingId" value={finding.id} />
                              <input type="hidden" name="findingReason" value={finding.reason} />
                              <p className="text-xs text-muted">{t("Record a human decision for a claim in this finding.")}</p>
                              <Field label={t("Claim to review")}>
                                <select name="claimId" className={inputClass} defaultValue={relatedClaims[0].id}
                                  onChange={({currentTarget}) => {
                                    const form = currentTarget.form!;
                                    form.querySelector<HTMLSelectElement>('select[name="decision"]')!.value = "";
                                    form.querySelector<HTMLTextAreaElement>('textarea[name="reason"]')!.value = "";
                                  }}>
                                  {relatedClaims.map((claim) => (
                                    <option key={claim.id} value={claim.id}>{shortId(claim.id)}</option>
                                  ))}
                                </select>
                              </Field>
                              <Field label={t("Review decision")}>
                                <select name="decision" className={inputClass} required defaultValue="">
                                  <option value="" disabled>{t("Select a review decision")}</option>
                                  <option value="SUPPORTED">{t("Supported by the cited evidence")}</option>
                                  <option value="CONTRADICTED">{t("Contradicted — comparable counter-evidence")}</option>
                                  <option value="UNVERIFIED">{t("Unverified — insufficient evidence")}</option>
                                  <option value="OUTDATED">{t("Outdated — explicit correction or replacement (legacy)")}</option>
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
                          </details>
                        </Panel>
                      );
                    })}
                  </div>
                )}
              </Tabs.Content>
              <Tabs.Content value="documents">
                {scopedDocuments.length > 0 && <LibraryFilters locale={locale} documents={scopedDocuments} filters={filters}
                  onChange={setFilters} onClear={() => { setFilters(emptyFilters); setQuery(""); }} />}
                <div className="library-head text-sm font-medium text-muted">
                  <p role="status">
                    {t("Source library ·")} {documents.length} / {scopedDocuments.length} {t("documents")}
                  </p>
                  {!!documents.length && <span className="hidden md:block" aria-hidden>{t("Published")}</span>}
                </div>
                  {!workspace.documents.some((doc) => doc.origin === "PINNED_PILOT") && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button disabled={disabled} onClick={importPilot}>{t("Open 3 PDFs")}</Button>
                      <Button disabled={disabled} onClick={importDevPack}>{t("Explore AAHK example")}</Button>
                    </div>
                  )}
                <div className="space-y-1">
                  {!documents.length && (
                    <Empty text={t(scopedDocuments.length ? "No matching documents. Clear the filters or change your search." : "No matching documents. Import a PDF or adjust your search.")} />
                  )}
                  {documents.map((doc) => {
                    const claimCount = workspace.claims.filter((claim) => claim.documentId === doc.id).length;
                    return (
                    <article key={doc.id} className="library-row -mx-3 px-3 hover:bg-bg focus-within:bg-bg">
                        <div className="min-w-0">
                          <h3 className="text-pretty text-lg font-medium leading-snug" translate="no">{doc.title}</h3>
                          <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                            <span translate="no">{doc.publisher}</span>
                            <span className="first-letter:uppercase">{t(pretty(doc.type))}</span>
                            <span className="tabular-nums">{doc.pages.length} {t("pages ·")} {claimCount} {countLabel(claimCount, "claim", "claims")}</span>
                            <TextCoverage locale={locale} doc={doc} />
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-x-2 text-sm tabular-nums md:flex-col md:gap-y-1">
                          <span className="text-muted md:sr-only">{t("Published")}</span>
                          {doc.publicationDate ? <time dateTime={doc.publicationDate}>{doc.publicationDate}</time> : <span className="text-amber-300">{t("Date unknown")}</span>}
                        </div>
                        <Button variant="ghost" className="justify-self-start px-0 text-accent underline-offset-4 hover:underline md:justify-self-end"
                          onClick={() => {
                            const firstEvidence = workspace.evidence.find((item) => item.documentId === doc.id);
                            openDocument(doc.id, firstEvidence?.page ?? 1);
                          }}
                        >
                          <BookOpen size={16} aria-hidden />
                          {t("Read document")}
                        </Button>
                    </article>
                  );})}
                </div>
              </Tabs.Content>
              <Tabs.Content value="claims">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <select className={`${inputClass} w-auto max-w-full`} value={claimFilter} aria-label={t("Filter claims")} onChange={event => setClaimFilter(event.target.value)}>
                    <option value="all">{t("All claims")}</option>
                    <option value="pending">{t("Pending human review")}</option>
                    <option value="more">{t("Insufficient evidence")}</option>
                    <option value="alerts">{t("Open alerts")}</option>
                  </select>
                  <p role="status" className="text-sm text-muted">
                    {shownClaims.length} {countLabel(shownClaims.length, "claim", "claims")} · {t("Citations:")} {new Set(shownClaims.flatMap(claim => claim.evidenceIds)).size}
                  </p>
                  <Button className="ml-auto" disabled={disabled || !scope.selected.length} data-print-evidence
                    onClick={() => printReport(exportEvidenceReport(workspace, reconciliation, scope, locale), locale)}>
                    {t("Print / Save PDF")}
                  </Button>
                  <Button
                    disabled={disabled || !scope.selected.length}
                    data-evidence-report
                    aria-label={t("Export report")}
                    title={scope.cutoff ? reportLabels.export(scope.cutoff) : reportLabels.allDates}
                    onClick={() =>
                      download(
                        "sentinel-disclosure-review.md",
                        exportEvidenceReport(workspace, reconciliation, scope, locale),
                        "text/markdown",
                      )
                    }
                  >
                    <ArrowDownToLine size={14} />
                    {t("Export report")}
                    {scope.cutoff && ` · ${scope.cutoff}`}
                  </Button>
                </div>
                <EvidenceQA key={JSON.stringify([bondId,asOfDate,query,claimFilter,scope.selected.map(c=>c.id),workspace.reviews.length])} workspace={workspace} claims={scope.selected} locale={locale} onOpen={(claim, source) => {
                  openDocument(claim.documentId, source.page, source.quote);
                }} />
                <div className="flex flex-col gap-3">
                  {!shownClaims.length && (
                    <Empty text={t(scopedClaims.length ? "No claims match these filters." : "Open a source document and capture a claim with its exact passage and page.")} />
                  )}
                  {shownClaims.map((claim, index) => (
                    <ClaimCard
                      key={claim.id}
                      claim={claim}
                      workspace={workspace}
                      issues={reconciliation.get(claim.id)}
                      openDocument={openDocument}
                      evidenceTourTarget={index === 0 ? "first-evidence" : undefined}
                      findings={analysisStale || dateChanged ? undefined : analysis?.result.findings}
                    >
                      <Button data-review-direct={claim.id} className="mt-3" disabled={disabled} onClick={() => openQueue(claim)}>{t("Review this claim")}</Button>
                    </ClaimCard>
                  ))}
                </div>
              </Tabs.Content>
              <Tabs.Content value="reviews">
                <p role="status" data-queue-counts className="mb-4 text-sm text-muted">
                  {t("Needs review:")} {pending.length} · {t("Pending human review")}: {claims.filter(claim => unassessed.has(claim.id)).length}
                  {" · "}{t("Insufficient evidence")}: {claims.filter(claim => insufficient.has(claim.id)).length}
                  {analysis && !dateChanged && ` · ${t("Open alerts")}: ${claims.filter(claim => openAlerts(claim).length).length}`}
                  {analysis && !dateChanged && analysisStale && ` · ${t("Stale")}: ${t("Workspace changed since this analysis — re-run to refresh, or clear it.")}`}
                </p>
                {!claims.length ? (
                  <Empty text={t(scopedClaims.length ? "No claims match these filters." : "Open a source document and capture a claim with its exact passage and page.")} />
                ) : (
                  <ReviewQueue
                    claims={claims}
                    pending={pending}
                    workspace={workspace}
                    locale={locale}
                    disabled={disabled}
                    session={reviewSession}
                    onReview={reviewClaim}
                  >
                    {(claim) => (
                      <ClaimCard
                        key={claim.id}
                        claim={claim}
                        workspace={workspace}
                        findings={analysisStale || dateChanged ? undefined : analysis?.result.findings}
                        issues={reconciliation.get(claim.id)}
                        openDocument={openDocument}
                      >
                        {openAlerts(claim).map(finding => <Button key={finding.id} variant="ghost" className="px-0 text-accent" onClick={() => {
                          switchView("findings");
                          requestAnimationFrame(() => {
                            const heading = document.getElementById(`finding-${finding.id}`);
                            heading?.focus();
                            heading?.scrollIntoView({ block: "start" });
                          });
                        }}>{t("Open alerts")} · {findingTopic(finding.id, locale)}</Button>)}
                      </ClaimCard>
                    )}
                  </ReviewQueue>
                )}
              </Tabs.Content>
              <Tabs.Content value="report">
                <div className="flex flex-col gap-4">
                  {reportScopePanel}
                  <ReportBrief request={scopedReportRequest(workspace, reconciliation, scope, reportTitle, locale)} />
                  <Panel>
                    <h3 className="text-lg">{t("Generate report from selected claims and analysis findings")}</h3>
                    <p className="mt-2 max-w-3xl text-xs leading-relaxed text-muted">
                      {reportLabels.intro}
                    </p>
                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field label={t("Report title")}>
                        <Input
                          value={reportTitle}
                          placeholder={reportLabels.title}
                          maxLength={200}
                          disabled={disabled}
                          onChange={(event) => {
                            setReportTitle(event.target.value);
                            setReportOutput(null);
                          }}
                        />
                      </Field>
                      <Field
                        label={reportLabels.cutoff}
                        hint={reportLabels.hint}
                      >
                        <Input
                          type="date"
                          data-report-as-of
                          disabled={disabled}
                          value={reportAsOf}
                          onChange={(event) => {
                            setReportAsOf(event.target.value);
                            setReportOutput(null);
                          }}
                        />
                      </Field>
                    </div>
                    <div className="mt-4">
                      <div role="status" aria-atomic="true">
                        <p data-report-selection-count className="text-sm font-medium">
                          {reportLabels.selection(selected.length, reportClaims.length)}
                        </p>
                        <p data-report-analysis={scope.state} className="mt-1 text-sm text-muted">
                          {scope.graph.analysis && (
                            <span data-report-finding-count={reportFindings.length}>
                              {t("Attached analysis:")} {reportFindings.length} {countLabel(reportFindings.length, "finding", "findings")} ·{" "}
                              {scope.graph.analysis.findings.filter((row) => !row.reviewDecision).length} {t("pending human review")} ·{" "}
                              {scope.graph.analysis.engine?.version && `${scope.graph.analysis.engine.version} · `}
                              {scope.graph.analysis.source === "http" ? t("live graph service") : t("approved replay file")} ·{" "}
                            </span>
                          )}
                          {reportLabels[scope.state]}
                        </p>
                        {reportClaims.length > 0 && reportProblem && <p className="mt-1 text-sm">{reportProblem}</p>}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button
                          disabled={disabled || !reportClaims.length}
                          onClick={() => { setReportSelection(null); setReportOutput(null); }}
                        >
                          {t("Select all shown")}
                        </Button>
                        <Button
                          disabled={disabled || !selected.length}
                          onClick={() => { setReportSelection([]); setReportOutput(null); }}
                        >
                          {t("Clear selection")}
                        </Button>
                      </div>
                      <div className="mt-3 flex max-h-72 flex-col gap-2 overflow-y-auto">
                        {!reportClaims.length && (
                          <p className="text-xs text-muted">
                            {claims.length ? reportLabels.empty : t("No claims yet. Capture or extract claims first.")}
                          </p>
                        )}
                        {reportClaims.map((claim) => {
                          const review = latestReview(workspace, claim);
                          const issues = reconciliation.get(claim.id) ?? [];
                          return (
                            <label
                              key={claim.id}
                              className="flex items-start gap-3 rounded-md border border-line p-3 text-sm"
                            >
                              <input
                                type="checkbox"
                                data-report-claim={claim.id}
                                className="mt-1"
                                disabled={disabled}
                                checked={reportSelection === null || reportSelection.includes(claim.id)}
                                onChange={(event) => {
                                  const ids = selected.map((row) => row.id);
                                  setReportSelection(event.target.checked ? [...ids, claim.id] : ids.filter((id) => id !== claim.id));
                                  setReportOutput(null);
                                }}
                              />
                              <span className="min-w-0">
                                <span className="block">{claim.text}</span>
                                <span className="mt-1 block text-xs text-muted">
                                  {t(pretty(claim.basis))} ·{" "}
                                  {review ? t(pretty(review.decision)) : t("Pending human review")} ·{" "}
                                  {claim.valueRaw
                                    ? localizedValue(locale, claim)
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
                        disabled={disabled || Boolean(reportProblem) || !!pendingReport}
                        onClick={() => perform(t("Generating report…"), generateReport)}
                      >
                        <Sparkles size={14} />
                        {t("Generate report")}
                      </Button>
                      <span className="max-w-xl text-xs text-muted">
                        {t('The server receives the selected claims, quotes, decisions and eligible findings. The model helps select excerpts.')}<br />
                        {t("Report prompt")} {" "}{REPORT_GENERATION_VERSION} {" "}{t("· server model · snapshot saved with input hash and output time")}
                      </span>
                    </div>
                  </Panel>
                  {reportOutput?.scopeKey === reportScopeKey && (
                    <Panel>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-lg">{t("Generated report")}</h3>
                          <p className="mt-1 text-xs text-muted">
                            {comparisonTime(reportOutput.at)} · {reportOutput.model}{" "}
                            · {reportOutput.promptVersion} · {reportOutput.schemaVersion} ·{" "}
                            {reportOutput.tokens.prompt + reportOutput.tokens.completion} {" "}{t("tokens · est. US$")}{reportOutput.estimatedCostUsd.toFixed(5)} {" "}{t("(not settled billing)")}
                          </p>
                          <p className="mt-1 break-all text-xs text-muted">
                            {t("Input hash")} {" "}{reportOutput.inputHash.slice(0, 16)}…
                          </p>
                        </div>
                        <Button data-print-generated onClick={() => printReport(reportOutput.markdown, reportOutput.locale, reportOutput.at)}>
                          {t("Print / Save PDF")}
                        </Button>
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
                  <SavedReports key={tenant.tenantKey} locale={locale} revision={reportRevision} download={download} />
                </div>
              </Tabs.Content>
            </Tabs.Root>
          )}
          {!home && <footer className="mt-8 flex flex-wrap items-center gap-2 pt-4 text-xs text-muted">
            <ShieldCheck size={15} className="shrink-0" />
            <p className="min-w-0 flex-1">
              {locale === "vi" ? "Thông tin chờ người rà soát. Kết quả đến từ dịch vụ đồ thị hoặc tệp mẫu đã duyệt. Phân tích lịch sử yêu cầu ngày công bố." : locale === "zh" ? "陳述須經人工覆核。分析結果來自圖譜服務或已核准的重播檔案。歷史分析須有發布日期。" : "Claims await human review. Findings come from the graph service or an approved replay file. Historical analysis requires a publication date."}
            </p>
            <div className="w-full">{t('This browser only. Clearing site data can erase your records. Keep original PDFs separately.')} <Button variant="ghost" className="text-accent" onClick={()=>openSection('storage')}>{t('Storage & backup')}</Button></div>
          </footer>}
        </main>
      </div>

      <Modal
        open={dialog !== null}
        closeLabel={t("Close dialog")}
        onOpenChange={(open) => {
          if (!busy && !open) {
            setDialog(null);
            setHomePdf(null);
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
                <PageSuggestions
                  pages={currentDoc.pages}
                  locale={locale}
                  disabled={batchStatus === "RUNNING"}
                  onSelect={setExtractPages}
                />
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
                                ? Array.from(new Set([...previous, page.number]))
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
                  <span>{t(extractError)}</span>
                </p>
              )}
            </>
          )}
          {dialog === "bond" && (
            <>
              {homePdf && <p className="break-words text-sm text-accent">{homePdf.name} · {t('Add the bond first. You can check the PDF details next.')}</p>}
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
              {homePdf ? <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-words text-sm font-medium">{t('PDF file')}: {homePdf.name}</span>
                <Button disabled={disabled} onClick={() => setHomePdf(null)}>{t('Choose another PDF')}</Button>
              </div> : <Field label={t("PDF file")}>
                <Input name="pdf" type="file" accept="application/pdf,.pdf" required />
              </Field>}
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
                setAttempt({ state: 'declined', date: asOfDate });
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
  findings,
  workspace,
  openDocument,
  issues,
  children,
  evidenceTourTarget,
}: {
  claim: Claim;
  workspace: Workspace;
  openDocument: (id: string, page: number, quote?: string) => void;
  issues?: ReconciliationIssue[];
  children?: ReactNode;
  evidenceTourTarget?: string;
  findings?: AnalysisFinding[];
}) {
  const locale = useContext(LocaleContext);
  const t = (text: string) => translate(locale, text);
  const review = latestReview(workspace, claim);
  const history = workspace.reviews.filter((row) => row.claimId === claim.id);
  return (
    <Panel data-reader-claim={claim.id}>
      <div className="flex flex-wrap gap-2">
        {!review && <Badge accent>{t("Pending human review")}</Badge>}
        <Badge>{locale === "en" ? claim.scope : t(pretty(claim.scope))}</Badge>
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
        {shortId(claim.id)} · {claim.scopeDescription} · {t(pretty(claim.eventType))} ·{" "}
        {claim.reportingPeriod || t("Period not recorded")}
      </p>
      {claim.valueRaw && <p className="mt-2 text-sm font-medium tabular-nums">
        {claim.metricName && `${localizedMetric(locale, claim.metricName)} · `}{localizedValue(locale, claim)}
      </p>}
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
              <span className="text-fg">{issue.code}</span>: {issue.code === "SCOPE_NOT_BOND" && locale !== "en" ? t("This figure is not scoped to the bond. Check the stated scope before comparing amounts.") : issue.message}
              </li>
            ))}
          </ul>
        </div>
      )}
      <EvidenceStatus workspace={workspace} claim={claim} locale={locale} findings={findings} />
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
              onClick={() => openDocument(doc.id, evidence.page, evidence.quote)}
            >
              <FileText size={14} />
              <span>
                {doc.title} · {pageLabel(locale, evidence.page)}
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
              {item.reviewedAt} · {item.findingId ?? claim.id} · {item.decision} · {item.reason}
            </p>
          ))}
        </details>
      )}
      {children}
    </Panel>
  );
}
