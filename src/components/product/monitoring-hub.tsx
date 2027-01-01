import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  Download,
  ExternalLink,
  Plus,
  Upload,
} from "lucide-react";
import { Badge, Button, Field, Input, Modal, Panel, Textarea, inputClass } from "../ui/product";
import type { Workspace } from "../../lib/product/contracts";
import {
  displayDay,
  displayInstant,
  monitorText,
  type MonitorLocale,
  type MonitorText,
} from "../../lib/product/monitor-copy";
import {
  entityKey,
  eventProvenance,
  exportRecord,
  exportSnapshot,
  fictionalCase,
  hongKongDay,
  monitorKey,
  protectedResult,
  relatedRows,
  restoreMonitor,
  reviewKey,
  serializeMonitor,
  snapshot,
  timing,
  validDay,
  type Entry,
  type MonitorRow,
  type MonitorState,
  type Review,
} from "../../lib/product/monitoring";
import { ImportRecords, RecordEditor, type EditRequest } from "./monitoring-editor";
import { MonitoringFeed } from "./monitoring-feed";
import { HkexLookup } from "./hkex-lookup";
import { hkexSource, hkexText } from "../../lib/product/hkex-copy";
import { officialArticle } from "../../lib/product/hkex";

type Props = {
  recent?: import('../../lib/product/hkex').HkexResults;
  remember: (batch?:import('../../lib/product/hkex').HkexResults)=>void;
  initialCode?: string;
  locale: MonitorLocale;
  storagePrefix: string;
  workspace: Workspace;
};
// Session-only preference; leave local storage untouched when opening or navigating.
const cutoffs = new Map<string, string>();
const empty: MonitorState = { entries: [], reviews: [] };
const types = ["all", "sll", "esg", "event", "bond"] as const;

function download(name: string, json: string) {
  const href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = `${name}.json`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}

function Source({
  source,
  published,
  url,
  locale,
}: {
  source: string;
  published: string;
  url: string;
  locale: MonitorLocale;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 text-sm">
      <time className="text-muted tabular-nums" dateTime={published}>
        {monitorText(locale)("published")}: {displayDay(published, locale)}
      </time>
      {url ? (
        <a className="source-link min-w-0" href={url} target="_blank" rel="noopener noreferrer">
          <span>
            {source} · {new URL(url).hostname}
          </span>
          <ExternalLink className="shrink-0" size={14} aria-hidden />
        </a>
      ) : (
        <span>{source}</span>
      )}
    </div>
  );
}

