// The pinned ✕ on the long read-only views. Whether the title bar actually stays put while
// the content scrolls under it is layout, which jsdom can't see — a sticky header that
// scrolls away looks identical to one that doesn't until something measures it.
const { chromium } = require('playwright');
const path = require('path');
const ARTIFACTS = path.join(__dirname, '.artifacts');
require('fs').mkdirSync(ARTIFACTS, { recursive: true });
const URL = process.env.RANGE_LOG_URL || 'http://localhost:8455/index.html';

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport:{width:390,height:700}, deviceScaleFactor:2, serviceWorkers:'block' });
  const page = await ctx.newPage();
  const errs=[]; page.on('pageerror',e=>errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto(URL);
  await page.waitForSelector('#app-version');
  const checks=[]; const ck=(n,ok)=>checks.push([n,ok]);

  await page.click('button.btn-clean:has-text("View Details")');
  await page.waitForTimeout(300);
  const modal = page.locator('#modal-history .modal');
  const header = page.locator('#modal-history .modal-header');

  const scrolled = await modal.evaluate(m => { m.scrollTop = m.scrollHeight; return m.scrollTop; });
  await page.waitForTimeout(100);
  ck('Details is long enough at phone size to scroll', scrolled > 100);
  const mb = await modal.boundingBox(), hb = await header.boundingBox();
  ck('the title bar stays pinned to the top of the scrolled modal', Math.abs(hb.y - mb.y) <= 2);
  // Content scrolling beneath must not show through, or the pinned bar is unreadable.
  const bg = await header.evaluate(h => getComputedStyle(h).backgroundColor);
  ck('the bar is opaque', !/rgba\(.*,\s*0\)|transparent/.test(bg));
  const xb = await page.locator('#modal-history .modal-x').boundingBox();
  ck('the ✕ is a full-size tap target', xb.width >= 44 && xb.height >= 44);
  ck('the ✕ sits inside the right edge', xb.x + xb.width <= mb.x + mb.width + 1);
  await page.screenshot({ path: path.join(ARTIFACTS, 'modal-x-details.png') });

  await page.click('#modal-history .modal-x');
  ck('tapping ✕ closes Details', !(await page.locator('#modal-history').evaluate(e => e.classList.contains('open'))));

  // A long firearm name wraps beside the ✕ rather than pushing it off the edge.
  await page.evaluate(() => { data.firearms[0].name = 'A very long firearm name that keeps on going well past one line'; save(data); renderAll(); });
  await page.click('button.btn-clean:has-text("View Details")');
  await page.waitForTimeout(200);
  const mb2 = await modal.boundingBox(), xb2 = await page.locator('#modal-history .modal-x').boundingBox();
  ck('a long name leaves the ✕ on screen', xb2.x + xb2.width <= mb2.x + mb2.width + 1);

  await page.keyboard.press('Escape');
  ck('Escape closes Details', !(await page.locator('#modal-history').evaluate(e => e.classList.contains('open'))));

  const gunId = await page.evaluate(() => data.firearms.find(g => (g.groups || []).length).id);
  const date = await page.evaluate(id => data.firearms.find(g => g.id === id).groups[0].date, gunId);
  await page.evaluate(([id, d]) => openGroupDay(id, d), [gunId, date]);
  ck('the Day view has a ✕', await page.locator('#modal-day .modal-x').isVisible());
  await page.keyboard.press('Escape');
  ck('Escape closes the Day view', !(await page.locator('#modal-day').evaluate(e => e.classList.contains('open'))));

  // Forms keep their work: no ✕, and Escape leaves them open.
  await page.evaluate(() => openAddGun());
  await page.fill('#gun-name', 'Half typed');
  await page.keyboard.press('Escape');
  ck('Escape leaves a form open', await page.locator('#modal-gun').evaluate(e => e.classList.contains('open')));
  ck('forms have no ✕', await page.locator('#modal-gun .modal-x').count() === 0);

  let bad=0;
  checks.forEach(([n,ok])=>{ if(!ok) bad++; console.log(`${ok?'ok  ':'FAIL'} ${n}`); });
  if (errs.length) { bad++; console.log('ERRORS '+[...new Set(errs)].join(' | ')); }
  console.log(bad===0 ? '\nModal close button OK.' : `\n${bad} PROBLEM(S)`);
  await browser.close();
  process.exit(bad?1:0);
})();
