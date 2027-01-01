import type { AnalysisResult, Workspace } from "./contracts.ts";
import type { ExtractedClaim } from "./extraction.ts";
import { EXTRACTION_PROMPT_VERSION, EXTRACTION_RULES_VERSION } from "./extraction.ts";
import { SCHEMA_VERSION } from "./contracts.ts";
import { estimateCostUsd, type TokenUsage } from "./pipeline.ts";
import { validateWorkspace, newId } from "./workspace.ts";

const DB_NAME = "fingraph-product-v1";
const WORKSPACE_STORE = "workspace";
const RUNS_STORE = "runs";
const CACHE_STORE = "extraction_cache";
const REPORTS_STORE = "reports";
const ANALYSES_STORE = "analyses";
const AGENT_CYCLES_STORE = "agent_cycles";
const DB_VERSION = 4;

/**
 * Optional tenant namespace (feature-flagged, see tenant.ts). Default is the
 * shared single-user database with no prefix, so existing local data is
 * unchanged. A signed-in tenant gets its own database name.
 */
let activeTenant: { databaseName: string; anonymous: boolean } = {
  databaseName: DB_NAME,
  anonymous: false,
};

export function configureStorageTenant(
  tenant: { enabled: boolean; anonymous: boolean; tenantKey: string } | null,
): void {
  if (!tenant || !tenant.enabled || tenant.anonymous) {
    // Single-user mode (and the anonymous auth-on state) both use the base
    // database; the UI blocks workspace writes while anonymous.
    activeTenant = { databaseName: DB_NAME, anonymous: Boolean(tenant?.anonymous) };
    return;
  }
  activeTenant = { databaseName: `${DB_NAME}::${tenant.tenantKey}`, anonymous: false };
}

export function isAnonymousTenant(): boolean {
  return activeTenant.anonymous;
}

export class StorageUnavailable extends Error {}

/** Bound read-only recovery work. Never time out a write which could still commit. */
export async function restoreWithin<T>(task: Promise<T>, ms = 10_000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([task, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new StorageUnavailable("Local read timed out")), ms);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

async function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(activeTenant.databaseName, DB_VERSION);
    let abandoned = false;
    function stop() {
      clearTimeout(timer);
      abandoned = true;
      reject(new StorageUnavailable("Local database blocked or unavailable"));
    }
    const timer = setTimeout(stop, 10_000);
    request.onblocked = stop;
    request.onupgradeneeded = () => {
      if (abandoned) { request.transaction?.abort(); return; }
      // Preserve data saved under older schemas: only create stores that are
      // missing. v2 added runs; v3 adds the extraction cache and report snapshots.
      if (!request.result.objectStoreNames.contains(WORKSPACE_STORE))
        request.result.createObjectStore(WORKSPACE_STORE);
      if (!request.result.objectStoreNames.contains(RUNS_STORE))
        request.result.createObjectStore(RUNS_STORE, { keyPath: "runId" });
      if (!request.result.objectStoreNames.contains(CACHE_STORE))
        request.result.createObjectStore(CACHE_STORE, { keyPath: "cacheKey" });
      if (!request.result.objectStoreNames.contains(REPORTS_STORE))
        request.result.createObjectStore(REPORTS_STORE, { keyPath: "reportId" });
      // v4 keeps automated analysis results and agent-cycle snapshots local so
      // a reload restores the last review state instead of losing it.
      if (!request.result.objectStoreNames.contains(ANALYSES_STORE))
        request.result.createObjectStore(ANALYSES_STORE, { keyPath: "resultId" });
      if (!request.result.objectStoreNames.contains(AGENT_CYCLES_STORE))
        request.result.createObjectStore(AGENT_CYCLES_STORE, { keyPath: "cycleId" });
    };
    request.onsuccess = () => {
      clearTimeout(timer);
      if (abandoned) { request.result.close(); return; }
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => {
      clearTimeout(timer);
      reject(request.error ?? new Error("Cannot open local storage."));
    };
  });
}

