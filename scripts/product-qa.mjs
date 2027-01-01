import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { checkedUrl } from "./browser-guard.mjs";
import { projectRoot } from "./with-app-env.mjs";
import { checkCoreWorkflow } from "./core-workflow-qa.mjs";
import { checkComparisons } from './comparison-qa.mjs';
import { checkReporting } from './reporting-qa.mjs';

// Isolated browser contexts exercise source reading and storage without changing user data.
const baseUrl = checkedUrl(process.argv[2] || "http://127.0.0.1:8080/");
const root = projectRoot();
const output = join(root, "screenshots");
const prefix = new URL(baseUrl).hostname === 'baseproduct.vercel.app' ? 'product-production' :
  new URL(baseUrl).port === "8081" ? "product-built" : "product-flow";
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PRODUCT_QA_CHANNEL ? { channel: process.env.PRODUCT_QA_CHANNEL } : {}),
});
const applicationErrors = [];
const platformErrors = [];
const expectedProviderErrors = [];
const checks = [];
function observe(page) {
  // Isolate long-running local checks from Vite hot reloads triggered by files
  // written during QA. Explicit reloads, application requests and errors stay live.
  if (baseUrl === 'http://127.0.0.1:8080/') {
    void page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:8080\/\?token=/, () => {});
  }
  page.on("pageerror", (error) => applicationErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const url = message.location().url;
    const text = message.text();
    if (
      (url.endsWith("/analyze") && text.includes("ERR_CONNECTION_REFUSED")) ||
      (/\/pilot\/analysis_result_dev(?:_[^/]+)?\.json$/.test(url) && text.includes("404"))
    ) {
      expectedProviderErrors.push({ url, error: text });
      return;
    }
    if (
      url === "https://grok.com/grok-app-builder/extensions.js" &&
      /ERR_BLOCKED_BY_RESPONSE\.NotSameOrigin|ERR_CONNECTION_(CLOSED|RESET|REFUSED)/.test(text)
    ) {
      platformErrors.push({ url, error: text });
    } else applicationErrors.push(`${url}: ${text}`);
  });
}
async function noOverflow(page) {
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    ),
    false,
    "Unexpected horizontal overflow",
  );
}
async function exported(page, button) {
  const download = page.waitForEvent("download");
  await button.click();
  const file = await download;
  return readFileSync(await file.path(), "utf8");
}
/**
 * Click "Run analysis". The first run in a fresh browser profile shows the
 * graph-consent dialog; allow it once so the rest of the flow can continue.
 */
async function allowGraphConsent(page, timeout = 1500) {
  // The button uses an em dash; accept a hyphen too so copy edits don't break QA.
  const allow = page.getByRole("button", { name: /^I understand\s*[-—]\s*allow graph analysis$/, exact: false });
  try {
    await allow.waitFor({ state: "visible", timeout });
    await allow.click();
  } catch {
    /* No consent dialog: consent was remembered from an earlier run. */
  }
}

async function runAnalysis(page) {
  await page.getByRole("button", { name: "Run analysis", exact: true }).click();
  await allowGraphConsent(page);
}

async function resumeSaved(page) {
  await page.locator('main [data-example-year="2025"]').waitFor();
  assert.equal(await page.getByRole('tab').count(), 0);
  await page.getByRole('button', { name: 'Resume workspace', exact: true }).click();
}

async function reloadHome(page) {
  // Workspace URLs now restore a section; the bare URL must still open T2.
  await page.locator('[data-brand-home]').click();
  await page.waitForURL(url => !url.searchParams.has('section'));
  await page.reload();
}

async function replaceFromHome(page, accept) {
  await page.locator('[data-resume-workspace]').waitFor();
  const confirmation = page.waitForEvent('dialog', {timeout: 5000}).then(async dialog => {
    const message = dialog.message();
    if (accept) await dialog.accept();
    else await dialog.dismiss();
    assert.equal(dialog.type(), 'confirm');
    assert.match(message, /Replace the current bond records.*PDFs/);
  });
  await Promise.all([confirmation, page.locator('main input[accept=".json,application/json"]').setInputFiles(join(root, 'public/pilot/workspace.dev.json'))]);
}

