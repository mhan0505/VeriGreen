import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { comparisonScope, comparisonTime, exampleDates, previousComparison, savedDate, signalChanges } from './comparisons.ts';
import { createAnalysisRequest, validateWorkspace } from './workspace.ts';
import type { AnalysisRecord } from './storage.ts';

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../../../public/pilot/${name}.json`, import.meta.url), 'utf8'));
const workspace = validateWorkspace(fixture('workspace.dev'));
const result = fixture('analysis_result_dev');
const record: AnalysisRecord = { resultId: 'run', requestId: result.requestId, source: 'file',
  at: '2026-12-31T16:00:01.000Z', inputHash: 'a'.repeat(64), result, asOfDate: '2025-12-31' };

test('publication dates, not observations, determine the historical inventory', () => {
  const expected = [[2,2,3], [4,9,1], [5,16,0]];
  exampleDates.forEach((date, index) => {
    const scope = comparisonScope(workspace, date);
    assert.deepEqual([scope.included.size, scope.claims.length, scope.excluded], expected[index]);
    assert.deepEqual(scope.claims, createAnalysisRequest(workspace, date).workspace.claims);
  });
  const changed = structuredClone(workspace);
  changed.documents.find(doc => doc.id === 'D003')!.publicationDate = null;
  assert.ok(!comparisonScope(changed, exampleDates[2]).included.has('D003'));
  assert.ok(comparisonScope(changed, null).included.has('D003'));
});

test('clock conversion includes the Hong Kong date rollover, legacy cutoffs stay unknown', () => {
  assert.equal(comparisonTime(record.at), '2027-01-01 00:00:01 HKT');
  assert.equal(savedDate({...record, asOfDate: undefined}), '2025-12-31');
  assert.equal(savedDate({...record, asOfDate: undefined, requestId: 'live'}), undefined);
  assert.equal(savedDate({...record, asOfDate: null}), null);
});

test('different dates, provider, engine or source data cannot create a trend', () => {
  const earlier = {...record, resultId:'before', at:'2026-04-08T09:00:00.000Z'};
  const other = [{...earlier, inputHash:'b'.repeat(64)}, {...earlier, asOfDate:null},
    {...earlier, source:'http'}, {...earlier, result:{...result, engine:{name:'other', version:'0'}}}];
  assert.equal(previousComparison([record, ...other], 'run'), undefined);
  assert.equal(previousComparison([record, ...other, earlier], 'run'), earlier);
  assert.equal(previousComparison([record, earlier], 'before'), undefined);
  const live = {...record, source:'http', result:{...result, engine:{name:'graph', version:'1.2.2', genericApplied:true}}};
  const prior = {...live, resultId:'prior', at:earlier.at};
  const skipped = {...prior, result:{...result, engine:{...live.result.engine, genericApplied:false}}};
  assert.equal(previousComparison([live, skipped, prior], 'run'), prior);
  assert.equal(previousComparison([{...live, result}, {...prior, result}], 'run'), undefined);
});

test('signal change counts separate new, changed and absent without counting review changes', () => {
  const next = structuredClone(result);
  next.findings.reverse();
  next.findings[1].claimIds.reverse();
  assert.deepEqual(signalChanges(next, result), { added: 0, changed: 0, absent: 0 });
  next.findings[0].id += '-new';
  next.findings[1].reason += ' revision';
  assert.deepEqual(signalChanges(next, result), { added: 1, changed: 1, absent: 1 });
});
