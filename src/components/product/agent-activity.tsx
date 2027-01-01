import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/product";
import { agentCopy } from "./agent-copy";
import { localizedMetric, shortId } from "./local-values";
import type { AgentProgress } from "@/lib/product/agent-cycle";
import { agentReasonText, agentAttemptText } from "@/lib/product/agent-reasons";
import { translate, type Locale } from "./messages";

export { agentCopy, agentReasonText, agentAttemptText };
export { cycleAudit, runFeedbackCycle } from "@/lib/product/agent-cycle";
export type { AgentProgress };

export function AgentActivity({ cycle, locale, openPage, disabled }: {
  cycle: AgentProgress;
  locale: Locale;
  openPage: (id: string, page: number, quote?: string) => void;
  disabled: boolean;
}) {
  const text = agentCopy(locale);
  const t = (key: string) => translate(locale, key);
  const { inventory, steps } = cycle;
  const last = steps.at(-1);
  return (
    <div className="mt-4 text-sm [overflow-wrap:anywhere]" data-agent-activity data-agent-calls={cycle.calls}>
      <p className="font-semibold">{cycle.objective}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        {cycle.replayDate || t("Document review")} · {t("Documents")}: {inventory.documents} · {t("Claims")}: {inventory.claims} · {t("Evidence")}: {inventory.evidence} · {text.calls}: {cycle.calls}/5
      </p>
      <p role="status" aria-atomic="true" className="sr-only">
        {last && `${steps.length}/6 · ${text.names[last.tool]} · ${text.result(last)}`}
      </p>
      <ol className="mt-2 divide-y divide-line">
        {steps.map((step, i) => (
          <li
            key={`${i}-${step.tool}`}
            data-agent-tool={step.tool}
            data-agent-state={step.state}
            data-agent-stop={step.stop}
            data-agent-source={step.graph?.source}
            data-agent-request-id={step.graph?.requestId}
            data-agent-reason={step.reasonCode}
            data-agent-reason-source={step.reasonSource}
            data-agent-http-attempts={step.httpAttempts}
            className="flex gap-3 py-3"
          >
            <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold text-accent">
              {step.state === "active" ? <LoaderCircle size={14} className="motion-safe:animate-spin" /> : i + 1}
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <h4 className="font-semibold text-accent">{text.names[step.tool]}</h4>
              {step.reasonCode && <p className="text-xs leading-relaxed text-muted">{agentReasonText(locale, step)}</p>}
              {step.httpAttempts && <p className="text-xs text-muted">{agentAttemptText(locale, step)}</p>}
              <p data-agent-result className="whitespace-pre-line leading-relaxed">
                {step.stop && `${text.stop} · `}{text.result(step)}
              </p>
              {step.missingSnapshot && <p>{text.missingSnapshot}</p>}
              {!!step.details?.length && <p className="text-xs text-muted">{step.details.map((detail) => localizedMetric(locale, detail)).join(" · ")}</p>}
              {step.pages?.map((item) => (
                <div key={`${item.documentId}:${item.page}`}>
                  <Button className="max-w-full px-2" title={item.documentId} disabled={disabled} onClick={() => openPage(item.documentId, item.page, item.snippet)}>
                    {shortId(item.documentId)} · {text.page} {item.page}
                  </Button>
                  {item.snippet && <blockquote className="mt-1 border-l border-line pl-3 text-xs leading-relaxed text-muted">{item.snippet}</blockquote>}
                </div>
              ))}
              {step.stop && <p className="text-xs text-muted">{text.manual}</p>}
            </div>
          </li>
        ))}
      </ol>
      {steps.some(s => s.model || s.graph) && <details className="border-t border-line text-xs text-muted">
        <summary>{t("Audit trail")}</summary>
        {steps.map((s, i) => s.tool === "planning" ? null : <p className="mb-2" key={s.tool}>{i + 1}. {[
          s.model ? `${t("Agent planner")} · ${s.model}` : s.stop ? text.guard : undefined,
          s.tool !== "temporal_compare" && !s.stop && text.local, s.reasonCode, s.graph?.requestId, s.graph?.engineVersion,
        ].filter(Boolean).join(" · ")}</p>)}
      </details>}
    </div>
  );
}
