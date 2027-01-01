import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import type { emptyFilters } from "@/lib/product/library-filter";

// Only publish destinations which already have a working view.
export const sections = {
  overview: "overview", bonds: "bonds", documents: "documents", claims: "claims",
  reviews: "reviews", agent: "monitoring", findings: "findings", history: "history", monitor: "sll-esg",
  report: "reports", audit: "audit", export: "export", storage: "storage", data: "data", system: "system",
} as const;
export type View = keyof typeof sections;
export const destinations = {
  overview: 'Overview', bonds: 'Bonds & Watchlist', documents: 'Source documents', claims: 'Claims and sources', reviews: 'Items to review',
  agent: 'Monitor disclosures', findings: 'Findings & alerts', history: 'Compare past reviews', monitor: 'SLL & ESG',
  report: 'Reports', audit: 'Activity and decisions', export: 'Export evidence', storage: 'What’s saved here', data: 'Import or export records', system: 'Service availability',
} satisfies Record<View, string>;

export const groups: [string, View[]][] = [
  ['Workspace', ['overview','bonds']], ['Evidence', ['documents','claims','reviews']],
  ['Monitoring', ['agent','findings','history','monitor']], ['Reporting', ['report','audit','export']],
  ['Settings', ['storage','data','system']],
];

export function groupName(view: View) {
  return groups.find(([,items]) => items.includes(view))![0];
}
type Reader = {
  docId: string;
  pageNumber: number;
  returnView: View | null;
  citation: { documentId: string; page: number; quote?: string } | null;
};
type Scope = {
  bondId: string;
  query: string;
  filters: typeof emptyFilters;
  claimFilter: string;
  claimId: string;
  sourceId: string;
  reportAsOf: string;
  reportSelection: string[] | null;
  reportTitle: string;
};

/** Router history stores only section keys. Reader state lives in this tab, never in URLs. */
export function useDeskLocation(tenant: string, ready: boolean, home: boolean, view: View,
  reader: Reader | null, scope: Scope,
  change: (view: View | null, reader?: Reader, invalid?: boolean, scope?: Scope) => void) {
  const { history } = useRouter();
  const pages = useRef(new Map<string, { reader: Reader | null; scope: Scope }>());
  const current = useRef<string | null>(null);
  const traversal = useRef(0);
  const [appliedTraversal, setAppliedTraversal] = useState(0);
  const apply = useEffectEvent(change);
  const open = useEffectEvent(() => {
    const loc = history.location;
    const params = new URLSearchParams(loc.search);
    const key = params.get("section");
    const next = (Object.keys(sections) as View[]).find((item) => sections[item] === key);
    const entry = loc.state.__TSR_key ? pages.current.get(loc.state.__TSR_key) : undefined;
    const page = next === "documents" ? entry?.reader ?? undefined : undefined;
    current.current = next ? next + (page ? "/reader" : "") : "home";
    if (key !== null && !next) {
      params.delete("section");
      history.replace(loc.pathname + (params.size ? `?${params}` : "") + loc.hash);
    }
    // Batch the traversal marker with its desk state. A previous render's
    // passive effect can still be pending when Back or Forward fires.
    setAppliedTraversal(++traversal.current);
    apply(next ?? null, page, key !== null && !next, entry?.scope);
  });
  useEffect(() => {
    if (!ready) return;
    current.current = null;
    pages.current.clear();
    return history.subscribe(({ action }) => {
      if (action.type === "BACK" || action.type === "FORWARD" || action.type === "GO") open();
    });
    // `open` is a React Effect Event. Re-subscribing on render would erase the reader history.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, ready, tenant]);
  useEffect(() => {
    if (!ready) return;
    if (current.current === null) { open(); return; }
    // Never push the previous view over the newly selected history entry.
    if (appliedTraversal !== traversal.current) return;
    const target = home ? "home" : view + (reader ? "/reader" : "");
    if (target !== current.current) {
      const loc = history.location;
      const params = new URLSearchParams(loc.search);
      if (home) params.delete("section");
      else params.set("section", sections[view]);
      current.current = target;
      history.push(loc.pathname + (params.size ? `?${params}` : "") + loc.hash);
    }
    const key = history.location.state.__TSR_key;
    if (!home && key) pages.current.set(key, { reader, scope });
    // `open` reads the latest desk state via useEffectEvent, outside the reactive dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, ready, home, view, reader, scope, tenant, appliedTraversal]);
  return () => pages.current.clear();
}
