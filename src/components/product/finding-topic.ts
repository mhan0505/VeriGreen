import type { Locale } from "./messages.ts";

// Status and severity come from the result and review history, never from the topic.
const topics: Record<string, [string, string, string]> = {
  R1: ["Allocation status", "Tình trạng phân bổ vốn", "資金分配狀況"],
  R2: ["T2 Concourse allocation", "Vốn cho T2 Concourse", "二號客運廊資金分配"],
  R3: ["Estimated environmental impact", "Tác động môi trường ước tính", "估計環境影響"],
  R4: ["Financing and refinancing split", "Tỷ lệ tài trợ mới và tái tài trợ", "新融資與再融資比例"],
  G1: ["Change of unit", "Thay đổi đơn vị đo", "計量單位變動"],
  G2: ["Reporting scope", "Phạm vi báo cáo", "報告範圍"],
  G3: ["Measurement basis", "Cơ sở đo lường", "計量基準"],
  G4: ["Missing evidence", "Thiếu bằng chứng", "缺少證據"],
  G5: ["Missing publication date", "Thiếu ngày công bố", "缺少發布日期"],
  G6: ["Different figures for one period", "Số liệu khác nhau trong cùng kỳ", "同一期的數據差異"],
  G7: ["Quote missing from page text", "Chưa tìm thấy trích dẫn trên trang", "頁面文字未見引文"],
  G8: ["Commitment and reported result", "Cam kết và kết quả báo cáo", "承諾及已報告結果"],
  G9: ["Change between periods", "Biến động giữa các kỳ", "跨期變動"],
};

export function findingTopic(id: string, locale: Locale) {
  const rule = /^F-([RG]\d+)-/.exec(id)?.[1] ?? "";
  return (topics[rule] ?? ["Disclosure comparison", "Đối chiếu công bố", "披露比對"])[locale === "en" ? 0 : locale === "vi" ? 1 : 2];
}
