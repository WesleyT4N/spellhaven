// Time the TypeScript game, the bare-metal Rust slice and the Bevy slice the same way in headless Chromium: the same
// walk with dashes spammed; each page's requestAnimationFrame callbacks timed from outside (as rust-wasm/web/compare.mjs).
// Build all three first (npm run build; ../rust-wasm/build.sh; ./build.sh), then: node tools/compare3.mjs [--phone]
import { chromium } from 'playwright';
const R = new URL('../../../', import.meta.url).pathname;
const phone = process.argv.includes('--phone');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const results = {};
async function run(name, file, setup) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 768 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window), log = (window.__frames = []), at = (window.__at = []);
    window.requestAnimationFrame = cb => raf(t => { const a = performance.now(); cb(t); log.push(performance.now() - a); at.push(a); });
  });
  const cdp = await ctx.newCDPSession(page);
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const t0 = Date.now();
  await page.goto('file://' + file);
  await setup(page);
  const ready = Date.now() - t0;
  await page.evaluate(() => { window.__frames.length = 0; window.__at.length = 0; });
  await page.keyboard.down('KeyD');
  for (let i = 0; i < 40; i++) {
    if (i === 14) { await page.keyboard.up('KeyD'); await page.keyboard.down('KeyS'); }
    if (i === 26) { await page.keyboard.up('KeyS'); await page.keyboard.down('KeyA'); }
    await page.keyboard.press('ShiftLeft');
    await page.waitForTimeout(200);
  }
  await page.keyboard.up('KeyA');
  const r = await page.evaluate(() => {
    const f = window.__frames.slice().sort((a, b) => a - b), n = f.length, at = window.__at;
    const span = (at[at.length - 1] - at[0]) / 1000;
    return { frames: n, fps: (n - 1) / span, mean: f.reduce((s, x) => s + x, 0) / n, p50: f[Math.floor(n / 2)], p95: f[Math.floor(n * 0.95)], max: f[n - 1],
      heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e5) / 10 };
  });
  await page.screenshot({ path: `/tmp/after-${name}${phone ? '-phone' : ''}.png` });
  results[name] = { ready, ...r };
  await ctx.close();
}
await run('TypeScript', R + 'dist/index.html', async p => {
  await p.waitForFunction(() => 'spellhaven' in window, undefined, { timeout: 60000 });
  await p.evaluate(() => { const h = window.spellhaven; h.reset(1); h.run('clock 10:00; wait 2'); h.manual(false); });
});
await run('Rust', R + 'experiments/rust-wasm/dist/index.html', p => p.waitForFunction(() => /fps/.test(document.getElementById('timer').textContent), undefined, { timeout: 60000 }));
await run('Bevy', R + 'experiments/bevy/dist/index.html', async p => {
  await p.waitForFunction(() => window.__ready !== undefined || window.__frames.length > 5, undefined, { timeout: 120000 });
  await p.waitForFunction(() => window.__frames.length > 5, undefined, { timeout: 120000 });
  await p.click('#bevy');
  await p.waitForTimeout(1000);
});
console.log(phone ? 'phone profile (844x390 touch, CPU 4x slower)' : 'desktop (1280x768)');
console.table(Object.fromEntries(Object.entries(results).map(([k, v]) => [k, { 'ready ms': v.ready, frames: v.frames, fps: +v.fps.toFixed(1), 'mean ms': +v.mean.toFixed(2), 'p50 ms': +v.p50.toFixed(2), 'p95 ms': +v.p95.toFixed(2), 'max ms': +v.max.toFixed(1), 'JS heap MB': v.heap }])));
await browser.close();
