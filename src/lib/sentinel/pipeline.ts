import type {
  Alert,
  DeskState,
  ExtractedEvent,
  GraphEdge,
  GraphNode,
  PipelineLog,
  SourceDoc,
  VerifiedEvent,
} from "./types";

const EMPTY: DeskState = {
  ingested: [],
  events: [],
  alerts: [],
  nodes: [],
  edges: [],
  logs: [],
  cursor: 0,
};

export function emptyDesk(): DeskState {
  return structuredClone(EMPTY);
}

/**
 * EXTENSION: replace `extractFromDocument` with an LLM structured-output call.
 * Keep the ExtractedEvent shape. Verification and scoring stay rule-based.
 */
export function ingestNext(state: DeskState, queue: SourceDoc[]): DeskState {
  if (state.cursor >= queue.length) {
    return pushLog(state, "idle", "Corpus exhausted. Reset to replay.");
  }
  const doc = queue[state.cursor];
  const ingested = [...state.ingested, doc];
  const extracted = extractFromDocument(doc);
  const events = verifyAll([...stripVerify(state.events), ...extracted], ingested);
  const { nodes, edges } = materializeGraph(ingested, events);
  const alerts = scoreAlerts(events);
  const next: DeskState = {
    ingested,
    events,
    alerts,
    nodes,
    edges,
    logs: state.logs,
    cursor: state.cursor + 1,
  };
  return pushLog(
    next,
    "cycle",
    `${doc.publishedAt} · ${doc.publisher} · ${extracted.length} event(s) from “${doc.title}”`,
  );
}

/** Replay the whole queue in publication order. */
export function replay(queue: SourceDoc[]): DeskState {
  let state = emptyDesk();
  for (let i = 0; i < queue.length; i++) state = ingestNext(state, queue);
  return state;
}

function stripVerify(events: VerifiedEvent[]): ExtractedEvent[] {
  return events.map(({ status: _s, independence: _i, relatedEventIds: _r, notes: _n, ...rest }) => rest);
}

export function extractFromDocument(doc: SourceDoc): ExtractedEvent[] {
  const out: ExtractedEvent[] = [];
  const push = (partial: Omit<ExtractedEvent, "id" | "companyId" | "docId" | "publicationTime">) => {
    out.push({
      ...partial,
      id: `${doc.id}-e${out.length + 1}`,
      companyId: doc.companyId,
      docId: doc.id,
      publicationTime: doc.publishedAt,
    });
  };

  const profit = doc.body.match(/[Nn]et profit fell ([\d.]+)% for the period ([A-Z0-9]+(?: [A-Z0-9]+)?)/);
  if (profit) {
    push({
      type: "FINANCIAL_DETERIORATION",
      summary: `Net profit fell ${profit[1]}% (${profit[2].trim()})`,
      eventTime: doc.publishedAt,
      evidence: profit[0],
      metric: {
        name: "net_profit_change_pct",
        value: -Number(profit[1]),
        unit: "percent",
        period: profit[2].trim(),
      },
    });
  }

  const revenue = doc.body.match(/[Rr]evenue fell ([\d.]+)% for the period ([A-Z0-9]+(?: [A-Z0-9]+)?)/);
  if (revenue) {
    push({
      type: "FINANCIAL_DETERIORATION",
      summary: `Revenue fell ${revenue[1]}% (${revenue[2].trim()})`,
      eventTime: doc.publishedAt,
      evidence: revenue[0],
      metric: {
        name: "revenue_change_pct",
        value: -Number(revenue[1]),
        unit: "percent",
        period: revenue[2].trim(),
      },
    });
  }

  const debt = doc.body.match(
    /borrowings increased to HK\$([\d.]+) billion[\s\S]*?metric borrowings_hkd_bn=([\d.]+) period=(\d{4}-\d{2}-\d{2})/i,
  );
  if (debt) {
    push({
      type: "FINANCIAL_DETERIORATION",
      summary: `Borrowings reported at HK$${debt[2]} billion (${debt[3]})`,
      eventTime: debt[3],
      evidence: `Borrowings increased to HK$${debt[1]} billion as at ${debt[3]}`,
      metric: {
        name: "borrowings_hkd_bn",
        value: Number(debt[2]),
        unit: "HKD billion",
        period: debt[3],
      },
    });
  }

  if (/resigned as chief executive/i.test(doc.body)) {
    const m = doc.body.match(/resigned as chief executive[^.]*/i);
    push({
      type: "MANAGEMENT_GOVERNANCE",
      summary: "Chief executive resigned",
      eventTime: doc.publishedAt,
      evidence: m?.[0] ?? "resigned as chief executive",
    });
  }

  if (/notified of a regulatory investigation/i.test(doc.body)) {
    const m = doc.body.match(/regulatory investigation[^.]*/i);
    push({
      type: "LEGAL_REGULATORY",
      summary: "Regulatory investigation disclosed",
      eventTime: doc.publishedAt,
      evidence: m?.[0] ?? "regulatory investigation",
    });
  }

  if (/tighter refinancing|liquidity watch/i.test(doc.body) && out.length === 0) {
    push({
      type: "FINANCIAL_DETERIORATION",
      summary: "Independent note flags refinancing pressure",
      eventTime: doc.publishedAt,
      evidence: "faces tighter refinancing windows",
    });
  }

  return out;
}