function Evidence({ t, row, locale }: { t: MonitorText; row: MonitorRow; locale: MonitorLocale }) {
  const record = row.record;
  const hkex = record.kind === "event" && officialArticle(record.url, record.published);
  const [source, ...passage] = hkex ? record.source.split("\n") : [record.source];
  const excerpt = passage.join("\n");
  const meta =
    record.kind === "event" && row.origin !== "demo" && row.origin !== "workspace"
      ? eventProvenance(record, row.origin)
      : null;
  const number = (n: number) =>
    n.toLocaleString(locale === "zh" ? "zh-HK" : locale, { maximumSignificantDigits: 17 });
  return (
    <div data-monitor-evidence className="space-y-2">
      {record.kind === "sll" && row.status && (
        <>
          <p className="text-muted">
            {record.facility} · {t("observation")}:{" "}
            <time dateTime={record.observation}>{displayDay(record.observation, locale)}</time>
          </p>
          <dl data-monitor-kpi className="grid gap-3 bg-bg p-3 tabular-nums @lg:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">
                {t("target")} · {t(record.direction)}
              </dt>
              <dd className="mt-1 text-lg font-medium">
                {number(record.target)} {record.unit}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t("actual")}</dt>
              <dd className="mt-1 text-lg font-medium">
                {record.actual ? `${number(record.actual.value)} ${record.unit}` : t("unavailable")}
              </dd>
              <dt className="mt-1 text-xs text-muted">{t("reported")}</dt>
              <dd data-monitor-reported>
                {record.actual ? (
                  <time dateTime={record.actual.published}>
                    {displayDay(record.actual.published, locale)}
                  </time>
                ) : (
                  t("unavailable")
                )}
              </dd>
            </div>
          </dl>
          <p data-monitor-assessment={row.status} className="border-l-2 border-accent pl-3">
            <strong>{t(row.status)}. </strong>
            {t(
              row.status === "missing"
                ? "request"
                : row.status === "upcoming"
                  ? "schedule"
                  : "verify",
            )}
          </p>
        </>
      )}
      {record.kind === "esg" && (
        <>
          <p className="text-muted">
            HKEX · {record.stockCode} · {t("period")}: {record.period}
          </p>
          <p>{t("verifyEsg")}</p>
        </>
      )}
      {record.kind === "event" && (
        <>
          <p className="text-muted">
            {t(record.category)} · {t("occurred")}:{" "}
            {record.occurred ? displayDay(record.occurred, locale) : t("unavailable")}
          </p>
          <p>{t("verifyEvent")}</p>
          {hkex && (
            <>
              {excerpt && (
                <blockquote lang="en" className="border-l-2 border-line pl-3 whitespace-pre-line">
                  {excerpt}
                </blockquote>
              )}
              {meta?.excerptTruncated && (
                <p className="text-xs text-muted" data-monitor-truncated>
                  {t("truncated")}
                </p>
              )}
              <p className="text-xs text-muted">{hkexText(locale)("caution")}</p>
            </>
          )}
        </>
      )}
      {record.kind === "bond" && (
        <>
          <p>
            {t(record.basis)} · {record.bond || record.scope}
          </p>
          {record.bond && <p className="text-muted">{record.scope}</p>}
          {record.uncertain && <p className="border-l-2 border-accent pl-3">{t("uncertain")}</p>}
          {record.evidence.map((item, i) => (
            <blockquote key={i} className="border-l-2 border-line pl-3 text-muted">
              <span className="font-medium text-fg">
                {t("page")} {item.page} ·{" "}
              </span>
              {item.quote}
            </blockquote>
          ))}
        </>
      )}
      <div className="border-t border-line pt-2">
        {!meta && (
          <p className="text-xs text-muted">
            {t(row.origin)}
            {row.feedId && ` · ${row.feedId}`}
            {record.kind === "bond" &&
              ` · ${record.claimId.length > 14 ? record.claimId.slice(0, 10) + "…" : record.claimId}`}
            {record.kind === "sll" && ` · ${t("target")}`}
          </p>
        )}
        <Source
          {...record}
          locale={locale}
          source={hkex ? hkexSource(source, locale) : source}
          url={
            record.kind === "bond" && record.evidence.length && /\.pdf$/i.test(record.url)
              ? `${record.url}#page=${record.evidence[0].page}`
              : record.url
          }
        />
        {meta && (
          <dl
            data-monitor-provenance
            className="mt-3 grid gap-x-4 gap-y-2 tabular-nums @lg:grid-cols-2"
          >
            <div>
              <dt className="text-xs text-muted">{t("provider")}</dt>
              <dd>{meta.provider ?? t("unavailable")}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t("sourceId")}</dt>
              <dd>{meta.sourceId ?? row.feedId ?? t("unavailable")}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t("retrievedAt")}</dt>
              <dd data-monitor-retrieved>{displayInstant(meta.retrievedAt, locale)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t("recordedAt")}</dt>
              <dd data-monitor-recorded>{displayInstant(meta.recordedAt, locale)}</dd>
            </div>
            {meta.originalRecordedAt && (
              <div>
                <dt className="text-xs text-muted">{t("originalRecordedAt")}</dt>
                <dd>{displayInstant(meta.originalRecordedAt, locale)}</dd>
              </div>
            )}
            <div>
              <dt className="text-xs text-muted">{t("ingestion")}</dt>
              <dd>{t(row.origin)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t("confirmedEntity")}</dt>
              <dd>{meta.confirmedEntity ?? t("unavailable")}</dd>
            </div>
            <div className="col-span-full">
              <dt className="text-xs text-muted">{t("linkBasis")}</dt>
              <dd>{meta.linkBasis ? t(meta.linkBasis) : t("unavailable")}</dd>
            </div>
          </dl>
        )}
        {record.kind === "sll" && record.actual && (
          <>
            <p className="mt-2 text-xs text-muted">{t("actual")}</p>
            <Source locale={locale} {...record.actual} />
          </>
        )}
      </div>
    </div>
  );
}