export async function loadWorkspace(): Promise<Workspace | null> {
  const db = await openDatabase();
  try {
    return await restoreWithin(new Promise<Workspace | null>((resolve, reject) => {
      const transaction = db.transaction(WORKSPACE_STORE, "readonly");
      transaction.onabort = () => reject(transaction.error ?? new Error("Local read aborted"));
      const request = transaction.objectStore(WORKSPACE_STORE).get("current");
      request.onsuccess = () => {
        try {
          resolve(request.result === undefined ? null : validateWorkspace(request.result));
        } catch (error) {
          reject(error);
        }
      };
      request.onerror = () => reject(request.error);
    }));
  } finally {
    db.close();
  }
}

/** Metadata and PDF bytes commit together so a successful save is reloadable. */
export async function saveWorkspace(
  workspace: Workspace,
  pdf?: { documentId: string; file: Blob },
): Promise<void> {
  if (isAnonymousTenant())
    throw new Error("Sign in to save this workspace. Signed-out browsers cannot write local records while sign-in is enabled.");
  const checked = validateWorkspace(workspace);
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(WORKSPACE_STORE, "readwrite");
      const store = transaction.objectStore(WORKSPACE_STORE);
      store.put(checked, "current");
      if (pdf) store.put(pdf.file, `pdf:${pdf.documentId}`);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Local save failed."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Local save aborted."));
    });
  } finally {
    db.close();
  }
}

/** Replace record metadata and keep only PDF blobs whose bytes were verified by the caller. */
export async function replaceWorkspace(
  workspace: Workspace,
  retainedPdfIds: ReadonlySet<string> = new Set(),
): Promise<void> {
  if (isAnonymousTenant())
    throw new Error("Sign in to restore a workspace. Signed-out browsers cannot write local records while sign-in is enabled.");
  const checked = validateWorkspace(workspace);
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(WORKSPACE_STORE, "readwrite");
      const store = transaction.objectStore(WORKSPACE_STORE);
      store.put(checked, "current");
      const cursorRequest = store.openCursor();
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (!cursor) return;
        if (typeof cursor.key === "string" && cursor.key.startsWith("pdf:")) {
          const documentId = cursor.key.slice(4);
          if (!retainedPdfIds.has(documentId)) cursor.delete();
        }
        cursor.continue();
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Record-pack restore failed."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Record-pack restore aborted."));
    });
  } finally {
    db.close();
  }
}

export async function loadPdf(documentId: string): Promise<Blob | null> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db
        .transaction(WORKSPACE_STORE, "readonly")
        .objectStore(WORKSPACE_STORE)
        .get(`pdf:${documentId}`);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function hasMatchingPdf(documentId: string, expectedSha256: string): Promise<boolean> {
  const blob = await loadPdf(documentId);
  if (!blob) return false;
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  const actual = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return actual === expectedSha256;
}

export type ExtractionRunStatus = "COMPLETED" | "EMPTY" | "CACHED" | "FAILED" | "STOPPED";

/**
 * One extraction call through /api/extract, kept for audit. Newer fields are
 * optional on the type so runs saved by earlier builds still load and list.
 */
export type ExtractionRun = {
  runId: string;
  at: string;
  documentId: string;
  documentTitle: string;
  page: number;
  model: string | null;
  promptVersion: string;
  httpStatus: number;
  error: string | null;
  acceptedCount: number;
  rejectedByCode: Record<string, number>;
  tokens: { prompt: number; completion: number };
  ms: number;
  // Complete run snapshot (v3). Optional for backward compatibility.
  status?: ExtractionRunStatus;
  failureReason?: string | null;
  rulesVersion?: string;
  schemaVersion?: string;
  graphVersion?: string | null;
  estimatedCostUsd?: number;
  documentSha256?: string;
  pageTextSha256?: string;
  pageChars?: number;
  batchId?: string | null;
  claimIds?: string[];
  cacheKey?: string | null;
};

