import { useLayoutEffect, useRef, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button, Field, Panel, Textarea, inputClass } from "@/components/ui/product";
import type { Claim, Workspace } from "@/lib/product/contracts";
import { nextReviewId } from "@/lib/product/reader";
import { translate, type Locale } from "./messages";
import { ReaderPage } from "./reader";
import type { useReviewSession } from "./reader-navigation";

const labels = {
  en: {
    previous: "Previous claim", next: "Next claim", choose: "Go to claim", source: "Cited page",
    advance: "Saving advances to the next pending claim.",
  },
  vi: {
    previous: "Thông tin trước", next: "Thông tin tiếp theo", choose: "Chọn thông tin", source: "Trang trích dẫn",
    advance: "Sau khi lưu, chuyển đến thông tin tiếp theo đang chờ rà soát.",
  },
  zh: {
    previous: "上一項披露", next: "下一項披露", choose: "選擇披露", source: "引文頁面",
    advance: "儲存後會移至下一項待覆核的披露。",
  },
};

export function ReviewQueue({ claims, pending, workspace, locale, disabled, session, onReview, children }: {
  claims: Claim[];
  pending: Claim[];
  workspace: Workspace;
  locale: Locale;
  disabled: boolean;
  session: ReturnType<typeof useReviewSession>;
  onReview: (event: FormEvent<HTMLFormElement>, claim: Claim) => Promise<void>;
  children: (claim: Claim) => ReactNode;
}) {
  const copy = labels[locale];
  const t = (key: string) => translate(locale, key);
  const navigation = useRef<HTMLSelectElement>(null);
  const navigating = useRef(false);
  useLayoutEffect(() => {
    if (disabled || !navigating.current) return;
    navigating.current = false;
    navigation.current?.focus({ preventScroll: true });
    navigation.current?.scrollIntoView({ block: "nearest" });
  }, [disabled, session.claimId, workspace.reviews]);
  const claim = claims.find((row) => row.id === session.claimId) ?? pending[0] ?? claims[0];
  if (!claim) return null;
  const index = claims.indexOf(claim);
  const next = nextReviewId(claims, pending, claim.id);
  const draft = session.drafts.get(claim.id);
  const sources = claim.evidenceIds.map((id) => workspace.evidence.find((row) => row.id === id)!);
  const source = sources.find((row) => row.id === session.sourceId) ?? sources[0];
  const doc = workspace.documents.find((row) => row.id === source.documentId)!;
  const page = doc.pages[source.page - 1];

  function move(id: string) {
    navigating.current = true;
    session.setClaimId(id);
    session.setSourceId("");
  }

  const form = (
    <form
      key={`${claim.id}:${workspace.reviews.length}`}
      className="mt-5 flex flex-col gap-4 border-t border-line pt-4"
      onSubmit={(event) => void onReview(event, claim)}
      onChange={(event) => {
        const data = new FormData(event.currentTarget);
        session.drafts.set(claim.id, { decision: String(data.get("decision") ?? ""), reason: String(data.get("reason") ?? "") });
      }}
      onReset={() => {
        // reviewClaim resets this form only after the storage commit succeeds.
        session.drafts.delete(claim.id);
        move(next);
      }}
    >
      <Field label={t("Review decision")}>
        <select name="decision" className={inputClass} required disabled={disabled} defaultValue={draft?.decision ?? ""}>
          <option value="" disabled>{t("Select a review decision")}</option>
          <option value="UNVERIFIED">{t("Unverified — insufficient evidence")}</option>
          <option value="SUPPORTED">{t("Supported by the cited evidence")}</option>
          <option value="CONTRADICTED">{t("Contradicted — comparable counter-evidence")}</option>
          <option value="OUTDATED">{t("Outdated — explicit correction or replacement (legacy)")}</option>
        </select>
      </Field>
      <Field
        label={t("Reason and source references")}
        hint={t("For contradiction or replacement, record the comparable sources and their locations.")}
      >
        <Textarea
          name="reason"
          disabled={disabled}
          required
          maxLength={5000}
          defaultValue={draft?.reason}
          placeholder={t("Explain what the evidence establishes and any remaining uncertainty.")}
        />
      </Field>
      <Button disabled={disabled} type="submit" className="self-start">
        <Check size={15} aria-hidden />{t("Record human review")}
      </Button>
      {next !== claim.id && <p className="text-xs text-muted">{copy.advance}</p>}
    </form>
  );

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <Button aria-label={copy.previous} className="px-3" disabled={disabled || index === 0} onClick={() => move(claims[index - 1].id)}>
          <ArrowLeft size={16} aria-hidden />
        </Button>
        <select
          ref={navigation}
          className={`${inputClass} flex-1 scroll-mt-4`}
          aria-label={copy.choose}
          value={claim.id}
          disabled={disabled}
          onChange={(event) => move(event.target.value)}
        >
          {claims.map((item, i) => (
            <option key={item.id} value={item.id}>{i + 1} / {claims.length} · {item.text.slice(0, 90)}</option>
          ))}
        </select>
        <Button aria-label={copy.next} className="px-3" disabled={disabled || index === claims.length - 1} onClick={() => move(claims[index + 1].id)}>
          <ArrowRight size={16} aria-hidden />
        </Button>
      </div>
      <div className="grid items-start gap-4 md:grid-cols-2" data-review-claim={claim.id}>
        <div className="min-w-0 break-words">{children(claim)}</div>
        <Panel className="min-w-0 md:sticky md:top-4 md:col-start-2 md:row-span-2 md:row-start-1">
          <p className="break-words text-sm font-medium" aria-live="polite">
            {doc.title} · {t("Page")} {page.number}
          </p>
          <p className="mt-1 text-sm text-muted">{t("Published")} · {doc.publicationDate ?? t("Date unknown")}</p>
          {sources.length > 1 && (
            <select
              aria-label={copy.source}
              className={`${inputClass} mt-2`}
              value={source.id}
              onChange={(event) => session.setSourceId(event.target.value)}
            >
              {sources.map((row) => (
                <option key={row.id} value={row.id}>{t("Page")} {row.page} · {row.quote.slice(0, 60)}</option>
              ))}
            </select>
          )}
          <ReaderPage preview doc={doc} page={page} quote={source.quote} locale={locale} />
        </Panel>
        <div className="min-w-0 px-5 md:col-start-1">{form}</div>
      </div>
    </div>
  );
}