function ReviewDialog({
  t,
  row,
  close,
  save,
}: {
  t: MonitorText;
  row: MonitorRow;
  close: () => void;
  save: (review: Omit<Review, "revision">) => boolean;
}) {
  const [error, setError] = useState("");
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const reviewer = String(data.get("reviewer")).trim();
    const note = String(data.get("note")).trim();
    if (!reviewer || !note)
      return setError(`${t("invalid")}: ${t(!reviewer ? "reviewer" : "note")}`);
    if (!save({ reviewer, note, at: new Date().toISOString() })) setError(t("writeError"));
  }
  return (
    <Modal
      open
      onOpenChange={close}
      title={t("review")}
      description={t("reviewHint")}
      closeLabel={t("close")}
    >
      <form onSubmit={submit} className="space-y-4 text-sm wrap-anywhere" data-monitor-review-form>
        <p>
          {row.record.entity} · {row.record.title}
        </p>
        <Field label={t("reviewer")}>
          <Input name="reviewer" required maxLength={100} />
        </Field>
        <Field label={t("note")}>
          <Textarea name="note" required maxLength={1000} />
        </Field>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" variant="primary">
          {t("review")}
        </Button>
      </form>
    </Modal>
  );
}

export function MonitoringHub(props: Props) {
  if (props.storagePrefix === "tenant:anonymous:")
    return <p>{monitorText(props.locale)("anonymous")}</p>;
  return <TenantMonitor key={props.storagePrefix} {...props} />;
}

function TenantMonitor(props: Props) {
  const t = monitorText(props.locale);
  const key = monitorKey(props.storagePrefix);
  const [state, setState] = useState<MonitorState>();
  const [failed, setFailed] = useState(false);
  const [demo, setDemo] = useState(false);
  // Keep the user's edit when a different cutoff invalidates the lookup results.
  const [code, setCode] = useState(props.initialCode ?? '');
  const [focusCode, setFocusCode] = useState(!!props.initialCode);
  const previous = useRef<string | null>(null);
  useEffect(() => {
    try {
      previous.current = localStorage.getItem(key);
      setState(previous.current === null ? empty : restoreMonitor(previous.current));
    } catch {
      setFailed(true);
    }
  }, [key]);
  function commit(next: MonitorState) {
    try {
      const json = serializeMonitor(next);
      const checked = restoreMonitor(json);
      if (localStorage.getItem(key) !== previous.current) return false;
      localStorage.setItem(key, json);
      previous.current = json;
      setState(checked);
      return true;
    } catch {
      return false;
    }
  }
  if (failed) return <Panel role="alert">{t("storageError")}</Panel>;
  if (!state) return <p role="status">{t("loading")}</p>;
  return (
    <Board
      key={demo ? "demo" : "local"}
      {...props}
      lookup={{ value: code, setValue: setCode, autoFocus: focusCode, onFocus: () => setFocusCode(false) }}
      state={state}
      commit={commit}
      demo={demo}
      toggle={() => setDemo(!demo)}
    />
  );
}

