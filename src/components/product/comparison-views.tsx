import { Button, Badge, InfoTip } from '../ui/product';
import type { Workspace } from '@/lib/product/contracts';
import type { AnalysisRecord } from '@/lib/product/storage';
import { comparisonScope, comparisonTime, exampleDates, previousComparison, savedDate, signalChanges, type Comparison } from '@/lib/product/comparisons';
import { findingState } from '@/lib/product/analysis';
import { evidenceText } from '@/lib/product/evidence-status';
import { translate, type Locale } from './messages';
import { findingTopic } from './finding-topic';
import { shortId } from './local-values';
import { T2Update } from './t2-update';

export type Attempt = { state: 'running' | 'failed' | 'declined'; date: string };

export function AttemptStatus({ attempt, locale }: { attempt: Attempt | null; locale: Locale }) {
  if (!attempt) return null;
  const t = (key: string) => translate(locale, key);
  return <p role="status" data-comparison-state={attempt.state} className="my-2 text-sm font-medium">
    {attempt.date || t('Document review')} · {t(attempt.state === 'running' ? 'Running graph analysis…' : attempt.state === 'declined'
      ? 'No permission granted. Nothing was sent.' : 'Comparison failed. Retry or review the evidence manually.')}
  </p>;
}

function cutoffLabel(date: string | null | undefined, t: (key: string) => string) {
  return date === undefined ? t('Date unknown') : date || t('Document review');
}

function inventory(documents: number, claims: number, t: (key: string) => string) {
  return `${documents} ${t(documents === 1 ? 'document' : 'documents')} · ${claims} ${t(claims === 1 ? 'claim' : 'claims')}`;
}

export function ComparisonOverview({ locale, latest, workspace, records, attempt, open, disabled, cutoff, history, run, add, sample }: {
  locale: Locale; latest: Comparison | null; workspace: Workspace; records: AnalysisRecord[];
  attempt: Attempt | null; open: () => void; disabled: boolean; cutoff: string;
  history: () => void; run: () => void; add: () => void; sample: () => void;
}) {
  const t = (key: string) => translate(locale, key);
  const previous = latest && !latest.stale && previousComparison(records, latest.recordId);
  const delta = latest && previous && signalChanges(latest.result, previous.result);
  const alerts = latest?.result.findings.filter(row => findingState(workspace, row).alertDecision !== 'NO') ?? [];
  const scope = comparisonScope(workspace, cutoff);
  return <section data-comparison-overview className="space-y-4 pb-6 text-sm leading-relaxed">
    <AttemptStatus attempt={attempt} locale={locale} />
    {latest ? <div data-last-comparison className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-2xl font-semibold">{t('Latest successful comparison')}</h3>
        {latest.stale && <Badge tone="warning">{t('Stale')}</Badge>}
      </div>
      <dl className="grid gap-3 tabular-nums sm:grid-cols-2 lg:grid-cols-4">
        {[[t('Publication cutoff'), cutoffLabel(latest.date, t)], [t('Run time'), comparisonTime(latest.at)],
          [t('Sources in scope'), inventory(latest.documents, latest.claims, t)],
          [t('Findings source'), t(latest.source === 'http' ? 'live graph service' : 'approved replay file')]].map(([key, value]) =>
          <div key={key}><dt className="text-muted">{key}</dt><dd className="font-medium">{value}</dd></div>)}
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-3 bg-bg px-4 py-3">
        <p className="min-w-0 flex-1 basis-56 text-base font-medium">
          {latest.stale ? t('Workspace changed since this analysis — re-run to refresh, or clear it.') :
            !latest.result.findings.length ? t('No findings in this analysis result.') : alerts.length ?
            `${t('Open alerts')}: ${alerts.length} · ${alerts.map(item => findingTopic(item.id, locale)).join(', ')}` : t('No alert')}
        </p>
        <Button disabled={disabled} variant={latest.stale ? 'secondary' : 'primary'} onClick={open}>{t('Open findings')}</Button>
      </div>
      {!latest.stale && <p className="text-muted" data-signal-change>{delta && previous
        ? `${t('Machine signals since')} ${comparisonTime(previous.at)} · ${t('New signals')}: ${delta.added} · ${t('Changed signals')}: ${delta.changed} · ${t('No longer present')}: ${delta.absent}`
        : t('No matching earlier run')}</p>}
    </div> : !attempt && <h3 className="font-display text-2xl font-semibold">{t(workspace.documents.length ? 'No comparison for these records yet' : 'Waiting for sources')}</h3>}
    {workspace.documents.length ? <>
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <p className="mr-auto"><strong>{t('Next comparison')}</strong> · {cutoff || t('Document review')}<br />
          {inventory(scope.included.size, scope.claims.length, t)} · {t('Documents excluded')}: {scope.excluded}</p>
        <Button variant="ghost" onClick={history}>{t('Historical comparison')}</Button>
        <Button variant={!latest || latest.stale || attempt?.state === 'failed' ? 'primary' : 'secondary'} disabled={disabled || !scope.included.size} onClick={run}>{t('Run analysis')}</Button>
      </div>
      <p className="max-w-prose text-muted">{t('This comparison covers the whole workspace. It uses cited pages and metadata, excluding PDFs and review decisions.')}</p>
    </> : <div className="flex flex-wrap gap-2"><Button variant="primary" disabled={disabled} onClick={add}>{t('Add my bond and source')}</Button><Button disabled={disabled} onClick={sample}>{t('Explore AAHK example')}</Button></div>}
  </section>;
}

