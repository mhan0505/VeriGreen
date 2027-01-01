import type { AnalysisFinding, Claim, ClaimReview, Workspace } from "./contracts.ts";
import type { ReportLocale } from "./report-locales.ts";

export function normalizeQuote(text: string): string {
  return text.normalize("NFKC").replace(/\s+/g, " ").trim();
}

/** The import gate and the local readout must agree, including on blank inputs. */
export function checkQuote(pageText?: string, quote?: string) {
  const needle = normalizeQuote(quote ?? "");
  const text = normalizeQuote(pageText ?? "");
  if (!needle || !text) return "NOT_CHECKED";
  return text.includes(needle) ? "MATCHED" : "MISMATCH";
}

function claimReviews(workspace: Workspace, claim: Claim) {
  const rows = workspace.reviews.filter((row) => row.claimId === claim.id && !row.findingId);
  return rows.sort((left, right) => {
    if (left.reviewedAt !== right.reviewedAt) return left.reviewedAt < right.reviewedAt ? -1 : 1;
    return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
  });
}

export function latestReview(workspace: Workspace, claim: Claim): ClaimReview | undefined {
  return claimReviews(workspace, claim).at(-1);
}

export const evidenceText = {
  en: {
    page: (n: number) => `Page ${n}`,
    noPage: "Page unavailable",
    citation: "Citation",
    origin: "Origin",
    MANUAL: "Manual",
    LLM: "AI-extracted",
    ocr: "OCR-assisted",
    confidence: "OCR confidence",
    flagged: "Flagged for review",
    inspect: "Check the original image",
    local: "Local text check",
    stored: "Stored page text",
    scanned: "OCR text",
    MATCHED: "Matched",
    MISMATCH: "Mismatch",
    NOT_CHECKED: "Not checked",
    g7: "G7 service: Mismatch. Review the source.",
    missing: "Original PDF missing",
    unavailable: "Could not check PDF availability",
    textOnly: "Local checks compare stored text only. The original PDF was not checked for this export.",
    human: "Claim review",
    PENDING: "Pending human review",
    SUPPORTED: "Supported",
    CONTRADICTED: "Contradicted",
    UNVERIFIED: "Insufficient evidence",
    OUTDATED: "Legacy decision: Outdated",
    noAssessment: "No separate content review recorded",
    historical: "Previous content review (historical only)",
    freshness: "Freshness",
    UNKNOWN: "Unknown",
  },
  vi: {
    page: (n: number) => `Trang ${n}`,
    noPage: "Thiếu trang",
    citation: "Trích dẫn",
    origin: "Xuất xứ",
    MANUAL: "Thủ công",
    LLM: "Trích xuất bằng AI",
    ocr: "Có hỗ trợ OCR",
    confidence: "Độ tin cậy OCR",
    flagged: "Đã gắn cờ cần kiểm tra",
    inspect: "Kiểm tra lại ảnh gốc",
    local: "Đối chiếu văn bản trên thiết bị",
    stored: "Văn bản trang đã lưu",
    scanned: "Văn bản OCR",
    MATCHED: "Khớp",
    MISMATCH: "Không khớp",
    NOT_CHECKED: "Chưa đối chiếu",
    g7: "Dịch vụ G7: Không khớp. Cần xem lại nguồn.",
    missing: "Thiếu PDF gốc",
    unavailable: "Không kiểm tra được PDF gốc có trên thiết bị hay không",
    textOnly: "Chỉ đối chiếu văn bản đã lưu trên thiết bị. Chưa kiểm tra PDF gốc cho bản xuất này.",
    human: "Đánh giá phát biểu",
    PENDING: "Chưa duyệt",
    SUPPORTED: "Có bằng chứng hỗ trợ",
    CONTRADICTED: "Có bằng chứng mâu thuẫn",
    UNVERIFIED: "Chưa đủ bằng chứng",
    OUTDATED: "Quyết định cũ: lỗi thời",
    noAssessment: "chưa ghi riêng đánh giá nội dung",
    historical: "Đánh giá nội dung trước đây (chỉ lưu trong lịch sử)",
    freshness: "Độ mới",
    UNKNOWN: "Chưa rõ",
  },
  zh: {
    page: (n: number) => `第 ${n} 頁`,
    noPage: "找不到頁面",
    citation: "引文",
    origin: "擷取來源",
    MANUAL: "手動",
    LLM: "由 AI 擷取",
    ocr: "OCR 輔助",
    confidence: "OCR 置信度",
    flagged: "已標記為須覆核",
    inspect: "請核對原圖",
    local: "本機文字核對",
    stored: "已儲存的頁面文字",
    scanned: "OCR 文字",
    MATCHED: "相符",
    MISMATCH: "不符",
    NOT_CHECKED: "未核對",
    g7: "G7 服務：不符。請覆核來源。",
    missing: "缺少原始 PDF",
    unavailable: "無法檢查原始 PDF 是否可用",
    textOnly: "本機只核對已儲存的文字。匯出時並未核對原始 PDF。",
    human: "陳述覆核",
    PENDING: "待人手覆核",
    SUPPORTED: "獲證據支持",
    CONTRADICTED: "與證據矛盾",
    UNVERIFIED: "證據不足",
    OUTDATED: "舊有決定：已過時",
    noAssessment: "未另行記錄內容覆核結果",
    historical: "過往內容覆核（僅供查閱）",
    freshness: "時效性",
    UNKNOWN: "不詳",
  },
};

