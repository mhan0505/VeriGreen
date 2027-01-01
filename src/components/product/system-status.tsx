import { useSyncExternalStore } from "react";
import { Button, Panel } from "../ui/product";
import { displayInstant } from "../../lib/product/monitor-copy";
import {
  getServiceStatus,
  subscribeServiceStatus,
  type Observation,
  type Service,
} from "../../lib/product/service-status";
import { translate, type Locale } from "./messages";

type Props = {
  locale: Locale;
  storageReady: boolean;
  historyProblem: boolean;
  auditProblem: boolean;
  onStorage: () => void;
  onRetry: () => void;
};

type Copy = [string, string, string];
const services = {
  graph: {
    name: ["Graph analysis", "Phân tích đồ thị", "圖譜分析"],
    help: [
      "In Findings & alerts, open Engine status and check the graph connection.",
      "Trong Phát hiện và cảnh báo, mở Trạng thái hệ thống phân tích để kiểm tra kết nối đồ thị.",
      "在「發現及警示」開啟「引擎狀態」，檢查圖譜連接。",
    ],
  },
  planner: {
    name: ["Agent planner", "Bộ lập kế hoạch của trợ lý", "智能體規劃器"],
    help: [
      "Retry the cycle in Monitoring overview or run analysis directly in Findings & alerts.",
      "Chạy lại chu kỳ ở Tổng quan giám sát hoặc chạy phân tích trực tiếp ở Phát hiện và cảnh báo.",
      "在「監察概覽」重試週期，或在「發現及警示」直接執行分析。",
    ],
  },
  hkex: {
    name: ["HKEX lookup", "Tra cứu HKEX", "香港交易所（HKEX）查詢"],
    help: [
      "In SLL & ESG, check the stock code and cutoff, then search again.",
      "Trong SLL & ESG, kiểm tra mã cổ phiếu và ngày chốt rồi tra cứu lại.",
      "在「SLL & ESG」核對股份代號及截止日期，然後重新搜尋。",
    ],
  },
  hkma: {
    name: ["HKMA press releases", "Thông cáo HKMA", "金管局（HKMA）新聞稿"],
    help: [
      "Refresh news in SLL & ESG or check the HKMA website for the original release.",
      "Làm mới tin ở SLL & ESG hoặc xem thông cáo gốc trên trang HKMA.",
      "在「SLL & ESG」重新整理新聞，或到金管局網站查閱原文。",
    ],
  },
  extract: {
    name: ["AI extraction", "Trích xuất bằng AI", "以 AI 擷取"],
    help: [
      "Reopen the source to retry unfinished pages or capture a claim manually.",
      "Mở lại tài liệu để thử lại các trang chưa xong hoặc ghi nhận phát biểu thủ công.",
      "重新開啟來源文件，重試未完成的頁面或手動擷取陳述。",
    ],
  },
  explain: {
    name: ["Passage helper", "Trợ giúp đoạn đã chọn", "段落解說助手"],
    help: [
      "Select the passage again or use the built-in glossary offline.",
      "Chọn lại đoạn văn hoặc dùng bảng thuật ngữ có sẵn khi ngoại tuyến.",
      "重新選取段落，或離線使用內置詞彙表。",
    ],
  },
  report: {
    name: ["Report generation", "Tạo báo cáo", "產生報告"],
    help: [
      "Review the selection in Reports and retry, or export Markdown locally.",
      "Kiểm tra lựa chọn ở Báo cáo rồi thử lại hoặc xuất Markdown trên thiết bị.",
      "在「報告」核對所選內容再重試，或在本機匯出 Markdown。",
    ],
  },
} satisfies Record<Service, { name: Copy; help: Copy }>;

const outcomes = {
  unchecked: ["Not checked", "Chưa kiểm tra", "尚未檢查"],
  received: ["Response received", "Đã nhận phản hồi", "已收到回應"],
  httpError: ["Request failed", "Yêu cầu thất bại", "請求失敗"],
  noResponse: ["No response", "Không nhận được phản hồi", "未收到回應"],
  timeout: ["Timed out", "Quá thời gian chờ", "等候逾時"],
  cancelled: ["Request cancelled", "Đã hủy yêu cầu", "已取消請求"],
  configured: ["Model configured", "Đã cấu hình mô hình", "已設定模型"],
  unconfigured: ["Model not configured", "Chưa cấu hình mô hình", "未設定模型"],
  unknownConfig: ["Configuration unknown", "Chưa rõ cấu hình", "設定不詳"],
} satisfies Record<Observation["outcome"] | "unchecked", Copy>;

function Result({ result, locale }: { result?: Observation; locale: Locale }) {
  const state = result?.outcome ?? "unchecked";
  return (
    <div data-service-state={state}>
      {outcomes[state][{ en: 0, vi: 1, zh: 2 }[locale]]}
      {result?.status ? ` (HTTP ${result.status})` : null}
      {result && (
        <time dateTime={result.at} className="block text-sm tabular-nums text-muted">
          {displayInstant(result.at, locale)}
        </time>
      )}
    </div>
  );
}

