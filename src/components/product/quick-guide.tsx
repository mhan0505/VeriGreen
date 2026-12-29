import { useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { Button, Panel } from "@/components/ui/product";
import type { Locale } from "./messages";

type TourStep = {
  target: string;
  title: string;
  body: string;
  action: "click" | "change";
};

type TourCopy = {
  question: string;
  intro: string;
  yes: string;
  no: string;
  skip: string;
  back: string;
  next: string;
  done: string;
  step: string;
  actionHint: string;
  targetMissing: string;
  steps: TourStep[];
};

const guide: Record<Locale, TourCopy> = {
  en: {
    question: "First time using VeriGreen?",
    intro: "Follow this hands-on guide. Use each highlighted control, then continue to the next review step.",
    yes: "Show me the controls",
    no: "No, go to workspace",
    skip: "Skip guide",
    back: "Back",
    next: "Next",
    done: "Finish guide",
    step: "Step",
    actionHint: "Use the highlighted control, then continue.",
    targetMissing: "Preparing this control…",
    steps: [
      { target: "load-dev", title: "Load the sample", body: "Start here. Load the five pinned source documents and 16 claims for the AAHK 2023 green bond.", action: "click" },
      { target: "findings-tab", title: "Open Findings", body: "Open this tab to see graph findings. The replay date controls which published documents are in scope.", action: "click" },
      { target: "asof-date", title: "Choose a replay date", body: "Keep 2025-12-31 for the approved current replay, or choose an earlier date to see only information available then.", action: "change" },
      { target: "run-analysis", title: "Run the replay", body: "Run the analysis after choosing the date. Results stay tied to the pinned claims and evidence.", action: "click" },
      { target: "evidence-tab", title: "Open Evidence", body: "Open Evidence to inspect the source quotes and exact PDF pages before recording a human review.", action: "click" },
      { target: "first-evidence", title: "Inspect a source record", body: "Open one evidence record to see the original wording and page. Missing information alone does not establish greenwashing.", action: "click" },
    ],
  },
  vi: {
    question: "Bạn dùng VeriGreen lần đầu?",
    intro: "Hãy làm theo hướng dẫn thực hành. Dùng control được viền sáng rồi tiếp tục sang bước rà soát kế tiếp.",
    yes: "Chỉ cho tôi các nút",
    no: "Vào không gian làm việc",
    skip: "Bỏ qua hướng dẫn",
    back: "Quay lại",
    next: "Tiếp theo",
    done: "Hoàn tất hướng dẫn",
    step: "Bước",
    actionHint: "Hãy dùng control được viền sáng rồi chọn tiếp tục.",
    targetMissing: "Đang chuẩn bị control này…",
    steps: [
      { target: "load-dev", title: "Nạp dữ liệu mẫu", body: "Bắt đầu tại đây. Nạp 5 tài liệu nguồn đã ghim và 16 phát biểu về trái phiếu xanh AAHK 2023.", action: "click" },
      { target: "findings-tab", title: "Mở mục Phát hiện", body: "Mở tab này để xem các phát hiện từ đồ thị. Ngày chốt quyết định tài liệu công bố nào được đưa vào.", action: "click" },
      { target: "asof-date", title: "Chọn ngày phát lại", body: "Giữ ngày 2025-12-31 cho lượt phát lại hiện tại, hoặc chọn ngày sớm hơn để xem thông tin đã công bố đến thời điểm đó.", action: "change" },
      { target: "run-analysis", title: "Chạy phát lại", body: "Chạy phân tích sau khi chọn ngày. Kết quả vẫn liên kết với các phát biểu và bằng chứng đã ghim.", action: "click" },
      { target: "evidence-tab", title: "Mở mục Bằng chứng", body: "Mở Bằng chứng để xem nguyên văn và số trang trước khi lưu quyết định rà soát.", action: "click" },
      { target: "first-evidence", title: "Kiểm tra một bản ghi nguồn", body: "Mở một bản ghi để xem nguyên văn và trang PDF. Thiếu thông tin không đủ để kết luận tẩy xanh.", action: "click" },
    ],
  },
  zh: {
    question: "首次使用 VeriGreen？",
    intro: "請跟隨互動指南。使用每個已標示的控制項，再繼續下一個覆核步驟。",
    yes: "顯示控制項",
    no: "前往工作區",
    skip: "略過指南",
    back: "上一步",
    next: "下一步",
    done: "完成指南",
    step: "步驟",
    actionHint: "請使用已標示的控制項，然後繼續。",
    targetMissing: "正在準備此控制項……",
    steps: [
      { target: "load-dev", title: "載入示範資料", body: "從這裡開始。載入 AAHK 2023 綠色債券的 5 份原始文件和 16 項陳述。", action: "click" },
      { target: "findings-tab", title: "開啟分析發現", body: "開啟此分頁查看圖譜發現。重播截點日期決定哪些已公布文件納入範圍。", action: "click" },
      { target: "asof-date", title: "選擇重播日期", body: "保留 2025-12-31 查看目前核准的重播，或選擇較早日期查看當時已公布的資料。", action: "change" },
      { target: "run-analysis", title: "執行重播", body: "選擇日期後執行分析。結果仍會連結至已載入的陳述及證據。", action: "click" },
      { target: "evidence-tab", title: "開啟證據", body: "開啟證據分頁，記錄人工覆核前先查看原文和頁碼。", action: "click" },
      { target: "first-evidence", title: "核對來源記錄", body: "開啟一項證據記錄查看原文和 PDF 頁碼。單憑缺少資料不足以判定漂綠。", action: "click" },
    ],
  },
};

type Position = {
  top: number;
  left: number;
  arrowLeft: number;
  placement: "top" | "bottom";
};

export function QuickGuide({
  locale,
  asking,
  onStart,
  onClose,
  onStepChange,
}: {
  locale: Locale;
  asking: boolean;
  onStart: () => void;
  onClose: () => void;
  onStepChange?: (step: number) => void;
}) {
  const [step, setStep] = useState(0);
  const [acted, setActed] = useState(false);
  const [targetReady, setTargetReady] = useState(false);
  const [position, setPosition] = useState<Position>({
    top: 110,
    left: 20,
    arrowLeft: 28,
    placement: "bottom",
  });
  const tooltipRef = useRef<HTMLDivElement>(null);
  const copy = guide[locale];
  const current = copy.steps[step];
  const last = step === copy.steps.length - 1;

  function move(next: number) {
    setStep(next);
    setActed(false);
    setTargetReady(false);
    onStepChange?.(next);
  }

  useLayoutEffect(() => {
    if (asking) return;
    let cancelled = false;
    let retryTimer: number | undefined;
    let retryCount = 0;
    let target: HTMLElement | null = null;
    let cleanupAction = () => {};
    let previousOutline = "";
    let previousOffset = "";

    const update = () => {
      if (!target || cancelled) return;
      const rect = target.getBoundingClientRect();
      const tooltip = tooltipRef.current?.getBoundingClientRect();
      if (!rect.width || !rect.height || !tooltip) return;
      const margin = 12;
      const maxLeft = Math.max(margin, window.innerWidth - tooltip.width - margin);
      const desiredLeft = rect.left + rect.width / 2 - tooltip.width / 2;
      const left = Math.max(margin, Math.min(maxLeft, desiredLeft));
      const below = rect.bottom + 16;
      const placement = below + tooltip.height <= window.innerHeight - margin ? "bottom" : "top";
      const top = placement === "bottom"
        ? below
        : Math.max(margin, rect.top - tooltip.height - 16);
      setPosition((previous) => {
        const next = {
          top,
          left,
          placement,
          arrowLeft: Math.min(
            tooltip.width - 16,
            Math.max(16, rect.left + rect.width / 2 - left),
          ),
        } as Position;
        // Keep the reference stable when nothing moved: the layout can change
        // while an action runs (e.g. loading the DEV pack moves the sidebar
        // button). Polling without this guard would re-render forever.
        return previous.top === next.top &&
          previous.left === next.left &&
          previous.placement === next.placement &&
          previous.arrowLeft === next.arrowLeft
          ? previous
          : next;
      });
    };

    const findTarget = () => {
      if (cancelled) return;
      target = document.querySelector<HTMLElement>(`[data-tour="${current.target}"]`);
      if (!target && retryCount < 40) {
        retryCount += 1;
        retryTimer = window.setTimeout(findTarget, 50);
        return;
      }
      if (!target) return;
      target.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
      previousOutline = target.style.outline;
      previousOffset = target.style.outlineOffset;
      target.style.outline = "3px solid var(--color-accent)";
      target.style.outlineOffset = "4px";
      setTargetReady(true);
      if (
        (current.action === "change" && "value" in target && target.value) ||
        (current.target === "findings-tab" && target.getAttribute("aria-selected") === "true")
      ) {
        setActed(true);
      }
      const eventName = current.action === "change" ? "change" : "click";
      const markActed = () => setActed(true);
      target.addEventListener(eventName, markActed);
      cleanupAction = () => target?.removeEventListener(eventName, markActed);
      window.requestAnimationFrame(update);
      window.setTimeout(update, 180);
    };

    findTarget();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    // Layout can change without a scroll/resize event (loading the sample
    // adds a bond card above the sidebar button). Keep the quote box anchored
    // to the real control while the step is active.
    const syncTimer = window.setInterval(update, 120);
    return () => {
      cancelled = true;
      window.clearInterval(syncTimer);
      if (retryTimer) window.clearTimeout(retryTimer);
      cleanupAction();
      if (target) {
        target.style.outline = previousOutline;
        target.style.outlineOffset = previousOffset;
      }
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [asking, current.action, current.target]);

  if (asking) {
    return (
      <section aria-labelledby="quick-guide-title" className="mx-auto max-w-screen-2xl px-5 pt-5 lg:px-8">
        <Panel className="flex flex-wrap items-end justify-between gap-5 border-l-4 border-l-accent">
          <div className="max-w-2xl">
            <h2 id="quick-guide-title" className="font-display text-2xl">{copy.question}</h2>
            <p className="mt-2 text-sm text-muted">{copy.intro}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={onClose}>{copy.no}</Button>
            <Button variant="primary" onClick={onStart}>{copy.yes}</Button>
          </div>
        </Panel>
      </section>
    );
  }

  return (
    <div
      ref={tooltipRef}
      role="dialog"
      aria-labelledby="quick-guide-title"
      data-placement={position.placement}
      data-tour-step={step + 1}
      data-tour-target={current.target}
      className="fixed z-30 w-[min(24rem,calc(100vw-1.5rem))] rounded-xl border border-accent bg-surface p-4 text-fg shadow-2xl"
      style={{ top: position.top, left: position.left }}
    >
      <span
        aria-hidden="true"
        className={`absolute size-4 rotate-45 border-accent bg-surface ${
          position.placement === "bottom"
            ? "-top-2 border-l border-t"
            : "-bottom-2 border-r border-b"
        }`}
        style={{ left: position.arrowLeft - 8 }}
      />
      <div className="relative flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-accent">{copy.step} {step + 1} / {copy.steps.length}</p>
          <h2 id="quick-guide-title" className="mt-1 text-base font-semibold">{current.title}</h2>
          <blockquote className="mt-2 border-l-2 border-accent pl-3 text-sm leading-relaxed text-muted">
            “{current.body}”
          </blockquote>
          <p className="mt-3 text-xs font-medium text-accent">
            {targetReady ? copy.actionHint : copy.targetMissing}
          </p>
        </div>
        <button type="button" onClick={onClose} className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label={copy.skip}>
          <X size={16} />
        </button>
      </div>
      <div className="relative mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>{copy.skip}</Button>
        <Button disabled={step === 0} onClick={() => move(step - 1)}>
          <ArrowLeft size={15} />{copy.back}
        </Button>
        <Button disabled={!acted} variant="primary" onClick={last ? onClose : () => move(step + 1)}>
          {last ? copy.done : copy.next}{!last && <ArrowRight size={15} />}
        </Button>
      </div>
    </div>
  );
}
