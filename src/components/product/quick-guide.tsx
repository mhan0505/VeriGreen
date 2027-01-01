import { useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { Button } from "@/components/ui/product";
import type { Locale } from "./messages";

type TourStep = {
  target: string;
  /** Targets to highlight if the primary control unmounts (e.g. a click opens a new view). */
  fallbackTargets?: string[];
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
    intro: "Try six steps from opening a report to checking a quote.",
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
      { target: "source-choice", title: "Choose a starting point", body: "Choose Explore AAHK example to try five public documents, or add your own bond and PDF.", action: "click" },
      { target: "agent-tab", title: "Open monitoring", body: "Check the latest comparison here. This guide opens Run options and schedule so you can try a review cycle.", action: "click" },
      { target: "agent-objective", title: "Set the monitoring objective", body: "State which changes matter to this review. The objective and workspace counts are sent to the configured planning model.", action: "change" },
      { target: "run-agent-cycle", title: "Run an agent cycle", body: "The model chooses from the available tools. VeriGreen validates graph results and leaves review decisions to a person.", action: "click" },
      { target: "findings-tab", title: "Inspect graph findings", body: "Open findings to inspect classifications and source-linked evidence before deciding what to do.", action: "click" },
      { target: "first-evidence", fallbackTargets: ["first-evidence-reader"], title: "Inspect a source record", body: "Open one evidence record to see the original wording, then use the highlighted PDF reader link to compare the original page layout. Missing information alone does not establish greenwashing.", action: "click" },
    ],
  },
  vi: {
    question: "Bạn dùng VeriGreen lần đầu?",
    intro: "Thử 6 bước từ mở báo cáo đến kiểm tra trích dẫn.",
    yes: "Chỉ cho tôi các nút",
    no: "Vào không gian làm việc",
    skip: "Bỏ qua hướng dẫn",
    back: "Quay lại",
    next: "Tiếp theo",
    done: "Hoàn tất hướng dẫn",
    step: "Bước",
    actionHint: "Thao tác ở vùng được đánh dấu rồi chọn Tiếp theo.",
    targetMissing: "Đang chuẩn bị bước này…",
    steps: [
      { target: "source-choice", title: "Chọn tài liệu", body: "Chọn Mở ví dụ AAHK để thử với 5 tài liệu công khai, hoặc thêm trái phiếu và tệp PDF của bạn.", action: "click" },
      { target: "agent-tab", title: "Mở mục Giám sát", body: "Xem lần so sánh gần nhất tại đây. Hướng dẫn mở sẵn Cách chạy và lịch để bạn thử một lượt giám sát.", action: "click" },
      { target: "agent-objective", title: "Đặt mục tiêu giám sát", body: "Nêu loại thay đổi cần chú ý. Mục tiêu và số lượng hồ sơ được gửi tới mô hình lập kế hoạch đã cấu hình.", action: "change" },
      { target: "run-agent-cycle", title: "Bắt đầu kiểm tra", body: "Trợ lý chọn từng công cụ dựa trên kết quả vừa nhận. Bạn là người đưa ra quyết định cuối cùng.", action: "click" },
      { target: "findings-tab", title: "Rà soát phát hiện đồ thị", body: "Mở phát hiện để kiểm tra phân loại và bằng chứng gắn nguồn trước khi quyết định bước tiếp theo.", action: "click" },
      { target: "first-evidence", fallbackTargets: ["first-evidence-reader"], title: "Kiểm tra một bản ghi nguồn", body: "Mở một bản ghi để xem nguyên văn, rồi dùng liên kết đọc PDF được viền sáng để đối chiếu bố cục trang gốc. Thiếu thông tin không đủ để kết luận tẩy xanh.", action: "click" },
    ],
  },
  zh: {
    question: "首次使用 VeriGreen？",
    intro: "透過六個步驟，從開啟報告到核對引文。",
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
      { target: "source-choice", title: "加入自己的來源", body: "不一定要有開發示範資料。新增你正在監察的債券並匯入第一份來源 PDF；只想觀看示範時才選擇示範資料。", action: "click" },
      { target: "agent-tab", title: "開啟監察", body: "在此查看最近一次比較。導覽已展開「執行方式及排程」，讓你試行一次覆核週期。", action: "click" },
      { target: "agent-objective", title: "設定監察目標", body: "說明本次需要留意的變化。目標及工作區數量會傳送至已設定的規劃模型。", action: "change" },
      { target: "run-agent-cycle", title: "執行智能體週期", body: "模型會從可用工具中選擇。VeriGreen 會驗證圖譜結果，覆核決定仍由人員作出。", action: "click" },
      { target: "findings-tab", title: "檢視圖譜發現", body: "開啟發現，查看分類及連結來源的證據，再決定如何跟進。", action: "click" },
      { target: "first-evidence", fallbackTargets: ["first-evidence-reader"], title: "核對來源記錄", body: "開啟一項證據記錄查看原文，再用已標示的 PDF 閱讀器連結核對原始頁面版面。單憑缺少資料不足以判定漂綠。", action: "click" },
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
  const [anchorTarget, setAnchorTarget] = useState<string | null>(null);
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
    setAnchorTarget(null);
    onStepChange?.(next);
  }

  useLayoutEffect(() => {
    if (asking) return;
    let cancelled = false;
    let retryTimer: number | undefined;
    let retryCount = 0;
    let target: HTMLElement | null = null;
    let anchorName = "";
    let cleanupAction = () => {};
    let previousOutline = "";
    let previousOffset = "";
    let scrollAttempts = 0;
    const candidateNames = [current.target, ...(current.fallbackTargets ?? [])];

    const update = () => {
      if (!target || cancelled || !target.isConnected) return;
      const rect = target.getBoundingClientRect();
      const tooltip = tooltipRef.current?.getBoundingClientRect();
      if (!rect.width || !rect.height || !tooltip) return;
      const margin = 12;
      const maxLeft = Math.max(margin, window.innerWidth - tooltip.width - margin);
      const desiredLeft = rect.left + rect.width / 2 - tooltip.width / 2;
      const left = Math.max(margin, Math.min(maxLeft, desiredLeft));
      const gap = 16;
      // The card used to be pinned to the top margin whenever the space above
      // was too small. That covered the highlighted control and the page
      // header behind it. Keep the top boundary below the page header while it
      // is on screen, prefer the side below the control (so the card does not
      // sit over the section heading), and scroll by the exact shortfall when
      // the chosen side lacks room.
      const header = document.querySelector("header");
      const headerRect = header?.getBoundingClientRect();
      const topLimit = Math.max(margin, headerRect && headerRect.bottom > 0 ? Math.ceil(headerRect.bottom) + margin : margin);
      const spaceBelow = Math.floor(window.innerHeight - margin - (rect.bottom + gap));
      const spaceAbove = Math.floor(rect.top - gap - topLimit);
      const placement =
        spaceBelow >= tooltip.height || spaceAbove < tooltip.height ? "bottom" : "top";
      const available = placement === "bottom" ? spaceBelow : spaceAbove;
      if (available < tooltip.height && scrollAttempts < 4) {
        const shortfall = Math.ceil(tooltip.height - available) + 1;
        const before = window.scrollY;
        window.scrollBy({ top: placement === "bottom" ? shortfall : -shortfall, behavior: "instant" });
        scrollAttempts += 1;
        // The scroll listener re-measures against the new position.
        if (window.scrollY !== before) return;
      }
      const top = placement === "bottom"
        ? Math.min(window.innerHeight - tooltip.height - margin, rect.bottom + gap)
        : Math.max(topLimit, rect.top - tooltip.height - gap);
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

    const releaseTarget = () => {
      cleanupAction();
      cleanupAction = () => {};
      if (target) {
        target.style.outline = previousOutline;
        target.style.outlineOffset = previousOffset;
      }
      target = null;
    };

    const findCandidate = (): { element: HTMLElement; name: string } | null => {
      for (const name of candidateNames) {
        const element = document.querySelector<HTMLElement>(`[data-tour="${name}"]`);
        if (element) return { element, name };
      }
      return null;
    };

    const attach = (found: { element: HTMLElement; name: string }) => {
      releaseTarget();
      target = found.element;
      anchorName = found.name;
      scrollAttempts = 0;
      setAnchorTarget(anchorName);
      target.scrollIntoView({ block: "center", inline: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      previousOutline = target.style.outline;
      previousOffset = target.style.outlineOffset;
      target.style.outline = "3px solid var(--color-accent)";
      target.style.outlineOffset = "4px";
      setTargetReady(true);
      if (
        (anchorName === "asof-date" && target instanceof HTMLInputElement && target.value) ||
        (anchorName === "agent-objective" &&
          (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) &&
          target.value.trim()) ||
        (anchorName === "findings-tab" && target.getAttribute("aria-selected") === "true")
      ) {
        setActed(true);
      }
      const eventName = current.action === "change" ? "change" : "click";
      const markActed = () => {
        if (
          anchorName === "agent-objective" &&
          (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)
        ) {
          // A cleared objective is not a completed step, even though the
          // field already held the default text when this step opened.
          setActed(Boolean(target.value.trim()));
          return;
        }
        setActed(true);
      };
      target.addEventListener(eventName, markActed);
      if (current.action === "change") target.addEventListener("input", markActed);
      cleanupAction = () => {
        target?.removeEventListener(eventName, markActed);
        if (current.action === "change") target?.removeEventListener("input", markActed);
      };
      window.requestAnimationFrame(update);
      window.setTimeout(update, 180);
    };

    const findTarget = () => {
      if (cancelled) return;
      const found = findCandidate();
      if (!found && retryCount < 40) {
        retryCount += 1;
        retryTimer = window.setTimeout(findTarget, 50);
        return;
      }
      if (!found) return;
      attach(found);
    };

    // Some steps replace the view when their control is used (step 6 opens the
    // reader and unmounts the evidence card). Move the highlight to the next
    // fallback control, such as the PDF reader link, instead of leaving the
    // quote box pointing at a removed element.
    const syncAnchor = () => {
      if (cancelled || !target) return;
      if (target.isConnected) {
        update();
        return;
      }
      const found = findCandidate();
      if (found) attach(found);
    };

    findTarget();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    // Layout can change without a scroll/resize event (loading the sample
    // adds a bond card above the sidebar button). Keep the quote box anchored
    // to the real control while the step is active.
    const syncTimer = window.setInterval(syncAnchor, 120);
    return () => {
      cancelled = true;
      window.clearInterval(syncTimer);
      if (retryTimer) window.clearTimeout(retryTimer);
      releaseTarget();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [asking, current.action, current.target, current.fallbackTargets]);

  if (asking) {
    return (
      <section aria-labelledby="quick-guide-title" className="bg-surface-2">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 lg:px-6">
          <div className="flex flex-wrap items-baseline gap-x-3 text-sm">
            <h2 id="quick-guide-title" className="font-semibold">{copy.question}</h2>
            <p className="hidden text-muted md:block">{copy.intro}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" className="px-2 text-accent underline underline-offset-4" onClick={onStart}>{copy.yes}<ArrowRight size={15}/></Button>
            <Button variant="ghost" aria-label={copy.no} title={copy.no} className="w-11 px-0" onClick={onClose}><X size={18}/></Button>
          </div>
        </div>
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
      data-tour-anchor={anchorTarget ?? current.target}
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
          <p className="mt-2 text-sm leading-relaxed text-muted">{current.body}</p>
          <p className="mt-3 text-xs font-medium text-accent">
            {targetReady ? copy.actionHint : copy.targetMissing}
          </p>
        </div>
        <button type="button" onClick={onClose} className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label={copy.skip}>
          <X size={16} />
        </button>
      </div>
      <div className="relative mt-4 flex flex-wrap justify-end gap-2">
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