/** Read-only projection of one claim and its citations, in the original quote order. */
export function evidenceStatus(
  workspace: Workspace,
  claim: Claim,
  locale: ReportLocale = "en",
  findings: readonly AnalysisFinding[] = [],
) {
  const t = evidenceText[locale];
  const document = workspace.documents.find((row) => row.id === claim.documentId);
  const history = claimReviews(workspace, claim);
  const review = history.at(-1);
  // Keep the legacy event effective for the old workflow, without reviving a prior verdict.
  const contentReview = review?.decision === "OUTDATED" ? undefined : review;
  let reviewLabel = t[contentReview?.decision ?? "PENDING"];
  if (review?.decision === "OUTDATED") {
    const prior = history.filter((row) => row.decision !== "OUTDATED").at(-1);
    reviewLabel = `${t.OUTDATED} · ${prior ? `${t.historical}: ${t[prior.decision]} (${prior.reviewedAt})` : t.noAssessment}`;
  }

  const counts = { MATCHED: 0, MISMATCH: 0, NOT_CHECKED: 0 };
  const citations = claim.evidenceIds.map((id, index) => {
    const item = workspace.evidence.find((row) => row.id === id && row.documentId === claim.documentId);
    const page = document?.pages.find((row) => row.number === item?.page);
    const ocr = page?.ocr;
    const match = checkQuote(page?.text, item?.quote);
    counts[match]++;
    // G7 only reports mismatches. Neither silence nor an aggregate count is a pass.
    const g7Mismatch = findings.some((row) =>
      row.id.startsWith("F-G7-") && row.claimIds.includes(claim.id) && row.evidenceIds.includes(id),
    );
    const basis = page ? (ocr ? t.scanned : t.stored) : t.noPage;
    return {
      id,
      number: index + 1,
      item,
      page: item?.page,
      origin: [ocr && t.ocr, t[claim.extractionMethod]].filter(Boolean).join(" · "),
      ocrDetails: ocr
        ? [ocr.engine, ocr.at, `${t.confidence}: ${ocr.confidence}%`, ocr.needsReview && t.flagged, t.inspect]
            .filter(Boolean).join(" · ")
        : undefined,
      match,
      check: `${basis}: ${t[match]}`,
      g7Mismatch,
      // v2 stores no dated, citation-specific freshness decision.
      freshness: "UNKNOWN" as const,
    };
  });
  const summary = `${t.MATCHED}: ${counts.MATCHED} · ${t.MISMATCH}: ${counts.MISMATCH} · ${t.NOT_CHECKED}: ${counts.NOT_CHECKED}`;
  return { document, review, contentReview, reviewLabel, counts, summary, citations };
}
