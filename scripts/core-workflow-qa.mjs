import assert from "node:assert/strict";
import { join } from "node:path";

// One throwaway browser partition per pass. Fault injection never touches a real profile.
export async function checkCoreWorkflow({browser, baseUrl, checks, observe, output, prefix, noOverflow}) {
  const context = await browser.newContext({viewport:{width:1280,height:800}});
  const page = await context.newPage();
  observe(page);
  page.setDefaultTimeout(9000);
  page.setDefaultNavigationTimeout(30000);
  const section = key => page.waitForURL(url => url.searchParams.get('section') === key);
  const tab = name => page.getByRole('tab', {name}).click();
  const button = name => page.getByRole('button', {name,exact:true});
  await page.addInitScript(() => {
    localStorage.setItem('verigreen.guide-seen','1');
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function(...args) {
      if (args[0] === 'fingraph-product-v1' && sessionStorage.getItem('qa-stall')) {
        const request = {result:{close(){ window.qaClosed++; }}};
        (window.qaDelayed ??= []).push(request);
        return request;
      }
      if (args[0] === 'fingraph-product-v1' && sessionStorage.getItem('qa-blocked')) {
        const request = {};
        queueMicrotask(() => request.onblocked());
        return request;
      }
      return open.apply(this,args);
    };
    const all = IDBObjectStore.prototype.getAll;
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function(...args) {
      if (this.name === 'workspace' && args[0] === 'current' && sessionStorage.getItem('qa-read')) throw new Error('QA read error');
      return get.apply(this,args);
    };
    IDBObjectStore.prototype.getAll = function(...args) {
      if (this.name === 'analyses' && sessionStorage.getItem('qa-history')) throw new Error('Unavailable in QA');
      return all.apply(this,args);
    };
  });
  const start = new URL(baseUrl);
  start.searchParams.set('utm_source','qa');
  await page.goto(start.href);
  await page.locator('main [data-tour=load-dev]:enabled').click();
  await section('documents');
  assert.equal(new URL(page.url()).searchParams.get('utm_source'),'qa');
  const rows = page.locator('article.library-row');
  const filters = page.locator('main details').filter({has: page.locator('option[value=COMBINED_REPORT]')});
  await filters.locator('summary').click();
  await filters.locator('select').first().selectOption('COMBINED_REPORT');
  assert.equal(await rows.count(),3);
  await filters.locator('input[type=date]').first().fill('2025-01-01');
  assert.equal(await rows.count(),1);
  assert.equal(await rows.locator('time').getAttribute('datetime'),'2025-08-29');
  await filters.locator('input[type=date]').last().fill('2024-01-01');
  await filters.getByRole('alert').waitFor();
  await button('Clear filters').click();
  assert.equal(await rows.count(),5);
  await page.getByRole('searchbox',{name:'Search workspace'}).fill('never-use-this-in-url');
  await button('Bonds & Watchlist').click();
  await section('bonds');
  assert.match(await page.locator('[data-bond-watchlist]').innerText(),/US00946AAG94/);
  await page.goBack();
  await section('documents');
  assert.equal(await page.getByRole('searchbox',{name:'Search workspace'}).inputValue(),'never-use-this-in-url');
  await page.goForward();
  await section('bonds');
  await button('Overview').click();
  await section('overview');
  const overview = page.locator('[data-workspace-overview]');
  assert.match(await overview.innerText(),/16 claims need review/);
  await page.screenshot({path:join(output,`${prefix}-overview.png`)});
  await button('Open review queue').click();
  await section('reviews');
  await page.locator('[data-review-claim=C001]').waitFor();
  assert.ok(!page.url().includes('never-use'));
  checks.push('Library filters intersect type and date, handle inverted ranges, and leave the scoped overview and its queue intact');

  await tab(/^Evidence/);
  await page.locator('[data-review-direct=C006]').click();
  const card = page.locator('[data-review-claim=C006]');
  const status = card.locator('[data-evidence-status=C006]');
  assert.match(await status.innerText(),/Pending/);
  assert.match(await status.innerText(),/Freshness: Unknown/);
  assert.equal(await status.locator('[data-citation-id=EV006]').getAttribute('data-quote-match'),'MATCHED');
  const reason = page.locator('textarea[name=reason]');
  const decision = page.locator('select[name=decision]');
  await reason.fill('QA only: row 2023 on page 10.');
  await decision.selectOption('SUPPORTED');
  await page.screenshot({path:join(output,`${prefix}-review.png`)});
  await card.locator('[data-reader-claim=C006] button').first().click();
  await section('documents');
  const pdf = page.getByLabel('PDF page',{exact:true});
  assert.equal(await pdf.inputValue(),'10');
  const readerEntry = await page.evaluate(() => history.state.__TSR_key);
  assert.ok(readerEntry);
  for (let i = 0; i < 8; i++) {
    await page.goBack();
    await card.waitFor();
    assert.match(await reason.inputValue(),/row 2023/);
    await page.goForward();
    assert.equal(await pdf.inputValue(),'10');
    assert.equal(await page.evaluate(() => history.state.__TSR_key),readerEntry);
  }
  await button('Back to previous view').click();
  assert.equal(await decision.inputValue(),'SUPPORTED');
  checks.push('C006 direct review shows matched text, pending review and unknown freshness. Browser Back/Forward restores the citation and unsaved note');

  const counts = page.locator('[data-queue-counts]');
  assert.match(await counts.innerText(), /Needs review: 16 · Pending human review: 16/);
  await decision.selectOption('UNVERIFIED');
  await reason.fill('QA only: more evidence required.');
  await button('Record human review').click();
  await page.locator('[data-review-claim=C007]').waitFor();
  assert.match(await counts.innerText(), /Needs review: 16 · Pending human review: 15 · Insufficient evidence: 1/);
  await page.getByLabel('Go to claim').selectOption('C006');
  assert.equal(await decision.inputValue(),'');
  await decision.selectOption('SUPPORTED');
  await reason.fill('QA only: row 2023 on page 10.');

  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(...args) {
      if (this.name === 'workspace' && args[1] === 'current') {
        IDBObjectStore.prototype.put = put;
        this.transaction.abort();
        throw new DOMException('QA quota','QuotaExceededError');
      }
      return put.apply(this,args);
    };
  });
  await button('Record human review').click();
  await page.locator('[data-workspace-save=failed]').waitFor();
  assert.match(await reason.inputValue(),/row 2023/);
  assert.equal(await decision.inputValue(),'SUPPORTED');
  await button('Record human review').click();
  await page.locator('[data-review-claim=C007]').waitFor();
  await page.getByRole('tab',{name:'Review queue 15',exact:true}).waitFor();
  assert.match(await counts.innerText(), /Needs review: 15 · Pending human review: 15 · Insufficient evidence: 0/);
  await page.evaluate(() => sessionStorage.setItem('qa-blocked','1'));
  await page.reload();
  await page.locator('[data-retry-workspace]').waitFor();
  assert.ok(await page.locator('main [data-tour=load-dev]').isDisabled());
  assert.equal(await page.locator('[data-example-year]').count(),2);
  await page.evaluate(() => {
    sessionStorage.removeItem('qa-blocked');
    sessionStorage.setItem('qa-read','1');
  });
  await page.locator('[data-retry-workspace]').click();
  await page.getByText(/Could not restore the records in this browser/).waitFor();
  assert.ok(await page.locator('main [data-tour=load-dev]').isDisabled());
  await page.evaluate(() => {
    sessionStorage.removeItem('qa-read');
    sessionStorage.setItem('qa-history','1');
  });
  await page.locator('[data-retry-workspace]').click();
  await page.getByRole('tab',{name:'Review queue 15',exact:true}).waitFor();
  await page.evaluate(() => sessionStorage.removeItem('qa-history'));
  await button('Retry history').click();
  await button('Retry history').waitFor({state:'detached'});
  await page.getByLabel('Go to claim').selectOption('C006');
  await card.getByText('Review history (2)',{exact:true}).click();
  assert.match(await card.innerText(),/more evidence required/);
  assert.match(await card.innerText(),/row 2023/);
  checks.push('C006 retains both reasons after reload: needs review 16 → 16 → 15, pending human review 16 → 15 → 15');
  checks.push('An aborted save keeps C006 and its draft; retry advances once, blocked storage and history errors recover independently');
  for (const [lang,width] of [['vi',390],['zh',320],['en',768]]) {
    await page.setViewportSize({width,height:844});
    await page.locator('header select').selectOption(lang);
    await noOverflow(page);
    if (lang === 'vi') await page.screenshot({path:join(output,`${prefix}-review-mobile.png`)});
  }
  checks.push('The review queue fits Vietnamese, Traditional Chinese and English viewports at 390, 320 and 768 pixels');
  await page.locator('header select').selectOption('en');
  await page.evaluate(() => sessionStorage.setItem('qa-stall','1'));
  await page.reload();
  const retry = page.locator('[data-retry-workspace]');
  await retry.waitFor({timeout:18000});
  assert.equal(await page.getByRole('tab').count(),0);
  assert.ok(await page.locator('main [data-tour=load-dev]').isDisabled());
  await page.evaluate(() => sessionStorage.removeItem('qa-stall'));
  await retry.click();
  const queue = page.getByRole('tab',{name:'Review queue 15',exact:true});
  await queue.waitFor();
  assert.ok(await page.evaluate(() => {
    window.qaClosed = 0;
    for (const req of window.qaDelayed) req.onsuccess();
    return window.qaClosed === window.qaDelayed.length && window.qaClosed > 0;
  }));
  await queue.waitFor();
  await page.goto(`${start.href}&section=missing`);
  await page.getByText(/Unknown workspace section/).waitFor();
  assert.equal(page.url(),start.href);
  await button('Resume workspace').click();
  await overview.waitFor();
  checks.push('A timed-out restore closes late connections after retry; an unknown section returns to Home, preserving UTM and saved records');
  await context.close();
}
