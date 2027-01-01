import type { ProductDocument, Workspace } from "./contracts.ts";

export const emptyFilters = {
  type: "" as "" | ProductDocument["type"],
  from: "",
  to: "",
  unknownDate: false,
  // null selects all periods; an empty string selects an unrecorded period.
  period: null as string | null,
  text: "" as "" | "none" | "partial" | "full",
};

export function filterDocuments(
  documents: Workspace["documents"],
  filters: typeof emptyFilters,
): Workspace["documents"] {
  const { type, from, to, unknownDate, period, text } = filters;
  return documents.filter((doc) => {
    if (type && doc.type !== type) return false;
    if (period !== null && doc.reportingPeriod.trim() !== period) return false;

    // Workspace and native date inputs both use calendar days in YYYY-MM-DD form.
    const date = doc.publicationDate;
    if (unknownDate) {
      if (date !== null) return false;
    } else if (from || to) {
      if (date === null || (from && date < from) || (to && date > to)) return false;
    }

    if (!text) return true;
    const hasText = doc.pages.some((page) => page.text.trim());
    if (text === "none") return !hasText;
    if (!hasText) return false;
    const hasBlank = doc.pages.some((page) => !page.text.trim());
    return text === "partial" ? hasBlank : !hasBlank;
  });
}
