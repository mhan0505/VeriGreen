import type { Workspace } from "./contracts.ts";

type Citation = { entity: string; title: string; published: string; source: string; url: string };
export type Loan = Citation & {
  kind: "sll";
  facility: string;
  target: number;
  direction: "min" | "max";
  unit: string;
  observation: string;
  actual: { value: number; published: string; source: string; url: string } | null;
};
type Disclosure = Citation & { kind: "esg"; stockCode: string; period: string };
export const categories = ["notice", "news", "discipline", "penalty"] as const;
type Signal = Citation & {
  kind: "event";
  category: (typeof categories)[number];
  occurred: string | null;
};
export type MonitorRecord = Loan | Disclosure | Signal;
export type Entry = {
  id: string;
  feedId?: string;
  origin: "manual" | "import" | "feed" | "demo";
  record: MonitorRecord;
};
export type Review = { revision: string; reviewer: string; note: string; at: string };
export type MonitorState = { entries: Entry[]; reviews: Review[] };
export type NewsItem = { id: string; title: string; published: string; url: string };
export type Feed = { source: string; items: NewsItem[] };
export const maxFileBytes = 2_000_000;
export const monitorKey = (prefix: string) => `${prefix}verigreen.monitoring.v1`;

function check(condition: unknown, field: string): asserts condition {
  if (!condition) throw new Error(field);
}

function object(value: unknown, fields: string[]): Record<string, unknown> {
  check(value && typeof value === "object" && !Array.isArray(value), "object");
  for (const key of Object.keys(value)) check(fields.includes(key), key.slice(0, 32));
  return value as Record<string, unknown>;
}

function text(value: unknown, field: string, limit = 350) {
  check(typeof value === "string" && value.trim() && value.length <= limit, field);
  return value.trim();
}

export function validDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function day(value: unknown, field: string) {
  check(validDay(value), field);
  return value;
}

export function hongKongDay(now = new Date()) {
  return new Date(now.valueOf() + 8 * 3600_000).toISOString().slice(0, 10);
}

