import { useEffect, useId, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/product";
import { sanitizeUpstreamDetail } from "@/lib/product/api-errors";
import { isAnonymousTenant, listAgentCycles, restoreWithin, StorageUnavailable } from "@/lib/product/storage";
import { agentCopy } from "./agent-copy";
import { translate, type Locale } from "./messages";

// IndexedDB records predate some of the graph metadata. Read only the fields
// needed for history; a stored result ID is never a link to the current desk.
const cycleSchema = z.object({
  cycleId: z.string().trim().min(1),
  at: z.iso.datetime({ offset: true }).refine(value => Number.isFinite(Date.parse(value))),
  goal: z.string().nullish(),
  replayDate: z.iso.date().nullable(),
  source: z.enum(["file", "http"]).nullish(),
  summary: z.string(),
  findingCount: z.number().int().nonnegative().optional(),
  needsHumanReview: z.boolean().optional(),
  steps: z.array(z.object({
    tool: z.enum(["source_inventory", "evidence_check", "temporal_compare", "source_search", "draft_followup", "human_handoff"]),
    state: z.enum(["done", "waiting", "error"]),
    reason: z.string(),
  })).min(1).max(6),
});

type Cycle = z.infer<typeof cycleSchema>;
type History = "loading" | "signedOut" | "blocked" | "failed" | { cycles: Cycle[]; malformed: boolean };

function readCycles(rows: unknown): History {
  if (!Array.isArray(rows)) return { cycles: [], malformed: true };
  const cycles: Cycle[] = [];
  for (const row of rows) {
    const parsed = cycleSchema.safeParse(row);
    if (parsed.success && !cycles.some(c => c.cycleId === parsed.data.cycleId)) cycles.push(parsed.data);
  }
  return { cycles, malformed: cycles.length !== rows.length };
}

function safeText(value: string | null | undefined) {
  if (!value || value.length > 500) return;
  if (/\p{Bidi_Control}|\S+@\S+|\b(?:password|api[_ -]?key|secret|token)\s*[:=]/iu.test(value)) return;
  const plain = value.trim().replace(/\s+/g, " ");
  if (plain && sanitizeUpstreamDetail(value, 500) === plain) return value;
}

// Current writers store the localized stop sentence and call count, not a
// stop code. Translate exact matches only; older summaries are free text.
const copies = { en: agentCopy("en"), vi: agentCopy("vi"), zh: agentCopy("zh") };
function savedSummary(summary: string, locale: Locale) {
  for (const copy of Object.values(copies)) {
    for (const code of Object.keys(copy.stops) as (keyof typeof copy.stops)[]) {
      const prefix = `${copy.stops[code]} ${copy.calls}: `;
      if (summary.startsWith(prefix) && /^[0-5]$/.test(summary.slice(prefix.length))) {
        return `${copies[locale].stops[code]} ${copies[locale].calls}: ${summary.slice(prefix.length)}`;
      }
    }
  }
  return safeText(summary);
}

export function SavedCycles({ locale, refreshKey }: { locale: Locale; refreshKey: string }) {
  // Discard the previous tenant's rows immediately, before the next effect.
  return <CycleHistory key={refreshKey} locale={locale} />;
}

function CycleHistory({ locale }: { locale: Locale }) {
  const titleId = useId();
  const [attempt, setAttempt] = useState(0);
  const [history, setHistory] = useState<History>("loading");
  useEffect(() => {
    let current = true;
    async function load() {
      // The desk configures the active storage tenant in its own effect.
      await Promise.resolve();
      if (!current) return;
      if (isAnonymousTenant()) return setHistory("signedOut");
      try {
        const rows = await restoreWithin(listAgentCycles());
        if (current) setHistory(isAnonymousTenant() ? "signedOut" : readCycles(rows));
      } catch (error) {
        if (current) setHistory(error instanceof StorageUnavailable ? "blocked" : "failed");
      }
    }
    void load();
    return () => { current = false; };
  }, [attempt]);

  const l = (en: string, vi: string, zh: string) => locale === "vi" ? vi : locale === "zh" ? zh : en;
  const language = l("en-HK", "vi-VN", "zh-HK");
  const time = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "medium", hourCycle: "h23", timeZone: "Asia/Hong_Kong" });
  const date = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeZone: "UTC" });
  const states = {
    done: l("Completed", "Đã hoàn tất", "已完成"),
    waiting: l("Awaiting review", "Chờ rà soát", "待覆核"),
    error: l("Failed", "Thất bại", "失敗"),
  };
  const error = history === "blocked"
    ? l("History was blocked or timed out after 10 seconds. Close other VeriGreen tabs and try again.", "Lịch sử bị chặn hoặc đã quá 10 giây chờ. Hãy đóng các thẻ VeriGreen khác rồi thử lại.", "讀取記錄受阻或等候超過 10 秒。請關閉其他 VeriGreen 分頁後重試。")
    : history === "failed"
      ? l("Could not read saved cycles in this browser.", "Không đọc được các lượt đã lưu trong trình duyệt này.", "無法讀取此瀏覽器已儲存的監察週期。")
      : typeof history === "object" && history.malformed
        ? l("Some saved cycles have invalid records and could not be shown.", "Một số lượt đã lưu có dữ liệu không hợp lệ nên không thể hiển thị.", "部分監察週期的記錄無效，無法顯示。")
        : null;

  return (
    <section data-saved-cycles aria-labelledby={titleId} className="mt-4 min-w-0 text-sm tabular-nums [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h4 id={titleId} className="font-semibold">{l("Recent saved cycles", "Các lượt giám sát đã lưu gần đây", "最近儲存的監察週期")}</h4>
        {history !== "signedOut" && (
          <Button variant="ghost" aria-disabled={history === "loading"} onClick={() => {
            if (history === "loading") return;
            setHistory("loading");
            setAttempt(n => n + 1);
          }}>{l("Reload history", "Tải lại lịch sử", "重新載入記錄")}</Button>
        )}
      </div>
      <p role="status" className="text-muted">
        {history === "loading" && l("Reading saved cycles…", "Đang đọc các lượt đã lưu…", "正在讀取已儲存的監察週期…")}
        {history === "signedOut" && l("Sign in to view saved cycles.", "Đăng nhập để xem các lượt đã lưu.", "請登入以查看已儲存的監察週期。")}
        {typeof history === "object" && !history.malformed && !history.cycles.length && l("No cycles saved in this browser yet.", "Chưa có lượt nào được lưu trong trình duyệt này.", "此瀏覽器尚未儲存任何監察週期。")}
        {typeof history === "object" && history.cycles.length > 0 && <span className="sr-only">{l("Cycle history loaded.", "Đã tải lịch sử giám sát.", "已載入監察週期記錄。")}</span>}
      </p>
      {error && <p role="alert" className="py-2 font-medium">{error}</p>}
      {typeof history === "object" && history.cycles.map(cycle => {
        const goal = safeText(cycle.goal);
        const summary = savedSummary(cycle.summary, locale);
        const comparison = cycle.steps.some(step => step.tool === "temporal_compare");
        const failed = cycle.steps.some(step => step.state === "error");
        const waiting = cycle.needsHumanReview || cycle.steps.some(step => step.state === "waiting");
        const source = cycle.source === "http" ? l("Live graph service", "Dịch vụ đồ thị trực tuyến", "即時圖譜服務")
          : cycle.source === "file" ? l("Approved replay file", "Tệp phát lại đã duyệt", "已核准的重播檔案")
          : comparison ? l("Comparison source not recorded", "Không ghi nguồn so sánh", "未有記錄比較來源")
          : l("No comparison recorded", "Không ghi nhận bước so sánh", "未有比較記錄");
        return (
          <details key={cycle.cycleId} className="border-t border-line">
            <summary className="min-h-11 py-3">
              <time className="font-medium" dateTime={cycle.at}>{time.format(new Date(cycle.at))} HKT</time>
              {" · "}{cycle.replayDate ? <>{l("Cutoff", "Ngày chốt", "截止日期")} <time dateTime={cycle.replayDate}>{date.format(new Date(cycle.replayDate))}</time></> : l("No cutoff", "Không có ngày chốt", "不設截止日期")}
              <span className="text-muted"> · {source}</span>
              {(failed || waiting) && <span className="font-medium"> · {failed ? states.error : states.waiting}</span>}
            </summary>
            <div className="space-y-2 pb-4">
              {goal && <p>{translate(locale, "Monitoring objective")}: <bdi className="whitespace-pre-wrap">{goal}</bdi></p>}
              <ol className="list-decimal space-y-1 pl-5">
                {cycle.steps.map((step, index) => (
                  <li key={index}>{copies[locale].names[step.tool]} · {states[step.state]}</li>
                ))}
              </ol>
              {summary && <p className="text-muted">{l("Saved summary", "Tóm tắt đã lưu", "已儲存的摘要")}: <bdi>{summary}</bdi></p>}
              {cycle.needsHumanReview && <p className="font-medium">{l("Human review was needed at handoff.", "Cần người rà soát tại thời điểm bàn giao.", "交接時需要人手覆核。")}</p>}
            </div>
          </details>
        );
      })}
    </section>
  );
}
