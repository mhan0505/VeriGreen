import { useEffect, useState } from "react";
import type { AnalysisFinding, Claim, ProductDocument, Workspace } from "@/lib/product/contracts";
import { evidenceStatus, evidenceText } from "@/lib/product/evidence-status";
import { loadPdf } from "@/lib/product/storage";
import type { Locale } from "./messages";

// Share one in-flight read across cards for the same document. A replacement
// workspace can reuse IDs; never reuse its predecessor's availability result.
const pdfReads = new WeakMap<ProductDocument, Promise<boolean>>();

function usePdfWarning(doc: ProductDocument | undefined, locale: Locale) {
  const [warning, setWarning] = useState<{ doc: ProductDocument; key: "missing" | "unavailable" }>();
  useEffect(() => {
    if (!doc || doc.pdfPath) return;
    let active = true;
    let read = pdfReads.get(doc);
    if (!read) {
      read = loadPdf(doc.id)
        .then((blob) => Boolean(blob?.size))
        .finally(() => pdfReads.delete(doc));
      pdfReads.set(doc, read);
    }
    read.then(
      (available) => {
        if (active) setWarning(available ? undefined : { doc, key: "missing" });
      },
      () => {
        if (active) setWarning({ doc, key: "unavailable" });
      },
    );
    return () => {
      active = false;
    };
  }, [doc]);
  return warning && warning.doc === doc ? evidenceText[locale][warning.key] : null;
}

export function EvidenceStatus({
  workspace,
  claim,
  locale,
  findings,
}: {
  workspace: Workspace;
  claim: Claim;
  locale: Locale;
  /** Only pass findings from a run applicable to this workspace and scope. */
  findings?: readonly AnalysisFinding[];
}) {
  const t = evidenceText[locale];
  const status = evidenceStatus(workspace, claim, locale, findings);
  const pdfWarning = usePdfWarning(status.document, locale);
  const multiple = status.citations.length > 1;
  const pages = new Map<number | undefined, typeof status.citations>();
  for (const row of status.citations) {
    const group = pages.get(row.page);
    if (group) group.push(row);
    else pages.set(row.page, [row]);
  }

  return (
    <div
      data-evidence-status={claim.id}
      className="mt-3 space-y-1.5 border-t border-line pt-3 text-xs leading-relaxed wrap-anywhere text-muted"
    >
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <span>
          {t.human}: <span className="font-medium text-fg">{status.reviewLabel}</span>
        </span>
        {multiple && <span>{t.local}: {status.summary}</span>}
        {pdfWarning && <strong className="text-amber-300">{pdfWarning}</strong>}
      </div>
      {[...pages].map(([page, rows]) => (
        <div key={page ?? "missing"} data-evidence-page={page}>
          <div className="flex flex-wrap gap-x-3">
            <span className="font-medium text-fg">{page ? t.page(page) : t.noPage}</span>
            <span>{rows[0].origin}</span>
          </div>
          {rows[0].ocrDetails && <p>{rows[0].ocrDetails}</p>}
          {rows.map((row) => (
            <p key={row.number} data-citation-id={row.id} data-quote-match={row.match}>
              {multiple && `${t.citation} ${row.number} · `}
              <span className={row.match === "MATCHED" ? undefined : "font-semibold text-amber-300"}>
                {row.g7Mismatch && `${t.local}: `}
                {row.check}
              </span>
              {` · ${t.freshness}: ${t[row.freshness]}`}
              {row.g7Mismatch && <strong className="text-amber-300"> {t.g7}</strong>}
            </p>
          ))}
        </div>
      ))}
    </div>
  );
}
