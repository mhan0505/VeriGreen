import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ExternalLink, Search } from "lucide-react";
import { Badge, Button, Input } from "../ui/product";
import { printReport } from "./print-report";
import {
  displayDay,
  displayInstant,
  monitorText,
  type MonitorLocale,
} from "../../lib/product/monitor-copy";
import { hkexText } from "../../lib/product/hkex-copy";
import { serviceFetch } from "../../lib/product/service-status";
import {
  hkexEvent,
  hkexIndex,
  parseHkexResults,
  stockCode,
  type HkexEvent,
  type HkexResults,
} from "../../lib/product/hkex";
import { validDay, type MonitorRow } from "../../lib/product/monitoring";

export function HkexLookup({
  recent,
  remember,
  value,
  setValue,
  autoFocus,
  onFocus,
  locale,
  cutoff,
  rows,
  select,
}: {
  recent?: HkexResults;
  remember: (batch?: HkexResults) => void;
  value: string;
  setValue: (value: string) => void;
  autoFocus: boolean;
  onFocus: () => void;
  locale: MonitorLocale;
  cutoff: string;
  rows: MonitorRow[];
  select: (event: HkexEvent) => void;
}) {
  const t = hkexText(locale);
  const common = monitorText(locale);
  const [results, setResults] = useState<HkexResults | undefined>(() =>
    recent?.code === value && recent.cutoff === cutoff ? recent : undefined,
  );
  const l = (en: string, vi: string, zh: string) => ({ en, vi, zh })[locale];
  const [error, setError] = useState<"invalid" | "failed">();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true);
  const active = useRef<AbortController | null>(null);
  const hint = useId();

  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [],
  );

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (active.current || !validDay(cutoff)) return;
    const code = stockCode(value.trim());
    setResults(undefined);
    if (!code) {
      setError("invalid");
      e.currentTarget.querySelector("input")?.focus();
      return;
    }
    setError(undefined);
    setValue(code);
    setOpen(true);
    setBusy(true);
    const controller = new AbortController();
    active.current = controller;
    const timer = window.setTimeout(
      () => controller.abort(new DOMException("", "TimeoutError")),
      18_000,
    );
    try {
      const response = await serviceFetch(`/api/hkex?code=${code}&cutoff=${cutoff}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw Error("HKEX");
      const batch = parseHkexResults(await response.json(), code, cutoff);
      controller.signal.throwIfAborted();
      if (active.current === controller) {
        setResults(batch);
        remember(batch);
      }
    } catch {
      if (active.current === controller) {
        setError("failed");
        if (recent?.code === code && recent.cutoff === cutoff) setResults(recent);
      }
    } finally {
      window.clearTimeout(timer);
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <section data-hkex className="min-w-0 space-y-2 border-b border-line pb-3 text-sm">
      <form
        data-hkex-form
        className="flex flex-wrap items-center gap-x-4 gap-y-2"
        onSubmit={submit}
      >
        <h4 className="font-medium">{t("heading")}</h4>
        <label className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted">
          {common("stockCode")}
          <Input
            data-hkex-code
            autoFocus={autoFocus}
            onFocus={onFocus}
            inputMode="numeric"
            autoComplete="off"
            placeholder="01747"
            className="w-24 max-w-full tabular-nums"
            aria-describedby={hint}
            aria-invalid={error === "invalid"}
            value={value}
            readOnly={busy}
            onChange={(e) => {
              setValue(e.target.value);
              setResults(undefined);
              setError(undefined);
            }}
          />
        </label>
        <Button
          data-hkex-search
          type="submit"
          disabled={busy || !validDay(cutoff)}
          className="px-3"
        >
          <Search size={16} aria-hidden />
          {busy ? common("loading") : t("search")}
        </Button>
        {!!results?.items.length && (
          <Button variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
            {common(open ? "hide" : "show")} ({results.items.length})
          </Button>
        )}
      </form>
      <p id={hint} className="text-xs text-muted">
        {t("hint")}
      </p>
      {error && (
        <p role="alert" className="border-l-2 border-accent pl-3">
          {t(error)}
        </p>
      )}
      <div role="status" data-hkex-status className="space-y-1 text-xs text-muted empty:hidden">
        {busy && common("loading")}
        {results && (
          <>
            <p>
              {results.code} · {t("checked")}: {displayInstant(results.retrievedAt, locale)}
              {" · "}
              {common("cutoff")}: {displayDay(cutoff, locale)}
            </p>
            {results.partial && <p>{t("partial")}</p>}
            {results.outside && <p>{t("outside")}</p>}
            {!results.items.length && !results.partial && !results.outside && (
              <p className="text-sm text-fg">{t("none")}</p>
            )}
          </>
        )}
      </div>
      {(error === "failed" || results?.partial || results?.items.length === 0) && (
        <a
          className="source-link min-h-11"
          href={hkexIndex}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("index")} <ExternalLink size={14} aria-hidden />
        </a>
      )}
      {open && !!results?.items.length && (
        <>
          <p className="text-xs text-muted">{t("caution")}</p>
          <ul className="max-h-112 divide-y divide-line overflow-auto rounded-lg bg-bg px-3 text-fg">
            {results.items.map((item) => {
              const event = hkexEvent(item, results.code, cutoff);
              const age = (Date.parse(results.checked) - Date.parse(item.published)) / 86400000;
              const historical = age >= 31;
              const censure = /\bcensures?\b/i.test(item.excerpt);
              const impact = l(
                "No direct impact on a monitored instrument established.",
                "Chưa xác định tác động trực tiếp đến công cụ đang theo dõi.",
                "尚未確定對受監察工具有直接影響。",
              );
              const priority = !event
                ? l("Verify the named parties", "Xác minh các bên được nêu tên", "核實具名各方")
                : historical
                  ? l(
                      "Check subsequent filings and remediation",
                      "Kiểm tra công bố và biện pháp khắc phục sau đó",
                      "查閱後續披露及補救措施",
                    )
                  : l(
                      "Review the issuer decision promptly",
                      "Ưu tiên rà soát quyết định về tổ chức",
                      "優先覆核發行人決定",
                    );
              const facts = [
                [
                  l("Event", "Sự kiện", "事件"),
                  censure
                    ? l("Formal censure", "Khiển trách chính thức", "正式譴責")
                    : l(
                        "Regulatory notice · severity unassessed",
                        "Thông báo quản lý · chưa đánh giá mức độ",
                        "監管公告 · 嚴重程度未評估",
                      ),
                ],
                [
                  l("Evidence", "Bằng chứng", "證據"),
                  item.excerpt
                    ? l(
                        "Official excerpt · provisional subjects",
                        "Trích đoạn chính thức · chủ thể sơ bộ",
                        "官方摘錄 · 當事人待核實",
                      )
                    : t("unavailable"),
                ],
                [l("Relevance", "Liên quan", "關聯"), impact],
                [l("Review priority", "Ưu tiên rà soát", "覆核優先次序"), priority],
              ];
              const linked = rows.some(
                ({ record }) => record.kind === "event" && record.url === item.url,
              );
              return (
                <li key={item.url} data-hkex-result={item.scope} className="min-w-0 space-y-2 py-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <time dateTime={item.published}>{displayDay(item.published, locale)}</time> ·{" "}
                    {t("scope")}
                    <Badge data-hkex-scope={item.scope}>{t(item.scope)}</Badge>
                    {historical && (
                      <Badge>
                        {l(
                          "Historical · over 30 days at check",
                          "Lịch sử · quá 30 ngày khi tra cứu",
                          "歷史 · 查詢時已逾 30 日",
                        )}
                      </Badge>
                    )}
                    {linked && <Badge>{common("linked")}</Badge>}
                  </div>
                  <p data-hkex-retrieved className="text-xs text-muted tabular-nums">
                    {common("retrievedAt")}: {displayInstant(item.retrievedAt, locale)}
                  </p>
                  <a
                    data-hkex-source
                    className="source-link min-h-11"
                    lang="en"
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span>{item.title}</span>
                    <ExternalLink size={14} aria-hidden className="shrink-0" />
                  </a>
                  <dl data-hkex-assessment className="space-y-1 bg-surface-2 p-3">
                    {facts.map(([label, value]) => (
                      <div key={label} className="grid gap-x-3 sm:grid-cols-[9rem_1fr]">
                        <dt className="font-medium">{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                  {!!item.subjects.length && (
                    <ul className="space-y-1">
                      {item.subjects.map((s, index) => (
                        <li key={index} data-hkex-subject={s.kind}>
                          <span className="text-xs text-muted">{t(s.kind)} · </span>
                          <span lang="en">{s.name}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {item.excerpt ? (
                    <blockquote data-hkex-excerpt className="border-l-2 border-line pl-3">
                      <p className="text-xs text-muted">{t("excerpt")}</p>
                      <p lang="en">{item.excerpt}</p>
                      {item.excerptTruncated && (
                        <p className="text-xs text-muted">{common("truncated")}</p>
                      )}
                    </blockquote>
                  ) : (
                    <p>{t("unavailable")}</p>
                  )}
                  <Button
                    onClick={() =>
                      printReport(
                        [
                          `# HKEX ${results.code}`,
                          item.title,
                          item.published,
                          item.url,
                          `${common("cutoff")}: ${cutoff}`,
                          `${t("checked")}: ${results.checked}`,
                          t("hint"),
                          results.partial ? t("partial") : "",
                          t("caution"),
                          t(item.scope),
                          ...facts.map((f) => f.join(": ")),
                          `> ${item.excerpt}`,
                          item.excerptTruncated ? common("truncated") : "",
                        ].join("\n"),
                        locale,
                      )
                    }
                  >
                    PDF
                  </Button>
                  {!event ? (
                    <p className="text-xs text-muted">
                      {t(item.scope === "individuals" ? "individualOnly" : "ambiguous")}
                    </p>
                  ) : (
                    !linked && (
                      <Button data-hkex-link onClick={() => select(event)}>
                        {common("selectNews")}
                      </Button>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
