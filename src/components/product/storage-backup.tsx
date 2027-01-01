import { useEffect, useState } from "react";
import { Button, Panel } from "@/components/ui/product";
import type { Workspace } from "@/lib/product/contracts";
import { displayInstant } from "@/lib/product/monitor-copy";
import { validInstant } from "@/lib/product/monitor-source";
import {
  inspectBrowserSettings,
  inspectIndexedStorage,
  storageAreas,
  type StorageInventory,
} from "@/lib/product/storage";
import { translate, type Locale } from "./messages";

type StorageProps = {
  workspace: Workspace;
  locale: Locale;
  prefix: string;
  auditProblem: boolean;
  historyProblem: boolean;
  unsavedAnalysis: boolean;
  /** Only a request matched to this workspace by the desk. Counts cannot establish identity. */
  lastExport: string | null;
  onData: () => void;
  onAudit: () => void;
  onMonitor: () => void;
  onSystem: () => void;
};

type Snapshot = {
  workspace: Workspace;
  prefix: string;
  attempt: number;
  local: ReturnType<typeof inspectBrowserSettings>;
  indexed?: StorageInventory;
};

function useInventory(workspace: Workspace, prefix: string) {
  const [attempt, setAttempt] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot>();
  useEffect(() => {
    const controller = new AbortController();
    const current = { workspace, prefix, attempt, local: inspectBrowserSettings(prefix) };
    setSnapshot(current);
    void inspectIndexedStorage(workspace.documents, controller.signal).then(indexed => {
      if (!controller.signal.aborted) setSnapshot({ ...current, indexed });
    });
    return () => controller.abort();
  }, [workspace, prefix, attempt]);
  // Imported records can reuse IDs. Never show the prior workspace's file checks.
  const current = snapshot?.workspace === workspace && snapshot.prefix === prefix && snapshot.attempt === attempt;
  return { snapshot: current ? snapshot : undefined, retry: () => setAttempt(n => n + 1) };
}

