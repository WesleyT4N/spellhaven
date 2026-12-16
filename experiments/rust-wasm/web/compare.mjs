// Time the Rust slice and the TypeScript game side by side in headless Chromium: the same walk with dashes spammed.
// Each page's requestAnimationFrame callbacks are timed from outside, so both are measured the same way.
// node web/compare.mjs [--phone]   (--phone: a 844x390 touch screen with the CPU slowed 4x)
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const phone = process.argv.includes('--phone');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const results = {};
async function run(name, file, setup) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 768 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window), log = (window.__frames = []);
    window.requestAnimationFrame = cb => raf(t => { const a = performance.now(); cb(t); log.push(performance.now() - a); });
  });
  const cdp = await ctx.newCDPSession(page);
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const t0 = Date.now();
  await page.goto(pathToFileURL(resolve(file)).href);
  await setup(page);
  const ready = Date.now() - t0;
  await page.evaluate(() => { window.__frames.length = 0; window.__heap0 = performance.memory?.usedJSHeapSize; });
  await page.keyboard.down('KeyD');
  for (let i = 0; i < 40; i++) {
    if (i === 14) { await page.keyboard.up('KeyD'); await page.keyboard.down('KeyS'); }
    if (i === 26) { await page.keyboard.up('KeyS'); await page.keyboard.down('KeyA'); }
    await page.keyboard.press('ShiftLeft');
    await page.waitForTimeout(200);
  }
  await page.keyboard.up('KeyA');
  const r = await page.evaluate(() => {
    const f = window.__frames.slice().sort((a, b) => a - b), n = f.length;
    return { frames: n, mean: f.reduce((s, x) => s + x, 0) / n, p50: f[Math.floor(n / 2)], p95: f[Math.floor(n * 0.95)], max: f[n - 1],
      heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e5) / 10 };
  });
  results[name] = { ready, ...r };
  await ctx.close();
}
await run('Rust', 'dist/index.html', p => p.waitForFunction(() => /fps/.test(document.getElementById('timer').textContent), undefined, { timeout: 60000 }));
await run('TypeScript twin', 'dist-ts/index.html', p => p.waitForFunction(() => /fps/.test(document.getElementById('timer').textContent), undefined, { timeout: 60000 }));
await run('Current game', '../../dist/index.html', async p => {
  await p.waitForFunction(() => 'spellhaven' in window, undefined, { timeout: 60000 });
  await p.evaluate(() => { const h = window.spellhaven; h.reset(1); h.run('clock 10:00; wait 2'); h.manual(false); });
});
console.log(phone ? 'phone profile' : 'desktop');
console.table(Object.fromEntries(Object.entries(results).map(([k, v]) => [k, { 'ready ms': v.ready, frames: v.frames, 'mean ms': +v.mean.toFixed(2), 'p50 ms': +v.p50.toFixed(2), 'p95 ms': +v.p95.toFixed(2), 'max ms': +v.max.toFixed(1), 'JS heap MB': v.heap }])));
await browser.close();
