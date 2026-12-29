import { useMemo, useState, type ReactNode } from "react";
import {
  Activity,
  AlertTriangle,
  Building2,
  FileText,
  GitBranch,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { COMPANIES, CORPUS } from "@/lib/sentinel/corpus";
import { emptyDesk, ingestNext, replay } from "@/lib/sentinel/pipeline";
import type { DeskState, Severity, VerifyStatus } from "@/lib/sentinel/types";

type Tab = "feed" | "events" | "graph" | "alerts";

const STATUS_LABEL: Record<VerifyStatus, string> = {
  SUPPORTED: "Supported",
  CONTRADICTED: "Contradicted",
  UNVERIFIED: "Unverified",
  OUTDATED: "Outdated",
};

export function Desk() {
  const [state, setState] = useState<DeskState>(() => emptyDesk());
  const [tab, setTab] = useState<Tab>("feed");
  const [companyId, setCompanyId] = useState<string | "all">("all");

  const remaining = CORPUS.length - state.cursor;
  const visibleEvents = state.events.filter((e) => companyId === "all" || e.companyId === companyId);
  const visibleAlerts = state.alerts.filter((a) => companyId === "all" || a.companyId === companyId);
  const visibleDocs = state.ingested.filter((d) => companyId === "all" || d.companyId === companyId);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const alert of state.alerts) {
      if (alert.severity === "LOW") continue;
      map.set(alert.companyId, (map.get(alert.companyId) ?? 0) + 1);
    }
    return map;
  }, [state.alerts]);

  return (
    <div className="min-h-screen bg-bg text-fg">
      <header className="border-b border-line px-4 py-4 md:px-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-medium tracking-[0.18em] text-accent uppercase">HKEX · Scenario 3 baseline</p>
            <h1 className="font-display text-4xl leading-none text-fg md:text-5xl">VeriGreen</h1>
            <p className="mt-2 max-w-xl text-sm text-muted">
              One monitoring cycle: ingest a filing, extract events, check whether the source is independent, update the
              temporal graph, then raise a reviewable alert. Figures in this desk are synthetic.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="min-h-11 rounded-md bg-accent px-4 text-sm font-medium text-accent-fg"
              onClick={() => {
                setState((s) => ingestNext(s, CORPUS));
                setTab("events");
              }}
              disabled={remaining === 0}
            >
              Ingest next filing
            </button>
            <button
              type="button"
              className="min-h-11 rounded-md border border-line bg-surface px-4 text-sm text-fg"
              onClick={() => {
                setState(replay(CORPUS));
                setTab("alerts");
              }}
            >
              Replay corpus
            </button>
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line px-3 text-sm text-muted"
              onClick={() => setState(emptyDesk())}
            >
              <RotateCcw size={16} /> Reset
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-4 px-4 py-4 md:grid-cols-[240px_1fr] md:px-8">
        <aside className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => setCompanyId("all")}
            className={`min-h-11 rounded-md border px-3 text-left text-sm ${companyId === "all" ? "border-accent bg-surface-2" : "border-line bg-surface"}`}
          >
            All names
            <span className="mt-1 block text-xs text-muted">{state.ingested.length}/{CORPUS.length} documents in</span>
          </button>
          {COMPANIES.map((company) => (
            <button
              key={company.id}
              type="button"
              onClick={() => setCompanyId(company.id)}
              className={`min-h-11 rounded-md border px-3 py-2 text-left ${companyId === company.id ? "border-accent bg-surface-2" : "border-line bg-surface"}`}
            >
              <span className="flex items-center justify-between gap-2 text-sm">
                <span className="inline-flex items-center gap-2">
                  <Building2 size={14} className="text-accent" />
                  {company.name}
                </span>
                <span className="text-xs text-muted">{counts.get(company.id) ?? 0}</span>
              </span>
              <span className="mt-1 block text-xs text-muted">{company.ticker}</span>
            </button>
          ))}
          <div className="rounded-md border border-line bg-surface p-3">
            <p className="text-xs tracking-wide text-muted uppercase">Pipeline log</p>
            <ul className="mt-2 flex flex-col gap-2">
              {state.logs.length === 0 && <li className="text-sm text-muted">Waiting for the first filing.</li>}
              {state.logs.map((log, i) => (
                <li key={`${log.detail}-${i}`} className="text-xs text-fg">
                  {log.detail}
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <section className="min-w-0">
          <div className="mb-3 flex gap-2 overflow-x-auto">
            <TabButton active={tab === "feed"} onClick={() => setTab("feed")} icon={<FileText size={14} />} label="Documents" />
            <TabButton active={tab === "events"} onClick={() => setTab("events")} icon={<Activity size={14} />} label="Events" />
            <TabButton active={tab === "graph"} onClick={() => setTab("graph")} icon={<GitBranch size={14} />} label="Graph" />
            <TabButton active={tab === "alerts"} onClick={() => setTab("alerts")} icon={<AlertTriangle size={14} />} label="Alerts" />
          </div>

          {tab === "feed" && (
            <div className="flex flex-col gap-3">
              {visibleDocs.length === 0 && <Empty text="No documents ingested. Start with the next filing." />}
              {visibleDocs.map((doc) => (
                <article key={doc.id} className="rounded-md border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span>{doc.publishedAt}</span>
                    <span>{doc.publisher}</span>
                    <span>{doc.source}</span>
                    {doc.reprintsOf && <span className="text-accent">Reprint of {doc.reprintsOf}</span>}
                  </div>
                  <h2 className="mt-1 text-lg">{doc.title}</h2>
                  <p className="mt-2 text-sm text-muted">{doc.body}</p>
                </article>
              ))}
            </div>
          )}

          {tab === "events" && (
            <div className="flex flex-col gap-3">
              {visibleEvents.length === 0 && <Empty text="Events appear after extraction. Nothing is inferred before a document is read." />}
              {visibleEvents.map((event) => (
                <article key={event.id} className="rounded-md border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <StatusPill status={event.status} />
                    <span className="text-muted">{event.type.replaceAll("_", " ")}</span>
                    <span className="text-muted">{event.independence}</span>
                  </div>
                  <h2 className="mt-2 text-lg">{event.summary}</h2>
                  <p className="mt-1 text-sm text-muted">Evidence: “{event.evidence}”</p>
                  <p className="mt-2 text-sm">{event.notes}</p>
                  <p className="mt-2 text-xs text-muted">
                    Event {event.eventTime} · published {event.publicationTime} · {event.id}
                  </p>
                </article>
              ))}
            </div>
          )}

          {tab === "graph" && <GraphPanel state={state} companyId={companyId} />}

          {tab === "alerts" && (
            <div className="flex flex-col gap-3">
              {visibleAlerts.length === 0 && <Empty text="Alerts are raised only for primary, non-outdated events." />}
              {visibleAlerts.map((alert) => {
                const company = COMPANIES.find((c) => c.id === alert.companyId);
                return (
                  <article key={alert.id} className="rounded-md border border-line bg-surface p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm text-muted">{company?.name}</p>
                      <SeverityMark severity={alert.severity} score={alert.score} />
                    </div>
                    <p className="mt-2 text-sm">{alert.why}</p>
                    {alert.needsReview && (
                      <p className="mt-3 inline-flex items-center gap-2 text-xs text-accent">
                        <ShieldCheck size={14} /> Human review required — evidence is not a supported filing.
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm ${active ? "border-accent bg-surface-2 text-fg" : "border-line bg-surface text-muted"}`}
    >
      {icon}
      {label}
    </button>
  );
}

function StatusPill({ status }: { status: VerifyStatus }) {
  return (
    <span className={`rounded px-2 py-0.5 ${status === "OUTDATED" || status === "UNVERIFIED" ? "bg-surface-2 text-accent" : "bg-surface-2 text-fg"}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

function SeverityMark({ severity, score }: { severity: Severity; score: number }) {
  return (
    <span className="text-sm text-fg">
      {severity} · {score.toFixed(2)}
    </span>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-md border border-dashed border-line p-6 text-sm text-muted">{text}</p>;
}

function GraphPanel({ state, companyId }: { state: DeskState; companyId: string | "all" }) {
  const nodes = state.nodes.filter((n) => companyId === "all" || n.companyId === companyId);
  const ids = new Set(nodes.map((n) => n.id));
  const edges = state.edges.filter((e) => ids.has(e.from) && ids.has(e.to));
  if (nodes.length === 0) return <Empty text="The graph is empty until a company has an ingested document." />;

  const columns = { company: 70, event: 280, document: 520, alert: 700 } as const;
  const buckets = new Map<string, number>();

  const placed = nodes.map((node) => {
    const row = buckets.get(node.kind) ?? 0;
    buckets.set(node.kind, row + 1);
    return { node, x: columns[node.kind], y: 36 + row * 72 };
  });
  const pos = new Map(placed.map((p) => [p.node.id, p]));
  const width = 760;
  const height = Math.max(220, ...placed.map((p) => p.y + 48));

  return (
    <div className="overflow-x-auto rounded-md border border-line bg-surface">
      <svg viewBox={`0 0 ${width} ${height}`} className="min-w-[720px]" role="img" aria-label="Evidence graph">
        {edges.map((edge) => {
          const a = pos.get(edge.from);
          const b = pos.get(edge.to);
          if (!a || !b) return null;
          return (
            <g key={edge.id}>
              <line x1={a.x + 90} y1={a.y} x2={b.x} y2={b.y} className="stroke-line" strokeWidth="1.5" />
              <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 6} className="fill-muted" fontSize="10">
                {edge.rel}
              </text>
            </g>
          );
        })}
        {placed.map(({ node, x, y }) => (
          <g key={node.id}>
            <rect x={x} y={y - 18} width="180" height="36" rx="6" className="fill-surface-2 stroke-accent" strokeOpacity={node.kind === "event" ? 1 : 0.35} />
            <text x={x + 10} y={y + 4} className="fill-fg" fontSize="11">
              {trim(node.label, 26)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function trim(value: string, n: number) {
  return value.length > n ? `${value.slice(0, n - 1)}…` : value;
}