export function SystemStatus({
  locale,
  storageReady,
  historyProblem,
  auditProblem,
  onStorage,
  onRetry,
}: Props) {
  const status = useSyncExternalStore(subscribeServiceStatus, getServiceStatus, getServiceStatus);
  const column = { en: 0, vi: 1, zh: 2 }[locale];
  const text = (en: string, vi: string, zh: string) => [en, vi, zh][column];
  const checks: Partial<Record<Service, Observation>> = {
    graph: status.graphHealth,
    planner: status.plannerConfig,
    extract: status.extractConfig,
    explain: status.explainConfig,
  };
  return (
    <Panel data-system-status className="min-w-0 space-y-6 text-sm text-fg wrap-anywhere">
      <section data-system-storage className="space-y-2">
        <h3 className="text-lg font-semibold">
          {text("Browser storage", "Bộ nhớ trình duyệt", "瀏覽器儲存空間")}
        </h3>
        <div role="status" className="space-y-2">
          <p>
            {storageReady
              ? text(
                  "Workspace opened in this browser.",
                  "Đã mở hồ sơ trong trình duyệt này.",
                  "已在此瀏覽器開啟工作區。",
                )
              : text(
                  "Workspace not open. Close other VeriGreen tabs and retry.",
                  "Chưa mở được hồ sơ. Hãy đóng các thẻ VeriGreen khác rồi thử lại.",
                  "尚未開啟工作區。請關閉其他 VeriGreen 分頁後重試。",
                )}
          </p>
          {historyProblem && (
            <p>
              {text(
                "Some analysis history could not be read. Retry loading it.",
                "Chưa đọc được đầy đủ lịch sử phân tích. Hãy tải lại lịch sử.",
                "未能讀取完整的分析歷史記錄。請重新載入。",
              )}
            </p>
          )}
          {auditProblem && (
            <p>
              {text(
                "The activity log may be incomplete. Check site storage permissions and available space.",
                "Nhật ký thao tác có thể thiếu. Hãy kiểm tra quyền lưu dữ liệu trang và dung lượng trống.",
                "操作紀錄可能不完整。請檢查網站儲存權限及可用空間。",
              )}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {(!storageReady || historyProblem || auditProblem) && (
            <Button data-system-retry variant="primary" onClick={onRetry}>
              {!storageReady
                ? translate(locale, "Retry opening workspace")
                : auditProblem && historyProblem
                  ? text(
                      "Retry history and activity log",
                      "Tải lại lịch sử và nhật ký thao tác",
                      "重新載入歷史及操作紀錄",
                    )
                  : auditProblem
                    ? text("Retry activity log", "Thử lại nhật ký thao tác", "重試操作紀錄")
                    : translate(locale, "Retry history")}
            </Button>
          )}
          {storageReady && (
            <Button data-system-open-storage onClick={onStorage}>
              {translate(locale, "Storage & backup")}
            </Button>
          )}
        </div>
      </section>
      <section>
        <h3 className="text-lg font-semibold">
          {text("Last service requests", "Yêu cầu gần nhất theo dịch vụ", "各服務的最近請求")}
        </h3>
        <p className="mt-1 max-w-prose text-muted">
          {text(
            "Since this page loaded, in Hong Kong time. A response can come from cache. Configuration and connection checks are shown separately.",
            "Từ khi tải trang, theo giờ Hồng Kông. Phản hồi có thể đến từ bộ nhớ đệm. Kiểm tra cấu hình và kết nối được ghi riêng.",
            "顯示自載入此頁以來的請求，時間為香港時間。回應可能來自快取。設定和連接檢查會分開顯示。",
          )}
        </p>
        <dl className="mt-4 divide-y divide-line">
          {(Object.keys(services) as Service[]).map((service) => {
            const { name, help } = services[service];
            const check = checks[service];
            return (
              <div
                key={service}
                data-service={service}
                className="grid gap-x-4 gap-y-1 py-4 md:grid-cols-12"
              >
                <dt className="font-semibold md:col-span-3">{name[column]}</dt>
                <dd className="space-y-2 md:col-span-4" aria-live="polite" aria-atomic="true">
                  <span className="sr-only">{name[column]}</span>
                  <Result result={status[service]} locale={locale} />
                  {check && (
                    <div data-service-check>
                      <span className="text-muted">
                        {service === "graph"
                          ? text("Connection check", "Kiểm tra kết nối", "連接檢查")
                          : text("Configuration check", "Kiểm tra cấu hình", "設定檢查")}
                      </span>
                      <Result result={check} locale={locale} />
                    </div>
                  )}
                </dd>
                <dd className="text-muted md:col-span-5">{help[column]}</dd>
              </div>
            );
          })}
        </dl>
      </section>
    </Panel>
  );
}