export function recordExtractionRun(input: {
  runId?: string;
  documentId: string;
  documentTitle: string;
  page: number;
  model: string | null;
  httpStatus: number;
  error?: string;
  acceptedCount: number;
  rejectedByCode?: Record<string, number>;
  tokens?: { prompt: number; completion: number };
  ms: number;
  status?: ExtractionRunStatus;
  batchId?: string | null;
  claimIds?: string[];
  documentSha256?: string;
  pageTextSha256?: string;
  pageChars?: number;
  promptVersion?: string;
  rulesVersion?: string;
  schemaVersion?: string;
  graphVersion?: string | null;
  estimatedCostUsd?: number;
  cacheKey?: string | null;
}): ExtractionRun {
  const tokens = input.tokens ?? { prompt: 0, completion: 0 };
  const status: ExtractionRunStatus =
    input.status ??
    (input.httpStatus >= 200 && input.httpStatus < 300
      ? input.acceptedCount > 0
        ? "COMPLETED"
        : "EMPTY"
      : "FAILED");
  return {
    runId: input.runId ?? newId("run"),
    at: new Date().toISOString(),
    documentId: input.documentId,
    documentTitle: input.documentTitle,
    page: input.page,
    model: input.model,
    promptVersion: input.promptVersion ?? EXTRACTION_PROMPT_VERSION,
    httpStatus: input.httpStatus,
    error: input.error ? input.error.slice(0, 200) : null,
    acceptedCount: input.acceptedCount,
    rejectedByCode: input.rejectedByCode ?? {},
    tokens,
    ms: input.ms,
    status,
    failureReason: status === "FAILED" ? (input.error ?? `HTTP ${input.httpStatus}`).slice(0, 200) : null,
    rulesVersion: input.rulesVersion ?? EXTRACTION_RULES_VERSION,
    schemaVersion: input.schemaVersion ?? SCHEMA_VERSION,
    graphVersion: input.graphVersion ?? null,
    estimatedCostUsd: input.estimatedCostUsd ?? estimateCostUsd(tokens),
    documentSha256: input.documentSha256,
    pageTextSha256: input.pageTextSha256,
    pageChars: input.pageChars,
    batchId: input.batchId ?? null,
    claimIds: input.claimIds ?? [],
    cacheKey: input.cacheKey ?? null,
  };
}

/** Append one run; newest first for display. Kept per browser, no secrets. */
export async function appendExtractionRun(run: ExtractionRun): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(RUNS_STORE, "readwrite");
      transaction.objectStore(RUNS_STORE).put(run);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Run save failed."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Run save aborted."));
    });
  } finally {
    db.close();
  }
}

export async function listExtractionRuns(limit = 25): Promise<ExtractionRun[]> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const store = db.transaction(RUNS_STORE, "readonly").objectStore(RUNS_STORE);
      const request = store.getAll();
      request.onsuccess = () => {
        const rows = (request.result ?? []) as ExtractionRun[];
        resolve(
          rows
            .sort((a, b) => (a.at < b.at ? 1 : -1))
            .slice(0, limit),
        );
      };
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

/**
 * Cache of successful page extractions. Keyed by page hash + model + prompt
 * version + rules version + schema version, so a prompt or schema change
 * never reuses an older result.
 */
export type CachedExtraction = {
  cacheKey: string;
  documentId: string;
  documentSha256: string;
  page: number;
  pageTextSha256: string;
  model: string;
  promptVersion: string;
  rulesVersion: string;
  schemaVersion: string;
  accepted: ExtractedClaim[];
  rejectedCount: number;
  rejectedByCode: Record<string, number>;
  tokens: TokenUsage;
  createdAt: string;
  runId: string;
  /** Claims already materialised from this cache entry, to avoid duplicates. */
  materializedClaimIds?: string[];
};

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Local save failed."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Local save aborted."));
  });
}

export async function getCachedExtraction(cacheKey: string): Promise<CachedExtraction | null> {
  const db = await openDatabase();
  try {
    const row = await requestResult(
      db.transaction(CACHE_STORE, "readonly").objectStore(CACHE_STORE).get(cacheKey),
    );
    return (row as CachedExtraction | undefined) ?? null;
  } finally {
    db.close();
  }
}

export async function putCachedExtraction(record: CachedExtraction): Promise<void> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(CACHE_STORE, "readwrite");
    transaction.objectStore(CACHE_STORE).put(record);
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

