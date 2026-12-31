import { useMemo } from "react";
import { Button } from "@/components/ui/product";
import type { ProductDocument } from "@/lib/product/contracts";
import { rankPages } from "@/lib/product/page-rank";
import type { Locale } from "./messages";

const labels = {
  en: {
    select: "Select relevant pages", none: "No matching topics in the available page text.",
    order: "Ranked by topic and figures. The batch starts with the highest-ranked page.",
    page: "p.", allocation: "Allocation", impact: "Impact", assurance: "Assurance", terms: "Bond terms", figures: "Figures",
  },
  vi: {
    select: "Chọn trang liên quan", none: "Không tìm thấy chủ đề phù hợp trong văn bản hiện có.",
    order: "Xếp theo chủ đề và số liệu. Lô bắt đầu từ trang có thứ hạng cao nhất.",
    page: "tr.", allocation: "Phân bổ", impact: "Tác động", assurance: "Xác minh", terms: "Điều khoản trái phiếu", figures: "Số liệu",
  },
  zh: {
    select: "選取相關頁面", none: "現有頁面文字未包含相關主題。",
    order: "按主題和數據排序，先處理排名最高的頁面。",
    page: "頁", allocation: "資金分配", impact: "影響", assurance: "核證", terms: "債券條款", figures: "數據",
  },
};

export function PageSuggestions({ pages, locale, disabled, onSelect }: {
  pages: ProductDocument["pages"];
  locale: Locale;
  disabled: boolean;
  onSelect: (numbers: number[]) => void;
}) {
  const copy = labels[locale];
  const ranked = useMemo(() => rankPages(pages).slice(0, 5), [pages]);
  if (!ranked.length) return <p className="mt-2 text-xs text-muted">{copy.none}</p>;
  return (
    <div className="mt-3 rounded-md bg-surface-2 p-3 text-xs">
      <Button disabled={disabled} onClick={() => onSelect(ranked.map((row) => row.number))}>
        {copy.select} ({ranked.length})
      </Button>
      <p className="my-2 text-muted">{copy.order}</p>
      <ol className="list-inside list-decimal space-y-1">
        {ranked.map((page) => (
          <li key={page.number}>
            {copy.page} {page.number} · {page.matches.map((topic) => copy[topic]).join(" · ")}
            {page.measured && ` · ${copy.figures}`}
          </li>
        ))}
      </ol>
    </div>
  );
}
