import { useEffect, useLayoutEffect, useRef, useState } from "react";

// Keep notes in memory while the full reader replaces the review queue.
export function useReviewSession(tenant: string) {
  const [claimId, setClaimId] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [drafts] = useState(() => new Map<string, { decision: string; reason: string }>());
  useEffect(() => () => drafts.clear(), [drafts, tenant]);
  return { claimId, setClaimId, sourceId, setSourceId, drafts };
}

const panelSelector = '[role="tabpanel"][data-state="active"], [data-audit-panel]';
const cardSelector = "[data-finding-id], [data-reader-claim]";

function captureOrigin(button: HTMLElement | null) {
  const panel = button?.closest(panelSelector);
  const card = button?.closest<HTMLElement>(cardSelector);
  const scope = card ?? panel;
  return {
    finding: card?.dataset.findingId,
    claim: card?.dataset.readerClaim,
    index: scope && button ? Array.from(scope.querySelectorAll<HTMLElement>("button")).indexOf(button) : -1,
    expanded: Array.from(panel?.querySelectorAll("details") ?? [], (item) => item.open),
    top: button?.getBoundingClientRect().top,
    x: window.scrollX,
    y: window.scrollY,
  };
}

function restoreOrigin(origin: ReturnType<typeof captureOrigin>) {
  const panel = document.querySelector<HTMLElement>(panelSelector);
  panel?.querySelectorAll("details").forEach((item, i) => {
    if (origin.expanded[i]) item.open = true;
  });
  const card = Array.from(panel?.querySelectorAll<HTMLElement>(cardSelector) ?? []).find((item) =>
    origin.finding ? item.dataset.findingId === origin.finding : item.dataset.readerClaim === origin.claim,
  );
  const scope = origin.finding || origin.claim ? card : panel;
  const button = scope?.querySelectorAll("button")[origin.index];
  button?.focus({ preventScroll: true });
  // Keep the invoking control in place even if the header reflowed while away.
  const y = button && origin.top !== undefined
    ? window.scrollY + button.getBoundingClientRect().top - origin.top
    : origin.y;
  window.scrollTo(origin.x, y);
}

/** The reader replaces the entire tab tree, so DOM refs alone cannot restore focus. */
export function useReaderNavigation(reading: boolean) {
  const clicked = useRef<HTMLElement | null>(null);
  const origin = useRef<ReturnType<typeof captureOrigin> | null>(null);
  const returning = useRef(false);

  useEffect(() => {
    // A pointer click does not necessarily focus the button (notably Safari).
    const rememberButton = (event: MouseEvent) => {
      clicked.current = event.target instanceof Element ? event.target.closest("button") : null;
      // A microtask can run between capture and React's delegated click.
      window.setTimeout(() => { clicked.current = null; }, 0);
    };
    document.addEventListener("click", rememberButton, true);
    return () => document.removeEventListener("click", rememberButton, true);
  }, []);

  useLayoutEffect(() => {
    if (reading || !returning.current) return;
    returning.current = false;
    if (origin.current) restoreOrigin(origin.current);
    origin.current = null;
  }, [reading]);

  return {
    remember() {
      if (!reading) origin.current = captureOrigin(clicked.current ?? document.activeElement?.closest("button") ?? null);
    },
    restore() { returning.current = true; },
  };
}