/** Report snapshots retain input IDs/hash, model, prompt version and output time. */
export type ReportRecord = {
  reportId: string;
  at: string;
  title: string;
  model: string | null;
  promptVersion: string;
  schemaVersion: string;
  inputHash: string;
  claimIds: string[];
  markdown: string;
  tokens: TokenUsage;
  estimatedCostUsd: number;
  /** Graph finding IDs included in the report snapshot, when analysis was attached. */
  findingIds?: string[];
  analysisRequestId?: string | null;
  engineVersion?: string | null;
};

export async function appendReport(record: ReportRecord): Promise<void> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(REPORTS_STORE, "readwrite");
    transaction.objectStore(REPORTS_STORE).put(record);
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

export async function listReports(limit = 10): Promise<ReportRecord[]> {
  const db = await openDatabase();
  try {
    const rows = await requestResult(
      db.transaction(REPORTS_STORE, "readonly").objectStore(REPORTS_STORE).getAll(),
    );
    return ((rows ?? []) as ReportRecord[])
      .sort((a, b) => (a.at < b.at ? 1 : -1))
      .slice(0, limit);
  } finally {
    db.close();
  }
}

/** A saved automated graph result, tied to the workspace input hash at run time. */
export type AnalysisRecord = {
  resultId: string;
  at: string;
  source: string;
  /** SHA-256 of the canonical workspace snapshot the analysis was run on. */
  inputHash: string;
  /** Null is document review; old records may only encode a pinned date in requestId. */
  asOfDate?: string | null;
  /** SHA-256 of the human review-decisions snapshot at run time (newer records). */
  reviewHash?: string;
  requestId: string;
  result: AnalysisResult;
};

/** Pure ordering for saved analysis snapshots (newest first), shared with tests. */
export function sortAnalysisRecords(records: AnalysisRecord[], limit = 5): AnalysisRecord[] {
  return [...records]
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .slice(0, limit);
}

/** Pure ordering for saved agent cycles (newest first), shared with tests. */
export function sortAgentCycles(records: AgentCycleRecord[], limit = 8): AgentCycleRecord[] {
  return [...records]
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .slice(0, limit);
}

export async function appendAnalysis(record: AnalysisRecord): Promise<void> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(ANALYSES_STORE, "readwrite");
    transaction.objectStore(ANALYSES_STORE).put(record);
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

export async function listAnalyses(limit = 5): Promise<AnalysisRecord[]> {
  const db = await openDatabase();
  try {
    const rows = await requestResult(
      db.transaction(ANALYSES_STORE, "readonly").objectStore(ANALYSES_STORE).getAll(),
    );
    return sortAnalysisRecords((rows ?? []) as AnalysisRecord[], limit);
  } finally {
    db.close();
  }
}

export async function deleteAnalysisRecord(resultId: string): Promise<void> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(ANALYSES_STORE, "readwrite");
    transaction.objectStore(ANALYSES_STORE).delete(resultId);
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

/** One completed planner/review cycle; it records tools and outcomes, never human decisions. */
export type AgentCycleRecord = {
  cycleId: string;
  at: string;
  goal: string;
  replayDate: string | null;
  plannerModel: string | null;
  summary: string;
  steps: { tool: string; reason: string; state: string }[];
  analysisResultId: string | null;
  /** Graph request that produced the findings, when a comparison step ran. */
  analysisRequestId?: string | null;
  /** "http" for the live graph service, "file" for the approved DEV replay. */
  source?: string | null;
  engineVersion: string | null;
  findingCount: number;
  /** True when the cycle ended with findings awaiting a human decision. */
  needsHumanReview?: boolean;
};

export async function appendAgentCycle(record: AgentCycleRecord): Promise<void> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(AGENT_CYCLES_STORE, "readwrite");
    transaction.objectStore(AGENT_CYCLES_STORE).put(record);
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

export async function listAgentCycles(limit = 8): Promise<AgentCycleRecord[]> {
  const db = await openDatabase();
  try {
    const rows = await requestResult(
      db.transaction(AGENT_CYCLES_STORE, "readonly").objectStore(AGENT_CYCLES_STORE).getAll(),
    );
    return sortAgentCycles((rows ?? []) as AgentCycleRecord[], limit);
  } finally {
    db.close();
  }
}
