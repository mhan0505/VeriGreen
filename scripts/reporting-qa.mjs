import assert from 'node:assert/strict';
import {join} from 'node:path';

// Only the disposable partition gets seeded actions and simulated permission failures.
export async function checkReporting({browser,baseUrl,checks,observe,output,prefix,noOverflow,exported}) {
  const context=await browser.newContext({viewport:{width:1280,height:800},reducedMotion:'reduce'});
  const page=await context.newPage();
  observe(page);
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(30000);
  const find=s=>page.locator(s);
  const btn=name=>page.getByRole('button',{name,exact:true});
  const shot=name=>page.screenshot({path:join(output,`${prefix}-${name}.png`)});
  const destination=key=>find(`[data-destination="${key}"]`);
  const active=key=>find(`[data-destination="${key}"][aria-current=page]`).waitFor({state:'attached'});
  const nav=async key=>{
    const link=destination(key);
    if (!await link.isVisible()) await link.locator('xpath=../summary').click();
    await link.press('Enter');
    await page.waitForURL(url=>url.searchParams.get('section')===key);
    await active(key);
    await find('#desk-heading:focus').waitFor();
    await noOverflow(page);
  };
  try {
    await page.addInitScript(()=>{
      localStorage.setItem('verigreen.guide-seen','1');
      localStorage.setItem('verigreen.graph-consent.v1','allowed');
      window.logKey='verigreen.audit-log.v1';
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if (k===window.logKey && window.blockLog) throw new DOMException('QA','QuotaExceededError');
        return set.call(this,k,v);
      };
    });
    await page.goto(baseUrl);
    await find('main [data-tour=load-dev]:enabled').click();
    await active('documents');
    const keys=['overview','bonds','documents','claims','reviews','monitoring','findings','history','sll-esg','reports','audit','export','storage','data','system'];
    assert.deepEqual(await find('[data-destination]').evaluateAll(rows=>rows.map(r=>r.dataset.destination)),keys);
    for(const key of keys) await nav(key);
    await page.goBack(); await active('data');
    await page.goForward(); await active('system');
    checks.push('All 15 workspace destinations accept Enter, identify the active section, focus the heading and support Back/Forward');
    assert.equal(await find('[data-service]').count(),7);
    await find('[data-service=report] [data-service-state=unchecked]').waitFor();
    await find('[data-service=graph] [data-service-state=unchecked]').waitFor();
    await nav('reports');
    await find('[data-report-analysis=no-analysis]').waitFor();
    await nav('history');
    await find('[data-tour=asof-date]').fill('2025-12-30');
    await btn('Run analysis').click();
    await find('[data-finding-id]').first().waitFor({timeout:30000});
    await nav('system');
    await find('[data-service=graph] [data-service-state=received] time[datetime]').waitFor();
    await shot('system');
    checks.push('System status separates seven services, unchecked operations and a dated graph response');
    await nav('reports');
    await find('[data-report-analysis=attached]').waitFor();
    await btn('Clear selection').click();
    await find('[data-report-claim=C005]').check();
    await find('[data-report-analysis=no-match]').waitFor();
    await find('[data-report-claim=C006]').check();
    await find('[data-report-analysis=partial]').waitFor();
    await find('[data-preview-export]').click();
    await find('[data-export-state=partial]').waitFor();
    await find('[data-report-scope] summary').click();
    const md=await exported(page,find('[data-export-markdown]'));
    assert.match(md,/F-R2-B001/);
    assert.doesNotMatch(md,/F-R[134]|C001|EV001/);
    assert.equal(md,await find('[data-export-preview]').textContent());
    await page.evaluate(()=>{window.print=()=>{};});
    await find('[data-export-print]').click();
    assert.match(await find('[data-verigreen-paper]').textContent(),/6,051.*6,177/s);
    await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
    await page.goBack(); await active('reports');
    assert.equal(await find('[data-report-claim]:checked').count(),2);
    await page.goForward(); await active('export');
    await find('[data-export-state=partial]').waitFor();
    await shot('export');
    await btn('Change selection').click();
    await find('main input[type=search]').fill('C005');
    await find('[data-preview-export]').click();
    await find('[data-export-state=no-match]').waitFor();
    assert.doesNotMatch(await exported(page,find('[data-export-markdown]')),/C006|EV006|F-R2-B001/);
    assert.equal(new URL(page.url()).search,'?section=export');
    await btn('Change selection').click();
    await find('main input[type=search]').fill('');
    checks.push('Report selection and Evidence export share bond, search, cutoff and only complete comparisons through print and history');

    await nav('storage');
    await find('[data-storage-pdf=D003][data-pdf-status=linked]').waitFor({state:'attached'});
    assert.equal(await find('[data-storage-area]').count(),11);
    assert.equal(await find('[data-storage-last-export] time').count(),0);
    await find('[data-storage-retry]').click();
    await find('[data-storage-retry][aria-disabled=false]').waitFor();
    await shot('storage');
    await find('[data-storage-data]').click();
    const pack=JSON.parse(await exported(page,btn('Export records')));
    assert.equal(pack.claims.length,16);
    assert.equal(pack.reviews.length,0);
    assert.ok(!('reports' in pack || 'audit' in pack));
    await nav('storage');
    await find('[data-storage-last-export] time').waitFor();
    checks.push('Storage inventory checks eleven areas and linked PDFs, retries and timestamps only a matching workspace export request');

    await page.evaluate(()=>{
      localStorage.setItem(window.logKey,JSON.stringify(Array.from({length:500},(_,i)=>({id:`old-${i}`,at:new Date(1760000000000+i).toISOString(),action:'workspace.import',detail:`documents=${i}`}))));
      window.blockLog=true;
    });
    await nav('reviews');
    await page.getByLabel('Go to claim').selectOption('C006');
    await find('select[name=decision]').selectOption('SUPPORTED');
    await find('textarea[name=reason]').fill('QA citation on p.10');
    await btn('Record human review').click();
    await find('[data-audit-warning]').waitFor();
    await nav('audit');
    await find('[data-audit-problem]').waitFor();
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(window.logKey))[0].id),'old-0');
    await page.evaluate(()=>{ window.blockLog=false; });
    await find('[data-audit-retry]').click();
    await find('[data-audit-problem]').waitFor({state:'detached'});
    const audit=JSON.parse(await exported(page,find('[data-audit-export]')));
    assert.equal(audit.entries.length,500);
    assert.equal(audit.entries[0].id,'old-1');
    assert.equal(audit.entries.at(-1).action,'review.record');
    assert.doesNotMatch(JSON.stringify(audit),/QA citation/);
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem(window.logKey))),audit.entries);
    checks.push('Blocked audit write retries without overwriting stored actions, keeps the latest 500 and excludes review text');
    await find('[data-audit-mode=actions]').press('ArrowRight');
    await find('[data-audit-mode=evidence]:focus').press('Space');
    await find('[data-audit-document=D003] summary').click();
    const cite=find('[data-audit-citation=EV006] button');
    await cite.click();
    assert.equal(await page.getByLabel('PDF page',{exact:true}).inputValue(),'10');
    await btn('Back to previous view').click();
    await find('[data-audit-citation=EV006] button:focus').waitFor();
    await find('[data-audit-mode=decisions]').click();
    assert.match(await find('[data-audit-review]').innerText(),/Reviewer not recorded[\s\S]*QA citation/);
    await shot('audit');
    await nav('storage');
    await find('[data-storage-retry][aria-disabled=false]').waitFor();
    assert.equal(await find('[data-storage-last-export] time').count(),0);
    await nav('reports');
    await find('[data-report-analysis=stale]').waitFor();
    await find('[data-preview-export]').click();
    const updated=await exported(page,find('[data-export-markdown]'));
    assert.match(updated,/Decision history at report preparation[\s\S]*QA citation/);
    assert.doesNotMatch(updated,/F-R2-B001/);
    checks.push('Audit evidence opens page 10 and restores focus; reviewer history survives while stale findings stay outside exports');
    await page.evaluate(()=>localStorage.setItem(window.logKey,'[deliberately unreadable'));
    await nav('data');
    await exported(page,btn('Export records'));
    await nav('audit');
    await find('[data-audit-retry]').click();
    assert.equal(await page.evaluate(()=>localStorage.getItem(window.logKey)),'[deliberately unreadable');
    await find('[data-audit-problem]').waitFor();
    await find('[data-audit-review]').waitFor();
    checks.push('Unreadable action log stays byte-identical through export and retry, independently of reviewer decisions');
    await page.evaluate(()=>localStorage.removeItem(window.logKey));
    await find('[data-audit-retry]').click();
    await page.setViewportSize({width:320,height:640});
    const menu=find('[data-section-menu]');
    await menu.press('Space');
    await page.keyboard.press('Tab');
    await find('[data-destination=overview]:focus').waitFor();
    await page.keyboard.press('Shift+Tab');
    await find('[data-section-menu]:focus').waitFor();
    await page.keyboard.press('Tab'); await page.keyboard.press('Escape');
    await find('[data-section-menu][aria-expanded=false]:focus').waitFor();
    assert.match(await menu.innerText(),/Reporting.*Activity and decisions/);
    checks.push('Mobile section menu names group and destination, supports Space, Tab, Shift+Tab and restores focus on Escape');
    for (const key of ['audit','reports','export','storage','data','system']) {
      await page.setViewportSize({width:1280,height:800});
      await nav(key);
      for (const language of ['en','vi','zh']) {
        await find('header select').first().selectOption(language);
        await find(`html[lang="${language==='zh'?'zh-HK':language}"]`).waitFor();
        for (const theme of ['light','dark']) {
          if (await find('html').getAttribute('data-theme')!==theme) await find('header button[aria-pressed]').first().click();
          await find(`html[data-theme=${theme}]`).waitFor();
          for (const width of [320,360,390,768,1024,1280,1600]) {
            await page.setViewportSize({width,height:844});
            await noOverflow(page);
            assert.equal(await menu.isVisible(),width<1024,`${key}/${language}/${theme}/${width}`);
            if (width===390 && theme==='dark' && language==='zh' && key==='audit') await shot('audit-zh-mobile');
          }
        }
      }
    }
    checks.push('Six reporting and settings pages fit 252 combinations of three languages, two themes and seven widths from 320 to 1600 px');
  } finally {await context.close();}
}