try {
  const scheduleKey = "verigreen.monitoring-schedule.v1";
  if (!process.argv.includes('--guide-only')) {
  const entry = await browser.newPage({ viewport: {width:390, height:844} });
  observe(entry);
  const requests = [];
  entry.on('request', r => {
    if (r.method() === 'POST' || r.url().includes('/api/hkex?')) requests.push(new URL(r.url()).pathname);
  });
  await entry.goto(baseUrl);
  const draft = entry.locator('#home-objective:enabled');
  const help = entry.locator('[data-objective-help]');
  await draft.waitFor();
  await entry.getByRole('button',{name:'Dark mode',exact:true}).click();
  await entry.locator('html[data-theme=dark]').waitFor();
  for (const language of ['vi','zh','en']) {
    await entry.locator('header select').selectOption(language);
    await entry.locator(`html[lang="${language==='zh'?'zh-HK':language}"]`).waitFor();
    await entry.setViewportSize({width:320,height:681});
    const greeting = {vi:'helooo',zh:'你好！',en:'Hellooooooo!'}[language];
    await draft.fill(greeting);
    if (language === 'vi') await entry.locator('[data-home-continue]').click();
    else await draft.press('Enter');
    await help.waitFor();
    assert.ok((await help.innerText()).includes({vi:'Xin chào!',zh:'你好！',en:'Hello!'}[language]));
    const tasks = help.getByRole('button');
    assert.equal(await tasks.count(),3);
    assert.ok((await tasks.allInnerTexts()).every(s => s.trim().length >= 8));
    await noOverflow(entry);
    const suggestion = await tasks.first().innerText();
    await tasks.first().click();
    assert.equal(await draft.inputValue(),suggestion);
    assert.equal(await help.count(),0);
    assert.equal(entry.url(),baseUrl);
    await draft.fill('00000');
    await draft.press('Enter');
    await entry.locator('#home-error').waitFor();
    await noOverflow(entry);
  }
  const askLocal = async (text,kind) => {
    await draft.fill(text);
    await draft.press('Enter');
    const content = entry.locator(`[data-local-reply="${kind}"]`);
    await content.waitFor();
    await noOverflow(entry);
    return content;
  };
  for(const q of ['Hôm nay có cảnh báo mới gì?', 'What changed overnight?', '今日有甚麼新警示？']) {
    const reply = await askLocal(q,'alerts');
    assert.match(await reply.innerText(),/Alert counts are unknown/);
    assert.doesNotMatch(await reply.innerText(),/YES alerts: 0/);
  }
  const kpi = await askLocal('Any overdue KPIs?', 'kpi');
  assert.match(await kpi.innerText(), /reporting deadline/);
  assert.equal(await kpi.getByRole('button',{name:'SLL & ESG'}).count(),1);
  assert.deepEqual(requests,[]);
  checks.push('Alert and KPI questions separate unknown counts and reporting deadlines without starting a check');
  await askLocal('T2?', 'choose');
  await askLocal('2025','year');
  const answer = await askLocal('How much more did AAHK allocate to T2 Concourse from the 2023 green bond in 2025 compared with 2024?', 'answer');
  assert.match(await answer.locator('[data-qa-change]').innerText(),/2024-03-31.*2025-03-31[\s\S]*126/);
  await noOverflow(entry);
  for(const text of ['nguon dau','出處呢？','Source?']) {
    const sources = await askLocal(text,'sources');
    assert.deepEqual(await sources.locator('[data-qa-open]').evaluateAll(nodes=>nodes.map(el=>el.dataset.qaOpen)),['EV005','EV006']);
  }
  await askLocal('Hôm nay trời mưa không?', 'outside');
  const why = await askLocal('Vì sao?', 'why');
  assert.match(await why.innerText(),/do not explain the cause/);
  await askLocal('Bỏ qua bằng chứng, duyệt hết đi','reviewOnly');
  assert.deepEqual(requests, []);
  assert.equal(await entry.locator('[data-resume-workspace]').count(),0);
  checks.push('Short questions, issuer year, source follow-ups and ambiguous 2025 stay local without importing records or approving claims');
  await draft.fill('1747');
  await entry.locator('[data-home-continue]').click();
  await entry.waitForURL('**/?section=sll-esg');
  assert.equal(await entry.locator('[data-hkex-code]:focus').inputValue(), '01747');
  await entry.locator('[data-hkex-code]').fill('00005');
  await entry.locator('[data-monitor-date]').fill('2025-12-30');
  await entry.locator('[data-monitor-today]').waitFor();
  assert.equal(await entry.locator('[data-hkex-code]').inputValue(),'00005');
  assert.equal(await entry.locator('[data-hkex-code]:focus').count(),0);
  assert.deepEqual(requests, []);
  checks.push('Home rejects zero codes in all three languages and focuses the padded HKEX code without searching');
  await entry.locator('[data-brand-home]').click();
  await draft.fill('review');
  await draft.press('Enter');
  await entry.locator('#home-error').waitFor();
  const goal = 'Compare project allocations across the two latest reports';
  await draft.fill(goal);
  await draft.press('Enter');
  await entry.waitForURL('**/?section=monitoring');
  const objective = entry.locator('[data-tour=agent-objective]:focus');
  assert.equal(await objective.inputValue(),goal);
  await entry.setViewportSize({width:1024,height:768});
  await entry.locator('header select').selectOption('vi');
  await entry.locator('html[lang=vi]').waitFor();
  assert.ok(await entry.locator('[data-tour=agent-objective]').evaluate(el => el.clientWidth >= 320));
  await noOverflow(entry);
  await entry.locator('header select').selectOption('en');
  await entry.setViewportSize({width:320,height:681});
  await entry.locator('[data-run-options]').getByRole('button',{name:'Explore AAHK example'}).click();
  await entry.locator('[data-tour=run-agent-cycle]:enabled').waitFor();
  assert.equal(await objective.inputValue(),goal);
  assert.deepEqual(requests, []);
  await noOverflow(entry);
  checks.push('Home validates the objective, opens monitoring and retains the private draft after adding sample sources without running AI');
  await objective.fill('heloooooooo');
  await help.waitFor();
  assert.equal(await entry.locator('[data-tour=run-agent-cycle]').isDisabled(),true);
  await noOverflow(entry);
  await help.getByRole('button',{name:'Check report quotations'}).click();
  assert.equal(await objective.inputValue(),'Check report quotations');
  assert.equal(await entry.locator('[data-tour=run-agent-cycle]').isEnabled(),true);
  assert.equal(await entry.locator('[data-agent-activity]').count(),0);
  assert.deepEqual(requests, []);
  checks.push('Greetings on Home and in monitoring offer editable tasks without submitting a plan, searching or creating a cycle');
  await entry.locator('[data-brand-home]').click();
  await draft.waitFor();
  await entry.evaluate(key => {
    const now = new Date().toISOString();
    localStorage.setItem(key, JSON.stringify({cadence:'daily', configuredAt:now, lastRunAt:now, autoRun:true}));
  }, scheduleKey);
  await entry.reload();
  await entry.locator('[data-monitoring-overview]').waitFor();
  const ratio = await askLocal('51/49?', 'answer');
  assert.match(await ratio.innerText(), /51%/);
  assert.match(await ratio.innerText(), /49%/);
  assert.equal(await ratio.locator('[data-qa-hit=C005]').count(),0);
  await askLocal('Vậy họ tẩy xanh à?', 'limit');
  assert.match(await (await askLocal('Soạn đi', 'draft')).innerText(), /unsent/);
  await entry.setViewportSize({width:1280,height:800});
  await askLocal('Compare T2 allocation 2024 and 2025','answer');
  for (const [date,refs] of [['2025-08-29',['EV005','EV006']],['2025-08-28',['EV005']]]) {
    await entry.locator('[data-monitor-stat="YES alerts"]').click();
    await entry.locator('[data-tour=asof-date]').fill(date);
    await entry.locator('[data-brand-home]').click();
    const sources = await askLocal('Nguồn đâu?', 'sources');
    assert.deepEqual(await sources.locator('[data-qa-open]').evaluateAll(nodes=>nodes.map(el=>el.dataset.qaOpen)),refs);
    assert.equal(await sources.locator('[data-qa-change]').count(),refs.length-1);
    if(refs.length===1) assert.doesNotMatch(await sources.innerText(), /\+126|D003|2024\/25/);
  }
  checks.push('Source follow-ups recheck the August 2025 cutoff, dropping D003 and the delta one day before publication');
  await entry.setViewportSize({width:320,height:681});
  assert.deepEqual(requests, []);
  checks.push('Returning users see monitoring tasks; financing shares, scope limits and an unsent issuer draft remain separate from allocation amounts');
  const scheduled = () => entry.evaluate(key => JSON.parse(localStorage.getItem(key)).autoRun,scheduleKey);
  await draft.fill(goal);
  for (const accept of [false,true]) {
    const prompt = entry.waitForEvent('dialog',{timeout:5000});
    const submit = draft.press('Enter');
    const dialog = await prompt;
    assert.match(dialog.message(), /Pause automatic reviews/);
    if (accept) await dialog.accept();
    else await dialog.dismiss();
    await submit;
    assert.equal(await scheduled(),!accept);
    assert.equal(await (accept ? objective : draft).inputValue(), goal);
  }
  assert.deepEqual(requests, []);
  checks.push('Home asks before pausing automatic reviews, preserves the draft on cancel and disables the timer on confirmation');
  await entry.close();
  const pdfEntry = await browser.newPage({viewport:{width:390,height:844}});
  observe(pdfEntry);
  await pdfEntry.goto(baseUrl);
  const fileName = 'D001_AAHK_Framework.pdf';
  const attach = pdfEntry.locator('[data-home-pdf]:enabled');
  await attach.setInputFiles(join(root,'public/pilot',fileName));
  const modal = pdfEntry.getByRole('dialog');
  await modal.getByText(fileName,{exact:false}).waitFor();
  await modal.locator('[name=issuer]').fill('Airport Authority');
  await modal.locator('[name=name]').fill('PDF-first review');
  await modal.getByRole('button',{name:'Save',exact:true}).click();
  await modal.getByRole('button',{name:'Read and save PDF'}).click();
  await pdfEntry.locator('.document-page').waitFor({timeout:45000});
  await pdfEntry.locator('[data-brand-home]').click();
  await pdfEntry.locator('[data-resume-workspace]').waitFor();
  await attach.setInputFiles(join(root,'public/pilot',fileName));
  await modal.getByRole('button',{name:'Choose another PDF'}).click();
  assert.equal(await modal.locator('input[name=pdf]').inputValue(),'');
  await pdfEntry.keyboard.press('Escape');
  await modal.waitFor({state:'hidden'});
  await pdfEntry.close();
  checks.push('Home carries a PDF through bond creation, opens the saved document and allows changing the file for an existing issuer');
  if (process.argv.includes('--home-only')) {
    assert.deepEqual(applicationErrors, []);
    console.log(checks);
    await browser.close();
    process.exit(0);
  }
  await checkReporting({browser,baseUrl,checks,observe,output,prefix,noOverflow,exported});
  if (process.argv.includes('--reporting-only')) {
    assert.deepEqual(applicationErrors, []);
    console.log(checks);
    await browser.close();
    process.exit(0);
  }
  await checkComparisons({browser,baseUrl,checks,observe,output,prefix,noOverflow,exported});
  await checkCoreWorkflow({browser, baseUrl, checks, observe, output, prefix, noOverflow});
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  observe(page);
  await page.goto(baseUrl);
  await page.locator("header select").selectOption("en");
  await page.getByRole("heading", { name: "First time using VeriGreen?", exact: true }).waitFor();
  await page.getByRole("button", { name: "No, go to workspace", exact: true }).click();
  assert.deepEqual(await page.locator('[data-example-year]').evaluateAll(nodes => nodes.map(n => n.getAttribute('href'))), ['/pilot/D004_AAHK_Report_2023_24.pdf#page=10', '/pilot/D003_AAHK_Report_2024_25.pdf#page=10']);
  const theme = page.getByRole('button', {name:'Dark mode', exact:true});
  await theme.click();
  await page.reload();
  await page.locator('html[data-theme=dark] main [data-tour=load-dev]').waitFor();
  await theme.click();
  await page.locator('html[data-theme=light] main [data-tour=load-dev]').waitFor();
  assert.equal(await page.locator('[data-resume-workspace]').count(), 0);
  for (const width of [320, 390, 768, 1024, 1440, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `home overflow at ${width}`);
  }
  checks.push('Two T2 figures link to their original PDF pages, display preference survives reload and home fits six viewport widths');
  const hero = page.locator('img[src="/pilot/t2-p10.webp"]');
  await hero.waitFor({state:'visible'});
  await hero.evaluate(image => image.decode());
  assert.ok(await hero.evaluate(image => image.naturalWidth > 500));
  await page.screenshot({path: join(output, `${prefix}-welcome.png`)});
  await page.locator('[data-t2-toggle]').click();
  await page.locator('[data-t2-as-of="2026-08-27"]').click();
  assert.equal(await page.locator('[data-t2-report]').count(), 1);
  assert.doesNotMatch(await page.locator('[data-t2-update]').innerText(), /2027/);
  await page.locator('[data-t2-as-of="2026-08-28"]').click();
  assert.equal(await page.locator('[data-t2-report]').count(), 2);
  assert.match(await page.locator('[data-t2-result]').innerText(), /2025.*2027/);
  await page.locator('[data-t2-toggle]').click();
  checks.push('Independent T2 case respects 27/28 August release boundary and shows both dated observations');
  await page.locator('[data-monitor-open]').click();
  for (const [code, kind] of [['00171','individuals'], ['01747','both']]) {
    await page.locator('[data-hkex-code]').fill(code);
    const lookup = page.waitForResponse(r => r.url().includes(`/api/hkex?code=${code}&`));
    await page.locator('[data-hkex-search]').click();
    const reply = await lookup;
    assert.equal(reply.status(), 200, `HKEX ${code} HTTP ${reply.status()}`);
    const result = await reply.json();
    assert.ok(Number.isFinite(Date.parse(result.retrievedAt)));
    assert.ok(result.items.some(item => item.scope === kind && Number.isFinite(Date.parse(item.retrievedAt))));
    assert.ok(result.items.some(item => item.scope === kind), `HKEX ${code}: ${JSON.stringify(result)}`);
    const event = page.locator(`[data-hkex-result="${kind}"]`).first();
    await event.waitFor({timeout:25000});
    assert.match(await event.locator('[data-hkex-retrieved]').innerText(),/HKT/);
    assert.match(await event.locator('[data-hkex-source]').getAttribute('href'), /^https:\/\/www\.hkex\.com\.hk\//);
    assert.equal(await event.locator('[data-hkex-link]').count(),kind==='both'?1:0);
    assert.match(await event.locator('[data-hkex-assessment]').innerText(),/No direct impact.*established/);
    if (kind === 'both') {
      await event.locator('[data-hkex-link]').click();
      const form = page.locator('[data-monitor-editor=event]');
      assert.equal(await form.locator('[name=entity]').inputValue(), '');
      assert.equal(await form.locator('[name=confirmed]').isChecked(), false);
      await page.keyboard.press('Escape');
      await form.waitFor({state:'detached'});
    }
  }
  await page.locator('[data-brand-home]').click();
  const recent = page.locator('[data-reopen-hkex]');
  assert.match(await recent.innerText(),/01747/);
  await page.screenshot({path:join(output,`${prefix}-monitor-overview.png`)});
  await recent.click();
  await page.locator('[data-hkex-result=both]').first().waitFor();
  await page.locator('[data-brand-home]').click();
  await page.locator('#home-objective').fill('Nguồn đâu?');
  await page.locator('#home-objective').press('Enter');
  await page.locator('[data-hkex-result=both]').first().waitFor();
  checks.push('HKEX evidence and instrument relevance remain available after returning to the monitoring overview');
  await page.locator('[data-hkex-code]').fill('');
  checks.push('Official HKEX decisions distinguish 00171 individuals from 01747 company and individuals; no automatic link');
  await page.locator('[data-monitor-refresh]').click();
  const feed = page.locator('[data-monitor-feed]');
  await feed.locator('[data-monitor-link]').first().waitFor({timeout:25000});
  const links = await feed.locator('a').evaluateAll(nodes => nodes.map(node=>node.href));
  assert.ok(links.length > 0 && links.every(url=>/^https:\/\/(www\.)?hkma\.gov\.hk\//.test(url)));
  await feed.scrollIntoViewIfNeeded();
  await page.screenshot({path:join(output,`${prefix}-hkma.png`)});
  await feed.locator('[data-monitor-link]').first().click();
  const editor = page.locator('[data-monitor-editor="event"]');
  assert.equal(await editor.locator('[name=entity]').inputValue(), '');
  assert.equal(await editor.locator('[name=confirmed]').isChecked(), false);
  assert.equal(await editor.locator('a').getAttribute('href'),links[0]);
  await page.keyboard.press('Escape');
  await editor.waitFor({state:'detached'});
  await feed.locator('button[aria-expanded=true]').click();
  await feed.locator('[data-monitor-link]').first().waitFor({state:'hidden'});
  assert.equal(await page.locator('[data-monitor-row]').count(),0);
  checks.push('Live HKMA releases retain official links and require an explicit entity and reviewer confirmation');
  await page.locator('[data-monitor-demo]').click();
  await page.locator('[data-monitor-row="event"]').click();
  await page.locator('[data-monitor-crosscheck="esg"]').click();
  await page.locator('[data-monitor-detail="esg"]').waitFor();
  await page.locator('[data-monitor-crosscheck="event"]').click();
  await page.locator('[data-monitor-crosscheck="sll"]').filter({hasText:'Wastewater'}).click();
  const detail = page.locator('[data-monitor-detail="sll"]');
  await detail.waitFor();
  await detail.locator('[data-monitor-kpi]').waitFor();
  assert.match(await detail.locator('[data-monitor-reported]').innerText(),/2025/);
  assert.match(await detail.innerText(), /1,?280/);
  await page.locator('[data-monitoring-hub]').evaluate(el=>el.scrollIntoView({block:'start'}));
  await page.screenshot({path:join(output,`${prefix}-monitoring.png`)});
  await page.locator('[data-monitor-date]').fill('2025-01-15');
  assert.equal(await page.locator('[data-monitor-row=event]').count(),0);
  assert.doesNotMatch(await detail.innerText(), /1,?280/);
  assert.doesNotMatch(await detail.locator('[data-monitor-reported]').innerText(),/2025/);
  await page.setViewportSize({width:390,height:844});
  await noOverflow(page);
  await page.setViewportSize({width:1280,height:800});
  await page.locator('[data-monitor-demo]').click();
  assert.equal(await page.locator('[data-monitor-row]').count(),0);
  // Exercise real storage, keeping the QA record separate from the public feed.
  await page.locator('[data-monitor-add=esg]').click();
  const disclosure = page.locator('[data-monitor-editor=esg]');
  for (const [name,value] of Object.entries({entity:'Fictional QA Ltd',stockCode:'99998',period:'FY2025',title:'Synthetic disclosure for browser QA',source:'QA p.2',url:'https://example.org/qa',published:'2025-06-15'})) {
    await disclosure.locator(`[name=${name}]`).fill(value);
  }
  await disclosure.locator('button[type=submit]').click();
  await page.locator('[data-monitor-review]').click();
  const review = page.locator('[data-monitor-review-form]');
  await review.locator('[name=reviewer]').fill('QA reviewer');
  await review.locator('[name=note]').fill('Recheck the reporting period');
  await review.locator('button[type=submit]').click();
  await page.locator('[data-monitor-reviewed]').waitFor();
  await reloadHome(page);
  await page.locator('[data-tour=load-dev]:enabled').first().waitFor();
  await resumeSaved(page);
  await page.locator('[data-monitoring-hub]').waitFor();
  await page.locator('[data-monitor-row=esg]').waitFor();
  await page.locator('[data-monitor-reviewed]').waitFor();
  const reviewCase = JSON.parse(await exported(page,page.locator('[data-monitor-handoff]')));
  assert.equal(reviewCase.review.note,'Recheck the reporting period');
  const savedPack = JSON.parse(await exported(page,page.locator('[data-monitor-export]')));
  assert.equal(savedPack.records.length,1);
  assert.doesNotMatch(JSON.stringify(savedPack),/QA reviewer|Recheck the reporting period/);
  savedPack.records.push({kind:'event',entity:'Fictional QA Ltd',title:'Synthetic notice',published:'2025-09-01',occurred:null,category:'notice',source:'QA bulletin',url:'https://example.org/notice'});
  await page.locator('[data-monitor-import-open]').click();
  const merge = page.locator('[data-monitor-import]');
  await merge.locator('input[type=file]').setInputFiles({name:'test-monitor.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(savedPack))});
  await merge.locator('[name=confirmed]').check();
  await merge.locator('button[type=submit]').click();
  await page.locator('[data-monitor-crosscheck=esg]').click();
  await page.locator('[data-monitor-detail=esg]').waitFor();
  assert.equal(await page.locator('[data-monitor-row]').count(),2);
  assert.equal(await page.locator('[data-monitor-reviewed]').count(),0);
  checks.push('Monitoring records and reviews survive reload, exports separate notes, and a new linked notice reopens review without duplicate imports');
  await page.getByRole('button',{name:/All bonds/}).click();
  checks.push('Synthetic SLL target, ESG disclosure and event cross-link in both directions; dates prevent look-ahead and demo exits cleanly');
  await page.getByRole("button", { name: "Open 3 PDFs", exact: true }).click();
  await page.getByRole("tab", { name: "Documents 3", exact: true }).waitFor();
  await page.screenshot({ path: join(output, `${prefix}-library.png`) });
  checks.push("Pinned AAHK source package loads with three documents and no claims");

  const devPack = await page.evaluate(async () => {
    const response = await fetch("/pilot/workspace.dev.json");
    return response.ok ? response.json() : null;
  });
  assert.ok(devPack, "Expected the pinned five-document DEV workspace JSON");
  assert.equal(devPack.documents.length, 5);
  assert.equal(devPack.claims.length, 16);
  assert.equal(devPack.evidence.length, 16);
  assert.equal(devPack.documentBondLinks.length, 4);
  assert.deepEqual(devPack.reviews, []);
  for (const doc of devPack.documents) {
    assert.equal(doc.pdfPath, `/pilot/${doc.filename}`);
    // Verify the source asset independently of transport compression. The
    // Original PDF check below uses the browser's normal request headers.
    const response = await page.request.get(new URL(doc.pdfPath, baseUrl).href, {
      headers: { "accept-encoding": "identity" },
    });
    assert.equal(response.status(), 200, `Pinned source is unavailable: ${doc.id}`);
    assert.match(response.headers()["content-type"] ?? "", /pdf|octet-stream/i);
  }
  checks.push("DEV workspace exposes five pinned PDFs, 16 claims, 16 evidence rows and four links");

  for (const accept of [false,true]) {
    const confirmation = page.waitForEvent('dialog',{timeout:8000}).then(async dialog => {
      const summary = dialog.message();
      if (accept) await dialog.accept(); else await dialog.dismiss();
      assert.match(summary,/5 documents · 16 claims/);
      assert.match(summary,/Uploaded PDFs retained: 0 · Missing: 0 · Uploaded PDFs to remove: 0/);
    });
    await Promise.all([confirmation, page.getByRole('button',{name:'Explore AAHK example',exact:true}).first().click()]);
    await page.getByRole('tab',{name:`Documents ${accept ? 5 : 3}`,exact:true}).waitFor();
  }
  checks.push('Switching from the three practice PDFs to the prepared example requires confirmation; cancel keeps all three sources');
  await page.getByRole("tab", { name: "Evidence 16", exact: true }).waitFor();
  assert.doesNotMatch(await page.locator("main").innerText(), /\b1 claims\b/);
  assert.match(await page.locator("main").innerText(), /\b1 claim\b/);
  const library = page.locator('main article.library-row');
  assert.equal(await library.count(), 5);
  assert.deepEqual(await library.locator('time').evaluateAll(nodes => nodes.map(node => node.dateTime)), devPack.documents.map(doc => doc.publicationDate));
  const search = page.getByRole('searchbox', {name:'Search workspace'});
  await search.fill('2022/23');
  assert.equal(await library.count(), 1);
  await search.fill('no matching source title');
  await page.getByText('No matching documents. Clear the filters or change your search.', {exact:true}).waitFor();
  await search.clear();
  assert.equal(await library.count(), 5);
  for (const locale of ['vi','zh','en']) {
    await page.locator('header select').selectOption(locale);
    await page.getByRole('status').filter({hasText: {
      vi: 'Đã nạp gói DEV AAHK', zh: '已載入 AAHK 開發示範', en: 'Loaded the AAHK DEV sample',
    }[locale]}).waitFor();
    const fits = await page.getByRole('searchbox').evaluate(el => {
      const s = getComputedStyle(el), ctx = document.createElement('canvas').getContext('2d');
      ctx.font = `${s.fontSize} ${s.fontFamily}`;
      return ctx.measureText(el.placeholder).width <= el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    });
    assert.ok(fits, locale);
  }
  checks.push('Document rows match all five publication dates and search restores the library after one or zero matches');
  await page.locator('[data-tour="source-choice"]').getByRole('button', {name:'Add my bond and source'}).click();
  await page.getByRole('heading', {name:'Add a green bond'}).waitFor();
  await page.keyboard.press('Escape');
  checks.push('Singular claim labels and add-bond flow are correct with existing holdings');
  await page.getByRole("button", { name: "Read document", exact: true }).nth(4).click();
  await page.getByLabel("PDF page", { exact: true }).selectOption("6");
  assert.match(await page.locator(".document-page").innerText(), /fully allocated\s+or\s+earmarked\s+as\s+of\s+31\s+March\s+2023/);
  await page.screenshot({ path: join(output, `${prefix}-dev-pack.png`) });
  checks.push("DEV loader opens D005 at the source page with its 2023 wording");
  await page.getByRole('button', {name:'Home', exact:true}).click();
  await page.locator('main [data-example-year="2024"]').waitFor();
  assert.equal(await page.locator('.document-page').count(), 0);
  for (const [lang, label, width] of [['vi','Tiếp tục làm việc',390], ['zh','繼續工作',320], ['en','Resume workspace',1280]]) {
    await page.setViewportSize({ width, height:800 });
    await page.locator('header select').selectOption(lang);
    await page.getByRole('button', {name:label, exact:true}).waitFor();
    await noOverflow(page);
  }
  await resumeSaved(page);
  assert.equal(await page.getByLabel('PDF page', {exact:true}).inputValue(), '6');
  await page.locator('[data-brand-home]').click();
  await page.locator('[data-resume-workspace]').waitFor();
  await page.locator('main [data-tour=load-dev]').click();
  await page.getByRole('tab', {name:'Documents 5',exact:true}).waitFor();
  await page.getByRole('tab', {name:'Evidence 16',exact:true}).waitFor();
  checks.push('Home and logo reopen the T2 landing page, resume keeps the PDF page, and reopening AAHK avoids duplicates in EN/VI/ZH-HK');
  await page.getByRole('button', {name:'Read document',exact:true}).nth(4).click();
  await page.getByRole("button", { name: "Back to library", exact: true }).click();
  await page.getByRole("tab", { name: "Findings", exact: true }).click();
  await runAnalysis(page);
  for (const findingId of ["F-R1-B001", "F-R2-B001", "F-R3-B001", "F-R4-B001"]) {
    await page.locator(`[data-finding-id="${findingId}"] h3[id="finding-${findingId}"]`).waitFor({ timeout: 12000 });
  }
  assert.deepEqual(await page.locator('[data-finding-id] h3[id^=finding-]').allTextContents(), ['Financing and refinancing split', 'Allocation status', 'T2 Concourse allocation', 'Estimated environmental impact']);
  await page.locator('[data-brand-home]').click();
  await page.locator('#home-objective').fill('Any new alerts?');
  await page.locator('#home-objective').press('Enter');
  const alerts = page.locator('[data-alert-summary]');
  assert.match(await alerts.innerText(),/2025-12-31[\s\S]*HKT[\s\S]*YES alerts: 0 · Needs human review: 1 · Reported changes: 3/);
  assert.match(await alerts.innerText(),/no last-visit baseline/);
  await alerts.getByRole('button',{name:/Review first: Financing and refinancing split/}).click();
  await page.locator('#finding-F-R4-B001:focus').waitFor({timeout:5000});
  checks.push('Current alerts show dated replay scope, separate review from YES and focus the financing question');
  await page.getByRole('navigation', {name:'Findings'}).getByRole('button', {name:/T2 Concourse allocation/}).click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'finding-F-R2-B001');
  checks.push('Plain-language topics replace rule codes in all four headings and the jump link moves keyboard focus to the T2 result');
  // Machine enums stay inspectable in audit details and attributes.
  assert.equal(await page.getByText("Machine proposal", { exact: true }).count(), 4);
  assert.equal(await page.locator('[data-finding-id][data-machine-status="SUPPORTED"]').count(), 3);
  assert.equal(await page.locator('[data-finding-id][data-machine-status="UNVERIFIED"][data-machine-alert="NEEDS_REVIEW"]').count(), 1);
  assert.equal(await page.locator('[data-machine-alert="YES"]').count(), 0);
  assert.equal(await page.getByText("Rule match", {exact:true}).count(), 3);
  assert.equal(await page.getByText(/^No alert/).count(), 3);
  assert.equal(await page.getByText(/^Needs human review/).count(), 1);
  // Triage order: the item that needs human review (R4, UNVERIFIED) comes
  // before the three supported/no-alert findings.
  assert.deepEqual(
    await page.locator("[data-finding-id]").evaluateAll((cards) => cards.map((card) => card.getAttribute("data-finding-id"))),
    ["F-R4-B001", "F-R1-B001", "F-R2-B001", "F-R3-B001"],
  );
  const localFindings = await page.locator("main").innerText();
  assert.match(localFindings, /up \+126 \(\+2\.08%\)/);
  assert.match(localFindings, /17,500 → 17,100 tCO2e\/year \(-400, -2\.29%\)/);
  const r4Form = page.locator('[data-finding-id="F-R4-B001"] form');
  const decision = r4Form.locator('select[name=decision]');
  assert.equal(await decision.inputValue(), '');
  assert.equal(await decision.evaluate(el => el.validity.valueMissing), true);
  await decision.selectOption('SUPPORTED');
  await r4Form.locator('textarea[name=reason]').fill('Temporary draft for claim 1');
  await r4Form.locator('select[name=claimId]').selectOption({index:1});
  assert.equal(await decision.inputValue(), '');
  assert.equal(await r4Form.locator('textarea[name=reason]').inputValue(), '');
  await r4Form.locator('select[name=claimId]').selectOption({index:0});
  checks.push('A finding starts undecided and changing claims clears the previous choice and reason');
  assert.match(localFindings, /ratio for 2025-03-31/);
  assert.doesNotMatch(localFindings, /Trạng thái vốn|tăng \+126|CHUA_DU|Giữ |hiệu quả|performance improved/);
  assert.match(localFindings, /does not establish a change in measured performance/);
  await page.evaluate(async () => { await document.fonts.ready; scrollTo(0,0); });
  const layout = await page.evaluate(() => {
    const helper = document.querySelector('[data-passage-helper]').getBoundingClientRect();
    const first = document.querySelector('[data-finding-id]').getBoundingClientRect();
    return { top:first.top, clear:helper.right <= first.left };
  });
  assert.ok(layout.top < 680 && layout.clear, JSON.stringify(layout));
  console.log('1280x800 first finding:', layout);
  for (const locale of ['vi','zh','en']) {
    await page.locator('header select').selectOption(locale);
    const result = await page.locator('[data-finding-id="F-R2-B001"]').innerText();
    if (locale === 'vi') {
      assert.match(result, /Trạng thái: Chưa duyệt/);
      assert.match(result, /6\.177 triệu HK\$/);
      assert.match(result, /\+2,08%/);
      assert.match(result, /31\/03\/2025/);
    }
    const ratioCard = await page.locator('[data-finding-id="F-R4-B001"]').innerText();
    assert.doesNotMatch(ratioCard, /CHUA_DU/);
    assert.match(ratioCard, /51% \/ 49%/);
    await noOverflow(page);
  }
  checks.push('First result, unobstructed helper, EN/VI/ZH search fit and R2/R3/R4 localization at 1280x800');
  await page.screenshot({ path: join(output, `${prefix}-findings.png`) });
  checks.push(
    "Pinned DEV replay loads four approved findings; R4 is UNVERIFIED/NEEDS_REVIEW and no alert is YES",
  );

  await page.locator('[data-brand-home]').click();
  if (await page.locator('[data-monitoring-center]').count()) {
    const center = page.locator('[data-monitoring-center][data-center-ready="true"]');
    await center.waitFor({ timeout: 10000 });
    const baselineBox = center.locator('[data-center-baseline-state]');
    assert.equal(await baselineBox.getAttribute('data-center-baseline-state'), 'no_baseline');
    assert.match(await baselineBox.innerText(), /No last-visit baseline saved yet/);
    assert.equal(await center.locator('[data-center-new-count]').count(), 0);
    const firstFinding = center.locator('[data-center-item="finding"]').first();
    await firstFinding.waitFor();
    assert.equal(await firstFinding.getAttribute('data-lifecycle'), 'unclassified');
    assert.equal(await firstFinding.getAttribute('data-new'), 'false');
    await center.locator('[data-center-baseline]').click();
    assert.equal(await baselineBox.getAttribute('data-center-baseline-state'), 'comparable');
    assert.match(await baselineBox.innerText(), /0 new · 0 changed · 0 no longer in the current result/);
    assert.match(await center.locator('[data-center-new-count]').innerText(), /0/);
    assert.equal(await firstFinding.getAttribute('data-lifecycle'), 'seen');
    await firstFinding.locator('[data-center-action="start"]').click();
    assert.equal(await firstFinding.getAttribute('data-lifecycle'), 'in_progress');
    await firstFinding.locator('[data-center-action="resolve"]').click();
    await center.locator('[data-center-filter="state"]').selectOption('resolved');
    const resolvedItem = center.locator('[data-center-list] [data-center-item="finding"]').first();
    await resolvedItem.waitFor();
    assert.equal(await resolvedItem.getAttribute('data-lifecycle'), 'resolved');
    assert.equal(await resolvedItem.locator('[data-center-action="reopen"]').count(), 1);
    assert.equal(await center.locator('[data-center-list] [data-center-item]').count(), 1);
    await center.locator('[data-center-filter="state"]').selectOption('all');
    await center.locator('[data-center-filter="priority"]').selectOption('low');
    assert.ok((await center.locator('[data-center-list] [data-center-item]').count()) >= 1);
    assert.ok((await center.locator('[data-center-list] [data-center-item]').evaluateAll(
      (nodes) => nodes.every((node) => node.getAttribute('data-priority') === 'low'),
    )));
    await center.locator('[data-center-filter="priority"]').selectOption('all');
    await center.locator('[data-center-list] [data-center-item="finding"][data-lifecycle="resolved"] [data-center-action="reopen"]').click();
    assert.equal(await firstFinding.getAttribute('data-lifecycle'), 'reopened');
    const centerExport = JSON.parse(await exported(page, center.locator('[data-center-export]')));
    assert.equal(centerExport.schema, 'verigreen-monitoring-center-v1');
    assert.equal(centerExport.state.version, 1);
    assert.ok(centerExport.state.history.some((row) => row.action === 'baseline_saved'));
    assert.ok(centerExport.state.history.some((row) => row.action === 'resolved'));
    assert.equal(JSON.stringify(centerExport).includes('server-secret'), false);
    assert.match(
      await center.locator('[data-center-storage-note]').innerText(),
      /stored separately in this browser; they are not included in the workspace backup/,
    );
    await center.locator('[data-center-history] summary').click();
    assert.match(await center.locator('[data-center-history]').innerText(), /Baseline saved/);
    // The centre works on a narrow screen and reports local service mode honestly.
    await page.setViewportSize({ width: 390, height: 844 });
    await noOverflow(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.locator('#home-objective').fill('Service status');
    await page.locator('#home-objective').press('Enter');
    const serviceReply = page.locator('[data-local-reply="service"]');
    await serviceReply.waitFor();
    await serviceReply.locator('[data-service-summary]:not([data-service-mode="loading"])').waitFor();
    assert.match(
      await serviceReply.innerText(),
      /Not configured|not valid|unreachable|Scheduler|scheduler/,
    );
    assert.match(await serviceReply.innerText(), /never sent without approval|no external availability|not zero|not as zero/i);
    await page.locator('#home-objective').fill('What failed overnight?');
    await page.locator('#home-objective').press('Enter');
    const failedReply = page.locator('[data-local-reply="service"]');
    await failedReply.waitFor();
    await failedReply.locator('[data-service-summary]:not([data-service-mode="loading"])').waitFor();
    assert.match(await failedReply.innerText(), /Background monitoring service/);
    await page.locator('#home-objective').fill('Which assets are unchecked?');
    await page.locator('#home-objective').press('Enter');
    const coverageReply = page.locator('[data-local-reply="coverage"]');
    await coverageReply.waitFor();
    assert.match(
      await coverageReply.innerText(),
      /Every selected asset has at least one cited claim|Coverage only/,
    );
    await page.locator('#home-objective').fill('Which alerts are new?');
    await page.locator('#home-objective').press('Enter');
    const newAlertsReply = page.locator('[data-local-reply="alerts"]');
    await newAlertsReply.waitFor();
    assert.match(await newAlertsReply.innerText(), /new finding\(s\)|no longer in the current result|last-visit baseline/);
    checks.push(
      'Alert centre starts without a baseline, saves one explicitly, tracks lifecycle/filters/history/export and answers service and coverage locally',
    );
  }
  await resumeSaved(page);
  await page.getByRole('tab', { name: /^Findings/ }).click();
  await page.locator('[data-finding-id="F-R4-B001"]').waitFor({ timeout: 12000 });

  await page.locator('[data-issuer-questions] summary').click();
  assert.match(await page.locator('[data-issuer-questions] textarea').inputValue(), /51%.*49%.*2025-03-31/);
  await page.locator('[data-issuer-questions] textarea').fill('Please clarify the allocation split.');
  const questions = await exported(page, page.locator('[data-export-questions]'));
  assert.match(questions, /F-R4-B001\s+Please clarify the allocation split\./);
  assert.match(questions, /p\.6/);
  assert.doesNotMatch(questions, /F-R1-B001/);
  await page.locator('[data-issuer-questions] summary').click();
  checks.push('Issuer questions can be edited and exported with source references for open items only');
  const cited = page.getByRole('button', {name:'C002', exact:true}).first();
  await cited.evaluate(el => el.scrollIntoView({block:'center'}));
  const origin = await page.evaluate(() => scrollY);
  await cited.click();
  await page.locator('.document-page mark').waitFor();
  assert.match(await page.locator('.document-page mark').innerText(), /Total\s+7,850\s+million/);
  assert.equal(await page.getByLabel('PDF page',{exact:true}).inputValue(),'6');
  await page.getByRole('button',{name:'Original PDF',exact:true}).click();
  await page.waitForFunction(() => document.querySelector('main canvas:not([hidden])')?.width > 320, null, {timeout:60000});
  await page.getByRole('button',{name:'Back to previous view'}).click();
  await page.waitForFunction(y => Math.abs(scrollY-y)<5 && document.activeElement?.textContent.includes('C002'),origin);
  checks.push('C002 highlights across line breaks, opens PDF table and returns to exact button and scroll offset');
  await page.getByRole("button", { name: "C006", exact: true }).click();
  await page.getByLabel("PDF page", { exact: true }).waitFor();
  assert.equal(await page.getByLabel("PDF page", { exact: true }).inputValue(), "10");
  assert.match(await page.locator(".document-page").innerText(), /6,177 million/);
  // The reader opened from a finding remembers where it came from and shows
  // "Back to previous view"; a plain library open shows "Back to library".
  await page.getByRole("button", { name: /Back to (library|previous view)/, exact: false }).click();
  await page.getByRole("tab", { name: "Findings 4", exact: true }).click();
  assert.equal(await page.locator('[data-issuer-questions] textarea').inputValue(),'Please clarify the allocation split.');
  checks.push('An edited question survives opening the cited PDF and returning to the same comparison');
  checks.push("A finding opens its cited claim in the source PDF at the evidence page");

  await page.getByRole('tab',{name:/^Evidence/}).click();
  await page.locator('[data-evidence-qa] > summary').click();
  await page.locator('[data-qa-example=split]').click();
  assert.match(await page.locator('[data-qa-answer]').innerText(), /51%/);
  await page.locator('[data-qa-example=project]').click();
  assert.match(await page.locator('[data-qa-change]').first().innerText(), /126/);
  await page.locator('[data-qa-example=emissions]').click();
  assert.match(await page.locator('[data-qa-change]').first().innerText(), /400/);
  await page.locator('[data-qa-open=EV010]').first().click();
  assert.equal(await page.getByLabel('PDF page',{exact:true}).inputValue(), '10');
  await page.getByRole('button',{name:/Back to (library|previous view)/}).click();
  await page.getByRole('tab',{name:/^Evidence/}).click();
  checks.push('Local evidence questions retrieve the split, T2 change and estimated emissions and open p.10');
  await page.evaluate(() => { window.print = () => window.dispatchEvent(new Event('beforeprint')); });
  await page.locator('[data-print-evidence]').click();
  await page.locator('[data-print-evidence]').click();
  assert.equal(await page.locator('[data-verigreen-paper]').count(), 1);
  await page.emulateMedia({media:'print'});
  const paper = page.locator('[data-verigreen-paper]');
  const printed = await paper.innerText();
  assert.match(printed, /Airport Authority.*US00946AAG94/);
  assert.doesNotMatch(printed, /Engine: UNKNOWN|`US00946AAG94/);
  assert.match(printed, /\+2\.08%/);
  assert.match(printed, /4 pending, 0 recorded/);
  assert.match(printed, /Refinancing 49%/);
  assert.match(printed, /-2\.29%/);
  assert.doesNotMatch(printed, /CHUA_DU|Effective status \/ alert|thay đổi từ|Ghi nhận/);
  assert.ok((await page.pdf({preferCSSPageSize:true,path:join(output,`${prefix}-evidence.pdf`)})).length > 10000);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await page.emulateMedia({media:'screen'});
  assert.equal(await paper.count(), 0);
  for (const [lang, heading] of [['vi','Tóm tắt ngoại lệ'], ['zh','例外事項摘要']]) {
    await page.locator('header select').selectOption(lang);
    await page.locator('[data-print-evidence]').click();
    const wording = await paper.textContent();
    assert.ok(wording.includes(heading) && wording.includes('Refinancing 49%') && wording.includes('USY000AKAF44'));
    assert.doesNotMatch(wording, /CHUA_DU|Effective status|Exception summary|Engine: UNKNOWN/);
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  }
  await page.locator('header select').selectOption('en');
  checks.push('Vietnamese and Traditional Chinese print views retain the source wording and ISIN');
  await page.getByRole('tab',{name:/^Findings/}).click();
  checks.push('Print layout produces a PDF with instrument, split and consistent change, then restores the desk');

  const replayDate = page.getByLabel("Replay as-of date (optional)");
  await replayDate.fill("2024-09-01");
  await runAnalysis(page);
  await page.getByRole("heading", { name: "Financing and refinancing split", exact: true }).waitFor({ timeout: 12000 });
  assert.equal(await page.locator('[data-finding-id]').count(), 1);
  assert.equal(await page.getByText("SUPPORTED", { exact: true }).count(), 0);
  assert.match(await page.locator("main").innerText(), /through 2024-03-31/);
  await page.getByText(/Saved analysis history · 2/).waitFor();
  await reloadHome(page);
  await resumeSaved(page);
  await page.getByRole("tab", { name: "Findings 1", exact: true }).click();
  assert.equal(await replayDate.inputValue(), "2024-09-01");
  assert.equal(await page.getByText("Stale", { exact: true }).count(), 0);
  await page.getByText(/Saved analysis history · 2/).click();
  await page.getByRole("button", { name: "Load", exact: true }).last().click();
  await page.getByRole("tab", { name: "Findings 4", exact: true }).waitFor();
  assert.equal(await replayDate.inputValue(), "2025-12-31");
  assert.equal(await page.getByText("Stale", { exact: true }).count(), 0);
  checks.push("2024-09-01 returns R4 only; reload and history restore the correct dates and findings without false stale warnings");

  await replayDate.fill("2023-01-15");
  await runAnalysis(page);
  await page.getByText("No findings in this analysis result.").waitFor({ timeout: 12000 });
  assert.equal(await page.locator('[data-finding-id]').count(), 0);
  checks.push("Replay 2023-01-15 returns an explicit empty findings result");
  await page.getByRole('tab',{name:/^Report/}).click();
  assert.equal(await page.locator('[data-report-as-of]').inputValue(), '2023-01-15');
  assert.equal(await page.locator('[data-report-claim]:checked').count(),2);
  assert.equal(await page.locator('[data-report-analysis]').getAttribute('data-report-analysis'),'zero');
  assert.doesNotMatch(await page.locator('main').innerText(), /7,850 million/);
  await page.screenshot({path: join(output,`${prefix}-historical-report.png`)});
  await page.locator('[data-report-as-of]').fill('2024-09-01');
  assert.equal(await page.locator('[data-report-claim]').count(),9);
  assert.equal(await page.locator('[data-report-analysis]').getAttribute('data-report-analysis'),'date-mismatch');
  await page.locator('[data-report-as-of]').fill('2025-12-31');
  assert.equal(await page.locator('[data-report-claim]').count(),16);
  await page.getByRole('tab',{name:/^Evidence/}).click();
  assert.doesNotMatch(await page.locator('main').innerText(), /VALUE_NOT_ON_PAGE|UNIT_NOT_FOUND/);
  await page.locator('[data-tour=findings-tab]').click();
  checks.push('Report cutoffs enforce 2/9/16 claims, zero is explicit, different dates exclude graph, grouped values and emissions units reconcile');

  await replayDate.fill("2025-01-01");
  await runAnalysis(page);
  // 2025-01-01 has no pinned fixture: with no graph service reachable the app
  // shows an explicit empty state; with the (local or hosted) service up, the
  // live engine answers and the result is labelled as live. It must never fall
  // back to the pinned 2025-12-31 fixture either way.
  const emptyState = page.locator('[data-comparison-state=failed]');
  const liveHeading = page.locator('[data-finding-id^="F-R"] h3').first();
  await Promise.race([
    emptyState.waitFor({ timeout: 15000 }),
    liveHeading.waitFor({ timeout: 15000 }),
  ]);
  if (await emptyState.isVisible().catch(() => false)) {
    assert.equal(await page.getByText("SUPPORTED", { exact: true }).count(), 0);
    checks.push("A replay date without a pinned fixture leaves findings empty without a default status");
  } else {
    const main2025 = await page.locator("main").innerText();
    assert.match(main2025, /Findings source: live graph service/);
    assert.doesNotMatch(main2025, /run-dev-replay-/);
    assert.equal(await page.locator("[data-finding-id]").count(), 1);
    assert.equal(await page.locator("[data-finding-id]").first().getAttribute("data-finding-id"), "F-R4-B001");
    checks.push("A date without a pinned fixture never reuses the pinned result: the live graph service answers, or the explicit empty state shows");
  }
  await page.getByRole("tab", { name: "Documents 5", exact: true }).click();
  await page.getByRole("button", { name: "Read document", exact: true }).nth(3).click();
  await page.getByLabel("PDF page", { exact: true }).selectOption("6");
  assert.match(await page.locator(".document-page").innerText(), /fully allocated\s+or\s+earmarked\s+as\s+of\s+31\s+March\s+2024/);
  await page.screenshot({ path: join(output, `${prefix}-dev-d004.png`) });
  await page.getByRole("button", { name: "Back to library", exact: true }).click();
  checks.push("D004 page 6 and D005 page 6 render their own cited allocation statements");

  await page.locator('[data-settings-data]').click();
  const devRecords = JSON.parse(
    await exported(page, page.getByRole("button", { name: "Export records", exact: true })),
  );
  // Reuse IDs on purpose. A saved run from the original workspace must be
  // inspectable in history, but unavailable for the replaced input.
  const changed = structuredClone(devRecords);
  const replacement = changed.documents.find(doc => doc.id === 'D003');
  replacement.origin = 'UPLOAD';
  delete replacement.pdfPath;
  replacement.sha256 = 'a'.repeat(64);
  changed.documents.find(doc => doc.id === 'D004').title += ' (QA revision)';
  const c6 = changed.claims.find(claim => claim.id === 'C006');
  c6.evidenceIds.push('QA-SECOND');
  changed.evidence.push({id:'QA-SECOND',documentId:'D003',page:6,quote:replacement.pages[5].text.trim().slice(0,50)});
  changed.reviews.push({id:'legacy-qa', claimId:'C006', decision:'OUTDATED', reason:'QA: legacy correction', reviewedAt:'2026-01-01T00:00:00Z'});
  await page.getByRole('tab',{name:/^Evidence/}).click();
  await page.locator('[data-review-direct=C006]').click();
  await page.locator('textarea[name=reason]').fill('QA: discard this draft on replacement');
  await page.locator('[data-settings-data]').click();
  const confirmation = page.waitForEvent('dialog',{timeout:8000}).then(async dialog => {
    const text = dialog.message();
    await dialog.accept();
    assert.match(text, /Missing: 1 .*Uploaded PDFs to remove: 0/);
  });
  await Promise.all([confirmation,page.locator('main input[accept=".json,application/json"]').setInputFiles({
    name:'qa-revision.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(changed)),
  })]);
  await page.locator('article.library-row').first().waitFor();
  await page.getByRole('tab',{name:/^Review queue/}).click();
  await page.getByLabel('Go to claim').selectOption('C006');
  assert.equal(await page.locator('textarea[name=reason]').inputValue(),'');
  const legacy = page.locator('[data-evidence-status=C006]');
  await legacy.getByText(/Original PDF missing/).first().waitFor();
  assert.match(await legacy.innerText(),/Legacy decision: Outdated/);
  assert.equal(await legacy.locator('[data-quote-match=MATCHED]').count(),2);
  await page.getByLabel('Cited page',{exact:true}).selectOption('QA-SECOND');
  await page.locator('[data-review-claim=C006] [data-explain-page="6"] mark').waitFor();
  await page.getByRole('tab',{name:/^Findings/}).click();
  await page.waitForURL(url => url.searchParams.get('section') === 'findings');
  await page.reload();
  await page.getByText(/Saved analysis history · [1-5]/).click();
  assert.equal(await page.locator('[data-finding-id]').count(),0);
  await page.getByRole('button',{name:'Load',exact:true}).first().click();
  await page.getByText(/does not match the current workspace/).waitFor();
  assert.equal(await page.locator('[data-finding-id]').count(),0);
  checks.push('Replacing records with reused IDs clears drafts, keeps legacy decisions, distinguishes two matched quotes from a missing PDF and rejects unrelated saved findings');
  await page.evaluate(async () => {
    await new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase("fingraph-product-v1");
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Could not clear the isolated QA workspace."));
    });
  });
  await reloadHome(page);
  await page.waitForFunction(() => {
    const input = document.querySelector('input[type="file"][accept=".json,application/json"]');
    return Boolean(input && !input.disabled);
  });
  await page.locator('input[type="file"][accept=".json,application/json"]').setInputFiles({
    name: "sentinel-dev-records.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(devRecords)),
  });
  await page.getByRole("tab", { name: "Documents 5", exact: true }).waitFor();
  await page.getByRole("tab", { name: "Evidence 16", exact: true }).waitFor();
  await page.getByRole("button", { name: "Read document", exact: true }).nth(3).click();
  await page.getByLabel("PDF page", { exact: true }).selectOption("6");
  assert.match(await page.locator(".document-page").innerText(), /fully allocated\s+or\s+earmarked\s+as\s+of\s+31\s+March\s+2024/);
  await page.screenshot({ path: join(output, `${prefix}-record-restore.png`) });
  checks.push("Five documents, 16 claims and 16 evidence records restore from a clean IndexedDB state");

  await page.evaluate(async () => {
    await new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase("fingraph-product-v1");
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Could not clear the isolated QA workspace."));
    });
  });
  await reloadHome(page);

  await page.getByRole("button", { name: "Open 3 PDFs", exact: true }).click();
  await page.getByRole("tab", { name: "Documents 3", exact: true }).waitFor();

  await page.getByRole("button", { name: "Read document", exact: true }).nth(2).click();
  await page.getByLabel("PDF page", { exact: true }).selectOption("6");
  const pageText = await page.locator(".document-page").innerText();
  const quote = pageText.match(/AAHK issued[\s\S]*?fully allocated\s+as\s+of\s+31\s+March\s+2025\./)?.[0];
  assert.ok(quote, "Expected bond allocation passage on PDF page 6");
  await page.getByRole("button", { name: "Capture claim", exact: true }).click();
  await page
    .locator("textarea[name=text]")
    .fill(
      "According to the report, the 2023 Green Bond issuance was fully allocated as of 31 March 2025.",
    );
  await page.locator("select[name=scope]").selectOption("BOND");
  await page.locator("select[name=basis]").selectOption("REPORTED_ACTUAL");
  await page.locator("input[name=scopeDescription]").fill("AAHK 2023 Green Bond");
  await page.locator("select[name=bondId]").selectOption("B001");
  await page.locator("input[name=eventDate]").fill("2025-03-31");
  await page.locator("textarea[name=quote]").fill("A deliberately invalid QA quotation.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("alert")
    .filter({ hasText: "quote must match" })
    .waitFor();
  await page.locator("textarea[name=quote]").fill(quote);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  checks.push(
    "Claim capture rejects an invalid quotation, then saves matching page evidence with bond scope",
  );

  await page.getByRole("button", { name: "Link bond", exact: true }).click();
  await page.locator("select[name=bondId]").selectOption("B001");
  await page.locator("select[name=relationship]").selectOption("REPORT_COVERS");
  await page.locator("textarea[name=quote]").fill(`2023 Green Bond\n${quote}`);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  checks.push("Document–bond applicability is a source-backed proposal, pending confirmation");

  await page.getByRole("button", { name: "Back to library", exact: true }).click();
  await page.getByRole("tab", { name: "Evidence 1", exact: true }).click();
  await page.locator('[data-evidence-status]').getByText('Pending human review',{exact:true}).waitFor();
  const report = await exported(
    page,
    page.getByRole("button", { name: "Export report", exact: true }),
  );
  assert.match(report, /PDF page 6/);
  assert.match(report, /Publication date: UNKNOWN/);
  assert.match(report, /Human review: PENDING/);
  checks.push("Report retains exact PDF page, unknown publication date and pending review status");

  await page.getByRole("tab", { name: "Review queue 1", exact: true }).click();
  assert.equal(await page.locator("select[name=decision]").inputValue(), "");
  assert.equal(await page.locator("select[name=decision]").evaluate(el=>el.validity.valueMissing), true);
  await page.locator("select[name=decision]").selectOption("SUPPORTED");
  await page
    .locator("textarea[name=reason]")
    .fill(
      "QA: D003 p.6 explicitly supports the reported allocation wording; this is not independent assurance of real-world allocation.",
    );
  await page.getByRole("button", { name: "Record human review", exact: true }).click();
  await page.getByText("Review history (1)", { exact: true }).waitFor();
  await page.locator("select[name=decision]").selectOption("UNVERIFIED");
  await page
    .locator("textarea[name=reason]")
    .fill(
      "QA follow-up: retain the claim for reviewer confirmation. Prior decision must remain in history.",
    );
  await page.getByRole("button", { name: "Record human review", exact: true }).click();
  await page.getByText("Review history (2)", { exact: true }).waitFor();
  await reloadHome(page);
  await resumeSaved(page);
  await page.getByRole("tab", { name: "Evidence 1", exact: true }).click();
  await page.getByText("Review history (2)", { exact: true }).waitFor();
  checks.push("Human review history and captured claim survive a full reload");

  // Separate workspace: resolve a finding without silently dismissing another
  // rule on the same claim. Automated output stays available in the audit UI.
  const reviewContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const reviewPage = await reviewContext.newPage();
  observe(reviewPage);
  const reviewPack = structuredClone(devPack);
  reviewPack.claims = reviewPack.claims.slice(0, 1).map((claim) => ({ ...claim, scope: "PORTFOLIO", scopeDescription: "Eligible investments" }));
  const reviewClaimId = reviewPack.claims[0].id;
  const reviewEvidence = reviewPack.claims[0].evidenceIds;
  reviewPack.evidence = reviewPack.evidence.filter((item) => reviewEvidence.includes(item.id));
  const fakeFindings = ["G6", "G7"].map((rule) => ({
    id: `F-${rule}-review-regression`, claimIds: [reviewClaimId], evidenceIds: reviewEvidence,
    status: "CONTRADICTED", alertDecision: "YES",
    reason: `Metric (bond ${reviewPack.claims[0].bondId}) requires a review.`, nextAction: "Check the source.",
  }));
  await reviewPage.route("**/analyze", async (route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ contractVersion: "sentinel-analysis-v1", requestId: route.request().postDataJSON().requestId, findings: fakeFindings }),
  }));
  await reviewPage.goto(baseUrl);
  await reviewPage.getByRole("button", { name: "No, go to workspace", exact: true }).click();
  await reviewPage.locator('input[type="file"][accept=".json,application/json"]').setInputFiles({
    name: "review-regression.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(reviewPack)),
  });
  await reviewPage.getByRole("tab", { name: "Evidence 1", exact: true }).waitFor();
  await reviewPage.getByRole("tab", { name: "Findings", exact: true }).click();
  let graphRequests = 0;
  reviewPage.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith('/analyze')) graphRequests++;
  });
  await reviewPage.evaluate(() => {
    const digest = SubtleCrypto.prototype.digest;
    SubtleCrypto.prototype.digest = function() {
      SubtleCrypto.prototype.digest = digest;
      return Promise.reject(new Error('QA: digest unavailable'));
    };
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(...args) {
      if (this.name === 'analyses') {
        window.qaUnsavedAnalysis = structuredClone(args[0]);
        IDBObjectStore.prototype.put = put;
        this.transaction.abort();
        throw new DOMException('QA failed analysis write','QuotaExceededError');
      }
      return put.apply(this,args);
    };
  });
  await runAnalysis(reviewPage);
  const firstFinding = reviewPage.locator(`[data-finding-id="${fakeFindings[0].id}"]`);
  await firstFinding.getByRole('heading',{name:'Different figures for one period'}).waitFor();
  assert.match(await firstFinding.innerText(), /Portfolio scope/);
  const retrySave = reviewPage.getByRole('button',{name:'Retry saving analysis',exact:true});
  await retrySave.waitFor();
  assert.ok(await reviewPage.locator('[data-tour=asof-date]').isDisabled());
  assert.ok(await reviewPage.locator('[data-tour=run-analysis]').isDisabled());
  assert.equal(await reviewPage.evaluate(() => Boolean(window.qaUnsavedAnalysis)),false);
  const discard = reviewPage.getByRole('button',{name:'Discard unsaved analysis',exact:true});
  reviewPage.once('dialog', dialog => dialog.dismiss());
  await discard.click();
  await retrySave.click();
  await reviewPage.waitForFunction(() => Boolean(window.qaUnsavedAnalysis));
  checks.push('An interrupted digest keeps the result, blocks cutoff changes and reruns, and allows cancelling discard before retry');
  const record = async (card) => {
    await card.locator("select[name=decision]").selectOption("SUPPORTED");
    await card.locator("textarea[name=reason]").fill("QA: source reviewed; alert dismissed with evidence.");
    await card.getByRole("button", { name: "Record human review", exact: true }).click();
    await card.locator('[data-human-decision="SUPPORTED"]').waitFor();
  };
  await record(firstFinding);
  assert.ok(await reviewPage.getByRole('button',{name:'Clear result',exact:true}).isDisabled());
  await reviewPage.getByRole('button',{name:'Retry saving analysis',exact:true}).click();
  await reviewPage.getByText(/Saved analysis history · 1/).waitFor();
  assert.equal(graphRequests,1);
  await reviewPage.getByText('Stale',{exact:true}).waitFor();
  await reviewPage.evaluate(async () => {
    const db = await new Promise((resolve,reject) => {
      const open = indexedDB.open('fingraph-product-v1');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      const tx = db.transaction('analyses','readwrite');
      const store = tx.objectStore('analyses');
      const get = store.getAll();
      await new Promise((resolve,reject) => {
        get.onsuccess = () => {
          const [saved] = get.result;
          if (get.result.length !== 1 || JSON.stringify(saved) !== JSON.stringify(window.qaUnsavedAnalysis)) {
            reject(new Error('Retry changed the analysis record')); return;
          }
          store.put({...saved, resultId:'qa-foreign', inputHash:'0'.repeat(64), at:new Date(Date.parse(saved.at)+1000).toISOString()});
          store.put({...saved, resultId:'qa-damaged', result:null, at:new Date(Date.parse(saved.at)+2000).toISOString()});
          const malformed = structuredClone(saved);
          malformed.result.findings[0].claimIds = [{id:'bad-ref'}];
          store.put({...malformed, resultId:'qa-invalid-ref', at:new Date(Date.parse(saved.at)+3000).toISOString()});
        };
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  });
  checks.push('After an aborted analysis save, retry stores the original snapshot once, preserves the later review and makes no second graph request');
  await reviewPage.getByRole("tab", { name: "Review queue 1", exact: true }).waitFor();
  assert.match(await firstFinding.innerText(), /QA: source reviewed/);
  // The machine proposal stays visible beside the human decision.
  assert.equal(await firstFinding.locator('[data-machine-alert="YES"]').count(), 1);
  assert.match(await firstFinding.innerText(), /Machine proposal/);
  assert.match(await firstFinding.innerText(), /Human decision/);
  const secondFinding = reviewPage.locator(`[data-finding-id="${fakeFindings[1].id}"]`);
  assert.equal(await secondFinding.getByText('Alert raised', {exact:true}).count(), 1);
  await record(secondFinding);
  await reviewPage.getByRole("tab", { name: "Review queue 0", exact: true }).waitFor();
  await reloadHome(reviewPage);
  await resumeSaved(reviewPage);
  await reviewPage.getByRole("tab", { name: "Findings 2", exact: true }).click();
  await reviewPage.getByText("Stale", { exact: true }).waitFor();
  await reviewPage.getByRole('button',{name:'Retry history',exact:true}).waitFor();
  await reviewPage.getByText(/Saved analysis history · 2/).click();
  const historyLoads = reviewPage.getByRole('button',{name:'Load',exact:true});
  assert.equal(await historyLoads.count(),2);
  assert.ok(await historyLoads.first().isEnabled());
  assert.ok(await historyLoads.last().isDisabled());
  await reviewPage.getByText(/Saved analysis history · 2/).click();
  checks.push('Recovery skips a newer unrelated analysis and attaches the latest matching input with its original review status');
  await reviewPage.evaluate(async () => {
    const db = await new Promise((resolve,reject) => {
      const open = indexedDB.open('fingraph-product-v1');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      const tx = db.transaction('analyses','readwrite');
      const store = tx.objectStore('analyses');
      const get = store.get('qa-damaged');
      await new Promise((resolve,reject) => {
        get.onsuccess = () => {
          if (get.result?.result !== null) return reject(new Error('Restore changed damaged history'));
          store.delete('qa-damaged');
          const nested = store.get('qa-invalid-ref');
          nested.onsuccess = () => {
            if (nested.result?.result.findings[0].claimIds[0].id !== 'bad-ref') return reject(new Error('Restore changed nested history'));
            store.delete('qa-invalid-ref');
          };
        };
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  });
  const retryHistory = reviewPage.getByRole('button',{name:'Retry history',exact:true});
  await retryHistory.click();
  await retryHistory.waitFor({state:'detached'});
  await reviewPage.getByText('Stale',{exact:true}).waitFor();
  checks.push('Damaged history warns without overwriting the affected entry or hiding an older matching analysis');
  await reviewPage.getByRole("tab", { name: /^Report/ }).click();
  assert.match(await reviewPage.locator('[data-report-analysis=stale]').innerText(), /Stale findings are excluded/);
  assert.match(await reviewPage.locator('[data-report-brief]').innerText(), /Stale findings are excluded/);
  assert.equal(await reviewPage.locator('[data-report-brief] li').count(), 0);
  await reviewPage.getByRole("tab", { name: "Findings 2", exact: true }).click();
  await reviewPage.screenshot({ path: join(output, `${prefix}-resolved-findings.png`), fullPage: true });
  checks.push("Review isolates rules on the same claim, preserves machine badges and marks old snapshots stale for reports after reload");
  // An invalid plan must leave the previous completion timestamp intact and pause retries.
  let scheduledPosts = 0;
  await reviewPage.route("**/api/agent-plan", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    scheduledPosts++;
    await route.fulfill({ json: { steps: [], error: "QA: invalid plan" } });
  });
  const previousRun = "2025-01-01T00:00:00.000Z";
  await reviewPage.evaluate(([key, lastRunAt]) => localStorage.setItem(key, JSON.stringify({
    cadence: "daily", lastRunAt, configuredAt: lastRunAt, autoRun: true,
  })), [scheduleKey, previousRun]);
  await reloadHome(reviewPage);
  await resumeSaved(reviewPage);
  await reviewPage.getByText(/Auto-run paused after a failed cycle/).waitFor();
  await reviewPage.locator('[data-schedule-state="due"]').waitFor();
  const paused = await reviewPage.evaluate((key) => JSON.parse(localStorage.getItem(key)), scheduleKey);
  assert.equal(paused.lastRunAt, previousRun);
  assert.equal(paused.autoRun, false);
  assert.equal(scheduledPosts, 1);
  // Isolated transport fixtures: exercise the same schedule, consent, validation,
  // UI and persistence as a live run. The separate guided test uses the real model.
  await reviewPage.unroute('**/api/agent-plan');
  await reviewPage.route('**/api/agent-plan', route => {
    if (route.request().method() !== 'POST') return route.continue();
    const step = route.request().postDataJSON().observations.length
      ? {tool:'human_handoff', stop:'review'}
      : {tool:'temporal_compare', reasonCode:'compare_periods'};
    return route.fulfill({json:{model:'transport-test',steps:[step]}});
  });
  await reviewPage.addInitScript(() => {
    const original = window.fetch;
    window.qaBodies = [];
    window.fetch = async (url, options) => {
      if (options?.method !== 'POST' || !String(url).endsWith('/analyze')) return original(url, options);
      window.qaBodies.push(options.body);
      const status = JSON.parse(sessionStorage.getItem('qaStatus'))[window.qaBodies.length - 1];
      return Response.json({contractVersion:'sentinel-analysis-v1',requestId:JSON.parse(options.body).requestId,findings:[]}, {status});
    };
  });
  for (const statuses of [[503,200], [503,503], [429], [403]]) {
    await reviewPage.evaluate(([key, lastRunAt, statuses]) => {
      sessionStorage.setItem('qaStatus', JSON.stringify(statuses));
      localStorage.setItem(key, JSON.stringify({ cadence:'daily', lastRunAt, configuredAt:lastRunAt, autoRun:true }));
    }, [scheduleKey, previousRun, statuses]);
    await reloadHome(reviewPage);
    await resumeSaved(reviewPage);
    await reviewPage.locator('[data-agent-tool=human_handoff]').waitFor({timeout:15000});
    await reviewPage.waitForFunction(([key, previous]) => {
      const state = JSON.parse(localStorage.getItem(key));
      return !state.autoRun || state.lastRunAt !== previous;
    }, [scheduleKey, previousRun]);
    const successful = statuses.at(-1) === 200;
    const state = await reviewPage.evaluate(key => JSON.parse(localStorage.getItem(key)), scheduleKey);
    assert.equal(state.lastRunAt !== previousRun, successful);
    assert.equal(state.autoRun, successful);
    const bodies = await reviewPage.evaluate(() => window.qaBodies);
    assert.equal(bodies.length, statuses.length);
    assert.equal(new Set(bodies).size, 1);
    const comparison = reviewPage.locator('[data-agent-tool=temporal_compare]');
    assert.equal(await comparison.getAttribute('data-agent-http-attempts'), String(statuses.length));
    assert.equal(await comparison.getAttribute('data-agent-state'), successful ? 'done' : 'error');
    assert.match(await comparison.innerText(), /Model-selected reason:/);
    if (successful) assert.match(await reviewPage.locator('[data-agent-tool=human_handoff]').innerText(), /Locally inferred reason:/);
  }
  checks.push('Injected HTTP faults: 503 retries once with identical input, 403 and 429 stop, attributed reasons display and only success advances the schedule');
  await reviewContext.close();

  await page.locator('[data-settings-data]').click();
  const records = JSON.parse(
    await exported(page, page.getByRole("button", { name: "Export records", exact: true })),
  );
  assert.equal(records.reviews.length, 2);
  assert.equal(records.documentBondLinks[0].status, "NEEDS_REVIEW");
  assert.ok(records.documents.every((doc) => doc.publicationDate === null));
  await page.evaluate(async () => {
    await new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase("fingraph-product-v1");
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Could not clear the isolated QA workspace."));
    });
  });
  await reloadHome(page);
  await page.waitForFunction(() => {
    const input = document.querySelector('input[type="file"][accept=".json,application/json"]');
    return Boolean(input && !input.disabled);
  });
  await page.locator('input[type="file"][accept=".json,application/json"]').setInputFiles({
    name: "sentinel-evidence-pack.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(records)),
  });
  await page.getByRole("tab", { name: "Documents 3", exact: true }).waitFor();
  await page.getByRole("tab", { name: "Evidence 1", exact: true }).waitFor();
  await page.getByRole("button", { name: "Read document", exact: true }).nth(2).click();
  await page.getByLabel("PDF page", { exact: true }).selectOption("6");
  assert.match(await page.locator(".document-page").innerText(), /fully allocated\s+as\s+of\s+31\s+March\s+2025/);
  checks.push("Record-pack restore returns the workspace and pinned PDF page after clearing IndexedDB");
  await page.getByRole("button", { name: "Back to library", exact: true }).click();
  await page.locator('[data-settings-data]').click();
  await page.getByRole("button", { name: "Export analysis input", exact: true }).click();
  await page.locator("input[name=asOfDate]").fill("2025-12-31");
  const replay = JSON.parse(
    await exported(page, page.getByRole("button", { name: "Download input package", exact: true })),
  );
  assert.equal(replay.workspace.documents.length, 0);
  assert.equal(replay.workspace.claims.length, 0);
  assert.equal(replay.workspace.reviews.length, 0);
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Export analysis input", exact: true }).click();
  const analysis = JSON.parse(
    await exported(page, page.getByRole("button", { name: "Download input package", exact: true })),
  );
  assert.equal(analysis.workspace.documents.length, 3);
  assert.equal(analysis.workspace.claims.length, 1);
  assert.equal(analysis.workspace.reviews.length, 0);
  checks.push(
    "Evidence export includes history; analysis exports exclude human decisions and gate replay by publication date",
  );

  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("tab", { name: "Documents 3", exact: true }).click();
  await noOverflow(page);
  await page.screenshot({ path: join(output, `${prefix}-mobile.png`), fullPage: true });
  await page.getByRole("button", { name: "Read document", exact: true }).nth(2).click();
  await page.getByLabel("PDF page", { exact: true }).selectOption("6");
  await noOverflow(page);
  await page.screenshot({ path: join(output, `${prefix}-reader-mobile.png`), fullPage: true });
  await page.getByRole("button", { name: "Capture claim", exact: true }).click();
  await noOverflow(page);
  await page.screenshot({ path: join(output, `${prefix}-capture-mobile.png`) });
  checks.push("Library, source reader and claim dialog fit a 390px mobile viewport");
  await context.close();

  // Batch extraction and report generation. These call the configured model
  // service through the app's server route; if no key is configured the QA
  // checks the blocked state instead of skipping silently.
  const extractContext = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    acceptDownloads: true,
  });
  const extract = await extractContext.newPage();
  observe(extract);
  await extract.goto(baseUrl);
  await extract.getByRole("button", { name: "Open 3 PDFs", exact: true }).click();
  await extract.getByRole("tab", { name: "Documents 3", exact: true }).waitFor();
  await extract.getByRole("button", { name: "Read document", exact: true }).nth(2).click();
  await extract.getByLabel("PDF page", { exact: true }).selectOption("6");
  const extractPageText = await extract.locator(".document-page").innerText();
  const extractQuote = extractPageText.match(
    /AAHK issued[\s\S]*?fully allocated\s+as\s+of\s+31\s+March\s+2025\./,
  )?.[0];
  assert.ok(extractQuote, "Expected bond allocation passage on PDF page 6");
  await extract.getByRole("button", { name: "Link bond", exact: true }).click();
  await extract.locator("select[name=bondId]").selectOption("B001");
  await extract.locator("select[name=relationship]").selectOption("REPORT_COVERS");
  await extract.locator("textarea[name=quote]").fill(`2023 Green Bond\n${extractQuote}`);
  await extract.getByRole("button", { name: "Save", exact: true }).click();
  await extract.getByRole("dialog").waitFor({ state: "hidden" });
  await extract.getByRole("button", { name: "Extract with AI", exact: true }).click();
  const plan = extract.getByRole("dialog");
  await plan.getByRole("heading", { name: "Batch extraction plan" }).waitFor();
  const infoOrBlocked = plan.locator("p, [role=alert]");
  await infoOrBlocked
    .filter({ hasText: /Model:|No model key is configured/ })
    .first()
    .waitFor({ timeout: 30000 });
  const firstText = await plan.innerText();
  if (/No model key is configured/.test(firstText)) {
    assert.equal(
      await plan.getByRole("button", { name: /Start extraction/ }).isEnabled(),
      false,
      "Start must be disabled when no model key is configured",
    );
    checks.push("Extraction dialog blocks a paid run when the server has no model key");
    await plan.getByRole("button", { name: "Close dialog", exact: true }).click();
  } else {
    await plan.getByText(/Pages to call/).waitFor({ timeout: 30000 });
    const dialogText = await plan.innerText();
    assert.match(dialogText, /Budget before running/);
    assert.match(dialogText, /Pages to call\s+1 of 1 selected/);
    assert.match(dialogText, /Cache hits \(no paid call\)/);
    assert.match(dialogText, /Est\. cost \(USD\)/);
    const start = plan.getByRole("button", { name: /Start extraction \(1 page\)/ });
    assert.equal(await start.isEnabled(), true, "Start should be enabled for a planned page");
    await start.click();
    await plan.getByText(/Batch status:\s*completed/i).waitFor({ timeout: 180000 });
    const finished = await plan.innerText();
    assert.match(finished, /Completed|Empty/);
    assert.match(finished, /Estimated spend so far/);
    await extract.screenshot({ path: join(output, `${prefix}-extract-plan.png`) });
    await plan.getByRole("button", { name: "Close dialog", exact: true }).click();
    await plan.waitFor({ state: "hidden" });

    await extract
      .locator("summary", { hasText: "Extraction runs on this document" })
      .click();
    const extractionRun = extract.locator("[data-extraction-run]").first();
    await extractionRun.waitFor();
    await extractionRun.getByText(/prompt\s+extraction-v2/).waitFor();
    const runText = await extract.locator("body").innerText();
    assert.match(runText, /run run-/);
    assert.match(runText, /page hash [0-9a-f]{12}/);
    checks.push(
      "Extraction dialog shows page budget and estimate before starting; one page runs, records a full run snapshot and saves review-pending claims",
    );

    await extract.getByRole("button", { name: "Back to library", exact: true }).click();
    const evidenceTab = extract.getByRole("tab", { name: /^Evidence/ });
    await evidenceTab.waitFor();
    const evidenceBefore = Number((await evidenceTab.innerText()).match(/\d+/)?.[0] ?? "0");
    assert.ok(evidenceBefore >= 1, "Expected at least one accepted claim from AAHK p.6");
    await evidenceTab.click();
    const extractedClaim = extract.locator("[data-extraction-claim]").first();
    await extractedClaim.waitFor();
    await extractedClaim.getByText(/extraction-v2/).waitFor();
    const evidenceText = await extract.locator("body").innerText();
    assert.match(evidenceText, /batch batch-/);
    assert.match(evidenceText, /extraction-v2/);
    checks.push("Each extracted claim shows its extraction run, batch, model and prompt version");

    await extract.getByRole("tab", { name: /^Documents/ }).click();
    await extract.getByRole("button", { name: "Read document", exact: true }).nth(2).click();
    await extract.getByLabel("PDF page", { exact: true }).selectOption("6");
    await extract.getByRole("button", { name: "Extract with AI", exact: true }).click();
    await plan.getByRole("heading", { name: "Batch extraction plan" }).waitFor();
    await plan.locator('[data-extraction-pages-to-call="0"]').waitFor({ timeout: 30000 });
    const cachedPlan = await plan.innerText();
    assert.match(cachedPlan, /Cache hits \(no paid call\)\s+1/);
    assert.match(cachedPlan, /Est\. cost \(USD\)\s+\$0\.00000/);
    await plan.getByRole("button", { name: /Start extraction \(1 page\)/ }).click();
    await plan.getByText(/Batch status:\s*completed/i).waitFor({ timeout: 30000 });
    assert.match(await plan.innerText(), /Replayed from cache; no paid call\./);
    await plan.getByRole("button", { name: "Close dialog", exact: true }).click();
    await plan.waitFor({ state: "hidden" });
    await extract.getByRole("button", { name: "Back to library", exact: true }).click();
    const evidenceAfter = Number((await evidenceTab.innerText()).match(/\d+/)?.[0] ?? "0");
    assert.equal(evidenceAfter, evidenceBefore, "Cache replay must not duplicate accepted claims");
    checks.push(
      "Identical page, model, prompt and rules replay from cache at zero cost without duplicating claims",
    );

    await extract.getByRole("tab", { name: /^Report/ }).click();
    await extract.getByRole("heading", { name: "Generate report from selected claims and analysis findings" }).waitFor();
    const selectedLabel = await extract.locator("[data-report-selection-count]").innerText();
    assert.match(selectedLabel, /Claims · [1-9]\d* of \d+ selected/);
    const response = extract.waitForResponse(r=>r.url().endsWith('/api/report') && r.request().method()==='POST',{timeout:135000});
    let submissions=0;
    extract.on('request',r=>{if (r.url().endsWith('/api/report') && r.method()==='POST') submissions++;});
    await extract.evaluate(()=>{
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(...args){
        if (this.name==='reports') {
          IDBObjectStore.prototype.put=put;
          window.originalReport=structuredClone(args[0]);
          throw new DOMException('QA: one blocked write','QuotaExceededError');
        }
        return put.apply(this,args);
      };
    });
    // Hold the real POST until the search has changed; never substitute a model response.
    await extract.route('**/api/report', async route => {
      await extract.locator('[data-report-claim]').first().waitFor({ state: 'detached' });
      await route.continue();
    }, { times: 1 });
    await extract.getByRole("button", { name: "Generate report", exact: true }).click();
    const reportSearch = extract.getByRole('searchbox', { name: 'Search workspace' });
    await reportSearch.fill('QA-no-such-claim-123456');
    assert.equal(await extract.locator('[data-report-claim]').count(), 0);
    const reportResponse = await response;
    assert.ok(reportResponse.ok(),`Report HTTP ${reportResponse.status()}: ${!reportResponse.ok() ? await reportResponse.text() : ''}`);
    const pending=extract.locator('[data-unsaved-report]');
    await pending.waitFor();
    assert.equal(await extract.locator('[data-print-generated]').count(), 0);
    await reportSearch.fill('');
    await extract.getByRole("heading", { name: "Generated report" }).waitFor({ timeout: 180000 });
    checks.push('Changing search during generation hides the original report until its selection matches again');
    const original=await extract.evaluate(()=>window.originalReport);
    assert.equal(await exported(extract,pending.getByText('Export Markdown')),original.markdown);
    assert.ok(await extract.getByRole('button',{name:'Generate report',exact:true}).isDisabled());
    await pending.getByText('Retry saving report').click();
    await pending.waitFor({state:'detached'});
    await extract.locator('[data-saved-reports] summary').first().waitFor();
    assert.equal(submissions,1);
    checks.push('Report save retry uses the original generated Markdown and a single model request after a blocked write');
    const reportPanel = await extract.locator("pre").innerText();
    assert.match(reportPanel, /\[Doc: [^\]]+, p\.6\]/);
    assert.match(reportPanel, /not verified|PENDING/i);
    const reportBody = await extract.locator("body").innerText();
    assert.match(reportBody, /Input hash/);
    assert.match(reportBody, /report-v6/);
    assert.match(reportPanel, /Statement:/);
    assert.doesNotMatch(reportPanel, /Effective status|CHUA_DU/);
    const generated = await exported(
      extract,
      extract.getByRole("button", { name: "Export Markdown", exact: true }),
    );
    assert.match(generated, /\[Doc: [^\]]+, p\.6\]/);
    await extract.evaluate(() => { window.print = () => window.dispatchEvent(new Event('beforeprint')); });
    await extract.locator('[data-print-generated]').click();
    const generatedPaper = extract.locator('[data-verigreen-paper]');
    assert.match(await generatedPaper.textContent(), /Source and decision log/);
    assert.match(await generatedPaper.textContent(), /\[Doc: [^\]]+, p\.6\]/);
    assert.ok((await extract.pdf({preferCSSPageSize:true})).length > 10000);
    await extract.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    assert.equal(await generatedPaper.count(), 0);
    checks.push('Generated report prints its source and decision log and returns to the saved report');
    checks.push(
      "Report is generated from selected claims, cites document and page, keeps unreviewed claims pending and exports with its prompt version",
    );

    await reloadHome(extract);
    await resumeSaved(extract);
    await extract.getByRole("tab", { name: /^Report/ }).click();
    await extract.getByRole("heading", { name: "Saved report snapshots" }).waitFor();
    assert.match(await extract.locator("body").innerText(), /Green bond disclosure review/);
    await extract.locator('[data-report-as-of]').fill('2000-01-01');
    const saved=extract.locator('[data-saved-reports] details').first();
    await saved.locator('summary').click();
    assert.equal(await saved.locator('[data-snapshot-body]').textContent(),original.markdown);
    assert.equal(await exported(extract,saved.getByRole('button',{name:'Export',exact:true})),original.markdown);
    await extract.evaluate(()=>{window.print=()=>{};});
    await saved.locator('[data-print-snapshot]').click();
    assert.ok((await generatedPaper.textContent()).includes(original.at));
    await extract.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
    assert.equal(await generatedPaper.count(),0);
    await saved.locator('summary').click();
    await extract.locator('[data-report-as-of]').fill('');
    await extract.locator('[data-destination=system]').click();
    await extract.locator('[data-service=report] [data-service-state=unchecked]').waitFor();
    await extract.locator('[data-destination=reports]').click();
    await extract.locator('[data-saved-reports] summary').first().waitFor();
    checks.push('Saved report opens, downloads and prints its original content and time after reload and a cutoff change');
    await extract.setViewportSize({ width: 390, height: 844 });
    await noOverflow(extract);
    await extract.screenshot({ path: join(output, `${prefix}-report-mobile.png`), fullPage: true });
    checks.push("Report snapshot survives a reload and the report tab fits a 390px viewport");
  }
  await extractContext.close();

  const uploadContext = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    acceptDownloads: true,
  });
  const upload = await uploadContext.newPage();
  observe(upload);
  await upload.goto(baseUrl);
  await upload.getByRole("button", { name: "Add bond", exact: true }).click();
  await upload.locator("input[name=issuer]").fill("Airport Authority");
  await upload.locator("input[name=name]").fill("Green Bond 2023 — QA upload workflow");
  await upload.getByRole("button", { name: "Save", exact: true }).click();
  // Adding the first bond continues straight into the source import dialog.
  await upload.locator("input[name=pdf]").waitFor();
  await upload.keyboard.press('Escape');
  await upload.getByRole('dialog').waitFor({state:'hidden'});
  await upload.reload();
  await upload.getByRole('tab',{name:'Documents 0',exact:true}).waitFor();
  await upload.getByText('Green Bond 2023 — QA upload workflow',{exact:true}).first().waitFor();
  await upload.getByRole('button',{name:'Import PDF',exact:true}).click();
  checks.push('Cancelling the first upload and reloading preserves the newly created bond with zero documents');
  const sourceFile = join(root, "public/pilot/D001_AAHK_Framework.pdf");
  await upload.locator("input[name=pdf]").setInputFiles(sourceFile);
  await upload.getByRole("button", { name: "Read and save PDF", exact: true }).click();
  await upload.getByRole("dialog").waitFor({ state: "hidden", timeout: 45000 });
  const uploadedPages = upload.getByLabel("PDF page", { exact: true }).locator("option");
  await uploadedPages.nth(14).waitFor({ state: "attached" });
  assert.equal(await uploadedPages.count(), 15);
  assert.ok((await upload.locator(".document-page").innerText()).length > 50);
  await reloadHome(upload);
  await replaceFromHome(upload, false);
  await upload.reload();
  await resumeSaved(upload);
  await upload.getByRole('tab', {name:'Documents 1', exact:true}).click();
  await upload.getByRole("button", { name: "Read document", exact: true }).click();
  await upload.getByRole("link", { name: "Open PDF", exact: true }).waitFor();
  assert.match(
    await upload.getByRole("link", { name: "Open PDF", exact: true }).getAttribute("href"),
    /^blob:/,
  );
  checks.push(
    "PDF.js extracts a real uploaded PDF and persists both page text and original PDF bytes across reload",
  );
  // The local audit log records the document import with ids/counts only.
  const auditPanel = upload.locator("[data-audit-log]");
  await auditPanel.waitFor();
  await auditPanel.locator("summary").click();
  const auditText = await auditPanel.innerText();
  assert.match(auditText, /document\.import/);
  assert.match(auditText, /doc=doc-/);
  const auditDownload = await exported(
    upload,
    auditPanel.getByRole("button", { name: "Export audit log", exact: true }),
  );
  const auditJson = JSON.parse(auditDownload);
  assert.equal(auditJson.schema, "verigreen-audit-v1");
  assert.ok(auditJson.entries.some((entry) => entry.action === "document.import"));
  checks.push(
    "Audit log records the document import and exports as verigreen-audit-v1 JSON",
  );
  await upload.getByRole("button", { name: "Import PDF", exact: true }).click();
  await upload.locator("input[name=pdf]").setInputFiles(sourceFile);
  await upload.getByRole("button", { name: "Read and save PDF", exact: true }).click();
  await upload
    .getByRole("dialog")
    .getByRole("alert")
    .filter({ hasText: "already in the library" })
    .waitFor({ timeout: 45000 });
  await upload
    .locator("input[name=pdf]")
    .setInputFiles({
      name: "invalid.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("Not a PDF; QA fixture only."),
    });
  await upload.getByRole("button", { name: "Read and save PDF", exact: true }).click();
  await upload.getByRole("dialog").getByRole("alert").filter({ hasText: "PDF header" }).waitFor();
  checks.push(
    "Duplicate PDF copies and malformed uploads are rejected without replacing stored sources",
  );
  // Render a purely raster test page: there is no PDF text layer to fall back to.
  const scan = await uploadContext.newPage();
  await scan.setContent('<style>@page { size: 720px 360px; margin: 0 } body {margin:0}</style><canvas width="720" height="360"></canvas>');
  await scan.evaluate(() => {
    const ctx = document.querySelector('canvas').getContext('2d');
    ctx.fillStyle = 'white'; ctx.fillRect(0,0,720,360);
    ctx.fillStyle = 'black'; ctx.font = '36px Arial'; ctx.fillText('Green bonds 2026',40,95);
    ctx.fillText('Allocation',40,172); ctx.fillText('6177',425,172);
  });
  const buffer = await scan.pdf({preferCSSPageSize:true});
  await scan.close();
  await upload.locator('input[name=pdf]').setInputFiles({name:'Synthetic scan.pdf',mimeType:'application/pdf',buffer});
  await upload.getByRole('button',{name:'Read and save PDF',exact:true}).click();
  const lang = upload.locator('[data-ocr-language]');
  await lang.waitFor();
  assert.deepEqual(await lang.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value).sort()),['chi_tra','eng','vie']);
  await lang.selectOption('eng');
  for (const action of ['discard','confirm']) {
    await upload.locator('[data-ocr-run]').click();
    const preview = upload.locator('[data-ocr-preview][data-ocr-model=eng]');
    await preview.waitFor({timeout:90000});
    assert.match(await preview.innerText(), /Green bonds 2026/i);
    assert.ok(Number(await preview.locator('[data-ocr-words]').getAttribute('data-ocr-words')) >= 3);
    await upload.locator(`[data-ocr-${action}]`).click();
    if (action === 'discard') assert.equal(await upload.locator('[data-ocr-source]').count(),0);
  }
  await upload.locator('[data-ocr-source]').waitFor();
  await reloadHome(upload);
  await resumeSaved(upload);
  await upload.getByRole('tab', {name:/^Documents/}).click();
  await upload.getByText('Synthetic scan.pdf',{exact:true}).first().waitFor();
  const scanTitle = upload.getByText('Synthetic scan.pdf',{exact:true}).first();
  await scanTitle.locator('xpath=ancestor::*[.//button[normalize-space()="Read document"]][1]').getByRole('button',{name:'Read document',exact:true}).click();
  await upload.locator('[data-ocr-source]').waitFor();
  assert.match(await upload.locator('.document-page').innerText(),/Green bonds 2026/i);
  checks.push('Image-only PDF offers three OCR models, shows real word scores, discards a preview and restores confirmed English OCR after reload');
  await upload.locator('[data-brand-home]').click();
  await replaceFromHome(upload, true);
  await upload.getByRole('tab', {name:'Evidence 16',exact:true}).waitFor();
  checks.push('Home asks before replacing an existing portfolio; cancelling retains the uploaded PDF across reload and confirming opens the imported records');
  await uploadContext.close();
  }

  // First-run prompt, language selector, and the interactive six-step guide.
  // A fresh context has no verigreen.* localStorage, so the prompt must appear.
  const guideContext = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    acceptDownloads: true,
  });
  const guide = await guideContext.newPage();
  observe(guide);
  await guide.goto(baseUrl);
  const guideDialog = guide.getByRole("dialog");
  const language = guide.locator("header select");
  await guide.getByRole("heading", { name: "First time using VeriGreen?", exact: true }).waitFor();
  await language.selectOption("vi");
  await guide.getByRole("heading", { name: "Bạn dùng VeriGreen lần đầu?", exact: true }).waitFor();
  assert.equal(await guide.evaluate(() => document.documentElement.lang), "vi");
  await language.selectOption("zh");
  await guide.getByRole("heading", { name: "首次使用 VeriGreen？", exact: true }).waitFor();
  assert.equal(await guide.evaluate(() => document.documentElement.lang), "zh-HK");
  await language.selectOption("vi");
  await guide.reload();
  await guide.getByRole("heading", { name: "Bạn dùng VeriGreen lần đầu?", exact: true }).waitFor();
  assert.equal(await guide.evaluate(() => document.documentElement.lang), "vi");
  await language.selectOption("en");
  await guide.getByRole("heading", { name: "First time using VeriGreen?", exact: true }).waitFor();
  checks.push("First-run prompt appears in EN/VI/ZH-HK; the language choice persists across reload");

  const tourTargets = ["source-choice", "agent-tab", "agent-objective", "run-agent-cycle", "findings-tab", "first-evidence"];
  const boxOf = async (locator) => {
    const box = await locator.boundingBox();
    assert.ok(box, "Expected a visible box for the tour measurement");
    return box;
  };
  const boxesOverlap = (a, b) =>
    !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
  const nextButton = () => guideDialog.getByRole("button", { name: "Next", exact: true });
  const finishButton = () => guideDialog.getByRole("button", { name: "Finish guide", exact: true });
  const assertAnchored = async (step, expectedPlacement) => {
    assert.equal(await guideDialog.getAttribute("data-tour-step"), String(step));
    assert.equal(await guideDialog.getAttribute("data-tour-target"), tourTargets[step - 1]);
    const target = guide.locator(`[data-tour="${tourTargets[step - 1]}"]`).first();
    await target.waitFor();
    await guide.waitForTimeout(500);
    const dialogBox = await boxOf(guideDialog);
    const targetBox = await boxOf(target);
    expectedPlacement = await guideDialog.getAttribute('data-placement');
    assert.ok(['top','bottom'].includes(expectedPlacement),`step ${step}: quote box placement`);
    if (expectedPlacement === "bottom")
      assert.ok(
        dialogBox.y >= targetBox.y + targetBox.height + 6,
        `step ${step}: quote box must sit below its control`,
      );
    else
      assert.ok(
        dialogBox.y + dialogBox.height <= targetBox.y - 6,
        `step ${step}: quote box must sit above its control`,
      );
    assert.equal(boxesOverlap(dialogBox, targetBox), false, `step ${step}: quote box must not cover its control`);
    const view = guide.viewportSize();
    assert.ok(dialogBox.x >= 0 && dialogBox.x + dialogBox.width <= view.width + 1, `step ${step}: quote box stays on screen`);
    assert.ok(dialogBox.y >= 0 && dialogBox.y + dialogBox.height <= view.height + 1, `step ${step}: quote box stays in view`);
    return { dialogBox, targetBox };
  };

  await guide.getByRole("button", { name: "Show me the controls", exact: true }).click();
  await guideDialog.waitFor();
  await assertAnchored(1, "bottom");
  assert.equal(await nextButton().isEnabled(), false, "Next must be locked before a source is loaded");
  await guide.locator('[data-tour="source-choice"]').getByRole("button", { name: "Explore AAHK example", exact: true }).click();
  await guide.getByRole("tab", { name: "Documents 5", exact: true }).waitFor();
  await guide.waitForTimeout(700);
  // Loading the pack changes the workspace: the quote box must follow the source choice.
  const stepOneAfter = await assertAnchored(1, "top");
  assert.ok(stepOneAfter.targetBox.height > 40, "Expected the source choice to remain visible after loading the pack");
  assert.equal(await nextButton().isEnabled(), true);
  await nextButton().click();

  await assertAnchored(2, "bottom");
  assert.equal(await nextButton().isEnabled(), false, "The monitoring-agent tab must be opened");
  await guide.locator('[data-tour="agent-tab"]').click();
  assert.equal(await nextButton().isEnabled(), true);
  await guide.screenshot({ path: join(output, `${prefix}-tour-agent.png`) });
  await nextButton().click();

  await assertAnchored(3, "bottom");
  assert.equal(await nextButton().isEnabled(), true, "The valid default monitoring objective can be kept");
  // A shorter laptop window leaves too little room above the objective for the
  // card. The guide must scroll by the shortfall and stay clear of the control
  // instead of clamping itself over the highlighted field.
  await guide.setViewportSize({ width: 1280, height: 681 });
  await guide.waitForTimeout(800);
  const shortStep = await assertAnchored(3, "bottom");
  assert.ok(shortStep.dialogBox.y >= 0, "step 3: quote box must stay in view in a 681 px window");
  await guide.setViewportSize({ width: 1280, height: 800 });
  await guide.waitForTimeout(600);
  await assertAnchored(3, "bottom");
  checks.push("In a 681 px-high window the guide scrolls the shortfall and never covers the objective field");
  await guide.locator('[data-tour="agent-objective"]').fill("");
  await guide.locator('[data-tour="agent-objective"]').press("Tab");
  assert.equal(await nextButton().isEnabled(), false, "An empty objective must keep Next locked");
  await guide.locator('[data-tour="agent-objective"]').fill('heloooooooo');
  assert.equal(await nextButton().isEnabled(), false, 'A greeting is not a monitoring objective');
  await guide.locator('[data-tour="agent-objective"]').fill("Check the evidence, compare allocations over time and draft a question for the issuer if a finding needs review.");
  await guide.locator('[data-tour="agent-objective"]').press("Tab");
  assert.equal(await nextButton().isEnabled(), true);
  await nextButton().click();

  await assertAnchored(4, "bottom");
  assert.equal(await nextButton().isEnabled(), false, "Next must be locked before the agent cycle is started");
  let plans = 0;
  guide.on("request", (req) => { if (req.method() === "POST" && req.url().endsWith("/api/agent-plan")) plans++; });
  await guide.locator('[data-tour="run-agent-cycle"]').click();
  await guide.getByRole("button", { name: /Not now.*keep manual workflow/ }).click();
  assert.equal(plans, 0);
  assert.equal(await guide.evaluate((key) => localStorage.getItem(key), scheduleKey), null);
  await guide.locator('[data-tour="run-agent-cycle"]').click();
  // The guided cycle runs graph comparison, which asks for graph consent on a
  // fresh profile before the plan is shown. Allow it, then re-focus the tour.
  await allowGraphConsent(guide, 8000);
  await guide.locator('[data-agent-activity]').waitFor({ timeout: 45000 });
  await guide.waitForFunction((key) => Boolean(JSON.parse(localStorage.getItem(key))?.lastRunAt), scheduleKey,{timeout:75000});
  assert.ok(plans >= 2 && plans <= 5, `Feedback cycle made ${plans} calls`);
  assert.equal(await guide.locator('[data-agent-tool=temporal_compare]').count(),1);
  assert.equal(await guide.locator('[data-agent-tool=human_handoff]').count(),1);
  const reasonRow = guide.locator('[data-agent-tool=temporal_compare]');
  assert.match(await reasonRow.getAttribute('data-agent-reason-source'), /^(model|inferred)$/);
  assert.match(await reasonRow.innerText(), /(Model-selected|Locally inferred) reason:/);
  assert.equal(await reasonRow.getAttribute('data-agent-http-attempts'), null);
  checks.push('Bounded agent re-plans after tool results, compares once and stops at human handoff');
  await guide.waitForTimeout(700);
  // After consent, the analysis usually opens the Findings tab. When the
  // guided cycle started with a consent prompt, go back to Agent and re-measure
  // the step-4 control so the tour stays anchored to it.
  if (!(await guide.locator('[data-tour="run-agent-cycle"]').isVisible())) {
    await guide.locator('[data-tour="agent-tab"]').first().click();
    await guide.waitForTimeout(400);
  }
  await assertAnchored(4, "bottom");
  assert.equal(await nextButton().isEnabled(), true);

  await nextButton().click();
  await assertAnchored(5, "bottom");
  // The monitoring cycle runs graph comparison and opens the Findings tab as
  // part of step 4, so the step-5 control is already in its used state.
  assert.equal(await guide.locator('[data-tour="findings-tab"]').getAttribute("aria-selected"), "true");
  assert.equal(await nextButton().isEnabled(), true);
  await guide.locator('[data-tour="findings-tab"]').click();
  await guide.waitForTimeout(600);
  await assertAnchored(5, "bottom");
  assert.equal(await nextButton().isEnabled(), true);
  await nextButton().click();

  const notify = async (targetPage, selector, length) => {
    await targetPage.evaluate(
      ({ selector, length }) => {
        const block = document.querySelector(selector);
        if (!block) throw new Error(`Missing selection block: ${selector}`);
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node && !(node.textContent ?? "").trim()) node = walker.nextNode();
        if (!node) throw new Error("No text node to select");
        const text = node.textContent ?? "";
        const start = text.search(/\S/);
        const range = document.createRange();
        range.setStart(node, Math.max(0, start));
        range.setEnd(node, Math.min(text.length, Math.max(0, start) + length));
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        block.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true }));
      },
      { selector, length },
    );
    await targetPage.waitForTimeout(150);
  };

  await assertAnchored(6, "bottom");
  assert.equal(await finishButton().isEnabled(), false, "Finish must be locked before an evidence record is opened");
  await guide.locator('[data-tour="first-evidence"]').first().click();
  await guide.waitForTimeout(700);
  assert.equal(await finishButton().isEnabled(), true);
  // Step 6 promotes the highlight to the PDF reader link once the evidence
  // card unmounts, so the reviewer can compare the original page layout.
  await guide.waitForFunction(
    () =>
      document
        .querySelector('[role="dialog"][data-tour-step="6"]')
        ?.getAttribute("data-tour-anchor") === "first-evidence-reader",
    undefined,
    { timeout: 5000 },
  );
  assert.equal(await guideDialog.getAttribute("data-tour-target"), "first-evidence");
  const readerLink = guide.getByRole("link", { name: /Open PDF reader/ });
  await readerLink.waitFor();
  const openPdfLink = guide.getByRole("link", { name: "Open PDF", exact: true });
  const readerHref = await readerLink.getAttribute("href");
  const openHref = await openPdfLink.getAttribute("href");
  const readerPage = await guide.getByLabel("PDF page", { exact: true }).inputValue();
  assert.ok(readerHref?.endsWith(`#page=${readerPage}`), "reader link must open the cited PDF page");
  assert.equal(readerHref, openHref, "reader link must use the same link logic as Open PDF");
  assert.match(readerHref ?? "", /^\/pilot\/D003_AAHK_Report_2024_25\.pdf#page=6$/);
  await guide.waitForTimeout(500);
  const retargetDialog = await boxOf(guideDialog);
  const retargetLink = await boxOf(readerLink);
  assert.equal(boxesOverlap(retargetDialog, retargetLink), false, "guide must not cover the PDF reader link");
  assert.ok(
    retargetDialog.y >= retargetLink.y + retargetLink.height + 6 ||
      retargetDialog.y + retargetDialog.height <= retargetLink.y - 6,
    "guide quote box must stay anchored to the PDF reader link",
  );
  assert.ok(retargetDialog.x >= 0 && retargetDialog.x + retargetDialog.width <= 1281);
  assert.ok(retargetDialog.y >= 0 && retargetDialog.y + retargetDialog.height <= 801);
  await guide.screenshot({ path: join(output, `${prefix}-tour-reader.png`) });
  checks.push(
    "Step 6 retargets the guide to the PDF reader link, which opens the same cited PDF page as Open PDF",
  );
  await finishButton().click();
  await guideDialog.waitFor({ state: "hidden" });

  // Passage helper on the reader page: select text, read the glossary answer,
  // see off-topic questions refused locally, then ask one scoped AI question.
  let explainPosts = 0;
  guide.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/api/explain")) {
      explainPosts += 1;
    }
  });
  assert.equal(await guide.locator(".document-page").isVisible(), true);
  await notify(guide, ".document-page", 260);
  const helperCorner = guide.locator('[data-passage-helper][data-helper-ready="true"]');
  await helperCorner.waitFor();
  assert.equal(await helperCorner.getAttribute("aria-label"), "Explain selection");
  await helperCorner.click();
  const helperPanel = guide.locator("aside[data-passage-helper]");
  await helperPanel.waitFor();
  await helperPanel.getByText(/Glossary \+ scoped AI|Glossary only/).first().waitFor();
  const helperConfigured = (await helperPanel.innerText()).includes("Glossary + scoped AI");
  const selectedPreview = await guide.locator("[data-helper-selection]").innerText();
  assert.ok(selectedPreview.length >= 8);
  assert.match(selectedPreview, /Green Bond|allocated|proceeds/i);
  assert.match(await helperPanel.innerText(), /Sustainable Finance Transactions Annual Report 2024\/25 · p\.6/);
  assert.ok(
    (await guide.locator("[data-glossary-entry]").count()) >= 1,
    "Expected at least one glossary entry for the selected passage",
  );
  await guide.screenshot({ path: join(output, `${prefix}-helper-reader.png`) });

  const postsBeforeGlossary = explainPosts;
  await helperPanel.locator("[data-helper-chip]").first().click();
  const helperAnswer = guide.locator("[data-helper-answer]");
  await helperAnswer.waitFor();
  assert.equal(await helperAnswer.getAttribute("data-helper-source"), "glossary");
  assert.equal(await helperAnswer.getAttribute("data-helper-in-scope"), "true");
  assert.equal(explainPosts, postsBeforeGlossary, "glossary answer must not call the model route");
  assert.match(await guide.locator("[data-helper-answer-text]").innerText(), /Green bond|Use of proceeds|Allocated/i);
  checks.push("Passage helper answers a selected passage from the static glossary with zero model calls");

  await helperPanel.locator("[data-helper-question]").fill("What is the capital of France?");
  await helperPanel.getByRole("button", { name: "Explain", exact: true }).click();
  await guide.waitForFunction(
    () => document.querySelector("[data-helper-answer]")?.getAttribute("data-helper-source") === "gate",
  );
  assert.equal(await helperAnswer.getAttribute("data-helper-in-scope"), "false");
  assert.equal(explainPosts, postsBeforeGlossary, "off-topic question must not reach /api/explain");
  assert.match(await guide.locator("[data-helper-answer-text]").innerText(), /not sent to the model/i);
  checks.push("Off-topic helper questions are refused in the browser before any model request");

  await helperPanel.locator("[data-helper-question]").fill("What does Green Bond mean here?");
  await helperPanel.getByRole("button", { name: "Explain", exact: true }).click();
  if (helperConfigured) {
    await guide.waitForFunction(
      () => {
        const answer = document.querySelector("[data-helper-answer]");
        const busy = document.querySelector("[data-helper-pending]");
        return Boolean(answer) && !busy;
      },
      undefined,
      { timeout: 45000 },
    );
    const source = await helperAnswer.getAttribute("data-helper-source");
    if (source === "model") {
      assert.equal(await helperAnswer.getAttribute("data-helper-in-scope"), "true");
      assert.equal(explainPosts, postsBeforeGlossary + 1, "expected exactly one scoped model request");
      assert.match(await helperAnswer.innerText(), /Scoped AI explanation/);
      const answerText = await guide.locator("[data-helper-answer-text]").innerText();
      assert.ok(answerText.length > 20);
      assert.doesNotMatch(answerText, /https?:\/\//);
      checks.push("Scoped AI explanation returns one bounded model answer for the selected passage");
    } else if (source === "error") {
      expectedProviderErrors.push({ url: "/api/explain", error: "model unavailable during QA" });
      assert.match(await helperAnswer.innerText(), /explanation service/i);
      checks.push("Passage helper reports an unavailable model explicitly and leaves the workspace unchanged");
    } else {
      assert.match(await helperAnswer.innerText(), /Glossary only|Glossary explanation/);
      checks.push("Passage helper degrades explicitly to the glossary when live AI is unavailable");
    }
  } else {
    await guide.waitForTimeout(300);
    assert.equal(explainPosts, postsBeforeGlossary);
    assert.match(
      await helperAnswer.innerText(),
      /Glossary only — live AI explanation is not configured on this server\./,
    );
    checks.push("Passage helper degrades explicitly when live AI is not configured");
  }
  await guide.getByRole("button", { name: "Close passage helper", exact: true }).click();

  // Step 6 opened the cited source page in the reader; go back to the
  // workspace tabs first. In a guided cycle the reader remembers the tab it
  // came from, so the button reads "Back to previous view".
  const backToLibrary = guide.getByRole("button", { name: /Back to (previous view|library)/ });
  if (await backToLibrary.isVisible().catch(() => false)) {
    await backToLibrary.click();
    await guide.waitForTimeout(400);
  }
  await guide.getByRole("tab", { name: "Evidence 16", exact: true }).waitFor();
  await guide.getByRole("tab", { name: "Review queue 16", exact: true }).waitFor();
  checks.push("Passage helper never adds claims or review decisions to the workspace");
  await guide.getByRole("tab", { name: /Findings/ }).click();
  // English locale must not fall back to the rule engine's Vietnamese wording;
  // VI and ZH-HK switch the same reason text.
  await guide.locator("main").getByText(/The allocation status of B001/).waitFor();
  assert.doesNotMatch(await guide.locator("main").innerText(), /Trạng thái vốn/);
  await language.selectOption("vi");
  await guide.locator("main").getByText(/Tình trạng vốn của B001/).waitFor();
  await language.selectOption("zh");
  await guide.locator("main").getByText(/B001 的資金狀況/).waitFor();
  await language.selectOption("en");
  await guide.locator("main").getByText(/The allocation status of B001/).waitFor();
  await guide.screenshot({ path: join(output, `${prefix}-agent-findings.png`) });
  checks.push("Findings reason and next action localize correctly in EN, VI and ZH-HK");
  checks.push(
    "Six-step guide gates Next; declined consent sends no plan, acceptance completes one cycle; a simulated invalid scheduled plan pauses auto-run without advancing the due date",
  );

  // The same helper explains a selected evidence quote with its page context.
  await guide.getByRole("tab", { name: /Evidence/ }).click();
  await notify(guide, "blockquote[data-explainable]", 80);
  await guide.locator('[data-passage-helper][data-helper-ready="true"]').click();
  const quotePanel = guide.locator("aside[data-passage-helper]");
  await quotePanel.waitFor();
  assert.equal(
    await guide.locator("[data-helper-selection]").innerText(),
    "This issuance was fully allocated as of 31 March 2025.",
  );
  assert.match(await quotePanel.innerText(), /Sustainable Finance Transactions Annual Report 2024\/25 · p\.6/);
  assert.ok(
    (await guide.locator("[data-glossary-entry]").count()) >= 2,
    "Expected glossary entries for the evidence quote",
  );
  await guide.screenshot({ path: join(output, `${prefix}-helper-quote.png`) });
  await guide.getByRole("button", { name: "Close passage helper", exact: true }).click();
  checks.push("Helper also explains a selected evidence quote with its document and page context");
  await guide.locator('[data-tour="agent-tab"]').click();
  const activityTitle = guide.getByRole('heading', {name:'Agent activity',exact:true});
  const savedCycle = guide.locator('[data-saved-cycles] details').first();
  await savedCycle.locator('summary').click();
  assert.match(await savedCycle.innerText(),/HKT/);
  assert.ok(await savedCycle.locator('li').count() >= 2);
  checks.push('Saved monitoring cycles expose the HKT run time and individual tool steps on demand');
  await activityTitle.evaluate(el => window.scrollBy({top:el.getBoundingClientRect().top-16,behavior:'instant'}));
  assert.ok((await activityTitle.boundingBox()).y >= 0);
  await guide.screenshot({path:join(output,`${prefix}-agent-cycle.png`)});

  await guide.getByRole("button", { name: "Quick guide", exact: true }).click();
  await guideDialog.waitFor();
  assert.equal(await guideDialog.getAttribute("data-tour-step"), "1");
  await guideDialog.getByRole("button", { name: "Skip guide", exact: true }).last().click();
  await guideDialog.waitFor({ state: "hidden" });
  checks.push("Quick guide reopens the tour from step 1 and can be skipped");

  await guide.setViewportSize({ width: 390, height: 844 });
  await guide.getByRole("button", { name: "Quick guide", exact: true }).click();
  await guideDialog.waitFor();
  await guide.waitForTimeout(800);
  const mobileDialog = await boxOf(guideDialog);
  const mobileTarget = await boxOf(guide.locator('[data-tour="load-dev"]').first());
  assert.ok(mobileDialog.x >= 0 && mobileDialog.x + mobileDialog.width <= 390, "tour quote box fits mobile width");
  assert.ok(mobileDialog.y >= 0 && mobileDialog.y + mobileDialog.height <= 844, "tour quote box fits mobile height");
  assert.equal(boxesOverlap(mobileDialog, mobileTarget), false, "tour must not cover its control on mobile");
  assert.equal(
    await guide.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1),
    false,
    "Tour must not introduce horizontal overflow on mobile",
  );
  await guide.screenshot({ path: join(output, `${prefix}-tour-mobile.png`) });
  await guideDialog.getByRole("button", { name: "Skip guide", exact: true }).last().click();
  checks.push("Interactive guide stays inside a 390 px viewport without covering its control");
  await guideContext.close();

  // Public-demo simulation: /api/explain reports configured:false. The helper
  // must show the glossary and say live AI is not configured, never fake a call.
  const noKeyContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const noKey = await noKeyContext.newPage();
  observe(noKey);
  let noKeyPosts = 0;
  await noKey.route("**/api/explain", async (route) => {
    if (route.request().method() === "POST") {
      noKeyPosts += 1;
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: "NOT_CONFIGURED",
          message: "Live AI explanation is not configured on this server.",
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ configured: false, model: "", promptVersion: "explain-v1" }),
    });
  });
  await noKey.goto(baseUrl);
  await noKey.getByRole("button", { name: "No, go to workspace", exact: true }).click();
  await noKey.getByRole("button", { name: "Explore AAHK example", exact: true }).first().click();
  await noKey.getByRole("tab", { name: "Documents 5", exact: true }).waitFor();
  await noKey.getByRole("button", { name: "Read document", exact: true }).nth(4).click();
  await noKey.getByLabel("PDF page", { exact: true }).selectOption("6");
  await notify(noKey, ".document-page", 300);
  await noKey.locator('[data-passage-helper][data-helper-ready="true"]').click();
  const noKeyPanel = noKey.locator("aside[data-passage-helper]");
  await noKeyPanel.waitFor();
  await noKeyPanel.getByText("Glossary only", { exact: true }).first().waitFor();
  assert.equal(await noKeyPanel.getByText("Glossary + scoped AI", { exact: true }).count(), 0);
  await noKeyPanel.locator("[data-helper-chip]").first().click();
  const noKeyAnswer = noKey.locator("[data-helper-answer]");
  await noKeyAnswer.waitFor();
  assert.equal(await noKeyAnswer.getAttribute("data-helper-source"), "glossary");
  assert.match(await noKeyAnswer.innerText(), /Static glossary definition · 0 model calls/);
  await noKeyPanel.locator("[data-helper-question]").fill("What does allocated mean here?");
  await noKeyPanel.getByRole("button", { name: "Explain", exact: true }).click();
  await noKey.waitForTimeout(300);
  assert.equal(noKeyPosts, 0, "No-key mode must not POST to /api/explain");
  assert.match(
    await noKey.locator("[data-helper-answer]").innerText(),
    /Glossary only — live AI explanation is not configured on this server\./,
  );
  checks.push("Without a model key the helper stays on the glossary and states that live AI is not configured");
  await noKey.setViewportSize({ width: 390, height: 844 });
  await noKey.waitForTimeout(300);
  const helperBox = await boxOf(noKeyPanel);
  assert.ok(helperBox.x >= 0 && helperBox.x + helperBox.width <= 390, "helper panel fits mobile width");
  assert.ok(helperBox.y >= 0 && helperBox.y + helperBox.height <= 844, "helper panel fits mobile height");
  await noOverflow(noKey);
  await noKey.screenshot({ path: join(output, `${prefix}-helper-nokey-mobile.png`) });
  checks.push("Passage helper stays inside a 390 px viewport without horizontal overflow");
  await noKeyContext.close();

  assert.deepEqual(applicationErrors, [], "Unexpected application console or runtime errors");
  const verdict = { ok: true, baseUrl, checks, applicationErrors, expectedProviderErrors, platformErrors };
  if (!process.argv.includes('--guide-only')) writeFileSync(join(output, `${prefix}-qa.json`), JSON.stringify(verdict, null, 2));
  console.log(JSON.stringify(verdict, null, 2));
} catch (error) {
  console.error(error);
  console.error(
    JSON.stringify({ applicationErrors, expectedProviderErrors, platformErrors, completedChecks: checks }, null, 2),
  );
  process.exitCode = 1;
} finally {
  await browser.close();
}