export function safeSource(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048 || !/^https?:\/\//i.test(value))
    return false;
  try {
    const url = new URL(value);
    return !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

function link(value: unknown, optional = false) {
  if (optional && value === "") return "";
  check(safeSource(value), "url");
  return new URL(value).href;
}

function amount(value: unknown, field: string) {
  check(
    typeof value === "number" &&
      Number.isFinite(value) &&
      Math.abs(value) <= Number.MAX_SAFE_INTEGER,
    field,
  );
  return value;
}

/** Reconstruct only known fields, in a stable order. A blank actual must be null, never 0. */
export function parseRecord(input: unknown): MonitorRecord {
  const common = ["kind", "entity", "title", "published", "source", "url"];
  const kind = (input as { kind?: unknown } | null)?.kind;
  const fields =
    kind === "sll"
      ? ["facility", "target", "direction", "unit", "observation", "actual"]
      : kind === "esg"
        ? ["stockCode", "period"]
        : ["category", "occurred"];
  const row = object(input, [...common, ...fields]);
  const citation = {
    entity: text(row.entity, "entity"),
    title: text(row.title, "title", 1200),
    published: day(row.published, "published"),
    source: text(row.source, "source"),
    url: link(row.url, kind === "sll"),
  };
  if (kind === "sll") {
    const observation = day(row.observation, "observation");
    check(row.direction === "min" || row.direction === "max", "direction");
    const report =
      row.actual === null ? null : object(row.actual, ["value", "published", "source", "url"]);
    const actual = report && {
      value: amount(report.value, "actual.value"),
      published: day(report.published, "actual.published"),
      source: text(report.source, "actual.source"),
      url: link(report.url, true),
    };
    check(!actual || actual.published >= observation, "actual.published ≥ observation");
    return {
      ...citation,
      kind,
      facility: text(row.facility, "facility"),
      target: amount(row.target, "target"),
      direction: row.direction,
      unit: text(row.unit, "unit", 80),
      observation,
      actual,
    };
  }
  if (kind === "esg") {
    const code = text(row.stockCode, "stockCode", 5);
    check(/^\d{1,5}$/.test(code) && Number(code) > 0, "stockCode");
    return {
      ...citation,
      kind,
      stockCode: code.padStart(5, "0"),
      period: text(row.period, "period", 100),
    };
  }
  check(kind === "event", "kind");
  const category = categories.find((c) => c === row.category);
  check(category, "category");
  const occurred = row.occurred === null ? null : day(row.occurred, "occurred");
  check(!occurred || occurred <= citation.published, "occurred ≤ published");
  return { ...citation, kind, category, occurred };
}

export function parsePack(json: string) {
  check(new TextEncoder().encode(json).length <= maxFileBytes, "2 MB");
  const data = object(JSON.parse(json), ["version", "records"]);
  check(data.version === 1, "version");
  check(Array.isArray(data.records) && data.records.length <= 500, "records ≤ 500");
  return data.records.map((row, index) => {
    try {
      return parseRecord(row);
    } catch (error) {
      throw new Error(`#${index + 1} · ${(error as Error).message}`);
    }
  });
}

export function restoreMonitor(json: string): MonitorState {
  const state = object(JSON.parse(json), ["entries", "reviews"]);
  check(Array.isArray(state.entries) && state.entries.length <= 500, "entries");
  check(Array.isArray(state.reviews), "reviews");
  const entries = state.entries.map((item): Entry => {
    const { id, record, origin, feedId } = object(item, ["id", "record", "origin", "feedId"]);
    check(origin === "manual" || origin === "feed" || origin === "import", "origin");
    const parsed = parseRecord(record);
    check(origin === "feed" ? parsed.kind === "event" : feedId === undefined, "feedId");
    const provenance = origin === "feed" ? { feedId: text(feedId, "feedId", 2048) } : {};
    return { id: text(id, "id", 100), record: parsed, origin, ...provenance };
  });
  check(new Set(entries.map((e) => e.id)).size === entries.length, "id");
  check(new Set(entries.map((e) => identity(e.record))).size === entries.length, "duplicate");
  const reviews = state.reviews.map((item) => {
    const row = object(item, ["revision", "reviewer", "at", "note"]);
    const at = text(row.at, "at");
    check(Number.isFinite(Date.parse(at)), "at");
    return {
      revision: text(row.revision, "revision", 128),
      reviewer: text(row.reviewer, "reviewer", 100),
      at,
      note: text(row.note, "note", 1000),
    };
  });
  return { entries, reviews };
}

// Keep punctuation, accents and legal suffixes. No fuzzy matches or parent/subsidiary inference.
export function entityKey(name: string) {
  return name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function identity(record: MonitorRecord) {
  const parts = [record.kind, entityKey(record.entity)];
  if (record.kind === "sll")
    parts.push(entityKey(record.facility), entityKey(record.title), record.observation);
  else if (record.kind === "event")
    parts.push(record.url, record.published, entityKey(record.title));
  else parts.push(record.stockCode, record.period, record.url, entityKey(record.title));
  return JSON.stringify(parts);
}

/** Never silently replace an existing result or a reviewed source during merge. */
export function mergeRecords(entries: Entry[], records: MonitorRecord[], origin: Entry["origin"]) {
  const existing = new Map(entries.map((e) => [identity(e.record), e.record]));
  const added: Entry[] = [];
  let conflicts = 0;
  for (const record of records) {
    const key = identity(record);
    const previous = existing.get(key);
    if (previous) {
      if (JSON.stringify(previous) !== JSON.stringify(record)) conflicts++;
      continue;
    }
    existing.set(key, record);
    added.push({ id: crypto.randomUUID(), origin, record });
  }
  check(existing.size <= 500, "500");
  check(
    new TextEncoder().encode(JSON.stringify({ version: 1, records: [...existing.values()] }))
      .length <= maxFileBytes,
    "2 MB",
  );
  return { added, conflicts, duplicates: records.length - added.length - conflicts };
}

export function parseFeed(input: unknown): Feed {
  const data = object(input, ["source", "items"]);
  check(Array.isArray(data.items) && data.items.length <= 500, "items");
  const items = new Map<string, NewsItem>();
  for (const raw of data.items) {
    const item = object(raw, ["id", "title", "url", "published"]);
    const row = {
      id: text(item.id, "id", 2048),
      title: text(item.title, "title", 1200),
      published: day(item.published, "published"),
      url: link(item.url),
    };
    items.set(newsKey(row), row);
  }
  return {
    source: text(data.source, "source"),
    items: [...items.values()].sort((a, b) => b.published.localeCompare(a.published)),
  };
}

export function newsKey(item: Pick<NewsItem, "url" | "published" | "title">) {
  return JSON.stringify([item.url, item.published, entityKey(item.title)]);
}

export function assessLoan(loan: Loan, cutoff: string) {
  if (loan.observation > cutoff) return "upcoming";
  if (!loan.actual || loan.actual.published > cutoff) return "missing";
  const outside =
    loan.direction === "min" ? loan.actual.value < loan.target : loan.actual.value > loan.target;
  return outside ? "outside" : "within";
}

type Reference = Citation & {
  kind: "bond";
  claimId: string;
  documentId: string;
  sha256: string;
  scope: string;
  basis: Workspace["claims"][number]["basis"];
  bond: string;
  uncertain: boolean;
  evidence: { page: number; quote: string }[];
};
export type MonitorRow = {
  id: string;
  feedId?: string;
  origin: Entry["origin"] | "workspace";
  record: MonitorRecord | Reference;
  ambiguous: boolean;
  revision: string;
  status: ReturnType<typeof assessLoan> | null;
};

// Small, non-security change detector for local review badges. Avoid duplicating every
// linked quotation and source document in browser storage for every single review.
function revisionOf(value: unknown) {
  const json = JSON.stringify(value);
  let left = 0x811c9dc5;
  let right = 5381;
  for (let i = 0; i < json.length; i++) {
    const code = json.charCodeAt(i);
    left = Math.imul(left ^ code, 16777619);
    right = Math.imul(right, 33) ^ code;
  }
  return `${json.length}:${left >>> 0}:${right >>> 0}`;
}

/** Project first: even review keys, export and linked detail must not expose future results. */
export function snapshot(workspace: Workspace, entries: Entry[], cutoff: string, demo = false) {
  day(cutoff, "cutoff");
  const rows: MonitorRow[] = [];
  const issuers = new Map(workspace.issuers.map((issuer) => [issuer.id, issuer.legalName]));
  const counts = new Map<string, number>();
  if (!demo)
    for (const name of issuers.values()) {
      const key = entityKey(name);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  function append(
    id: string,
    origin: MonitorRow["origin"],
    record: MonitorRow["record"],
    feedId?: string,
  ) {
    const status = record.kind === "sll" ? assessLoan(record, cutoff) : null;
    const ambiguous = (counts.get(entityKey(record.entity)) ?? 0) > 1;
    const revision = revisionOf([origin, id, record, status, ambiguous, feedId]);
    rows.push({ id, origin, record, ambiguous, status, revision, feedId });
  }
  for (const entry of entries) {
    const { record } = entry;
    if ((entry.origin === "demo") !== demo || record.published > cutoff) continue;
    const visible =
      record.kind === "sll" && record.actual && record.actual.published > cutoff
        ? { ...record, actual: null }
        : record;
    append(entry.id, entry.origin, visible, entry.feedId);
  }
  if (!demo) {
    const docs = new Map(workspace.documents.map((doc) => [doc.id, doc]));
    const bonds = new Map(workspace.bonds.map((bond) => [bond.id, bond]));
    const evidence = new Map(workspace.evidence.map((e) => [e.id, e]));
    for (const claim of workspace.claims) {
      const doc = docs.get(claim.documentId);
      const entity = issuers.get(claim.issuerId);
      if (
        !doc ||
        !entity ||
        doc.issuerId !== claim.issuerId ||
        !validDay(doc.publicationDate) ||
        doc.publicationDate > cutoff
      )
        continue;
      const bond = claim.bondId && bonds.get(claim.bondId);
      append(`bond:${claim.id}`, "workspace", {
        kind: "bond",
        entity,
        title: claim.text,
        source: doc.title,
        published: doc.publicationDate,
        url: safeSource(doc.sourceUrl) ? doc.sourceUrl : "",
        claimId: claim.id,
        documentId: doc.id,
        sha256: doc.sha256,
        scope: claim.scopeDescription,
        basis: claim.basis,
        bond: bond ? bond.name : "",
        uncertain:
          !!claim.extractionUncertainty ||
          (!!bond && bond.identityStatus !== "CONFIRMED") ||
          claim.scope === "UNKNOWN",
        evidence: claim.evidenceIds.flatMap((id) => {
          const item = evidence.get(id);
          return item?.documentId === doc.id ? [{ page: item.page, quote: item.quote }] : [];
        }),
      });
    }
  }
  return rows;
}

export function relatedRows(rows: MonitorRow[], selected: MonitorRow) {
  if (selected.ambiguous) return [];
  const key = entityKey(selected.record.entity);
  const event = selected.record.kind === "event";
  const candidates = rows.filter(
    (row) =>
      !row.ambiguous &&
      (row.origin === "demo") === (selected.origin === "demo") &&
      (row.record.kind === "event") !== event &&
      entityKey(row.record.entity) === key,
  );
  // Bring contractual targets and stated commitments ahead of other references.
  const priority = ({ record }: MonitorRow) =>
    record.kind === "bond" && record.basis !== "COMMITMENT" ? 1 : 0;
  return candidates.sort((a, b) => priority(a) - priority(b));
}

/** Both directions use the same publication ordering. No assumption about causality. */
export function timing(left: MonitorRow, right: MonitorRow) {
  const [event, disclosure] =
    left.record.kind === "event" ? [left.record, right.record] : [right.record, left.record];
  return event.published < disclosure.published
    ? "earlier"
    : event.published > disclosure.published
      ? "later"
      : "same";
}

export function reviewKey(row: MonitorRow, related: MonitorRow[]) {
  return `${row.revision}|${revisionOf(related.map((other) => other.revision).sort())}`;
}

export function exportSnapshot(rows: MonitorRow[]) {
  const records = rows
    .filter((r) => r.origin !== "demo" && r.origin !== "workspace")
    .map((r) => r.record);
  const json = JSON.stringify({ version: 1, records });
  parsePack(json);
  return json;
}

export function fictionalCase(locale: "en" | "vi" | "zh"): Entry[] {
  const pick = (en: string, vi: string, zh: string) => ({ en, vi, zh })[locale];
  const citation = { entity: "Example Harbour 00 Ltd", url: "" };
  const terms = {
    ...citation,
    kind: "sll" as const,
    facility: "DEMO-01",
    published: "2024-01-02",
    source: "DEMO · A §4.2",
    observation: "2024-12-31",
  };
  const records: MonitorRecord[] = [
    {
      ...citation,
      kind: "event",
      title: pick(
        "Notice of a review of discharge readings at Pier 7",
        "Thông báo rà soát số liệu xả thải tại cầu cảng số 7",
        "關於覆查七號碼頭排放讀數的公告",
      ),
      category: "notice",
      occurred: "2025-04-08",
      published: "2025-04-10",
      source: "DEMO · C §1",
    },
    {
      ...terms,
      title: pick("Wastewater discharged", "Lượng nước thải đã xả", "污水排放量"),
      direction: "max",
      target: 1200,
      unit: "m³",
      actual: { value: 1280, published: "2025-02-14", source: "DEMO · B §3", url: "" },
    },
    {
      ...terms,
      title: pick("Water reused", "Tỷ lệ nước tái sử dụng", "回用水比例"),
      direction: "min",
      target: 40,
      unit: "%",
      actual: null,
    },
    {
      ...citation,
      kind: "esg",
      title: pick(
        "The issuer reports that its water monitoring covers all piers.",
        "Tổ chức phát hành cho biết họ giám sát nước tại tất cả các cầu cảng.",
        "發行人披露其水質監測涵蓋所有碼頭。",
      ),
      period: "2024",
      stockCode: "DEMO",
      published: "2025-03-31",
      source: "DEMO · D §2",
    },
  ];
  return records.map((record, index) => ({ id: `demo-${index}`, origin: "demo", record }));
}
