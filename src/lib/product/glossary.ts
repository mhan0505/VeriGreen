/**
 * Static green-bond glossary. This is the zero-token half of the passage
 * helper: it works in every deployment, including the public demo where no
 * SCNet key is configured. Definitions are reading aids only; they never
 * state a verification, review or finding conclusion.
 */

export type ExplainLocale = "en" | "vi" | "zh";

export type GlossaryEntry = {
  id: string;
  /** Phrases searched in the selected passage (EN, VI, ZH-HK). */
  terms: string[];
  title: Record<ExplainLocale, string>;
  short: Record<ExplainLocale, string>;
  why: Record<ExplainLocale, string>;
};

export const GLOSSARY: GlossaryEntry[] = [
  {
    id: "green-bond",
    terms: ["green bond", "green bonds", "trái phiếu xanh", "綠色債券", "绿色债券"],
    title: { en: "Green bond", vi: "Trái phiếu xanh", zh: "綠色債券" },
    short: {
      en: "A bond that raises money for projects or assets with environmental benefits, with proceeds tracked separately.",
      vi: "Trái phiếu huy động vốn cho các dự án hoặc tài sản có lợi ích môi trường, với vốn thu được được theo dõi riêng.",
      zh: "為環境效益項目或資產籌集資金，並分開追蹤募集資金的債券。",
    },
    why: {
      en: "The label signals a use-of-proceeds commitment. Check how proceeds are tracked, allocated and reported.",
      vi: "Nhãn này thể hiện cam kết về mục đích sử dụng vốn. Hãy kiểm tra cách vốn được theo dõi, phân bổ và báo cáo.",
      zh: "此標籤代表募集資金用途的承諾。應核對資金如何追蹤、分配及匯報。",
    },
  },
  {
    id: "use-of-proceeds",
    terms: [
      "use of proceeds",
      "use-of-proceeds",
      "net proceeds",
      "gross proceeds",
      "proceeds",
      "mục đích sử dụng vốn",
      "vốn thu được",
      "募集資金用途",
      "募集資金",
      "所得款項",
    ],
    title: { en: "Use of proceeds", vi: "Mục đích sử dụng vốn", zh: "募集資金用途" },
    short: {
      en: "The money raised by the bond and the eligible projects or assets it is intended to finance or refinance.",
      vi: "Khoản tiền huy động được từ trái phiếu và các dự án hoặc tài sản đủ điều kiện mà khoản tiền này dự định tài trợ hoặc tái tài trợ.",
      zh: "債券籌集的資金，以及該筆資金擬資助或再融資的合資格項目或資產。",
    },
    why: {
      en: "The disclosure should show how proceeds are tracked and when they are allocated or earmarked.",
      vi: "Phần công bố cần cho biết vốn được theo dõi thế nào và khi nào được phân bổ hoặc dành riêng.",
      zh: "披露應說明資金如何追蹤，以及何時分配或預留。",
    },
  },
  {
    id: "allocation-status",
    terms: [
      "allocated or earmarked",
      "fully allocated",
      "allocated",
      "earmarked",
      "unallocated",
      "phân bổ",
      "dành riêng",
      "已分配",
      "已預留",
      "分配或預留",
      "全數分配",
    ],
    title: { en: "Allocated or earmarked", vi: "Đã phân bổ hoặc dành riêng", zh: "已分配或預留" },
    short: {
      en: "Describes whether bond proceeds have been assigned to specific eligible projects or only set aside for future allocation.",
      vi: "Cho biết vốn trái phiếu đã được gán cho các dự án đủ điều kiện cụ thể hay chỉ mới được để dành cho việc phân bổ sau này.",
      zh: "說明債券募集資金是否已分配至特定合資格項目，還是僅預留作日後分配。",
    },
    why: {
      en: "Status and as-of date matter: 'earmarked' is weaker than 'allocated', and totals should match the period they describe.",
      vi: "Trạng thái và ngày chốt số liệu đều quan trọng: 'dành riêng' yếu hơn 'đã phân bổ', và tổng số phải khớp với kỳ được mô tả.",
      zh: "狀態及截至日期同樣重要：「已預留」比「已分配」為弱，而總額應與所述期間一致。",
    },
  },
  {
    id: "eligible-projects",
    terms: [
      "eligible green project",
      "eligible green projects",
      "eligible project",
      "eligible projects",
      "eligible investments",
      "eligible assets",
      "eligible portfolio",
      "dự án xanh đủ điều kiện",
      "dự án đủ điều kiện",
      "danh mục đủ điều kiện",
      "合資格綠色項目",
      "合資格項目",
      "合資格投資",
      "合資格資產",
    ],
    title: { en: "Eligible green projects", vi: "Dự án xanh đủ điều kiện", zh: "合資格綠色項目" },
    short: {
      en: "Projects or assets that meet the issuer's green eligibility criteria and can receive bond proceeds.",
      vi: "Các dự án hoặc tài sản đáp ứng tiêu chí xanh của tổ chức phát hành và có thể nhận vốn trái phiếu.",
      zh: "符合發行人綠色資格準則、可獲分配債券資金的項目或資產。",
    },
    why: {
      en: "Check which criteria, exclusions and taxonomy the issuer applies, and whether the category is defined in the framework.",
      vi: "Hãy kiểm tra tiêu chí, trường hợp loại trừ và danh mục phân loại mà tổ chức phát hành áp dụng, và liệu hạng mục đó có được định nghĩa trong khung hay không.",
      zh: "應核對發行人採用的準則、排除項目及分類標準，以及該類別是否已在框架中界定。",
    },
  },
  {
    id: "green-bond-principles",
    terms: [
      "green bond principles",
      "green bond standard",
      "asean green bond standards",
      "icma",
      "nguyên tắc trái phiếu xanh",
      "tiêu chuẩn trái phiếu xanh",
      "綠色債券原則",
      "綠色債券標準",
      "绿色债券原则",
    ],
    title: { en: "Green Bond Principles", vi: "Nguyên tắc Trái phiếu xanh", zh: "綠色債券原則" },
    short: {
      en: "Voluntary process guidelines covering use of proceeds, project evaluation, management of proceeds and reporting.",
      vi: "Bộ hướng dẫn quy trình tự nguyện về mục đích sử dụng vốn, đánh giá dự án, quản lý vốn thu được và báo cáo.",
      zh: "涵蓋募集資金用途、項目評估、資金管理及匯報的自願性流程指引。",
    },
    why: {
      en: "They set a disclosure process, not a pass/fail test of environmental impact.",
      vi: "Chúng đặt ra quy trình công bố thông tin, không phải phép thử đạt/không đạt về tác động môi trường.",
      zh: "它們訂立的是披露流程，並非對環境影響作出合格或不合格的判定。",
    },
  },
  {
    id: "second-party-opinion",
    terms: [
      "second-party opinion",
      "second party opinion",
      "external review",
      "external reviewer",
      "pre-issuance review",
      "spo",
      "ý kiến đánh giá độc lập",
      "đánh giá độc lập",
      "đánh giá bên thứ hai",
      "第二方意見",
      "外部評估",
      "外部審查",
    ],
    title: {
      en: "Second-party opinion / external review",
      vi: "Ý kiến đánh giá độc lập / bên thứ hai",
      zh: "第二方意見／外部評估",
    },
    short: {
      en: "An independent reviewer assesses whether the bond framework or programme aligns with recognised green-bond principles.",
      vi: "Một bên đánh giá độc lập xem khung hoặc chương trình trái phiếu có phù hợp với các nguyên tắc trái phiếu xanh được công nhận hay không.",
      zh: "由獨立評估方判斷債券框架或計劃是否符合公認的綠色債券原則。",
    },
    why: {
      en: "It reviews the framework and process, not the real-world impact of each project, and is not a guarantee of allocation or performance.",
      vi: "Đánh giá này xem xét khung và quy trình, không phải tác động thực tế của từng dự án, và không bảo đảm việc phân bổ hay hiệu quả thực hiện.",
      zh: "它評估的是框架與流程，而非每個項目的實際影響，亦不保證資金分配或實際成效。",
    },
  },
  {
    id: "assurance",
    terms: [
      "assurance",
      "limited assurance",
      "reasonable assurance",
      "assurance report",
      "independent assurance",
      "kiểm toán độc lập",
      "đảm bảo độc lập",
      "đảm bảo giới hạn",
      "鑒證",
      "保證",
      "有限保證",
      "獨立鑒證",
    ],
    title: { en: "Assurance", vi: "Đảm bảo độc lập", zh: "鑒證" },
    short: {
      en: "An independent practitioner checks reported information, often with limited scope or procedures.",
      vi: "Một bên hành nghề độc lập kiểm tra thông tin được báo cáo, thường với phạm vi hoặc thủ tục hữu hạn.",
      zh: "由獨立執業者檢查所披露的資訊，通常範圍或程序有限。",
    },
    why: {
      en: "Check what was assured, for which period and at what level. Assurance is not the same as verifying real-world impact.",
      vi: "Hãy kiểm tra nội dung nào được đảm bảo, cho kỳ nào và ở mức nào. Đảm bảo không đồng nghĩa với việc xác minh tác động thực tế.",
      zh: "應核對鑒證涵蓋什麼、哪個期間及何種保證程度；鑒證並不等同於核實實際影響。",
    },
  },
  {
    id: "certification",
    terms: [
      "certification",
      "certified",
      "climate bonds standard",
      "certified green bond",
      "chứng nhận",
      "chứng nhận trái phiếu xanh",
      "氣候債券標準",
      "認證",
      "認證綠色債券",
    ],
    title: { en: "Certification", vi: "Chứng nhận", zh: "認證" },
    short: {
      en: "A confirmation that a bond or framework meets a specified standard's criteria, such as the Climate Bonds Standard.",
      vi: "Xác nhận rằng một trái phiếu hoặc khung đáp ứng tiêu chí của một tiêu chuẩn cụ thể, chẳng hạn Tiêu chuẩn Trái phiếu Khí hậu.",
      zh: "確認債券或框架符合某項指定標準（例如氣候債券標準）的準則。",
    },
    why: {
      en: "Check which standard, version and scope the certificate covers, and whether it covers the bond or only the framework.",
      vi: "Hãy kiểm tra tiêu chuẩn nào, phiên bản nào và phạm vi chứng nhận bao gồm gì, và liệu chứng nhận áp dụng cho trái phiếu hay chỉ cho khung.",
      zh: "應核對證書所依據的標準、版本及涵蓋範圍，以及認證是針對債券還是只針對框架。",
    },
  },
  {
    id: "taxonomy",
    terms: [
      "taxonomy",
      "green taxonomy",
      "climate taxonomy",
      "danh mục phân loại",
      "phân loại xanh",
      "綠色分類目錄",
      "分類目錄",
      "分類標準",
      "绿色分类",
    ],
    title: { en: "Green taxonomy", vi: "Danh mục phân loại xanh", zh: "綠色分類目錄" },
    short: {
      en: "A classification list that defines which economic activities count as environmentally sustainable.",
      vi: "Danh sách phân loại xác định những hoạt động kinh tế nào được coi là bền vững về môi trường.",
      zh: "界定哪些經濟活動屬於環境可持續的分類清單。",
    },
    why: {
      en: "Eligibility depends on the taxonomy and version used. Different taxonomies have different criteria.",
      vi: "Tính đủ điều kiện phụ thuộc vào danh mục phân loại và phiên bản được dùng. Các danh mục khác nhau có tiêu chí khác nhau.",
      zh: "合資格與否取決於所採用的分類目錄及版本；不同分類標準的準則並不一樣。",
    },
  },
  {
    id: "greenwashing",
    terms: ["greenwashing", "green washing", "tẩy xanh", "漂綠", "漂绿"],
    title: { en: "Greenwashing", vi: "Tẩy xanh", zh: "漂綠" },
    short: {
      en: "A misleading impression that a product or activity is more environmentally positive than the evidence supports.",
      vi: "Ấn tượng gây hiểu nhầm rằng một sản phẩm hoặc hoạt động thân thiện với môi trường hơn mức bằng chứng cho phép.",
      zh: "令人誤以為某產品或活動比證據所示更具環境效益的誤導性印象。",
    },
    why: {
      en: "A missing detail or inconsistent wording alone does not establish greenwashing; it is a reason to request clarification or more evidence.",
      vi: "Chỉ thiếu chi tiết hoặc diễn đạt chưa nhất quán thì chưa đủ để kết luận tẩy xanh; đó là lý do để yêu cầu làm rõ hoặc bổ sung bằng chứng.",
      zh: "單憑資料缺失或措辭不一致並不足以構成漂綠，而只是要求澄清或提供更多證據的理由。",
    },
  },
  {
    id: "ghg-emissions",
    terms: [
      "scope 1",
      "scope 2",
      "scope 3",
      "ghg emissions",
      "greenhouse gas emissions",
      "ghg",
      "phát thải khí nhà kính",
      "khí nhà kính",
      "溫室氣體排放",
      "溫室氣體",
      "温室气体",
    ],
    title: { en: "GHG emissions and scopes", vi: "Phát thải khí nhà kính và phạm vi", zh: "溫室氣體排放及範圍" },
    short: {
      en: "Scope 1 covers direct emissions, Scope 2 purchased energy, and Scope 3 value-chain emissions.",
      vi: "Phạm vi 1 là phát thải trực tiếp, Phạm vi 2 là năng lượng mua vào, và Phạm vi 3 là phát thải trong chuỗi giá trị.",
      zh: "範圍一為直接排放，範圍二為購入能源的排放，範圍三為價值鏈排放。",
    },
    why: {
      en: "Comparisons need the same scope, boundary and period. Issuer-level emissions are not a bond-specific impact figure.",
      vi: "Muốn so sánh cần cùng phạm vi, ranh giới và kỳ. Phát thải cấp tổ chức phát hành không phải số liệu tác động riêng của trái phiếu.",
      zh: "比較必須在相同範圍、邊界及期間下進行；發行人層面的排放並非債券特定的影響數字。",
    },
  },
  {
    id: "tco2e",
    terms: [
      "tco2e",
      "co2e",
      "carbon dioxide equivalent",
      "co2 equivalent",
      "二氧化碳當量",
      "噸二氧化碳",
      "tấn co2",
    ],
    title: { en: "tCO2e (carbon dioxide equivalent)", vi: "tCO2e (tương đương CO2)", zh: "tCO2e（二氧化碳當量）" },
    short: {
      en: "A unit expressing different greenhouse gases in terms of the warming effect of one tonne of carbon dioxide.",
      vi: "Đơn vị quy đổi các khí nhà kính khác nhau theo hiệu ứng làm nóng của một tấn carbon dioxide.",
      zh: "把不同溫室氣體按一公噸二氧化碳的暖化效應折算的單位。",
    },
    why: {
      en: "Check whether the figure is measured or estimated, the period it covers and what emissions it includes.",
      vi: "Hãy kiểm tra số liệu là đo thực tế hay ước tính, bao gồm kỳ nào và những phát thải nào.",
      zh: "應核對數字是實測還是估算、涵蓋哪個期間，以及包括哪些排放。",
    },
  },
  {
    id: "emissions-intensity",
    terms: [
      "carbon intensity",
      "emissions intensity",
      "emission intensity",
      "ghg intensity",
      "intensity ratio",
      "intensity per",
      "cường độ phát thải",
      "cường độ carbon",
      "排放強度",
      "碳排放強度",
    ],
    title: { en: "Emissions intensity", vi: "Cường độ phát thải", zh: "排放強度" },
    short: {
      en: "Emissions or resource use expressed per unit of output, such as per passenger, per square metre or per unit of revenue.",
      vi: "Phát thải hoặc mức sử dụng tài nguyên tính trên một đơn vị đầu ra, ví dụ trên mỗi hành khách, mỗi mét vuông hoặc mỗi đơn vị doanh thu.",
      zh: "按每單位產出計算的排放或資源使用，例如每名乘客、每平方米或每單位收入。",
    },
    why: {
      en: "Intensity can fall while total emissions rise. Compare both and confirm the denominator and period.",
      vi: "Cường độ có thể giảm trong khi tổng phát thải tăng. Hãy so sánh cả hai và xác nhận mẫu số và kỳ.",
      zh: "強度下降的同時總排放可能上升；應同時比較兩者，並確認分母及期間。",
    },
  },
  {
    id: "rounding",
    terms: [
      "rounding",
      "rounded",
      "round to",
      "approximate",
      "approximately",
      "approximation",
      "precision",
      "làm tròn",
      "xấp xỉ",
      "ước chừng",
      "四捨五入",
      "約數",
      "取整",
      "約整",
    ],
    title: { en: "Rounding and precision", vi: "Làm tròn và độ chính xác", zh: "約整與精確度" },
    short: {
      en: "A narrative figure may be rounded while a table gives the exact total.",
      vi: "Con số trong phần diễn giải có thể được làm tròn trong khi bảng số liệu đưa ra tổng chính xác.",
      zh: "敘述中的數字可能經過約整，而表格則列出精確總額。",
    },
    why: {
      en: "A small gap between the two is a precision difference to explain, not automatically an error or misstatement. Check the same period and scope.",
      vi: "Chênh lệch nhỏ giữa hai số là khác biệt về độ chính xác cần được giải thích, không tự động là lỗi hay sai lệch trọng yếu. Hãy kiểm tra cùng kỳ và cùng phạm vi.",
      zh: "兩者之間的小差異屬精確度差異，需要解釋，並不自動等於錯誤或重大錯報；應核對是否同一期間及範圍。",
    },
  },
  {
    id: "reporting-period",
    terms: [
      "reporting period",
      "reporting year",
      "financial year",
      "as of",
      "as at",
      "as-of date",
      "kỳ báo cáo",
      "năm báo cáo",
      "tính đến",
      "tại ngày",
      "報告期",
      "報告年度",
      "截至",
    ],
    title: { en: "Reporting period / as-of date", vi: "Kỳ báo cáo / ngày chốt số liệu", zh: "報告期／截至日期" },
    short: {
      en: "The date or range that a statement describes.",
      vi: "Ngày hoặc khoảng thời gian mà một phát biểu mô tả.",
      zh: "某項陳述所描述的日期或期間。",
    },
    why: {
      en: "Figures for different dates are not directly comparable; a later report can update an earlier status without contradicting it.",
      vi: "Số liệu ở các ngày khác nhau không so sánh trực tiếp được; báo cáo sau có thể cập nhật trạng thái trước đó mà không mâu thuẫn.",
      zh: "不同日期的數字不能直接比較；較後的報告可以更新較早的狀態，而不構成矛盾。",
    },
  },
  {
    id: "commitment-vs-actual",
    terms: [
      "commitment",
      "commitments",
      "target",
      "targets",
      "pledge",
      "reported actual",
      "reported actuals",
      "actual",
      "actuals",
      "estimate",
      "estimated",
      "projected",
      "cam kết",
      "mục tiêu",
      "số liệu thực tế",
      "thực tế",
      "ước tính",
      "dự kiến",
      "承諾",
      "目標",
      "實際",
      "估算",
      "預計",
    ],
    title: {
      en: "Commitment vs reported actual",
      vi: "Cam kết so với số liệu thực tế được báo cáo",
      zh: "承諾與已披露實際數據",
    },
    short: {
      en: "A commitment, target or estimate describes an intention or projection; a reported actual describes what has already happened.",
      vi: "Cam kết, mục tiêu hoặc ước tính mô tả ý định hoặc dự báo; số liệu thực tế được báo cáo mô tả điều đã xảy ra.",
      zh: "承諾、目標或估算描述意圖或預測；已披露實際數據則描述已經發生的事。",
    },
    why: {
      en: "A shortfall against a target does not by itself prove intent. Check the target date, baseline and whether estimates are labelled.",
      vi: "Không đạt mục tiêu tự nó không chứng minh ý định. Hãy kiểm tra ngày mục tiêu, mốc so sánh và liệu số ước tính có được ghi rõ không.",
      zh: "未達目標本身並不證明意圖；應核對目標日期、基準，以及估算是否有標明。",
    },
  },
];

