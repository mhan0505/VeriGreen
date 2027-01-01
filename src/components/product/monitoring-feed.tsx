import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Radio, RefreshCw } from "lucide-react";
import { Badge, Button } from "../ui/product";
import {
  displayDay,
  displayInstant,
  type MonitorLocale,
  type MonitorText,
} from "../../lib/product/monitor-copy";
import { parseHkmaFeed } from "../../lib/product/signals";
import { serviceFetch } from "../../lib/product/service-status";
import { newsKey, type Feed, type NewsItem, type MonitorRow } from "../../lib/product/monitoring";

type Batch = Feed & { fresh: Set<string> };

export function MonitoringFeed({
  t,
  locale,
  storageKey,
  cutoff,
  rows,
  select,
}: {
  t: MonitorText;
  locale: MonitorLocale;
  storageKey: string;
  cutoff: string;
  rows: MonitorRow[];
  select: (item: NewsItem & { source: string }) => void;
}) {
  const [batch, setBatch] = useState<Batch>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"fetchError" | "seenError">();
  const [auto, setAuto] = useState(false);
  const [open, setOpen] = useState(false);
  const active = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (active.current) return;
    const request = new AbortController();
    active.current = request;
    setBusy(true);
    setError(undefined);
    const timeout = window.setTimeout(() => request.abort(new DOMException("", "TimeoutError")), 20_000);
    try {
      const response = await serviceFetch("/api/signals", { cache: "no-store", signal: request.signal });
      if (!response.ok) throw new Error("feed");
      const feed = parseHkmaFeed(await response.json());
      request.signal.throwIfAborted();
      const keys = feed.items.filter((item) => item.published <= cutoff).map(newsKey);
      let fresh = new Set(keys);
      try {
        const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
        if (!Array.isArray(saved) || !saved.every((key) => typeof key === "string"))
          throw new Error("history");
        const seen = new Set(saved);
        fresh = new Set(keys.filter((key) => !seen.has(key)));
        localStorage.setItem(
          storageKey,
          JSON.stringify([...new Set([...keys, ...saved])].slice(0, 1000)),
        );
      } catch {
        setError("seenError");
      }
      setBatch({ ...feed, fresh });
    } catch {
      if (active.current === request) setError("fetchError");
    } finally {
      window.clearTimeout(timeout);
      if (active.current === request) {
        active.current = null;
        setBusy(false);
      }
    }
  }, [storageKey, cutoff]);

  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [cutoff],
  );

  useEffect(() => {
    setBusy(false);
  }, [cutoff]);

  useEffect(() => {
    if (!auto) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 15 * 60_000);
    return () => window.clearInterval(timer);
  }, [auto, refresh]);

  const visible = batch?.items.filter((item) => item.published <= cutoff) ?? [];
  const linked = new Set(
    rows.flatMap(({ record }) => (record.kind === "event" ? [newsKey(record)] : [])),
  );
  const fresh = visible.filter(
    (item) => batch?.fresh.has(newsKey(item)) && !linked.has(newsKey(item)),
  );
  const run = () => {
    setOpen(true);
    void refresh();
  };

  return (
    <section data-monitor-feed className="border-y border-line py-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h4 className="inline-flex items-center gap-2 font-medium">
          <Radio size={17} aria-hidden />
          {t("emerging")}
        </h4>
        <Button data-monitor-refresh disabled={busy} onClick={run} className="px-3">
          <RefreshCw aria-hidden size={15} className={busy ? "motion-safe:animate-spin" : ""} />
          {t(busy ? "loading" : "refresh")}
        </Button>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            className="size-4 shrink-0 accent-accent"
            checked={auto}
            onChange={(e) => {
              setAuto(e.target.checked);
              if (e.target.checked) run();
            }}
          />
          {t("auto")}
        </label>
        {batch && (
          <Button
            variant="ghost"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="px-2"
          >
            {t(open ? "hide" : "show")} ({visible.length})
          </Button>
        )}
      </div>
      <p role="status" className="py-1 text-xs text-muted" data-monitor-feed-status>
        {batch ? (
          <>
            {batch.source} ·{" "}
            <span data-monitor-retrieved>
              {t("retrievedAt")}: {displayInstant(batch.retrievedAt, locale)}
            </span>
            {" · "}
            <strong className="text-fg">
              {t("newNews")}: {fresh.length}
            </strong>{" "}
            · {t("hidden")}: {batch.items.length - visible.length}
            {batch.partial && (
              <span className="block" data-monitor-partial>
                {t("limited")}
              </span>
            )}
          </>
        ) : (
          t("feedHint")
        )}
      </p>
      {error && (
        <p role="alert" className="my-2 border-l-2 border-accent pl-3">
          {t(error)}
        </p>
      )}
      {batch &&
        open &&
        (visible.length ? (
          <ul className="max-h-80 divide-y divide-line overflow-auto rounded-md bg-bg px-3">
            {visible.map((item) => {
              const key = newsKey(item);
              const existing = linked.has(key);
              return (
                <li key={key} className="flex flex-wrap items-center justify-between gap-x-4 py-2">
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <time dateTime={item.published}>{displayDay(item.published, locale)}</time>{" "}
                      {existing ? (
                        <Badge>{t("linked")}</Badge>
                      ) : (
                        batch.fresh.has(key) && <Badge accent>{t("new")}</Badge>
                      )}
                    </p>
                    <a
                      className="source-link"
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {item.title}
                      <ExternalLink className="shrink-0" size={14} aria-hidden />
                    </a>
                  </div>
                  <Button
                    data-monitor-link
                    disabled={existing || busy || error === "fetchError"}
                    onClick={() =>
                      select({ ...item, source: batch.source, retrievedAt: batch.retrievedAt })
                    }
                  >
                    {t("selectNews")}
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="py-2">{t(batch.items.length ? "noNews" : "noReleases")}</p>
        ))}
    </section>
  );
}
