// Time the Rust slice and the TypeScript game side by side in headless Chromium: the same walk with dashes spammed,
// reading each page's own frame timer (script time a frame). node web/compare.mjs [--phone]
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const phone = process.argv.includes('--phone');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function run(name, file, setup) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 768 } });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const t0 = Date.now();
  await page.goto(pathToFileURL(resolve(file)).href);
  await setup(page);
  const ready = Date.now() - t0;
  // sample script time per frame from the page's own timer lines, over 8 seconds of walking and spam dashing
  const lines = [];
  await page.keyboard.down('KeyD');
  for (let i = 0; i < 40; i++) {
    if (i === 14) { await page.keyboard.up('KeyD'); await page.keyboard.down('KeyS'); }
    if (i === 26) { await page.keyboard.up('KeyS'); await page.keyboard.down('KeyA'); }
    await page.keyboard.press('ShiftLeft');
    await page.waitForTimeout(200);
    if (i % 5 === 4) lines.push(await page.evaluate(() => (document.getElementById('timer')?.textContent) ?? window.__timing?.text ?? ''));
  }
  const heap = await page.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null);
  const m = await cdp.send('Performance.getMetrics').catch(() => null);
  console.log(`${name}: ready in ${ready} ms, JS heap ${heap} MB`);
  for (const l of lines.slice(2)) console.log('  ', l);
  await ctx.close();
}
await run('Rust', 'dist/index.html', async p => { await p.waitForFunction(() => /fps/.test(document.getElementById('timer').textContent), undefined, { timeout: 30000 }); });
await run('TypeScript', '../../dist/index.html', async p => {
  await p.waitForFunction(() => 'spellhaven' in window, undefined, { timeout: 30000 });
  await p.evaluate(() => { const h = window.spellhaven; h.reset(1); h.run('clock 10:00; wait 2'); h.timing(true); h.manual(false); });
  // the game's timer is drawn on its canvas: copy its text out each frame
  await p.evaluate(() => { });
});
await browser.close();
