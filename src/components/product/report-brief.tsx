import { reportBrief } from "@/lib/product/report-brief";
import { instrumentLines } from "@/lib/product/report-audit";
import type { ReportRequest } from "@/lib/product/report";

export function ReportBrief({ request }: { request: ReportRequest }) {
  const { heading, lead, items } = reportBrief(request);
  return (
    <section data-report-brief className="min-w-0 rounded-lg border border-line bg-surface p-4 text-fg">
      <h3 className="text-lg font-medium">{heading}</h3>
      {instrumentLines(request).map(line => <p key={line} className="mt-1 wrap-anywhere text-sm tabular-nums">{line.replaceAll("`", "")}</p>)}
      <p className="mt-1 text-sm leading-relaxed text-muted">{lead}</p>
      {items.length > 0 && (
        <ul className="mt-3 space-y-3 text-sm leading-relaxed">
          {items.map(({ text, detail }, index) => (
            <li key={index} className="wrap-anywhere border-t border-line pt-3">
              <p className="font-medium">{text}</p>
              <p className="mt-1 text-xs leading-relaxed text-accent">{detail}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
