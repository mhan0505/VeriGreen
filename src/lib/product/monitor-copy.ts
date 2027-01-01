import { validInstant } from "./monitor-source.ts";

export type MonitorLocale = "en" | "vi" | "zh";

const labels = {
  heading: ["Green finance monitoring", "Giám sát tài chính xanh", "綠色金融監察"],
  cutoff: ["Published through (HKT)", "Công bố đến ngày (HKT)", "公佈截至（香港時間）"],
  separate: [
    "This date applies only to SLL & ESG.",
    "Ngày chốt này chỉ áp dụng cho SLL & ESG.",
    "此截止日期只適用於掛鈎貸款及 ESG。",
  ],
  today: ["Today (HK)", "Hôm nay (HK)", "今日（香港）"],
  local: [
    "Local to this browser · Dated sources only",
    "Lưu trên trình duyệt này · Chỉ dùng nguồn có ngày công bố",
    "只儲存於此瀏覽器 · 只顯示有公佈日期的來源",
  ],
  anonymous: [
    "Sign in to view monitoring records.",
    "Đăng nhập để xem hồ sơ giám sát.",
    "請登入以查閱監察紀錄。",
  ],
  storageError: [
    "Could not read local records. Storage may be blocked or damaged. Existing data was left untouched.",
    "Không đọc được hồ sơ cục bộ. Bộ nhớ có thể bị chặn hoặc hỏng. Dữ liệu cũ được giữ nguyên.",
    "無法讀取本機紀錄。儲存空間可能被封鎖或損壞。原有資料已保留。",
  ],
  writeError: [
    "Could not save. Check browser storage and reload if another tab has changed these records.",
    "Không thể lưu. Kiểm tra bộ nhớ trình duyệt và tải lại nếu thẻ khác đã sửa hồ sơ.",
    "無法儲存。請檢查瀏覽器儲存空間。如其他分頁已更改紀錄，請重新載入。",
  ],
  sample: ["Try fictional case", "Thử tình huống giả định", "試用虛構個案"],
  leave: ["Return to my records", "Về hồ sơ của tôi", "返回我的紀錄"],
  demo: ["Fictional example", "Ví dụ giả định", "虛構示例"],
  demoHint: [
    "All names, figures and sources here are invented. Reviews are temporary. Open the notice to compare both ways.",
    "Tên, số liệu và nguồn đều giả định. Kết quả duyệt chỉ lưu tạm. Mở thông báo để đối chiếu hai chiều.",
    "所有名稱、數字及資料來源均屬虛構。覆核只作暫存。開啟公告可雙向核對。",
  ],
  add: ["Add", "Thêm", "新增"],
  sll: ["SLL · KPI / SPT", "SLL · KPI / SPT", "掛鈎貸款 · KPI / SPT"],
  esg: ["HKEX ESG", "HKEX ESG", "港交所 ESG"],
  event: ["External event", "Sự kiện bên ngoài", "外部事件"],
  bond: ["Bond file", "Hồ sơ trái phiếu", "債券檔案"],
  workspace: ["Workspace evidence", "Bằng chứng trong hồ sơ", "工作區證據"],
  manual: ["Manual entry", "Nhập tay", "人手輸入"],
  feed: [
    "Public feed · linked by user",
    "Tin công khai · người dùng liên kết",
    "公開消息 · 用戶已連結",
  ],
  import: ["Imported JSON", "Nhập từ JSON", "從 JSON 匯入"],
  importFile: ["Import JSON", "Nhập JSON", "匯入 JSON"],
  exportFile: ["Export JSON", "Xuất JSON", "匯出 JSON"],
  dataHint: [
    "Export includes local records through the selected date, without workspace claims, inbox or review notes. Import adds records across all dates and keeps existing values.",
    "Chỉ xuất hồ sơ cục bộ đến ngày đã chọn, không gồm thông tin trái phiếu, hộp tin và ghi chú duyệt. Nhập thêm dữ liệu mọi ngày, giữ nguyên giá trị cũ.",
    "只匯出截至所選日期的本機紀錄，不包括工作區債券資料、收件匣及覆核備註。匯入涵蓋所有日期，保留原有數值。",
  ],
  file: [
    "Monitoring JSON · up to 2 MB, 500 records",
    "JSON giám sát · tối đa 2 MB, 500 hồ sơ",
    "監察 JSON · 上限 2 MB、500 項紀錄",
  ],
  invalid: ["Check the format or field", "Kiểm tra định dạng hoặc trường", "請檢查格式或欄位"],
  duplicate: [
    "Already recorded. Edit the existing entry to update it.",
    "Đã có hồ sơ này. Hãy sửa hồ sơ cũ để cập nhật.",
    "已有此紀錄。請編輯現有紀錄以更新。",
  ],
  duplicates: ["Duplicates skipped", "Bỏ qua mục trùng", "已略過重複項目"],
  conflicts: ["Different versions skipped", "Bỏ qua phiên bản khác", "已略過不同版本"],
  toAdd: ["To add", "Sẽ thêm", "將新增"],
  hidden: ["Outside date range", "Ngoài phạm vi ngày", "日期範圍以外"],
  edit: ["Edit", "Chỉnh sửa", "編輯"],
  editLater: [
    "This change could overwrite data outside the selected date range. Check the cutoff and try again.",
    "Thay đổi này có thể ghi đè dữ liệu ngoài phạm vi đã chọn. Kiểm tra ngày chốt và thử lại.",
    "此更改可能覆蓋所選日期範圍以外的資料。請檢查截止日期後重試。",
  ],
  remove: ["Remove", "Xoá", "移除"],
  removeHint: [
    "Remove this local record? Related checks will be recalculated.",
    "Xoá hồ sơ cục bộ này? Các đối chiếu liên quan sẽ được tính lại.",
    "移除此本機紀錄？相關核對將重新計算。",
  ],
  saved: ["Saved", "Đã lưu", "已儲存"],
  save: ["Save record", "Lưu hồ sơ", "儲存紀錄"],
  close: ["Close", "Đóng", "關閉"],
  required: [
    "Use the exact legal name on the source. All fields are required unless marked optional.",
    "Dùng đúng tên pháp nhân trên tài liệu. Điền mọi trường trừ trường ghi không bắt buộc.",
    "請按來源填寫法定全名。除註明選填外，所有欄位均須填寫。",
  ],
  optional: ["optional", "không bắt buộc", "選填"],
  entity: ["Legal entity", "Tên pháp nhân", "法定名稱"],
  entityHint: [
    "Use an existing name to compare records.",
    "Dùng tên đã có để đối chiếu hồ sơ.",
    "使用現有名稱以核對紀錄。",
  ],
  confirm: [
    "I checked the source and confirmed the exact legal entity for each event.",
    "Tôi đã kiểm tra nguồn và xác nhận đúng pháp nhân của từng sự kiện.",
    "我已核對來源並確認各事件涉及的法定實體。",
  ],
  facility: ["Loan / facility reference", "Mã khoản vay / hạn mức", "貸款／融資編號"],
  kpi: ["KPI · performance indicator", "KPI · chỉ số đánh giá", "KPI · 關鍵績效指標"],
  target: ["SPT · target", "SPT · mục tiêu", "SPT · 表現目標"],
  direction: ["Direction", "Chiều so sánh", "比較方向"],
  min: ["≥ At least", "≥ Tối thiểu", "≥ 至少"],
  max: ["≤ At most", "≤ Tối đa", "≤ 不多於"],
  unit: ["Unit", "Đơn vị", "單位"],
  observation: ["Observation date", "Ngày đo lường", "觀察日期"],
  hasActual: [
    "A measured result was reported for this KPI, date and unit",
    "Có số thực đo được công bố cho đúng KPI, ngày và đơn vị này",
    "已公佈此指標、日期及單位的實測結果",
  ],
  actual: ["Reported actual", "Thực tế đã công bố", "已公佈實績"],
  reported: ["Result published", "Ngày công bố kết quả", "結果公佈日期"],
  resultSource: [
    "Result source · document and page",
    "Nguồn kết quả · tài liệu và trang",
    "結果來源 · 文件及頁碼",
  ],
  stockCode: ["HKEX stock code", "Mã cổ phiếu HKEX", "港交所股份代號"],
  period: ["Reporting period", "Kỳ báo cáo", "報告期"],
  disclosure: [
    "Issuer’s ESG statement",
    "Nội dung ESG tổ chức phát hành công bố",
    "發行人 ESG 披露內容",
  ],
  headline: ["Original headline", "Tiêu đề gốc", "原文標題"],
  category: ["Source classification", "Phân loại theo nguồn", "來源分類"],
  notice: ["Notice", "Thông báo", "公告"],
  news: ["News", "Tin tức", "新聞"],
  penalty: ["Penalty announcement", "Thông báo xử phạt", "處罰公告"],
  discipline: ["Disciplinary action", "Quyết định kỷ luật", "紀律行動"],
  occurred: ["Event date", "Ngày xảy ra", "事件日期"],
  unknown: ["Unknown", "Chưa rõ", "未詳"],
  unavailable: ["No information", "Không có thông tin", "沒有資料"],
  provider: ["Source provider", "Bên cung cấp nguồn", "資料提供者"],
  sourceId: ["Source ID", "Mã bên nguồn", "來源編號"],
  ingestion: ["Added via", "Cách ghi nhận", "加入方式"],
  confirmedEntity: ["Confirmed legal entity", "Pháp nhân đã xác nhận", "已確認法定實體"],
  linkBasis: ["Link based on", "Căn cứ liên kết", "連結依據"],
  decision: [
    "Named in the headline and decision; confirmed by reviewer",
    "Có tên trong tiêu đề và quyết định, người rà soát đã xác nhận",
    "標題及裁決均列明，覆核人已確認",
  ],
  confirmed: [
    "Reviewer checked the legal name against the source",
    "Người rà soát đã đối chiếu tên pháp nhân với nguồn",
    "覆核人已按來源核對法定名稱",
  ],
  truncated: [
    "Excerpt shortened. Read the original for the full passage.",
    "Đoạn trích đã rút gọn. Xem toàn văn tại nguồn.",
    "摘錄已截短。請查閱原文。",
  ],
  retrievedAt: ["Retrieved from source", "Lấy từ nguồn lúc", "擷取來源時間"],
  recordedAt: ["Saved to this file", "Ghi vào hồ sơ lúc", "儲存至此檔案的時間"],
  originalRecordedAt: ["Saved in the original file", "Ghi vào hồ sơ gốc lúc", "原檔案儲存時間"],
  caseHint: [
    "Includes this record, dated comparisons and the applicable review note, if any.",
    "Gồm mục này, các đối chiếu đến ngày chốt và ghi chú rà soát áp dụng nếu có.",
    "包括此紀錄、截至所選日期的核對項目及適用的覆核備註（如有）。",
  ],
  published: ["Published", "Ngày công bố", "公佈日期"],
  source: [
    "Source · publisher or document & page",
    "Nguồn · bên công bố hoặc tài liệu và trang",
    "來源 · 發佈機構或文件及頁碼",
  ],
  page: ["p.", "tr.", "頁"],
  url: ["Source URL", "Đường dẫn nguồn", "來源網址"],
  emerging: ["Regulatory news", "Tin từ cơ quan quản lý", "監管機構消息"],
  refresh: ["Refresh news", "Cập nhật tin", "更新消息"],
  auto: [
    "Every 15 min while this tab is visible",
    "Mỗi 15 phút khi thẻ này hiển thị",
    "此分頁顯示時每 15 分鐘更新",
  ],
  feedHint: [
    "Fetch public Hong Kong notices without sending workspace data. Select a notice to verify the entity before linking.",
    "Lấy thông báo công khai tại Hồng Kông mà không gửi dữ liệu hồ sơ. Chọn tin và kiểm tra pháp nhân trước khi liên kết.",
    "擷取香港公開公告，毋須傳送工作區資料。選擇公告並核實相關實體後才連結。",
  ],
  loading: ["Loading…", "Đang tải…", "載入中…"],
  fetchError: [
    "News unavailable or invalid. Retry to refresh. Earlier results, if any, are unchanged.",
    "Không tải được tin hoặc tin sai định dạng. Hãy thử lại. Kết quả cũ được giữ nguyên nếu có.",
    "消息暫時無法取得或格式不符，請重試。已取得的結果維持不變。",
  ],
  seenError: [
    "Could not save news history. New item counts may repeat.",
    "Không lưu được lịch sử tin. Số tin mới có thể bị lặp.",
    "無法儲存消息記錄，新項目數目可能重複。",
  ],
  limited: [
    "Partial HKMA results. Up to 100 recent releases are checked. Some may be unavailable.",
    "Kết quả HKMA chưa đầy đủ. Chỉ kiểm tra tối đa 100 thông cáo gần nhất, một số có thể không khả dụng.",
    "香港金管局的結果並不完整。最多查閱最近 100 則新聞稿，部分或未能取得。",
  ],
  noReleases: [
    "HKMA returned no releases.",
    "HKMA không trả về thông cáo nào.",
    "香港金管局沒有傳回新聞稿。",
  ],
  newNews: ["New this refresh", "Tin mới lần này", "本次新增"],
  selectNews: ["Check entity", "Kiểm tra pháp nhân", "核對實體"],
  linked: ["Already linked", "Đã liên kết", "已連結"],
  show: ["Show news", "Xem tin", "顯示消息"],
  hide: ["Hide news", "Ẩn tin", "隱藏消息"],
  noNews: [
    "No notices in this date range. Coverage may be incomplete.",
    "Không có tin trong khoảng ngày này. Nguồn có thể chưa đầy đủ.",
    "此日期範圍內未有公告，資料可能不完整。",
  ],
  all: ["All", "Tất cả", "全部"],
  new: ["New", "Mới", "新增"],
  reviewed: ["Reviewed", "Đã rà soát", "已覆核"],
  filter: ["Review status", "Trạng thái rà soát", "覆核狀態"],
  search: ["Find an entity or record", "Tìm pháp nhân hoặc hồ sơ", "搜尋實體或紀錄"],
  clear: ["Clear filters", "Xoá bộ lọc", "清除篩選"],
  empty: [
    "Add a loan target, HKEX disclosure or event, or open the fictional case to try a two-way check.",
    "Thêm mục tiêu khoản vay, công bố HKEX hoặc sự kiện, hoặc mở ví dụ giả định để thử đối chiếu hai chiều.",
    "新增貸款目標、港交所披露或事件，或開啟虛構個案試用雙向核對。",
  ],
  noResults: [
    "No records match these filters.",
    "Không có hồ sơ khớp bộ lọc.",
    "沒有符合篩選條件的紀錄。",
  ],
  list: ["Record list", "Danh sách hồ sơ", "紀錄列表"],
  toEvents: ["Events for this entity", "Sự kiện của pháp nhân này", "此實體的事件"],
  toDisclosures: [
    "Targets & disclosures for this entity",
    "Mục tiêu và công bố của pháp nhân này",
    "此實體的目標及披露",
  ],
  noMatch: [
    "No counterpart in the dated records. Check the legal name and source coverage. Absence proves nothing about conduct.",
    "Chưa có mục đối chiếu trong hồ sơ có ngày. Kiểm tra tên pháp nhân và độ đầy đủ của nguồn. Không thể suy ra hành vi từ việc thiếu dữ liệu.",
    "有日期的紀錄中未找到對應項目。請核對法定名稱及來源涵蓋範圍。資料缺漏不足以判斷行為。",
  ],
  match: [
    "Same legal name only. Verify the entity, project and reporting period before drawing any connection.",
    "Chỉ trùng tên pháp nhân. Xác minh đúng tổ chức, dự án và kỳ báo cáo trước khi xác định liên hệ.",
    "僅法定名稱相符。請核實實體、項目及報告期，才判斷有否關聯。",
  ],
  ambiguous: [
    "Multiple workspace issuers share this name. Comparisons paused pending identity checks.",
    "Nhiều tổ chức phát hành trùng tên. Tạm dừng đối chiếu để xác minh danh tính.",
    "工作區內有多個同名發行人。暫停核對，請先核實身份。",
  ],
  uncertain: [
    "Check extraction, instrument identity and scope against the original.",
    "Kiểm tra nội dung trích xuất, mã công cụ và phạm vi theo bản gốc.",
    "請按原文核對擷取內容、工具身份及範圍。",
  ],
  earlier: [
    "Earlier notice · check the disclosure for a response",
    "Tin công bố trước · tìm phản hồi trong tài liệu",
    "事件較早公佈 · 查核披露有否回應",
  ],
  later: [
    "Later notice · look for a subsequent update",
    "Tin công bố sau · tìm bản cập nhật tiếp theo",
    "事件較遲公佈 · 查閱其後更新",
  ],
  same: [
    "Same publication date · verify the sequence",
    "Công bố cùng ngày · xác minh thứ tự",
    "同日公佈 · 請核對先後次序",
  ],
  upcoming: ["Observation pending", "Chưa đến ngày đo", "未到觀察日"],
  missing: ["No result on file", "Chưa có kết quả trong hồ sơ", "未有結果紀錄"],
  outside: ["Outside target range", "Ngoài ngưỡng mục tiêu", "超出目標範圍"],
  within: ["Within target range", "Trong ngưỡng mục tiêu", "在目標範圍內"],
  schedule: [
    "Check the reporting timetable and request measured data after observation.",
    "Kiểm tra lịch báo cáo và yêu cầu số đo sau ngày quan sát.",
    "請核對匯報時間表，於觀察日後索取實測數據。",
  ],
  request: [
    "Request the KPI certificate and confirm the reporting deadline. A missing value does not establish a breach.",
    "Yêu cầu chứng nhận KPI và xác nhận hạn báo cáo. Thiếu số liệu chưa đủ để kết luận vi phạm.",
    "請索取指標證明並核實匯報期限。缺少數值不足以確立違約。",
  ],
  verify: [
    "Numerical comparison only. Check methodology, assurance and loan terms before any pricing decision.",
    "Chỉ so sánh số học. Kiểm tra phương pháp, xác nhận độc lập và điều khoản vay trước khi quyết định lãi suất.",
    "僅作數值比較。作定價決定前請核對方法、鑒證及貸款條款。",
  ],
  verifyEsg: [
    "Compare the period and reporting boundary with the issuer’s filing and any subsequent clarification.",
    "Đối chiếu kỳ và phạm vi báo cáo với tài liệu của tổ chức phát hành cùng giải trình bổ sung nếu có.",
    "請按發行人提交的文件及其後澄清核對報告期與匯報範圍。",
  ],
  verifyEvent: [
    "Read the original notice. Distinguish allegations, decisions and appeals; check whether the same activity is covered.",
    "Đọc nguồn gốc. Phân biệt cáo buộc, quyết định và kháng nghị; kiểm tra có cùng hoạt động hay không.",
    "請閱讀原文，區分指控、裁決及上訴，並核對是否涉及同一活動。",
  ],
  review: ["Record review", "Ghi nhận rà soát", "記錄覆核"],
  reviewer: ["Reviewer", "Người rà soát", "覆核人"],
  note: [
    "Evidence checked and next action",
    "Bằng chứng đã kiểm tra và bước tiếp theo",
    "已核對的證據及跟進行動",
  ],
  reviewHint: [
    "This note covers the selected record and the comparisons shown now. New evidence can reopen review. Dates limit source data; review status reflects your current work.",
    "Ghi chú áp dụng cho hồ sơ đang chọn và các đối chiếu hiện có. Bằng chứng mới có thể yêu cầu duyệt lại. Ngày chốt giới hạn dữ liệu nguồn; trạng thái duyệt phản ánh công việc hiện tại.",
    "備註涵蓋所選紀錄及目前顯示的核對項目。新證據可能需要重新覆核。截止日期只限來源資料，覆核狀態反映目前工作。",
  ],
  handoff: ["Download review case", "Tải hồ sơ để rà soát", "下載覆核個案"],
  COMMITMENT: ["Commitment", "Cam kết", "承諾"],
  REPORTED_ACTUAL: ["Reported actual", "Số thực tế đã công bố", "已公佈實績"],
  ESTIMATE: ["Estimate", "Ước tính", "估算"],
  REVIEW_OPINION: ["Review opinion", "Ý kiến đánh giá", "覆核意見"],
  SEARCH_OBSERVATION: ["Search observation", "Ghi nhận khi tìm kiếm", "搜尋觀察"],
  UNKNOWN: ["Basis unknown", "Chưa rõ cơ sở", "依據未詳"],
} satisfies Record<string, [string, string, string]>;

export function monitorText(locale: MonitorLocale) {
  const column = { en: 0, vi: 1, zh: 2 }[locale];
  return (key: keyof typeof labels) => labels[key][column];
}
export type MonitorText = ReturnType<typeof monitorText>;

const dates = (locale: MonitorLocale, time: boolean) =>
  new Intl.DateTimeFormat({ en: "en-HK", vi: "vi-VN", zh: "zh-HK" }[locale], {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(time
      ? ({ hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false } as const)
      : {}),
  });
const formats = {
  en: [dates("en", false), dates("en", true)],
  vi: [dates("vi", false), dates("vi", true)],
  zh: [dates("zh", false), dates("zh", true)],
};

export function displayDay(day: string, locale: MonitorLocale) {
  return formats[locale][0].format(new Date(`${day}T00:00:00Z`));
}

export function displayInstant(instant: string | null | undefined, locale: MonitorLocale) {
  return validInstant(instant)
    ? `${formats[locale][1].format(new Date(instant))} HKT`
    : monitorText(locale)("unavailable");
}
