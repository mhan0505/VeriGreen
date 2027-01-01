import { useEffect, useState, useSyncExternalStore } from "react";
import { Activity, CalendarClock, ChevronRight } from "lucide-react";
import { findingState } from "@/lib/product/analysis";
import { comparisonTime, type Comparison } from "@/lib/product/comparisons";
import type { Claim, Workspace } from "@/lib/product/contracts";
import type { HkexResults } from "@/lib/product/hkex";
import { scheduleStatus, type ScheduleState } from "@/lib/product/schedule";
import { getServiceStatus, subscribeServiceStatus } from "@/lib/product/service-status";
import { AttemptStatus, type Attempt } from "./comparison-views";
import type { View } from "./desk-location";
import { findingTopic } from "./finding-topic";
import { translate, type Locale } from "./messages";

type Props = {
  locale: Locale;
  workspace: Workspace;
  bondId: string;
  claims: Claim[];
  pending: Claim[];
  result?: Comparison;
  latest?: Comparison | null;
  cutoff: string;
  attempt: Attempt | null;
  schedule: ScheduleState;
  consent: boolean;
  running: boolean;
  objectiveReady: boolean;
  lookup?: HkexResults;
  hasMonitorRecords: boolean;
  disabled: boolean;
  open: (view: View) => void;
  scheduleOpen: () => void;
  review: () => void;
  reopen: (code: string) => void;
};

