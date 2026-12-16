// Bake the town for the Rust slice: open the real dev build in headless Chromium, stand the mage at a grid of
// places, and record what the game hands the graphics card each time (the lists of corners for models, cards and
// shadows, the atlas, the ground picture, the light for the hour). The union of those is the whole town.
// Run from the repo root after `npm run build`:  node experiments/rust-wasm/bake/capture.mjs
import { writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url)), out = resolve(here, '../baked');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 768 }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.error('page error', e));

await page.addInitScript(() => {
  const P = WebGL2RenderingContext.prototype, cap = (window.__cap = { progs: [], frame: [], last: null, pics: new Map(), grid: null, gl: null });
  const wrap = (name, fn) => { const orig = P[name]; P[name] = function (...a) { fn.call(this, a); return orig.apply(this, a); }; };
  let fb = null, bound = null;
  const origCreate = P.createProgram;
  P.createProgram = function () { const p = origCreate.call(this); cap.progs.push(p); cap.gl = this; return p; };
  wrap('bindFramebuffer', a => { fb = a[1]; });
  wrap('bindTexture', a => { bound = a[1]; });
  wrap('bufferData', a => { if (a[1] instanceof Float32Array && a[2] === 0x88e8) cap.frame.push(new Float32Array(a[1])); });
  wrap('texImage2D', a => {
    if (a.length === 6 && a[5] instanceof HTMLCanvasElement) cap.pics.set(bound, a[5]);
    if (a.length === 9 && a[2] === 0x8229 && a[8]) cap.grid = { w: a[3], h: a[4], data: Array.from(a[8]) };
  });
  // the last pass of a frame is the only draw to the canvas itself
  wrap('drawArrays', () => { if (fb === null) { cap.last = cap.frame; cap.frame = []; } });
});

await page.goto(pathToFileURL(resolve('dist/index.html')).href);
await page.waitForFunction(() => 'spellhaven' in window, undefined, { timeout: 15000 });
await page.evaluate(() => { window.spellhaven.reset(1); window.spellhaven.run('clock 10:00; wait 2'); });
const info = await page.evaluate(() => { const w = window.spellhaven.world; return { area: w.mage.area, step: w.step, x: w.mage.x, y: w.mage.y }; });
console.log('world', info);

const frames = [];
const COLS = 48, ROWS = 28;
for (let ty = 3; ty <= ROWS; ty += 5) for (let tx = 4; tx <= COLS; tx += 8) {
  const got = await page.evaluate(async ([x, y, step]) => {
    const h = window.spellhaven, w = h.world;
    w.mage.x = x; w.mage.y = y; w.mage.vx = w.mage.vy = 0; w.step = step - 1;
    h.step(1);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
    const actors = [w.mage, ...Object.values(w.areas ?? {}).flatMap(a => a.actors ?? [])].map(a => [Math.round(a.x), a.y]);
    return { lists: window.__cap.last.map(f => Array.from(f)), actors, step: w.step };
  }, [tx * 32, ty * 32, info.step + 5]);
  frames.push(got);
}
console.log(frames.length, 'captures; lists per frame', frames[0].lists.map(l => l.length));

// the pictures and the look, from the last frame
const rest = await page.evaluate(() => {
  const cap = window.__cap, gl = cap.gl, pics = {};
  for (const cv of cap.pics.values()) pics[`${cv.width}x${cv.height}`] = cv.toDataURL('image/png');
  const [ground, , , , , , , , , final] = cap.progs;
  const u = (p, n) => { const v = gl.getUniform(p, gl.getUniformLocation(p, n)); return typeof v === 'number' ? v : Array.from(v); };
  const look = { ambient: u(ground, 'uAmbient'), fog: u(ground, 'uFog'), shadowTint: u(ground, 'uShadowTint'), area: u(ground, 'uArea'),
    shaft: u(final, 'uShaft'), bloom: u(final, 'uBloomK'), vignette: u(final, 'uVignette'), focus: u(final, 'uFocus'), ink: u(final, 'uInk') };
  const w = window.spellhaven.world;
  return { pics, look, grid: cap.grid, state: Object.keys(w), };
});
console.log('look', rest.look, 'pictures', Object.keys(rest.pics), 'world keys', rest.state.join(' '));

const F = 9, Q = 54;
const key = (a, i, n, skipTex) => { let s = ''; for (let k = 0; k < n; k++) s += (skipTex && k % F === 5 ? '' : a[i + k].toFixed(2)) + ','; return s; };
const panels = [], cards = [], shadows = [], seenP = new Set(), seenC = new Set(), seenS = new Set();
let models = 0, droppedCards = 0, droppedShadows = 0;
for (const f of frames) {
  // the order of a frame's lists: shadows, the ground, the models, the ground again, the cards, the front sheet, (the glows, 9 floats a corner too)
  const marks = f.lists.map((l, i) => (l.length === Q ? i : -1)).filter(i => i >= 0);
  const [g0, g1, fr] = marks;
  const sh = g0 > 0 ? f.lists[0] : [], pn = g1 - g0 > 1 ? f.lists[g0 + 1] : [], cd = fr - g1 > 1 ? f.lists[g1 + 1] : [];
  // models: runs of panels with one id
  for (let i = 0; i < pn.length;) {
    const id = Math.floor(Math.round(pn[i + 5]) / 4); let j = i;
    while (j < pn.length && Math.floor(Math.round(pn[j + 5]) / 4) === id) j += Q;
    const k = key(pn, i, j - i, true);
    if (!seenP.has(k)) {
      seenP.add(k);
      const mine = models++ % 255 + 1;
      for (let q = i; q < j; q += F) { const v = pn.slice(q, q + F); v[5] = Math.round(v[5]) % 4 + 4 * mine; panels.push(...v); }
    }
    i = j;
  }
  for (let i = 0; i < cd.length; i += Q) {
    if (Math.round(cd[i + 5]) % 4 === 1) { droppedCards++; continue; } // the live atlas: the mage and the villagers
    const k = key(cd, i, Q, false);
    if (!seenC.has(k)) { seenC.add(k); cards.push(cd.slice(i, i + Q)); }
  }
  for (let i = 0; i < sh.length; i += Q) {
    const tex = Math.round(sh[i + 5]);
    const cx = (sh[i] + sh[i + F]) / 2, cy = (sh[i + 1] + sh[i + 2 * F + 1]) / 2;
    if (tex === 1 || (tex === 2 && f.actors.some(a => Math.abs(a[0] - cx) < 1.5 && Math.abs(a[1] - cy) < 1.5))) { droppedShadows++; continue; }
    const k = key(sh, i, Q, false);
    if (!seenS.has(k)) { seenS.add(k); shadows.push(...sh.slice(i, i + Q)); }
  }
}
// cards from the back of the map to the front, as the game draws them
cards.sort((a, b) => a[1] - b[1]);
console.log({ models, panelQuads: panels.length / Q, cardQuads: cards.length, shadowQuads: shadows.length / Q, droppedCards, droppedShadows });

const png = (name, url) => writeFileSync(resolve(out, name), Buffer.from(url.split(',')[1], 'base64'));
const [aw, ah] = rest.look.area.map(Math.round);
for (const [size, url] of Object.entries(rest.pics)) {
  if (size === '2048x2048') png('atlas.png', url);
  else if (size === `${aw}x${ah}`) png('ground.png', url);
}
writeFileSync(resolve(out, 'capture.json'), JSON.stringify({ look: rest.look, grid: rest.grid, panels, cards: cards.flat(), shadows }));
await browser.close();