export function StorageBackup({
  workspace, locale, prefix, auditProblem, historyProblem, unsavedAnalysis, lastExport,
  onData, onAudit, onMonitor, onSystem,
}: StorageProps) {
  const { snapshot, retry } = useInventory(workspace, prefix);
  const indexed = snapshot?.indexed;
  const local = snapshot?.local;
  const l = (en: string, vi: string, zh: string) => ({ en, vi, zh })[locale];
  const t = (key: string) => translate(locale, key);
  const n = new Intl.NumberFormat(l("en-GB", "vi-VN", "zh-HK")).format;
  const checking = l("Checking…", "Đang kiểm tra…", "正在檢查…");
  const unreadable = l("Could not read", "Chưa đọc được", "未能讀取");
  const labels = {
    workspace: l("Workspace records (JSON)", "Bộ hồ sơ (JSON)", "工作區記錄集（JSON）"),
    pdf: l("Local PDF entries", "Mục PDF cục bộ", "本機 PDF 項目"),
    runs: l("Extraction runs", "Lần trích xuất", "擷取次數"),
    extraction_cache: l("Cached extractions", "Bản trích xuất trong bộ nhớ đệm", "已快取的擷取結果"),
    analyses: l("Analysis results", "Kết quả phân tích", "分析結果"),
    agent_cycles: l("Monitoring cycles", "Chu kỳ giám sát", "監察週期"),
    reports: l("Saved reports", "Báo cáo đã lưu", "已儲存報告"),
    monitoring: l("SLL & ESG records", "Bản ghi SLL và ESG", "SLL 及 ESG 記錄"),
    notes: l("SLL & ESG review notes", "Ghi chú rà soát SLL và ESG", "SLL 及 ESG 覆核備註"),
    audit: l("Retained actions", "Thao tác còn lưu", "保留的操作紀錄"),
    schedule: l("Saved schedules", "Lịch đã lưu", "已儲存的排程"),
  };
  const pdfLabels = {
    linked: l("Linked PDF · not checked", "PDF liên kết · chưa kiểm tra", "PDF 連結 · 未檢查"),
    missing: l("Original PDF missing", "Thiếu PDF gốc", "缺少原始 PDF"),
    matched: l("Local PDF · SHA-256 matches", "PDF cục bộ · khớp SHA-256", "本機 PDF · SHA-256 相符"),
    mismatch: l("Local PDF · SHA-256 mismatch", "PDF cục bộ · không khớp SHA-256", "本機 PDF · SHA-256 不符"),
    unverified: l("Local PDF · SHA-256 not checked", "PDF cục bộ · chưa kiểm tra SHA-256", "本機 PDF · 未檢查 SHA-256"),
    unreadable: l("Could not check PDF", "Chưa kiểm tra được PDF", "未能檢查 PDF"),
  };
  const incomplete = Object.values({ ...local, ...indexed?.counts }).includes(null) ||
    indexed?.pdfs.some(status => status === "unreadable" || status === "unverified");
  const attention = indexed?.pdfs.filter(status => status === "missing" || status === "mismatch").length;
  const row = (area: keyof typeof labels, count: number | null | undefined) => (
    <div key={area} data-storage-area={area} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-1.5">
      <dt>{labels[area]}</dt>
      <dd className={count === null ? "font-medium text-amber-300" : "font-semibold tabular-nums"}>
        {count === undefined ? checking : count === null ? unreadable : n(count)}
      </dd>
    </div>
  );

  return (
    <section data-storage-backup aria-label={t("Storage & backup")} className="max-w-4xl space-y-6 py-3 text-sm wrap-anywhere">
      <div className="max-w-prose space-y-3 text-base">
        <p>{l(
          "Records stay in this browser. They don’t sync across devices and can be lost if you clear site data.",
          "Chỉ lưu trong trình duyệt này. Dữ liệu không tự đồng bộ sang thiết bị khác và có thể mất khi xóa dữ liệu trang.",
          "資料只儲存在此瀏覽器，不會自動同步至其他裝置。清除網站資料可能會令記錄遺失。",
        )}</p>
        <p>{l(
          "Export the workspace JSON for all bonds, page text, claims, citations and review decisions. Keep the original PDFs separately.",
          "Xuất hồ sơ JSON để giữ toàn bộ trái phiếu, văn bản trang, phát biểu, trích dẫn và lịch sử quyết định. Hãy giữ riêng PDF gốc.",
          "匯出工作區 JSON 以保留所有債券、頁面文字、陳述、引文及覆核決定紀錄。請另存原始 PDF。",
        )}</p>
        <Button variant="primary" data-storage-data onClick={onData}>{t("Data import / export")}</Button>
        <p data-storage-last-export className="text-sm">
          {l("Last export request for this workspace", "Lần yêu cầu xuất hồ sơ gần nhất", "此工作區最近一次匯出要求")}:{" "}
          {validInstant(lastExport)
            ? <time className="font-semibold tabular-nums" dateTime={lastExport}>{displayInstant(lastExport, locale)}</time>
            : l("Unknown", "Chưa có thông tin", "未有資料")}
          <span className="mt-1 block text-muted">{l(
            "The log keeps up to 500 actions. Older requests may be missing. A download request or print dialog cannot confirm that a file was saved.",
            "Nhật ký giữ tối đa 500 thao tác nên có thể thiếu yêu cầu cũ. Yêu cầu tải hoặc mở hộp thoại in không xác nhận đã lưu tệp.",
            "操作紀錄最多保留 500 項，較早的要求可能已不在紀錄內。要求下載或開啟列印視窗均無法證明已儲存檔案。",
          )}</span>
        </p>
      </div>

      <Panel className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold">{l("In this browser", "Trong trình duyệt này", "此瀏覽器內的資料")}</h3>
          <Button data-storage-retry aria-disabled={!indexed} onClick={() => { if (indexed) retry(); }}>
            {l("Check again", "Kiểm tra lại", "重新檢查")}
          </Button>
        </div>
        <p role="status" data-storage-status className={incomplete ? "text-amber-300" : "text-muted"}>
          {!indexed ? l("Checking local records and PDFs…", "Đang kiểm tra dữ liệu và PDF cục bộ…", "正在檢查本機記錄及 PDF…")
            : incomplete ? l(
              "Some checks failed. Check site permissions, close other VeriGreen tabs and try again. Your data is unchanged.",
              "Một số mục chưa kiểm tra được. Hãy xem quyền của trang, đóng các thẻ VeriGreen khác rồi thử lại. Dữ liệu vẫn nguyên vẹn.",
              "部分項目未能檢查。請檢查網站權限，關閉其他 VeriGreen 分頁後重試。資料維持不變。",
            ) : l(
              "Read-only check complete. Counts can include earlier workspaces. A count alone cannot confirm that a record will reopen.",
              "Đã kiểm tra ở chế độ chỉ đọc. Số đếm có thể gồm dữ liệu từ hồ sơ trước và không đảm bảo mở lại được từng mục.",
              "已完成唯讀檢查。數量可能包括較早工作區的資料，並不保證每項記錄均可重新開啟。",
            )}
          {!!attention && <span className="mt-1 block font-medium text-amber-300">{l(
            `Missing or mismatched originals: ${n(attention)}. Check the PDF list below.`,
            `PDF gốc bị thiếu hoặc không khớp: ${n(attention)}. Xem danh sách bên dưới.`,
            `缺少或不符的原始 PDF：${n(attention)}。請查看下方清單。`,
          )}</span>}
        </p>
        <div className="grid min-w-0 gap-5 md:grid-cols-2 md:gap-8">
          <div>
            <h4 className="mb-1 font-semibold text-muted">IndexedDB</h4>
            <dl className="divide-y divide-line">
              {storageAreas.map(area => row(area, indexed?.counts[area]))}
            </dl>
            {historyProblem && <p data-storage-history-problem className="mt-2 text-amber-300">{l(
              "Analysis history could not be fully restored.", "Chưa đọc được đầy đủ lịch sử phân tích.", "未能完整載入分析紀錄。",
            )}</p>}
            {unsavedAnalysis && <p data-storage-unsaved className="mt-2 text-amber-300">{t("Analysis not saved. Retry before reloading or changing the result.")}</p>}
          </div>
          <div>
            <h4 className="mb-1 font-semibold text-muted">localStorage</h4>
            <dl className="divide-y divide-line">
              {row("monitoring", local?.monitoring)}
              {row("notes", local?.notes)}
              {row("audit", local?.audit)}
              {row("schedule", local?.schedule)}
            </dl>
            {auditProblem && <p data-storage-audit-problem className="mt-2 text-amber-300">{t("The activity log may be incomplete. Open Audit trail to retry.")}</p>}
            <Button variant="ghost" className="mt-2" data-storage-system onClick={onSystem}>{t("System status")}</Button>
          </div>
        </div>
      </Panel>

      <div>
        <h3 className="text-lg font-semibold">{l("Original PDFs for this workspace", "PDF gốc của hồ sơ này", "此工作區的原始 PDF")}</h3>
        <p className="mt-1 max-w-prose text-muted">{workspace.documents.length ? l(
          "An import can retain a local PDF only if its document ID and SHA-256 match. Linked files are not downloaded during this check.",
          "Khi nhập hồ sơ, chỉ có thể giữ PDF cục bộ nếu mã tài liệu và SHA-256 khớp. Bước kiểm tra này không tải tệp từ liên kết.",
          "匯入時，只有文件識別碼及 SHA-256 均相符的本機 PDF 才可保留。這項檢查不會下載連結指向的檔案。",
        ) : l("No source documents in this workspace.", "Hồ sơ này chưa có tài liệu nguồn.", "此工作區尚無來源文件。")}</p>
        <dl className="mt-2 divide-y divide-line">
          {workspace.documents.map((doc, index) => {
            const status = indexed?.pdfs[index];
            const warning = status && status !== "matched" && status !== "linked";
            return (
              <div key={doc.id} data-storage-pdf={doc.id} data-pdf-status={status ?? "pending"}
                className="grid gap-1 py-3 md:grid-cols-3 md:gap-4">
                <dt className="font-medium md:col-span-2">{doc.title} <span className="text-muted">({doc.id})</span></dt>
                <dd className={warning ? "font-medium text-amber-300" : "text-muted"}>{status ? pdfLabels[status] : checking}</dd>
              </div>
            );
          })}
        </dl>
      </div>

      <div className="max-w-prose space-y-3">
        <h3 className="text-lg font-semibold">{l("Keep separately", "Cần giữ riêng", "請另行保存")}</h3>
        <p>{l(
          "Save reports separately. Workspace JSON excludes reports, extraction runs and cache, analysis history, monitoring cycles, schedules and preferences. Analysis input cannot restore a workspace.",
          "Hãy lưu riêng báo cáo. JSON hồ sơ không kèm báo cáo, lịch sử và bộ nhớ đệm trích xuất, lịch sử phân tích, chu kỳ giám sát, lịch nhắc hay tùy chọn. Không thể dùng đầu vào phân tích để phục hồi hồ sơ.",
          "請另存報告。工作區 JSON 不包括報告、擷取紀錄及快取、分析紀錄、監察週期、排程及偏好設定。分析輸入資料無法還原工作區。",
        )}</p>
        <p>{l(
          "Export the action log and SLL & ESG separately. SLL & ESG JSON covers records through its cutoff and excludes inbox items and notes. Download individual review cases for applicable notes.",
          "Xuất riêng nhật ký thao tác và dữ liệu SLL và ESG. JSON giám sát chỉ gồm bản ghi đến ngày chốt, không gồm hộp tin hay ghi chú. Tải từng hồ sơ rà soát để giữ ghi chú áp dụng.",
          "請另行匯出操作紀錄和 SLL 及 ESG 資料。監察 JSON 只涵蓋截至指定日期的記錄，不包括收件箱項目及備註。請逐一下載覆核個案以保留適用的備註。",
        )}</p>
        <div className="flex flex-wrap gap-2">
          <Button data-storage-audit onClick={onAudit}>{t("Audit trail")}</Button>
          <Button data-storage-monitor onClick={onMonitor}>{l("SLL & ESG", "SLL và ESG", "SLL 及 ESG")}</Button>
        </div>
      </div>
    </section>
  );
}
