import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { BookOpen, MessageCircle, ShieldCheck, Sparkles, X } from "lucide-react";
import { Badge, Button, inputClass } from "@/components/ui/product";
import { GLOSSARY, glossaryAnswer } from "@/lib/product/glossary";
import {
  EXPLAIN_MAX_QUESTION,
  EXPLAIN_MAX_SELECTION,
  checkExplainScope,
  defaultExplainQuestion,
  refusalMessage,
  truncateExplainText,
  type ExplainLocale,
} from "@/lib/product/explain";
import { translate, type Locale } from "./messages";

type SelectionKind = "passage" | "quote" | "claim" | "finding";

type HelperSelection = {
  text: string;
  title: string;
  page: number | null;
  kind: SelectionKind;
};

type ServerInfo = { configured: boolean; model: string };

type ApiResult = {
  inScope?: boolean;
  answer?: string;
  source?: "model" | "gate";
  reason?: string;
  model?: string | null;
  usage?: { prompt?: number; completion?: number };
  cached?: boolean;
  message?: string;
};

type HelperAnswer = {
  source: "glossary" | "model" | "gate" | "unavailable" | "error";
  inScope: boolean;
  text: string;
  question: string;
  note?: string;
  model?: string | null;
  tokens?: number;
  cached?: boolean;
};

type Turn = { question: string; answer: string };

const SELECTION_KINDS: SelectionKind[] = ["passage", "quote", "claim", "finding"];

function textOf(node: Node): string {
  return node.textContent ?? "";
}

function explainableBlock(node: Node | null): HTMLElement | null {
  if (!node) return null;
  const element = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  return element?.closest<HTMLElement>("[data-explainable]") ?? null;
}

/**
 * Small corner helper for explaining a selected passage of the source text or
 * an evidence/claim quote. Hybrid by design: the bundled glossary answers
 * common green-bond terms at zero token cost on every deployment (including
 * the public demo), while the server route adds a bounded, scope-gated model
 * explanation only when a key is configured. It never writes to the
 * workspace, so claim, review and finding statuses are untouched.
 */
