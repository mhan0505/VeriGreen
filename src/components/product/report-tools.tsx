import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/product';
import { reportText } from '@/lib/product/report-locales';
import type { reportScope } from '@/lib/product/report-scope';
import { listReports, restoreWithin, type ReportRecord } from '@/lib/product/storage';
import { comparisonTime } from '@/lib/product/comparisons';
import { translate, type Locale } from './messages';
import { printReport } from './print-report';

export function ReportScopePanel({locale,scope,bond,query,markdown,download,open,disabled}: {
  locale:Locale;scope:ReturnType<typeof reportScope>;bond?:string;query:string;markdown?:string;
  download:(name:string,content:string,type:string)=>void;open:(target:'report'|'export'|'data'|'audit'|'findings'|'monitor')=>void;disabled:boolean;
}) {
  const t = (key:string) => translate(locale,key);
  const labels = reportText[locale];
  const {selected,eligible,cutoff,graph,findings} = scope;
  const excluded = (graph.analysis?.totalFindings ?? findings.length) - findings.length;
  return <section data-report-scope className="space-y-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-display text-xl font-semibold">{t('Report scope')}</h3>
      {markdown===undefined ? <Button data-preview-export onClick={()=>open('export')}>{t('Preview export')}</Button>
        : <Button onClick={()=>open('report')}>{t('Change selection')}</Button>}
    </div>
    <dl className="grid gap-3 bg-bg p-4 sm:grid-cols-2">
      {[[t('Bonds & Watchlist'),bond || t('All bonds')],[t('Search'),query.trim() || t('No search filter')],
        [labels.cutoff,cutoff || labels.allDates],[labels.evidence,`${labels.selection(selected.length,eligible.length)} · ${t('Citations:')} ${new Set(selected.flatMap(c=>c.evidenceIds)).size}`]]
        .map(([label,value])=><div key={label}><dt className="text-muted">{label}</dt><dd className="font-medium tabular-nums">{value}</dd></div>)}
    </dl>
    {markdown!==undefined && <>
      <p data-export-state={scope.state} role="status">{graph.analysis && `${labels.findings}: ${findings.length}${excluded ? ` · ${t('Outside the selection')}: ${excluded}`:''}. `}{labels[scope.state]}</p>
      {selected.length ? <>
        <p className="max-w-3xl text-muted">{t('Local export includes original quotes and reviewer notes. Check the text before sharing. Printing opens the browser dialog.')}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" data-export-markdown disabled={disabled} onClick={()=>download('sentinel-disclosure-review.md',markdown,'text/markdown')}>{t('Export Markdown')}</Button>
          <Button data-export-print disabled={disabled} onClick={()=>printReport(markdown,locale)}>{t('Print / Save PDF')}</Button>
        </div>
        <details><summary className="cursor-pointer py-3 font-semibold text-accent">{t('Preview export')}</summary>
          <pre data-export-preview tabIndex={0} className="max-h-[60dvh] overflow-auto whitespace-pre-wrap bg-bg p-4 font-sans leading-relaxed">{markdown}</pre>
        </details>
      </> : <p>{t('No eligible claims. Check the date, search and selection in Reports.')}</p>}
      <h3 className="pt-3 text-base font-semibold">{t('Other files')}</h3>
      <p>{t('JSON includes page text and decisions for all bonds. PDFs, analysis runs, audit logs, reports and SLL records are separate.')}</p>
      <p>{t('Download open questions from Findings. Review the separate cutoff for SLL & ESG before exporting.')}</p>
      <div className="flex flex-wrap gap-2">{([['data','Data import / export'],['audit','Audit trail'],['findings','Findings'],['monitor','SLL & ESG']] as const)
        .map(([key,label])=><Button key={key} variant="ghost" className="text-accent" onClick={()=>open(key)}>{t(label)}</Button>)}</div>
    </>}
  </section>;
}

function readable(row: ReportRecord) {
  return !!row && [row.reportId,row.title,row.at,row.inputHash,row.markdown].every(v=>typeof v==='string') &&
    !!row.markdown.trim() && Number.isFinite(Date.parse(row.at)) && Array.isArray(row.claimIds) &&
    (row.locale===undefined || ['en','vi','zh'].includes(row.locale)) &&
    (!row.findingIds || Array.isArray(row.findingIds)) && [row.promptVersion,row.engineVersion,row.model].every(v=>v==null || typeof v==='string');
}

export function SavedReports({locale,revision,download}: {locale:Locale;revision:number;download:(name:string,content:string,type:string)=>void}) {
  const t = (key:string) => translate(locale,key);
  const [rows,setRows] = useState<ReportRecord[]>([]);
  const [retry,setRetry] = useState(0);
  const [problem,setProblem] = useState(false);
  const [limit,setLimit] = useState(15);
  useEffect(()=>{
    let active=true;
    restoreWithin(listReports(Infinity)).then(all=>{
      if (!active) return;
      const valid=all.filter(readable);
      setRows(valid); setProblem(valid.length!==all.length);
    }).catch(()=>{if(active) setProblem(true);});
    return ()=>{active=false;};
  },[revision,retry]);
  if (!rows.length && !problem) return null;
  return <section className="space-y-3 py-4 text-sm" data-saved-reports>
    <h3 className="text-lg font-semibold">{t('Saved report snapshots')}</h3>
    <p className="text-muted">{t('Saved copy from this browser. It may belong to an earlier workspace. Current filters do not change it.')}</p>
    {problem && <div role="alert">{t('Some saved reports could not be read. The original records are unchanged.')} <Button onClick={()=>setRetry(n=>n+1)}>{t('Retry loading reports')}</Button></div>}
    {rows.slice(0,limit).map(record=><details key={record.reportId} className="border-b border-line pb-2">
      <summary className="cursor-pointer py-2"><strong>{record.title}</strong> · {comparisonTime(record.at)}
        <span className="block py-1 text-muted">{record.model ?? t('unknown model')} · {record.promptVersion} · {record.claimIds.length} {t('claims')} · {record.analysisRequestId ? record.findingIds?.length ?? '—' : '—'} {t('findings')} {record.engineVersion} · {t('hash')} {record.inputHash.slice(0,12)}…</span>
        <span className="text-accent">{t('Open saved report')}</span>
      </summary>
      <div className="my-2 flex flex-wrap gap-2">
        <Button data-print-snapshot onClick={()=>printReport(record.markdown,record.locale ?? locale,record.at)}>{t('Print / Save PDF')}</Button>
        <Button onClick={()=>download(`sentinel-report-${record.reportId}.md`,record.markdown,'text/markdown')}>{t('Export')}</Button>
      </div>
      <div data-snapshot-body className="whitespace-pre-wrap leading-relaxed">{record.markdown}</div>
    </details>)}
    {rows.length>limit && <Button onClick={()=>setLimit(rows.length)}>{t('Saved report snapshots')} ({rows.length})</Button>}
  </section>;
}