export function HistoricalScope({ locale, workspace, cutoff, choose, disabled, read }: {
  locale: Locale; workspace: Workspace; cutoff: string; choose: (date: string) => void;
  disabled: boolean; read: (id: string, page: number, quote?: string) => void;
}) {
  const t = (key: string) => translate(locale, key);
  const { included, claims, excluded } = comparisonScope(workspace, cutoff);
  const docs = [...workspace.documents].sort((a, b) => (a.publicationDate ?? 'Z').localeCompare(b.publicationDate ?? 'Z'));
  return <section className="space-y-4 text-sm" data-historical-scope>
    {docs.some(doc => doc.origin === 'PINNED_PILOT') && <div className="flex flex-wrap items-center gap-2">
      <span className="text-muted">{t('AAHK example dates')}</span>
      {exampleDates.map(day => <Button key={day} variant="ghost" data-example-cutoff={day} aria-pressed={day === cutoff} disabled={disabled} onClick={() => choose(day)} className="tabular-nums aria-pressed:bg-bg aria-pressed:text-accent">{day}</Button>)}
    </div>}
    <p className="text-base font-medium tabular-nums" data-included={included.size} data-excluded={excluded} data-eligible-claims={claims.length}>
      {t('Sources in scope')}: {inventory(included.size, claims.length, t)} · {t('Documents excluded')}: {excluded}
    </p>
    <p className="max-w-prose text-muted">{t('This comparison covers the whole workspace. It uses cited pages and metadata, excluding PDFs and review decisions.')} {cutoff && t('Current decisions are shown separately. Only sources published by the cutoff enter the comparison.')}</p>
    <ol className="divide-y divide-line">
      {docs.map(doc => {
        const eligible = included.has(doc.id);
        const rows = claims.filter(claim => claim.documentId === doc.id);
        const source = workspace.evidence.find(item => item.documentId === doc.id);
        return <li key={doc.id} className="py-3" data-history-source={doc.id} data-in-scope={eligible}>
          <div className="grid items-start gap-x-4 gap-y-1 md:grid-cols-[8rem_minmax(0,1fr)_auto]">
            <div><span className="block text-muted">{t('Published')}</span><span className="tabular-nums">{doc.publicationDate ?? t('Date unknown')}</span></div>
            <div><h4 translate="no" className="break-words text-base font-medium">{doc.title}</h4>
              {eligible ? <p className="text-muted">{t('Observation date')}: {[...new Set(rows.map(row => row.eventDate ?? t('Date unknown')))].join(', ') || '—'}</p> : <p>{t('Outside comparison')}</p>}
            </div>
            <Button variant="ghost" className="justify-self-start px-0 text-accent" onClick={() => read(doc.id, source?.page ?? 1, source?.quote)}>{t('Read document')}</Button>
          </div>
          {!!rows.length && <details className="md:ml-36"><summary className="cursor-pointer py-3 text-accent">{rows.length} {t(rows.length === 1 ? 'claim' : 'claims')} · {t('Current decisions')}</summary>
            {rows.map(row => {
              const reviews = workspace.reviews.filter(review => review.claimId === row.id);
              const quote = workspace.evidence.find(item => row.evidenceIds.includes(item.id));
              return <div key={row.id} className="border-l border-line pl-3 pb-3">
                <button className="min-h-11 text-left text-accent underline" onClick={() => read(doc.id, quote?.page ?? 1, quote?.quote)}>{shortId(row.id)} · {row.eventDate ?? t('Date unknown')} · <span translate="no">{row.metricName || row.text}</span></button>
                {!reviews.length && <p>{t('No human decision yet')}</p>}
                {reviews.map(review => <p key={review.id}>{review.findingId || shortId(row.id)} · {comparisonTime(review.reviewedAt)} · {evidenceText[locale][review.decision]}</p>)}
              </div>;
            })}
          </details>}
        </li>;
      })}
    </ol>
    <T2Update locale={locale} />
  </section>;
}

export function SavedResults({ records, locale, selected, disabled, locked, load, remove }: {
  records: AnalysisRecord[]; locale: Locale; selected?: string; disabled: boolean; locked: boolean;
  load: (record: AnalysisRecord) => void; remove: (record: AnalysisRecord) => void;
}) {
  const t = (key: string) => translate(locale, key);
  if (!records.length) return null;
  return <details className="mb-2 text-sm">
    <summary className="flex min-h-11 cursor-pointer items-center gap-1 py-3 text-muted">
      {t('Saved analysis history')} · {records.length}
      <InfoTip label={t('Saved analysis history help')} className="-my-2">
        {t('Only matching source data can be loaded. The five most recent saved runs are shown.')}
      </InfoTip>
    </summary>
    <ul className="divide-y divide-line">{records.map(record => <li key={record.resultId} className="flex flex-wrap items-center gap-2 py-2">
      <p className="mr-auto basis-80 grow tabular-nums"><strong>{cutoffLabel(savedDate(record), t)}</strong> · {t(record.source === 'http' ? 'live graph service' : 'approved replay file')} {record.result.engine?.version} · {record.result.findings.length} {t(record.result.findings.length === 1 ? 'finding' : 'findings')}
        <span className="block text-muted">{t('Run time')}: {comparisonTime(record.at)} {selected === record.resultId && ` · ${t('Selected result')}`}</span></p>
      <Button variant="ghost" disabled={disabled || locked || record.resultId === selected} onClick={() => load(record)}>{t('Load')}</Button>
      <Button variant="ghost" disabled={disabled || locked} onClick={() => remove(record)}>{t('Delete')}</Button>
    </li>)}</ul>
  </details>;
}