export function PassageHelper({
  locale,
  onDocumentAction,
  documentActionLabel,
}: {
  locale: Locale;
  /** Opens a document so its text becomes selectable (closes the panel first). */
  onDocumentAction?: () => void;
  documentActionLabel?: string;
}) {
  const t = (text: string) => translate(locale, text);
  const [open, setOpen] = useState(false);
  const [selectionVersion, setSelectionVersion] = useState(0);
  const openRef = useRef(false);
  const [selection, setSelection] = useState<HelperSelection | null>(null);
  const [server, setServer] = useState<ServerInfo | null>(null);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<HelperAnswer | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [pending, setPending] = useState(false);
  const seqRef = useRef(0);
  const answerRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // Return focus to the corner launcher after closing with Escape or the X.
  useEffect(() => {
    if (wasOpen.current && !open) launcherRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  // Bring a fresh answer into view inside the scrollable panel, especially on
  // short mobile viewports where the glossary list pushes it below the fold.
  useEffect(() => {
    if (answer) answerRef.current?.scrollIntoView({ block: "nearest" });
  }, [answer]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  // Escape closes the helper and returns focus to the corner button.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // Availability is fetched once, with a short timeout; failures or a hung
  // endpoint degrade to "glossary only" instead of leaving the helper stuck.
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5_000);
    fetch("/api/explain", { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((info: Partial<ServerInfo> | null) => {
        if (!active) return;
        setServer({
          configured: info?.configured === true,
          model: typeof info?.model === "string" ? info.model : "",
        });
      })
      .catch(() => {
        if (active) setServer({ configured: false, model: "" });
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  // Capture selections inside any [data-explainable] block: the PDF page
  // text, evidence quotes, claim statements and finding explanations.
  useEffect(() => {
    let timer: number | undefined;
    const readSelection = () => {
      const current = window.getSelection();
      if (!current || current.isCollapsed || !current.anchorNode || !current.focusNode) {
        if (!openRef.current) setSelection(null);
        return;
      }
      const raw = current.toString().replace(/\s+/g, " ").trim();
      if (raw.length < 8) return;
      const startBlock = explainableBlock(current.anchorNode);
      const endBlock = explainableBlock(current.focusNode);
      if (!startBlock || startBlock !== endBlock) return;
      const kindValue = startBlock.dataset.explainKind;
      const kind = SELECTION_KINDS.includes(kindValue as SelectionKind)
        ? (kindValue as SelectionKind)
        : "passage";
      const pageValue = Number(startBlock.dataset.explainPage);
      setSelection({
        text: truncateExplainText(raw, EXPLAIN_MAX_SELECTION),
        title: startBlock.dataset.explainTitle ?? "",
        page: Number.isFinite(pageValue) && pageValue > 0 ? pageValue : null,
        kind,
      });
    };
    const schedule = (event: Event) => {
      const target = event.target as Element | null;
      if (target?.closest?.("[data-passage-helper]")) return;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(readSelection, 0);
    };
    document.addEventListener("mouseup", schedule);
    document.addEventListener("keyup", schedule);
    document.addEventListener("touchend", schedule);
    return () => {
      if (timer) window.clearTimeout(timer);
      document.removeEventListener("mouseup", schedule);
      document.removeEventListener("keyup", schedule);
      document.removeEventListener("touchend", schedule);
    };
  }, [selectionVersion]);

  // A navigation away from the reader leaves a selection that is no longer on
  // screen, so drop it rather than offering to explain invisible text.
  useEffect(() => {
    const clear = () => setSelectionVersion((value) => value + 1);
    window.addEventListener("verigreen:document-opened", clear);
    return () => window.removeEventListener("verigreen:document-opened", clear);
  }, []);

  useEffect(() => setSelection(null), [selectionVersion]);

  const selectionKey = selection
    ? `${selection.kind}|${selection.title}|${selection.page ?? ""}|${selection.text}`
    : "";

  // A new selection or language starts a clean conversation.
  useEffect(() => {
    seqRef.current += 1;
    setAnswer(null);
    setTurns([]);
    setQuestion("");
    setPending(false);
  }, [selectionKey, locale]);

  const glossary = useMemo(
    () =>
      selection
        ? glossaryAnswer(selection.text, locale as ExplainLocale)
        : { matches: [], used: [], answer: "" },
    [selection, locale],
  );

  const chips = [t("What does this mean?"), t("Explain the terms"), t("Why does it matter?")];

  async function ask(rawQuestion: string, options: { glossaryShortcut?: boolean } = {}) {
    if (!selection || pending) return;
    const asked = (rawQuestion.trim() || defaultExplainQuestion(locale as ExplainLocale)).slice(
      0,
      EXPLAIN_MAX_QUESTION,
    );
    setQuestion(asked);
    const context = { title: selection.title, page: selection.page, kind: selection.kind };

    // 1. Shared deterministic gate: off-topic / unsafe / advice questions
    //    never reach the network or the model.
    const gate = checkExplainScope({
      passage: selection.text,
      question: asked,
      context,
      history: turns,
    });
    if (!gate.ok) {
      setPending(false);
      setAnswer({
        source: "gate",
        inScope: false,
        text: refusalMessage(locale as ExplainLocale, gate.reason),
        question: asked,
        note: t("Not sent to the model"),
      });
      return;
    }

    // 2. Quick chips are answered from the glossary at zero token cost when a
    //    term matches the selected passage.
    if (options.glossaryShortcut && glossary.used.length) {
      setPending(false);
      setAnswer({
        source: "glossary",
        inScope: true,
        text: glossary.answer,
        question: asked,
        note: t("Static glossary definition · 0 model calls"),
      });
      return;
    }

    // 3. No server key: explicit degradation, never pretend a model ran.
    const unavailable = () => {
      if (glossary.used.length) {
        setAnswer({
          source: "glossary",
          inScope: true,
          text: glossary.answer,
          question: asked,
          note: t("Glossary only — live AI explanation is not configured on this server."),
        });
      } else {
        setAnswer({
          source: "unavailable",
          inScope: false,
          text: t("No glossary term matched this passage. Live AI explanation is not configured on this server."),
          question: asked,
          note: t("Glossary only"),
        });
      }
    };
    if (!server?.configured) {
      setPending(false);
      unavailable();
      return;
    }

    // 4. One bounded request to the scoped server route.
    const seq = ++seqRef.current;
    setPending(true);
    setAnswer(null);
    try {
      const response = await fetch("/api/explain", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          passage: selection.text,
          question: asked,
          locale,
          context,
          history: turns.slice(-2),
        }),
      });
      const result = (await response.json().catch(() => null)) as ApiResult | null;
      if (seq !== seqRef.current) return;
      if (!response.ok) {
        if (response.status === 503) {
          setServer({ configured: false, model: "" });
          unavailable();
          return;
        }
        setAnswer({
          source: "error",
          inScope: false,
          text:
            result?.message ??
            t("The explanation service could not be reached. Nothing in the workspace was changed."),
          question: asked,
        });
        return;
      }
      if (!result || typeof result.answer !== "string") {
        setAnswer({
          source: "error",
          inScope: false,
          text: t("The explanation service could not be reached. Nothing in the workspace was changed."),
          question: asked,
        });
        return;
      }
      const inScope = result.inScope !== false;
      const fromModel = result.source === "model";
      setAnswer({
        source: result.source === "gate" ? "gate" : "model",
        inScope,
        text: result.answer,
        question: asked,
        note: inScope
          ? t("Grounded only in the selected passage · Does not change any claim, review or finding status.")
          : fromModel
            ? result.reason === "MODEL_OUT_OF_SCOPE"
              ? t("Model declined: outside the selected passage")
              : t("Reply discarded by the output check")
            : t("Not sent to the model"),
        model: result.model ?? null,
        tokens: (result.usage?.prompt ?? 0) + (result.usage?.completion ?? 0),
        cached: result.cached === true,
      });
      if (inScope && fromModel) {
        setTurns((previous) => [...previous, { question: asked, answer: result.answer as string }].slice(-2));
      }
    } catch {
      if (seq !== seqRef.current) return;
      setAnswer({
        source: "error",
        inScope: false,
        text: t("The explanation service could not be reached. Nothing in the workspace was changed."),
        question: asked,
      });
    } finally {
      if (seq === seqRef.current) setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selection) {
      setAnswer({
        source: "gate",
        inScope: false,
        text: t("Select a passage in the PDF text or a claim/evidence quote, then ask what it means."),
        question: "",
        note: t("Not sent to the model"),
      });
      return;
    }
    void ask(question);
  }

  if (!open) {
    return (
      <button
        ref={launcherRef}
        type="button"
        data-passage-helper
        data-helper-ready={selection ? "true" : "false"}
        aria-label={selection ? t("Explain selection") : t("Passage helper")}
        aria-expanded="false"
        onClick={() => setOpen(true)}
        className={`fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-40 inline-flex min-h-11 max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold shadow-2xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
          selection
            ? "border-accent bg-accent text-accent-fg ring-2 ring-accent/40 ring-offset-2 ring-offset-bg hover:opacity-90"
            : "border-line bg-surface text-fg hover:bg-surface-2"
        }`}
      >
        {selection ? <Sparkles size={16} className="shrink-0" /> : <MessageCircle size={16} className="shrink-0" />}
        <span className="truncate">{selection ? t("Explain selection") : t("Passage helper")}</span>
      </button>
    );
  }

  return (
    <aside
      data-passage-helper
      role="dialog"
      aria-modal="false"
      aria-label={t("Passage helper")}
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(0.5rem,env(safe-area-inset-right))] z-40 flex max-h-[min(40rem,calc(100dvh-2rem-env(safe-area-inset-bottom)))] w-[min(24rem,calc(100vw-1rem))] flex-col overflow-hidden rounded-xl border border-line bg-surface text-fg shadow-2xl sm:right-[max(1rem,env(safe-area-inset-right))] sm:w-[min(24rem,calc(100vw-2rem))]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-line p-4">
        <div className="min-w-0 flex items-start gap-2">
          <MessageCircle size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
          <div className="min-w-0">
          <h2 className="font-semibold text-fg">{t("Passage helper")}</h2>
          <p className="mt-1 text-xs text-muted" data-helper-availability>
            {server === null
              ? t("Checking helper availability.")
              : server.configured
                ? t("Glossary + scoped AI")
                : t("Glossary only")}
          </p>
          </div>
        </div>
        <button
          type="button"
          aria-label={t("Close passage helper")}
          onClick={() => setOpen(false)}
          className="inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
        >
          <X size={16} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {selection ? (
          <>
            <p className="text-xs font-medium uppercase tracking-wider text-muted">{t("Selected passage")}</p>
            <blockquote
              data-helper-selection
              className="mt-2 max-h-28 overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-line bg-bg p-3 text-xs leading-relaxed text-muted"
            >
              {selection.text}
            </blockquote>
            <p className="mt-1 break-words text-xs text-muted">
              {selection.title}
              {selection.page ? ` · p.${selection.page}` : ""}
            </p>

            <section className="mt-4" aria-label={t("Green-bond glossary")}>
              <p className="text-xs font-medium uppercase tracking-wider text-muted">
                {t("Green-bond glossary")}
              </p>
              {glossary.used.length ? (
                <div className="mt-2 flex flex-col gap-2">
                  {glossary.used.map((entry) => (
                    <div
                      key={entry.id}
                      data-glossary-entry={entry.id}
                      className="rounded-md border border-line bg-surface-2 p-3 text-xs"
                    >
                      <p className="font-medium text-fg">{entry.title[locale]}</p>
                      <p className="mt-1 leading-relaxed text-muted">{entry.short[locale]}</p>
                      <p className="mt-1 leading-relaxed text-muted">
                        <span className="text-fg">{t("Why it matters:")}</span> {entry.why[locale]}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-muted">{t("No glossary term matched this passage.")}</p>
              )}
              <details className="mt-1 text-xs text-muted">
                <summary className="flex min-h-11 cursor-pointer items-center gap-1.5 py-3">
                  <BookOpen size={13} />
                  {t("Browse green-bond glossary")} ({GLOSSARY.length})
                </summary>
                <ul className="space-y-2">
                  {GLOSSARY.map((entry) => (
                    <li key={entry.id}>
                      <span className="text-fg">{entry.title[locale]}</span> — {entry.short[locale]}
                    </li>
                  ))}
                </ul>
              </details>
            </section>

            <div className="mt-3 flex flex-wrap gap-2">
              {chips.map((chip) => (
                <Button
                  key={chip}
                  variant="ghost"
                  className="h-auto min-h-9 border border-line px-2.5 py-1.5 text-xs"
                  data-helper-chip={chip}
                  disabled={pending || server === null}
                  onClick={() => void ask(chip, { glossaryShortcut: true })}
                >
                  {chip}
                </Button>
              ))}
            </div>
          </>
        ) : (
          <div data-helper-empty className="space-y-3">
            <p className="text-sm text-muted">
              {t("Select a passage in the PDF text or a claim/evidence quote, then ask what it means.")}
            </p>
            <ol className="space-y-1.5 text-xs text-muted">
              <li>1 · {t("Open a document with “Read document” (or a claim/quote).")}</li>
              <li>2 · {t("Drag over a sentence to select it.")}</li>
              <li>3 · {t("The corner button turns amber: click “Explain selection”.")}</li>
            </ol>
            {onDocumentAction && (
              <Button
                variant="ghost"
                data-helper-open-document
                className="h-auto min-h-9 border border-line px-2.5 py-1.5 text-xs"
                onClick={() => {
                  setOpen(false);
                  onDocumentAction();
                }}
              >
                <BookOpen size={13} />
                {documentActionLabel ?? t("Open a source document")}
              </Button>
            )}
          </div>
        )}

        {pending && (
          <p role="status" data-helper-pending className="mt-4 text-xs text-muted">
            {t("Checking scope and requesting one bounded explanation.")}
          </p>
        )}

        {answer && (
          <div
            ref={answerRef}
            data-helper-answer
            data-helper-source={answer.source}
            data-helper-in-scope={String(answer.inScope)}
            data-helper-cached={answer.cached ? "true" : "false"}
            role="status"
            aria-live="polite"
            className="mt-4 rounded-md border border-line bg-bg p-3"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge accent={answer.inScope}>
                {answer.source === "glossary"
                  ? t("Glossary explanation")
                  : answer.source === "model" && answer.inScope
                    ? t("Scoped AI explanation")
                    : t("Not sent to the model")}
              </Badge>
              {answer.cached && <Badge>{t("Cached — no new model call")}</Badge>}
            </div>
            <p data-helper-answer-text className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">
              {answer.text}
            </p>
            {answer.note && <p className="mt-2 text-xs text-muted">{answer.note}</p>}
            {answer.source === "model" && answer.inScope && (
              <p className="mt-1 break-all text-xs text-muted">
                {answer.model} · {answer.tokens ?? 0} tokens
              </p>
            )}
            {answer.source === "glossary" &&
              server?.configured &&
              answer.inScope &&
              selection && (
                <Button
                  variant="ghost"
                  className="mt-2 h-auto min-h-9 border border-line px-2.5 py-1.5 text-xs"
                  disabled={pending}
                  onClick={() => void ask(answer.question, { glossaryShortcut: false })}
                >
                  <Sparkles size={13} />
                  {t("Ask the model for a scoped explanation")}
                </Button>
              )}
          </div>
        )}
      </div>

      <form className="border-t border-line p-4" onSubmit={submit}>
        <label className="sr-only" htmlFor="passage-helper-question">
          {t("Question about the selected passage")}
        </label>
        <div className="flex gap-2">
          <input
            id="passage-helper-question"
            data-helper-question
            className={inputClass}
            maxLength={EXPLAIN_MAX_QUESTION}
            placeholder={t("Ask about only this passage…")}
            value={question}
            disabled={!selection || pending}
            onChange={(event) => setQuestion(event.target.value)}
          />
          <Button
            type="button"
            variant="primary"
            className="px-3"
            aria-disabled={!selection || pending || server === null}
            onClick={() => {
              if (pending || server === null) return;
              const next = question.trim() || (selection ? defaultExplainQuestion(locale as ExplainLocale) : "");
              if (!next) {
                // Nothing selected yet: tell the user what to do instead of staying silent.
                setAnswer({
                  source: "gate",
                  inScope: false,
                  text: t("Select a passage in the PDF text or a claim/evidence quote, then ask what it means."),
                  question: "",
                  note: t("Not sent to the model"),
                });
                return;
              }
              void ask(next);
            }}
          >
            {t("Explain")}
          </Button>
        </div>
        <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
          <ShieldCheck size={13} className="mt-0.5 shrink-0" />
          {t("Explanations are a reading aid only. They never change claim, review or finding statuses.")}
        </p>
      </form>
    </aside>
  );
}