function Board({
  lookup,
  recent, remember,
  locale,
  workspace,
  storagePrefix,
  state,
  commit,
  demo,
  toggle,
}: Props & {
  lookup: Pick<React.ComponentProps<typeof HkexLookup>, 'value' | 'setValue' | 'autoFocus' | 'onFocus'>;
  state: MonitorState;
  commit: (next: MonitorState) => boolean;
  demo: boolean;
  toggle: () => void;
}) {
  const t = monitorText(locale);
  const [dialog, setDialog] = useState<EditRequest | "import" | "review" | "remove" | null>(null);
  const [today, setToday] = useState(hongKongDay);
  useEffect(() => {
    if (dialog) return;
    setToday(hongKongDay());
    const timer = window.setInterval(() => setToday(hongKongDay()), 60_000);
    return () => window.clearInterval(timer);
  }, [dialog]);
  const [override, setOverride] = useState(() =>
    demo ? "2025-12-31" : (cutoffs.get(storagePrefix) ?? ""),
  );
  const cutoff = override || today;
  function changeDate(value: string) {
    if (value && !validDay(value)) return;
    if (!demo) {
      if (recent && recent.cutoff !== (value || today)) remember(undefined);
      if (value) cutoffs.set(storagePrefix, value);
      else cutoffs.delete(storagePrefix);
    }
    setOverride(value);
    setMessage("");
  }
  const [kind, setKind] = useState<(typeof types)[number]>("all");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [message, setMessage] = useState("");
  const [demoReviews, setDemoReviews] = useState<Review[]>([]);
  const detail = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const entries = demo ? empty.entries : state.entries;
  const reviews = demo ? demoReviews : state.reviews;
  const rows = useMemo(
    () =>
      validDay(cutoff)
        ? snapshot(workspace, demo ? fictionalCase(locale) : entries, cutoff, demo)
        : [],
    [workspace, demo, locale, entries, cutoff],
  );
  const reviewed = useMemo(() => {
    const map = new Map<string, Review>();
    if (reviews.length) {
      const saved = new Map(reviews.map((r) => [r.revision, r]));
      const candidates = new Set(reviews.map((r) => r.revision.split("|")[0]));
      for (const row of rows) {
        if (!candidates.has(row.revision)) continue;
        const review = saved.get(reviewKey(row, relatedRows(rows, row)));
        if (review) map.set(row.id, review);
      }
    }
    return map;
  }, [rows, reviews]);
  const matching = rows.filter(({ id, record }) => {
    if (filter !== "all" && reviewed.has(id) !== (filter === "reviewed")) return false;
    if (!query.trim()) return true;
    const reference =
      record.kind === "sll"
        ? record.facility
        : record.kind === "esg"
          ? record.stockCode
          : record.kind === "bond"
            ? `${record.bond} ${record.claimId}`
            : "";
    return entityKey(`${record.title} ${record.entity} ${record.source} ${reference}`).includes(
      entityKey(query),
    );
  });
  const filtered = matching.filter((row) => kind === "all" || row.record.kind === kind);
  const selected = filtered.find((item) => item.id === selectedId) ?? filtered[0];
  const links = selected ? relatedRows(rows, selected) : [];
  const decision = selected && reviewed.get(selected.id);
  const entry =
    selected && selected.record.kind !== "bond" && selected.origin !== "workspace" && !demo
      ? {
          id: selected.id,
          record: selected.record,
          origin: selected.origin,
          feedId: selected.feedId,
        }
      : undefined;
  const close = () => setDialog(null);
  function clear() {
    setFilter("all");
    setKind("all");
    setQuery("");
  }
  function choose(id: string, reset = false) {
    if (reset) clear();
    setSelectedId(id);
    window.requestAnimationFrame(() => {
      detail.current?.focus({ preventScroll: true });
      detail.current?.scrollIntoView({ block: "nearest" });
      const active = list.current?.querySelector<HTMLButtonElement>("[aria-current='true']");
      if (active && list.current)
        list.current.scrollTop +=
          active.getBoundingClientRect().top - list.current.getBoundingClientRect().top;
    });
  }
  function update(next: MonitorState, message: string) {
    if (demo || !commit(next)) {
      setMessage(t("writeError"));
      return false;
    }
    setMessage(message);
    close();
    return true;
  }
  function add(items: Entry[]) {
    const ids = new Set(items.map((item) => item.id));
    const visible = items.filter((item) => item.record.published <= cutoff);
    const notice = `${t("saved")}: ${items.length} · ${t("hidden")}: ${items.length - visible.length}`;
    const ok = update(
      { entries: [...items, ...entries.filter((item) => !ids.has(item.id))], reviews },
      notice,
    );
    if (ok && visible.length) choose(visible[0].id, true);
    return ok;
  }
  function saveReview(data: Omit<Review, "revision">) {
    const next = [...reviews, { ...data, revision: reviewKey(selected, links) }];
    if (demo) {
      setDemoReviews(next);
      close();
      return true;
    }
    return update({ entries, reviews: next }, t("saved"));
  }
  function handoff() {
    const source = (row: MonitorRow) => ({
      id: row.id,
      origin: row.origin,
      feedId: row.feedId,
      record: exportRecord(row),
      status: row.status,
      ambiguous: row.ambiguous,
    });
    const review = decision && {
      reviewer: decision.reviewer,
      at: decision.at,
      note: decision.note,
    };
    const evidence = links.map((row) => ({ ...source(row), chronology: t(timing(selected, row)) }));
    download(
      `verigreen-review-${cutoff}`,
      JSON.stringify(
        {
          cutoff,
          selected: source(selected),
          comparison: selected.ambiguous ? t("ambiguous") : t(links.length ? "match" : "noMatch"),
          evidence,
          review,
        },
        null,
        2,
      ),
    );
  }
  const entities = Array.from(
    new Set([
      ...(demo ? [] : workspace.issuers.map((issuer) => issuer.legalName)),
      ...rows.map(({ record }) => record.entity),
    ]),
  );

  return (
    <Panel
      data-monitoring-hub
      lang={locale === "zh" ? "zh-HK" : locale}
      className="@container min-w-0 space-y-3 p-3 text-sm wrap-anywhere sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-lg font-medium">{t("heading")}</h3>
          <p className="text-xs text-muted">{t(demo ? "demo" : "local")}</p>
          {!demo && <p className="text-xs text-muted">{t("separate")}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted">
            {t("cutoff")}
            <Input
              data-monitor-date
              type="date"
              className="w-auto max-w-full scheme-dark"
              value={cutoff}
              onChange={(e) => changeDate(e.target.value)}
            />
          </label>
          {cutoff !== today && (
            <Button
              variant="ghost"
              className="px-2"
              data-monitor-today
              onClick={() => changeDate("")}
            >
              {t("today")}
            </Button>
          )}
          {demo && cutoff !== "2025-12-31" && (
            <Button className="px-2" onClick={() => changeDate("2025-12-31")}>
              {displayDay("2025-12-31", locale)}
            </Button>
          )}
        </div>
      </div>
      {!validDay(cutoff) && (
        <p role="alert">
          {t("invalid")}: {t("cutoff")}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {!demo && (
          <>
            {(["sll", "esg", "event"] as const).map((key) => (
              <Button
                key={key}
                className="px-3"
                variant={key === "sll" ? "primary" : "secondary"}
                data-monitor-add={key}
                onClick={() => setDialog({ kind: key })}
              >
                <Plus size={15} aria-hidden />
                {t(key)}
              </Button>
            ))}
            <Button
              variant="ghost"
              className="px-2"
              data-monitor-import-open
              onClick={() => setDialog("import")}
            >
              <Upload size={15} aria-hidden />
              {t("importFile")}
            </Button>
            <Button
              variant="ghost"
              className="px-2"
              data-monitor-export
              title={t("dataHint")}
              disabled={!rows.some((r) => r.origin !== "workspace")}
              onClick={() => {
                try {
                  download(`verigreen-monitor-${cutoff}`, exportSnapshot(rows));
                  setMessage(t("dataHint"));
                } catch {
                  setMessage(`${t("invalid")}: ${t("file")}`);
                }
              }}
            >
              <Download size={15} aria-hidden />
              {t("exportFile")}
            </Button>
          </>
        )}
        <Button
          className="px-2"
          variant={demo ? "secondary" : "ghost"}
          data-monitor-demo
          aria-pressed={demo}
          onClick={toggle}
        >
          {t(demo ? "leave" : "sample")}
        </Button>
      </div>
      {!demo && <p className="text-xs text-muted">{t("dataHint")}</p>}
      {message && (
        <p className="text-xs text-muted" role="status">
          {message}
        </p>
      )}
      {demo ? (
        <p className="border-l-2 border-accent pl-3">{t("demoHint")}</p>
      ) : (
        <MonitoringFeed
          t={t}
          locale={locale}
          rows={rows}
          storageKey={`${monitorKey(storagePrefix)}.news`}
          cutoff={cutoff}
          select={(news) => setDialog({ kind: "event", news })}
        />
      )}
      {!demo && (
        <HkexLookup
          key={cutoff}
          {...lookup}
          recent={recent} remember={remember}
          locale={locale}
          cutoff={cutoff}
          rows={rows}
          select={(news) => setDialog({ kind: "event", news, hkexCompany: news.company })}
        />
      )}
      {!demo && !!entries.length && (
        <p className="text-xs text-muted">
          {t("hidden")}: {entries.filter(({ record }) => record.published > cutoff).length}
        </p>
      )}
      {rows.length ? (
        <>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {types.map((key) => (
              <Button
                key={key}
                data-monitor-filter={key}
                aria-pressed={kind === key}
                variant="ghost"
                className="gap-1.5 px-2 aria-pressed:bg-surface-2 aria-pressed:text-fg"
                onClick={() => setKind(key)}
              >
                {t(key)}{" "}
                <span className="text-xs tabular-nums">
                  {key === "all"
                    ? matching.length
                    : matching.filter((r) => r.record.kind === key).length}
                </span>
              </Button>
            ))}
          </div>
          <div className="grid min-w-0 items-start gap-4 @3xl:grid-cols-5">
            <div className="min-w-0 space-y-2 @3xl:col-span-2">
              <Input
                type="search"
                aria-label={t("search")}
                placeholder={t("search")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <select
                className={inputClass}
                aria-label={t("filter")}
                data-monitor-status
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="all">
                  {t("new")}: {rows.length - reviewed.size} · {t("reviewed")}: {reviewed.size}
                </option>
                <option value="new">
                  {t("new")} ({rows.length - reviewed.size})
                </option>
                <option value="reviewed">
                  {t("reviewed")} ({reviewed.size})
                </option>
              </select>
              <div
                ref={list}
                className="max-h-64 space-y-1 overflow-y-auto bg-bg @3xl:max-h-128"
                role="group"
                aria-label={t("list")}
              >
                {filtered.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    data-monitor-row={item.record.kind}
                    aria-current={selected.id === item.id}
                    onClick={() => choose(item.id)}
                    className="block w-full border-l-2 border-l-transparent px-3 py-2.5 text-left transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent aria-current:border-l-accent aria-current:bg-surface-2"
                  >
                    <span className="flex flex-wrap justify-between gap-x-2 text-xs text-muted">
                      <span>
                        {t(item.record.kind)} · {displayDay(item.record.published, locale)}
                      </span>
                      <span>{t(reviewed.has(item.id) ? "reviewed" : "new")}</span>
                    </span>
                    <span className="mt-1 line-clamp-2 font-medium">{item.record.title}</span>
                    <span className="text-xs text-muted">
                      {item.record.entity}
                      {item.status && ` · ${t(item.status)}`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            {selected ? (
              <article
                data-monitor-detail={selected.record.kind}
                className="min-w-0 space-y-3 @3xl:col-span-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge accent>{t(selected.record.kind)}</Badge>
                  <span>{selected.record.entity}</span>
                </div>
                <h4
                  tabIndex={-1}
                  ref={detail}
                  className="scroll-mt-16 text-lg leading-snug font-medium focus-visible:outline-accent"
                >
                  {selected.record.title}
                </h4>
                <Evidence row={selected} t={t} locale={locale} />
                <section data-monitor-comparisons className="border-t border-line pt-3">
                  <h5 className="flex items-center gap-2 font-medium">
                    <ArrowRightLeft className="shrink-0" size={16} aria-hidden />
                    {t(selected.record.kind === "event" ? "toDisclosures" : "toEvents")} (
                    {links.length})
                  </h5>
                  <p className="mt-1 text-xs text-muted">
                    {t(selected.ambiguous ? "ambiguous" : links.length ? "match" : "noMatch")}
                  </p>
                  {!!links.length && (
                    <ul className="mt-2 max-h-72 divide-y divide-line overflow-auto rounded-md bg-bg">
                      {links.map((other) => (
                        <li key={other.id}>
                          <button
                            data-monitor-crosscheck={other.record.kind}
                            type="button"
                            onClick={() => choose(other.id, true)}
                            className="flex min-h-11 w-full items-center justify-between gap-2 p-3 text-left transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                          >
                            <span className="min-w-0">
                              <span className="block text-xs text-muted">
                                {t(other.record.kind)}
                                {other.record.kind === "bond" &&
                                  ` · ${t(other.record.basis)}`} ·{" "}
                                {displayDay(other.record.published, locale)} ·{" "}
                                {t(timing(selected, other))}
                              </span>
                              <span className="line-clamp-2">{other.record.title}</span>
                              <span className="block text-xs text-muted">
                                {other.record.source}
                              </span>
                            </span>
                            <ArrowRight aria-hidden size={16} className="shrink-0 text-accent" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {!demo && !links.length && !selected.ambiguous && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(selected.record.kind === "event"
                        ? (["sll", "esg"] as const)
                        : (["event"] as const)
                      ).map((key) => (
                        <Button
                          key={key}
                          className="px-2"
                          onClick={() => setDialog({ kind: key, entity: selected.record.entity })}
                        >
                          {t("add")} · {t(key)}
                        </Button>
                      ))}
                    </div>
                  )}
                </section>
                {decision && (
                  <div className="rounded-lg bg-bg p-3" data-monitor-reviewed>
                    <p className="text-xs text-muted">
                      {t("reviewed")} · {decision.reviewer} · {displayInstant(decision.at, locale)}
                    </p>
                    <p className="mt-1 whitespace-pre-line">{decision.note}</p>
                  </div>
                )}
                {!demo && <p className="text-xs text-muted">{t("caseHint")}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  <Button data-monitor-review onClick={() => setDialog("review")}>
                    {t("review")}
                  </Button>
                  {!demo && (
                    <Button variant="ghost" className="px-2" data-monitor-handoff onClick={handoff}>
                      <Download size={15} aria-hidden />
                      {t("handoff")}
                    </Button>
                  )}
                  {!demo && entry && (
                    <>
                      <Button
                        className="px-2"
                        variant="ghost"
                        data-monitor-edit
                        onClick={() => setDialog({ kind: entry.record.kind, entry })}
                      >
                        {t("edit")}
                      </Button>
                      <Button className="px-2" variant="ghost" onClick={() => setDialog("remove")}>
                        {t("remove")}
                      </Button>
                    </>
                  )}
                  <Button
                    className="px-2 @3xl:hidden"
                    variant="ghost"
                    onClick={() =>
                      list.current
                        ?.querySelector<HTMLButtonElement>("[aria-current='true']")
                        ?.focus()
                    }
                  >
                    <ArrowLeft size={16} aria-hidden />
                    {t("list")}
                  </Button>
                </div>
              </article>
            ) : (
              <div className="@3xl:col-span-3">
                <p>{t("noResults")}</p>
                <Button variant="ghost" onClick={clear}>
                  {t("clear")}
                </Button>
              </div>
            )}
          </div>
        </>
      ) : (
        <p className="py-3 text-muted">{t(demo ? "noResults" : "empty")}</p>
      )}
      {dialog && typeof dialog === "object" && (
        <RecordEditor
          t={t}
          locale={locale}
          request={dialog}
          close={close}
          entries={entries}
          cutoff={cutoff}
          entities={entities}
          save={(item) => add([item])}
        />
      )}
      {dialog === "import" && (
        <ImportRecords
          t={t}
          locale={locale}
          entries={entries}
          cutoff={cutoff}
          close={close}
          save={add}
        />
      )}
      {dialog === "review" && selected && (
        <ReviewDialog t={t} row={selected} close={close} save={saveReview} />
      )}
      {dialog === "remove" && entry && (
        <Modal
          open
          onOpenChange={close}
          title={t("remove")}
          closeLabel={t("close")}
          description={t("removeHint")}
        >
          <p className="mb-3 wrap-anywhere">{entry.record.title}</p>
          <Button
            onClick={() => {
              if (protectedResult(entries, entry.id, cutoff)) {
                close();
                setMessage(t("editLater"));
                return;
              }
              update(
                { entries: entries.filter((item) => item.id !== entry.id), reviews },
                t("saved"),
              );
            }}
          >
            {t("remove")}
          </Button>
        </Modal>
      )}
    </Panel>
  );
}