const CJK = /[\u3400-\u9fff\uf900-\ufaff]/;

/** Lowercase, fold subscript digits and strip Latin diacritics (including đ). */
export function foldText(value: string): string {
  return value
    .replace(/[₀-₉]/g, (char) => String(char.charCodeAt(0) - 0x2080))
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

/** Latin words only: "Thuế GTGT (10%)" -> "thue gtgt 10". */
export function latinForm(value: string): string {
  return foldText(value)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** CJK-aware form that keeps characters contiguous and drops whitespace. */
export function cjkForm(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

export function hasCjk(value: string): boolean {
  return CJK.test(value);
}

export function termInText(text: string, term: string): boolean {
  if (hasCjk(term)) {
    const needle = cjkForm(term);
    return needle.length >= 2 && cjkForm(text).includes(needle);
  }
  const needle = latinForm(term);
  if (!needle) return false;
  return ` ${latinForm(text)} `.includes(` ${needle} `);
}

export type GlossaryMatch = { entry: GlossaryEntry; term: string; index: number };

/** Glossary entries whose terms occur in the passage, in order of appearance. */
export function matchGlossary(passage: string): GlossaryMatch[] {
  const folded = foldText(passage);
  const compact = cjkForm(passage);
  const matches: GlossaryMatch[] = [];
  GLOSSARY.forEach((entry) => {
    let best: { term: string; index: number } | null = null;
    for (const term of entry.terms) {
      if (!termInText(passage, term)) continue;
      const index = hasCjk(term) ? compact.indexOf(cjkForm(term)) : folded.indexOf(foldText(term));
      if (!best || index < best.index) best = { term, index };
    }
    if (best) matches.push({ entry, term: best.term, index: best.index < 0 ? Number.MAX_SAFE_INTEGER : best.index });
  });
  return matches.sort((left, right) => left.index - right.index);
}

export function glossaryAnswer(
  passage: string,
  locale: ExplainLocale,
  maxEntries = 2,
): { matches: GlossaryMatch[]; used: GlossaryEntry[]; answer: string } {
  const matches = matchGlossary(passage);
  const used = matches.slice(0, maxEntries).map((match) => match.entry);
  const whyLabel = { en: "Why it matters", vi: "Vì sao quan trọng", zh: "為何重要" }[locale];
  const answer = used
    .map((entry) => `${entry.title[locale]}: ${entry.short[locale]} ${whyLabel}: ${entry.why[locale]}`)
    .join("\n\n");
  return { matches, used, answer };
}
