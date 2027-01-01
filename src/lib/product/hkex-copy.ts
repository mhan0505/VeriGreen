import type { MonitorLocale } from "./monitor-copy.ts";

const labels = {
  heading: ["HKEX regulatory announcements", "Thông báo quản lý của HKEX", "港交所監管公告"],
  search: ["Search HKEX", "Tra cứu HKEX", "搜尋港交所公告"],
  hint: [
    "Search the first page of English results by stock code. Up to five matching announcements. Only the code goes to HKEX.",
    "Tìm theo mã cổ phiếu trên trang kết quả tiếng Anh đầu tiên, tối đa 5 thông báo khớp mã. Chỉ mã cổ phiếu được gửi đến HKEX.",
    "按股份代號搜尋英文結果首頁，最多顯示五則相符公告。只會向港交所傳送股份代號。",
  ],
  invalid: [
    "Enter 1–5 digits, from 1 to 99999.",
    "Nhập 1–5 chữ số, từ 1 đến 99999.",
    "請輸入一至五位數字（1 至 99999）。",
  ],
  failed: [
    "Couldn’t verify the HKEX results. Try again or check the official index.",
    "Chưa xác minh được kết quả từ HKEX. Hãy thử lại hoặc xem danh mục chính thức.",
    "未能核實港交所搜尋結果。請重試或查閱官方公告列表。",
  ],
  index: ["HKEX index", "Danh mục HKEX", "港交所公告列表"],
  checked: ["Index checked", "Đã tra cứu danh mục", "已查閱公告列表"],
  partial: [
    "Coverage is incomplete. Some results were beyond the limit or could not be verified.",
    "Kết quả chưa đầy đủ. Một số mục vượt giới hạn hoặc chưa xác minh được.",
    "結果並不完整。部分公告超出搜尋上限或未能核實。",
  ],
  outside: [
    "Later announcements are hidden by the date filter.",
    "Bộ lọc ngày đã ẩn thông báo công bố sau ngày chốt.",
    "已隱藏截止日期後公佈的公告。",
  ],
  none: [
    "No verified matches in this search. Other notices may exist.",
    "Chưa có kết quả khớp mã được xác minh trong lần tìm này. Có thể còn thông báo khác.",
    "本次搜尋未有經核實的相符結果，仍可能有其他公告。",
  ],
  caution: [
    "Check the named parties in the original decision. A stock code alone cannot establish responsibility. This notice alone does not show a problem with a green bond.",
    "Kiểm tra đối tượng trong quyết định gốc. Chỉ dựa vào mã cổ phiếu thì không thể quy trách nhiệm. Riêng thông báo này chưa chứng minh có vấn đề với trái phiếu xanh.",
    "請核對裁決原文列明的對象。單憑股份代號無法判斷責任誰屬，亦不能單憑公告斷定綠色債券有問題。",
  ],
  scope: [
    "Decision subjects · provisional",
    "Đối tượng trong quyết định · sơ bộ",
    "裁決對象（初步辨識）",
  ],
  company: ["Company", "Công ty", "公司"],
  individual: ["Individual", "Cá nhân", "個人"],
  individuals: ["Individuals only", "Chỉ cá nhân", "僅涉及個人"],
  both: ["Company and individuals", "Công ty và cá nhân", "公司及個人"],
  unknown: ["Undetermined", "Chưa xác định", "未能確定"],
  excerpt: ["Decision excerpt", "Trích đoạn quyết định", "裁決摘錄"],
  unavailable: [
    "No supported decision passage found. Check the source.",
    "Chưa tìm thấy đoạn quyết định có thể đọc được. Hãy kiểm tra nguồn.",
    "未能擷取適用的裁決段落，請查閱原文。",
  ],
  individualOnly: [
    "Only individuals were identified in this excerpt. Company linking is disabled.",
    "Đoạn trích chỉ xác định cá nhân là đối tượng. Không thể liên kết sự kiện này với công ty.",
    "摘錄中只辨識到個人，無法連結至公司紀錄。",
  ],
  ambiguous: [
    "A single company subject could not be verified for this code. Linking is disabled.",
    "Chưa xác minh được một công ty duy nhất là đối tượng của quyết định cho mã này. Không thể liên kết.",
    "未能核實此代號所對應的唯一涉事公司，無法連結。",
  ],
  mismatch: [
    "Enter the company’s exact legal name and confirm the source.",
    "Nhập đúng tên pháp nhân của công ty và xác nhận nguồn.",
    "請輸入公司的法定全名並確認來源。",
  ],
} satisfies Record<string, [string, string, string]>;

export function hkexText(locale: MonitorLocale) {
  return (key: keyof typeof labels) => labels[key][{ en: 0, vi: 1, zh: 2 }[locale]];
}

export function hkexSource(source: string, locale: MonitorLocale) {
  return source.replace(
    /^(HKEX · \d{5} · )(Company and individuals|Company)(?=\n|$)/,
    (_, prefix: string, scope: string) =>
      prefix + hkexText(locale)(scope === "Company" ? "company" : "both"),
  );
}