export function MonitoringOverview({
  locale,
  workspace,
  bondId,
  claims,
  pending,
  result,
  latest,
  cutoff,
  attempt,
  schedule,
  consent,
  running,
  objectiveReady,
  lookup,
  hasMonitorRecords,
  disabled,
  open,
  scheduleOpen,
  review,
  reopen,
}: Props) {
  const l = (en: string, vi: string, zh: string) => ({ en, vi, zh })[locale];
  const t = (s: string) => translate(locale, s);
  const services = useSyncExternalStore(subscribeServiceStatus, getServiceStatus, getServiceStatus);
  const failures = Object.entries(services).filter(([, event]) =>
    ["noResponse", "httpError", "timeout"].includes(event.outcome),
  );
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  const status = scheduleStatus(schedule, now);
  const current = result && !result.stale && (result.date ?? "") === cutoff ? result : undefined;
  const ids = new Set(claims.map((c) => c.id));
  const rows =
    current?.result.findings.filter(
      (row) => row.claimIds.length && row.claimIds.every((id) => ids.has(id)),
    ) ?? [];
  const active = rows.filter((row) => findingState(workspace, row).alertDecision !== "NO");
  const updates = rows.filter((row) => /^F-(?:R[123]|G9)-/.test(row.id) && !active.includes(row));
  const flags = active.filter((row) => findingState(workspace, row).alertDecision === "YES");
  const bond = workspace.bonds.find((b) => b.id === bondId);
  const item = lookup?.items[0];
  const stats = [
    [t("Bonds & Watchlist"), workspace.bonds.length, () => open("bonds")],
    [t("Review queue"), pending.length, review],
    [
      l("YES alerts", "Cảnh báo YES", "YES 警示"),
      current ? flags.length : "—",
      () => open("findings"),
    ],
  ] as const;
  return (
    <section
      data-monitoring-overview
      className="grid min-w-0 gap-6 border-y border-line py-5 tabular-nums lg:grid-cols-[minmax(0,1fr)_18rem]"
    >
      <div className="min-w-0 space-y-4">
        <div className="grid grid-cols-3 gap-2 bg-surface-2 px-3 py-3 sm:px-5">
          {stats.map(([label, count, run]) => (
            <button
              key={label}
              data-monitor-stat={label}
              disabled={disabled}
              onClick={run}
              className="flex min-w-0 flex-col items-start text-left text-sm text-accent hover:underline"
            >
              <strong className="text-2xl font-semibold">{count}</strong>
              {label}
            </button>
          ))}
        </div>
        {!!workspace.bonds.length && (
          <p className="text-sm text-muted">
            {bond?.name ?? t("All bonds")} · {cutoff || t("Document review")} ·{" "}
            {current
              ? t(current.source === "http" ? "live graph service" : "approved replay file")
              : l("No current comparison", "Chưa có so sánh phù hợp", "暫無相符比對")}
          </p>
        )}
        <h3 className="text-lg font-semibold">
          {l("What needs attention", "Việc cần xử lý", "待處理事項")}
        </h3>
        <div className="divide-y divide-line text-sm">
          {lookup && (
            <button
              data-reopen-hkex
              onClick={() => reopen(lookup.code)}
              disabled={disabled}
              className="block w-full space-y-1 py-3 text-left"
            >
              <strong className="text-accent">
                HKEX {lookup.code} · {l("Last lookup", "Tra cứu gần nhất", "上次查詢")} ·{" "}
                {lookup.cutoff}
              </strong>
              <p>
                {item?.title ??
                  l("No matching result returned", "Chưa nhận được kết quả khớp", "未返回相符結果")}
              </p>
              <p className="text-muted">
                {item?.published}{" "}
                {lookup.partial && l("Partial coverage", "Nguồn chưa đầy đủ", "來源不完整")} ·{" "}
                {l("Inspect evidence", "Xem bằng chứng", "查閱證據")}
              </p>
            </button>
          )}
          {active.slice(0, 3).map((row) => (
            <button
              disabled={disabled}
              key={row.id}
              className="flex min-h-12 w-full items-center justify-between gap-4 text-left font-medium hover:underline"
              onClick={() => open("findings")}
            >
              <span>{findingTopic(row.id, locale)}</span>
              <span className="text-amber-300">
                {flags.includes(row) ? "YES" : l("Needs review", "Cần rà soát", "待覆核")}
              </span>
            </button>
          ))}
          {!!updates.length && (
            <button
              data-recent-updates
              className="w-full space-y-1 py-3 text-left"
              disabled={disabled}
              onClick={() => open("findings")}
            >
              <strong className="text-accent">
                {l("Reported changes", "Thay đổi trong báo cáo", "披露變動")} · {updates.length}
              </strong>
              <p>
                {updates
                  .slice(0, 3)
                  .map((row) => findingTopic(row.id, locale))
                  .join(" · ")}
              </p>
            </button>
          )}
          {!!pending.length && (
            <button
              disabled={disabled}
              className="flex w-full items-center justify-between gap-3 py-3 text-left"
              onClick={review}
            >
              <span>
                <strong className="text-accent">
                  {t("Review queue")} · {pending.length}
                </strong>
                <span className="mt-1 block line-clamp-2">{pending[0].text}</span>
              </span>
              <ChevronRight size={17} className="shrink-0" />
            </button>
          )}
          {hasMonitorRecords && (
            <button disabled={disabled} className="source-link" onClick={() => open("monitor")}>
              SLL & ESG · {l("Review saved records", "Xem hồ sơ đã lưu", "覆核已存記錄")}
            </button>
          )}
          {!pending.length && !!workspace.bonds.length && (
            <button
              disabled={disabled}
              className="source-link"
              onClick={() => open(!claims.length ? "documents" : current ? "report" : "agent")}
            >
              {t(
                !claims.length
                  ? "Open source library"
                  : current
                    ? "Reports"
                    : "Monitor disclosures",
              )}
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-x-5 text-sm">
          {(["documents", "claims", "history", "report", "audit"] as const).map((dest, i) => (
            <button
              key={dest}
              disabled={disabled}
              onClick={() => open(dest)}
              className="source-link"
            >
              {t(
                ["Source documents", "Evidence", "Compare past reviews", "Reports", "Audit trail"][
                  i
                ],
              )}
            </button>
          ))}
        </div>
      </div>
      <aside className="min-w-0 space-y-3 text-sm lg:border-l lg:border-line lg:pl-6">
        <h3 className="flex items-center gap-2 text-base font-semibold">
          <Activity size={18} className="text-accent" />
          {l("Agent activity", "Hoạt động của trợ lý", "智能代理活動")}
        </h3>
        <AttemptStatus attempt={attempt} locale={locale} />
        {running && <p role="status">{l("Review in progress", "Đang rà soát", "正在覆核")}</p>}
        {latest && (
          <p>
            {l("Last comparison", "So sánh gần nhất", "上次比對")} · {comparisonTime(latest.at)}
            <br />
            {t(latest.source === "http" ? "live graph service" : "approved replay file")} ·{" "}
            {latest.date ?? t("Document review")}
          </p>
        )}
        {lookup && (
          <p>
            HKEX · {lookup.code}
            <br />
            {comparisonTime(lookup.checked)}
          </p>
        )}
        {schedule.lastRunAt && (
          <p>
            {l("Last completed cycle", "Lượt hoàn tất gần nhất", "上次完成週期")} ·{" "}
            {comparisonTime(schedule.lastRunAt)}
          </p>
        )}
        {!latest && !lookup && !schedule.lastRunAt && !running && (
          <p className="text-muted">
            {l("No completed checks yet.", "Chưa có lượt kiểm tra hoàn tất.", "尚未完成核對。")}
          </p>
        )}
        {!!failures.length && (
          <button className="text-left text-amber-300 underline" onClick={() => open("system")}>
            {l("Service errors", "Lỗi dịch vụ", "服務錯誤")}:{" "}
            {failures.map(([name]) => name).join(", ")}
          </button>
        )}
        <h4 className="flex items-center gap-2 border-t border-line pt-4 font-semibold">
          <CalendarClock size={17} />
          {l("Scheduled reviews", "Lịch rà soát", "預定覆核")}
        </h4>
        <p>
          {status.state === "off"
            ? t("Reminders are off.")
            : status.due
              ? t("Review cycle due")
              : status.nextAt
                ? `${t("Next reminder")}: ${comparisonTime(new Date(status.nextAt).toISOString())}`
                : t("Run one cycle to start the reminder clock.")}
        </p>
        {schedule.cadence !== "off" && (
          <p>
            {!schedule.autoRun
              ? l("Reminder only", "Chỉ nhắc lịch", "僅提醒")
              : !consent || !workspace.claims.length || !objectiveReady
                ? l(
                    "Waiting for consent, a valid objective and cited claims.",
                    "Đang chờ quyền, mục tiêu hợp lệ và thông tin có nguồn.",
                    "等待授權、有效目標及附引文陳述。",
                  )
                : l("Automatic checks enabled", "Đã bật kiểm tra tự động", "已啟用自動核對")}
          </p>
        )}
        <p className="text-muted">
          {l(
            "Only while this tab stays open. Checks the saved disclosures.",
            "Chỉ kiểm tra công bố đã lưu khi tab này mở.",
            "僅於此分頁開啟時核對已存披露。",
          )}
        </p>
        <button
          disabled={disabled}
          className="source-link"
          data-open-schedule
          onClick={scheduleOpen}
        >
          {t("Run options and schedule")}
        </button>
      </aside>
    </section>
  );
}