export function verifyAll(raw: ExtractedEvent[], docs: SourceDoc[]): VerifiedEvent[] {
  const byDoc = new Map(docs.map((d) => [d.id, d]));
  const verified: VerifiedEvent[] = raw.map((event) => {
    const doc = byDoc.get(event.docId);
    const independence = doc?.reprintsOf ? "REPRINT" : "PRIMARY";
    return {
      ...event,
      status: independence === "REPRINT" ? "UNVERIFIED" : doc?.source === "NEWS" ? "UNVERIFIED" : "SUPPORTED",
      independence,
      relatedEventIds: [],
      notes:
        independence === "REPRINT"
          ? "Reprint of an existing release. Not an independent source."
          : doc?.source === "NEWS"
            ? "News item without a matching primary filing in the corpus."
            : "Primary filing. Treated as supported pending a contradicting metric.",
    };
  });

  for (let i = 0; i < verified.length; i++) {
    for (let j = i + 1; j < verified.length; j++) {
      const a = verified[i];
      const b = verified[j];
      if (!a.metric || !b.metric) continue;
      if (a.companyId !== b.companyId) continue;
      if (a.metric.name !== b.metric.name || a.metric.period !== b.metric.period) continue;
      if (a.metric.value === b.metric.value) continue;
      const aTime = a.publicationTime;
      const bTime = b.publicationTime;
      const older = aTime <= bTime ? a : b;
      const newer = aTime <= bTime ? b : a;
      older.status = "OUTDATED";
      older.notes = `Superseded by ${newer.id}: ${newer.metric?.value} vs ${older.metric?.value} ${older.metric?.unit} for ${older.metric?.period}.`;
      newer.status = "SUPPORTED";
      newer.notes = `Later filing replaces ${older.id} for the same metric and period. Earlier figure is outdated, not a second independent fact.`;
      older.relatedEventIds = uniq([...older.relatedEventIds, newer.id]);
      newer.relatedEventIds = uniq([...newer.relatedEventIds, older.id]);
    }
  }

  for (const event of verified) {
    if (event.independence !== "REPRINT") continue;
    const doc = byDoc.get(event.docId);
    const origin = verified.find((e) => e.docId === doc?.reprintsOf && e.type === event.type && e.summary === event.summary);
    if (origin) {
      event.relatedEventIds = uniq([...event.relatedEventIds, origin.id]);
      event.notes = `Duplicates ${origin.id}. Counting this as a second source would inflate evidence.`;
    }
  }

  return verified;
}

function materializeGraph(docs: SourceDoc[], events: VerifiedEvent[]): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const companyIds = new Set<string>([...docs.map((d) => d.companyId), ...events.map((e) => e.companyId)]);
  const nodes: GraphNode[] = [...companyIds].map((id) => ({
    id: `co:${id}`,
    kind: "company",
    label: id,
    companyId: id,
  }));
  const edges: GraphEdge[] = [];

  for (const doc of docs) {
    nodes.push({ id: `doc:${doc.id}`, kind: "document", label: doc.title, companyId: doc.companyId });
    if (doc.reprintsOf) {
      edges.push({
        id: `e:${doc.id}:reprint`,
        from: `doc:${doc.id}`,
        to: `doc:${doc.reprintsOf}`,
        rel: "REPRINTS",
      });
    }
  }

  for (const event of events) {
    nodes.push({
      id: `ev:${event.id}`,
      kind: "event",
      label: event.summary,
      companyId: event.companyId,
    });
    edges.push({
      id: `e:${event.id}:co`,
      from: `co:${event.companyId}`,
      to: `ev:${event.id}`,
      rel: "HAS_EVENT",
    });
    edges.push({
      id: `e:${event.id}:doc`,
      from: `ev:${event.id}`,
      to: `doc:${event.docId}`,
      rel: "EXTRACTED_FROM",
    });
    if (event.status === "OUTDATED") {
      const newer = event.relatedEventIds[0];
      if (newer) {
        edges.push({
          id: `e:${event.id}:sup`,
          from: `ev:${newer}`,
          to: `ev:${event.id}`,
          rel: "SUPERSEDES",
        });
      }
    }
    if (event.status === "CONTRADICTED") {
      for (const other of event.relatedEventIds) {
        edges.push({
          id: `e:${event.id}:con:${other}`,
          from: `ev:${event.id}`,
          to: `ev:${other}`,
          rel: "CONTRADICTS",
        });
      }
    }
  }

  return { nodes, edges };
}

/** EXTENSION: replace weights after you have a labeled gold set. */
export function scoreAlerts(events: VerifiedEvent[]): Alert[] {
  return events
    .filter((event) => event.independence === "PRIMARY")
    .filter((event) => event.status !== "OUTDATED")
    .map((event) => {
      let score = event.type === "LEGAL_REGULATORY" ? 0.72 : event.type === "FINANCIAL_DETERIORATION" ? 0.64 : 0.5;
      if (event.status === "SUPPORTED") score += 0.12;
      if (event.status === "UNVERIFIED") score -= 0.18;
      if (!event.metric && event.type === "FINANCIAL_DETERIORATION") score -= 0.08;
      score = Math.round(Math.min(0.95, Math.max(0.15, score)) * 100) / 100;
      const severity = score >= 0.75 ? "HIGH" : score >= 0.55 ? "MEDIUM" : "LOW";
      const needsReview = event.status !== "SUPPORTED";
      const why = [
        event.summary,
        `Status ${event.status}.`,
        event.notes,
        "Not an investment recommendation.",
      ].join(" ");
      return {
        id: `al:${event.id}`,
        eventId: event.id,
        companyId: event.companyId,
        severity,
        score,
        why,
        needsReview,
      };
    });
}

function uniq(ids: string[]): string[] {
  return [...new Set(ids)];
}

function pushLog(state: DeskState, step: string, detail: string): DeskState {
  return { ...state, logs: [...state.logs, { step, detail }].slice(-12) };
}
