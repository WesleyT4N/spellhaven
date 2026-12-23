// Measure how fast the real build runs in a headless browser: how long a frame takes, how many canvas calls it
// makes, how much it allocates, where the time goes, and how long the page takes to open.
//
//   npm run build
//   npm run perf                          every scene on the desktop and the phone profile
//   npm run perf -- --only town-walk      one scene (a name, or the start of one)
//   npm run perf -- --profile phone       one profile (desktop, phone)
//   npm run perf -- --top 12              more lines of "where the time goes"
//   npm run perf -- --json perf.json      the numbers as a file, to compare two builds
//   npm run perf -- --sites               name allocations by place, not just by function: "end:52753" is the
//                                         function `end` that starts at that line of the built script (three
//                                         functions are called `end`), and "filter < end:52753" is the built-in
//                                         `filter` called from it. Most use on a build that is not minified:
//                                         npx vite build --minify false --outDir /tmp/plain
//                                         npm run perf -- --file /tmp/plain/index.html --sites --top 30
//   npm run perf -- --load                only how the page opens over a phone's network, three times on each
//
// Each scene is set up through the dev hook with seed 1, then the game runs on its own clock for a few seconds
// while the numbers are taken. The phone profile is a phone-shaped screen at three device pixels a pixel with the
// processor slowed four times, which is about a mid-range phone.
//
// What the columns mean:
//   frame ms     the time one frame's script takes (steps and drawing), then the same with the canvas made to
//                finish its drawing inside the frame ("+paint"), which is the cost the browser otherwise pays later
//   calls        canvas calls a frame: pictures drawn / rectangles filled / text drawn
//   alloc        memory allocated each frame, and garbage collections each second
//   late         the share of frames that came later than 20 ms after the one before
//
// A headless browser draws without a graphics card, so the times are for comparing one build with another on the
// same machine, not for what a player's device will show.
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { chromium, type Browser, type CDPSession, type Page } from 'playwright';
import { serveBuild } from './serve';

interface Profile { name: string; width: number; height: number; dpr: number; slow: number }
const PROFILES: Profile[] = [
  { name: 'desktop', width: 1280, height: 768, dpr: 1, slow: 1 },
  { name: 'phone', width: 844, height: 390, dpr: 3, slow: 4 },
];

interface Scene {
  name: string; setup: string;
  /** Run after `setup`, a command at a time, shutting any card or cutscene first (the morning's omen, the dusk look at the gate): the world stands still under one. */
  then?: string;
  /** Keys held while measuring. */ keys?: string[]; title?: boolean; hookCall?: 'bag';
}
const SCENES: Scene[] = [
  { name: 'title', setup: '', title: true },
  { name: 'town-stand', setup: 'area town; wait 2' },
  { name: 'town-walk', setup: 'area town; tp 6 16; wait 2', keys: ['KeyD'] },
  { name: 'town-dodge', setup: 'area town; tp 6 16; wait 2', keys: ['KeyD', 'ShiftLeft'] },
  { name: 'town-defenses', setup: `area town; day 4; clock 12:00; wait 2; give ward 4; give trap 3; give barrier 3; tp 12 13; face s; place ward; tp 15 13; face s; place trap; tp 21 13; face s; place barrier; tp 27 13; face s; place ward; tp 30 13; face s; place trap; tp 33 13; face s; place barrier; tp 36 13; face s; place ward; tp 12 15.5; face s; place trap; tp 15 15.5; face s; place barrier; tp 21 15.5; face s; place ward; tp 24 16; wait 2` },
  { name: 'town-night-defended', setup: `area town; day 4; clock 12:00; wait 2; give ward 4; give trap 3; give barrier 3; tp 12 13; face s; place ward; tp 15 13; face s; place trap; tp 21 13; face s; place barrier; tp 27 13; face s; place ward; tp 30 13; face s; place trap; tp 33 13; face s; place barrier; tp 36 13; face s; place ward; tp 12 15.5; face s; place trap; tp 15 15.5; face s; place barrier; tp 21 15.5; face s; place ward; tp 24 16; day 2; wait 1`, then: 'clock 20:59; wait 1; wait 2400' },
  { name: 'town-meadow', setup: 'area town; clock 10:00; tp 13 17; face w; wait 2' },
  { name: 'town-fire', setup: 'area town; clock 10:00; tp 13 17; face w; mana 100; rune 1; cast; wait 90' },
  { name: 'town-dusk', setup: 'area town; clock 19:30; wait 2' },
  { name: 'town-night', setup: 'area town; clock 23:30; stage town lantern 1; tp 20.5 15; wait 2' },
  { name: 'town-night-walk', setup: 'area town; clock 21:00; tp 8 16; wait 2', keys: ['KeyD'] },
  { name: 'town-night-fight', setup: 'area town; day 6; wait 1', then: 'clock 20:59; wait 1; wait 2400' },
  { name: 'hill', setup: 'area hill; wait 2' },
  { name: 'hill-garden', setup: `area hill; give herb-seed 7; mana 100; tp 20.5 12.2; face n; rune 3; cast; wait 60; interact; rune 2; cast; wait 60; mana 100; tp 21.5 12.2; face n; rune 3; cast; wait 60; interact; rune 2; cast; wait 60; mana 100; tp 22.5 12.2; face n; rune 3; cast; wait 60; interact; rune 2; cast; wait 60; mana 100; tp 23.5 12.2; face n; rune 3; cast; wait 60; interact; rune 2; cast; wait 60; mana 100; tp 24.5 12.2; face n; rune 3; cast; wait 60; interact; rune 2; cast; wait 60; mana 100; tp 25.5 12.2; face n; rune 3; cast; wait 60; interact; rune 2; cast; wait 60; mana 100; tp 26.5 12.2; face n; rune 3; cast; wait 60; interact; rune 2; cast; wait 60` },
  { name: 'forest-fire', setup: 'area forest; clock 13:00; tp 28.6 12.2; face e; mana 100; rune 1; cast; wait 150' },
  { name: 'forest-walk', setup: 'area forest; wait 2', keys: ['KeyD'] },
  { name: 'tower', setup: 'area tower; wait 2' },
  { name: 'beach-walk', setup: 'area beach; wait 2', keys: ['KeyD'] },
  { name: 'town-bag', setup: 'area town; wait 2', hookCall: 'bag' },
];

/** Runs in the page before the game: counts canvas calls and times every frame. */
function instrument(): void {
  const p: PerfProbe = { calls: { image: 0, rect: 0, text: 0, other: 0 }, frames: [], gaps: [], on: false, flush: false, last: 0 };
  window.__perf = p;
  const proto = CanvasRenderingContext2D.prototype;
  // each drawing call is swapped for one that counts it and then does the real thing
  const wrap = (name: string, kind: keyof PerfProbe['calls']): void => {
    const real: unknown = Reflect.get(proto, name);
    if (typeof real !== 'function') return;
    Reflect.set(proto, name, function (this: unknown, ...a: unknown[]): unknown { if (p.on) p.calls[kind]++; const out: unknown = Reflect.apply(real, this, a); return out; });
  };
  wrap('drawImage', 'image'); wrap('fillRect', 'rect'); wrap('clearRect', 'rect'); wrap('fillText', 'text'); wrap('strokeText', 'text');
  for (const n of ['getImageData', 'putImageData', 'createRadialGradient', 'createLinearGradient', 'fill', 'stroke']) wrap(n, 'other');
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(now => {
    if (!p.on) { cb(now); p.last = 0; return; }
    const t0 = performance.now();
    cb(now);
    // reading a pixel back makes the canvas finish everything it was asked to draw
    const cv = document.getElementById('game');
    if (p.flush && cv instanceof HTMLCanvasElement) cv.getContext('2d')?.getImageData(0, 0, 1, 1);
    p.frames.push(performance.now() - t0);
    if (p.last) p.gaps.push(now - p.last);
    p.last = now;
  });
}

const pct = (xs: number[], q: number): number => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0; };
const mean = (xs: number[]): number => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;

/** What instrument() leaves on the page as `window.__perf`, for measure() to read. */
export interface PerfProbe { calls: { image: number; rect: number; text: number; other: number }; frames: number[]; gaps: number[]; on: boolean; flush: boolean; last: number }
interface Result {
  profile: string; scene: string; frames: number;
  jsMean: number; jsP95: number; paintMean: number; paintP95: number;
  image: number; rect: number; text: number; allocKb: number; gcPerSec: number; late: number; sentKb: number;
  top: Array<{ name: string; ms: number }>; topAlloc: Array<{ name: string; kb: number }>;
}

async function measure(page: Page, ms: number, flush: boolean): Promise<{ frames: number[]; gaps: number[]; calls: { image: number; rect: number; text: number } }> {
  await page.evaluate(f => { const p = window.__perf; if (!p) throw new Error('the page is not instrumented'); p.frames = []; p.gaps = []; p.calls = { image: 0, rect: 0, text: 0, other: 0 }; p.flush = f; p.last = 0; p.on = true; }, flush);
  await page.waitForTimeout(ms);
  return page.evaluate(() => { const p = window.__perf; if (!p) throw new Error('the page is not instrumented'); p.on = false; return { frames: p.frames, gaps: p.gaps, calls: p.calls }; });
}

async function runScene(page: Page, cdp: CDPSession, profile: Profile, scene: Scene, ms: number, top: number, sites: boolean): Promise<Result> {
  if (scene.title) await page.evaluate(() => { const r = window.spellhaven; r.title(); r.manual(false); });
  else {
    await page.evaluate(s => { const r = window.spellhaven; r.reset(1); r.run(s); }, scene.setup);
    if (scene.then) await page.evaluate(s => {
      const r = window.spellhaven;
      for (const line of s.split(';')) { for (let i = 0; i < 10 && r.overlays(); i++) r.pause(); r.run(line); }
    }, scene.then);
    if (scene.hookCall === 'bag') await page.evaluate(() => window.spellhaven.bag());
    await page.evaluate(() => window.spellhaven.manual(false));
  }
  for (const k of scene.keys ?? []) await page.keyboard.down(k);
  await page.waitForTimeout(300);

  // 1: script time, where it goes, and what it allocates
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('Profiler.start');
  await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  const sent0 = await page.evaluate(() => window.spellhaven.stageInfo?.()?.sent ?? 0);
  const a = await measure(page, ms, false);
  const sent1 = await page.evaluate(() => window.spellhaven.stageInfo?.()?.sent ?? 0);
  const heap = (await cdp.send('HeapProfiler.stopSampling')).profile.head;
  const cpu = (await cdp.send('Profiler.stop')).profile;
  // 2: the same with the canvas made to finish inside the frame
  const b = await measure(page, ms, true);
  for (const k of scene.keys ?? []) await page.keyboard.up(k);

  // self time by function
  const dt = cpu.timeDeltas ?? [], self = new Map<number, number>();
  (cpu.samples ?? []).forEach((id: number, i: number) => self.set(id, (self.get(id) ?? 0) + (dt[i] ?? 0) / 1000));
  const by = new Map<string, number>();
  for (const n of cpu.nodes) {
    const t = self.get(n.id) ?? 0, f = n.callFrame.functionName || '(anonymous)';
    if (f === '(idle)' || f === '(root)') continue;
    by.set(f, (by.get(f) ?? 0) + t);
  }
  const n = a.frames.length || 1;
  const topList = [...by].sort((x, y) => y[1] - x[1]).slice(0, top).map(([name, t]) => ({ name, ms: t / n }));
  // allocations by function
  const al = new Map<string, number>();
  let total = 0;
  // (with --sites a function of the page is named with its line, and a built-in, which has no place of its own, with its caller)
  const walk = (x: typeof heap, from: string): void => {
    const fn = x.callFrame.functionName || '(anonymous)';
    const f = !sites ? fn : x.callFrame.url ? `${fn}:${x.callFrame.lineNumber + 1}` : from ? `${fn} < ${from}` : fn;
    al.set(f, (al.get(f) ?? 0) + (x.selfSize ?? 0)); total += x.selfSize ?? 0;
    for (const child of x.children ?? []) walk(child, x.callFrame.url ? f : from);
  };
  walk(heap, '');
  const gcs = (cpu.samples ?? []).reduce((count: number, id: number, i: number, arr: number[]) => {
    const isGc = (k: number): boolean => cpu.nodes.find(q => q.id === k)?.callFrame.functionName === '(garbage collector)';
    return count + (isGc(id) && (i === 0 || !isGc(arr[i - 1] ?? -1)) ? 1 : 0);
  }, 0);
  return {
    profile: profile.name, scene: scene.name, frames: a.frames.length,
    jsMean: mean(a.frames), jsP95: pct(a.frames, 0.95), paintMean: mean(b.frames), paintP95: pct(b.frames, 0.95),
    image: a.calls.image / n, rect: a.calls.rect / n, text: a.calls.text / n,
    allocKb: total / n / 1024, sentKb: (sent1 - sent0) / n / 1024, gcPerSec: gcs / (ms / 1000), late: a.gaps.filter(g => g > 20).length / (a.gaps.length || 1),
    top: topList, topAlloc: [...al].sort((x, y) => y[1] - x[1]).slice(0, top).map(([name, s]) => ({ name, kb: s / n / 1024 })),
  };
}

/** The networks `--load` opens the page over: the wait for each answer (ms) and the megabits a second. */
const NETWORKS = [{ name: 'good phone signal', wait: 100, mbps: 10 }, { name: 'weak phone signal', wait: 150, mbps: 4 }];
/**
 * How long the page takes to open for someone new to it: the first picture on the screen, the game's first frame,
 * and what was fetched by the time the short sounds could play. Each time is the middle one of three goes, on a
 * small window so that drawing without a graphics card takes little of it.
 */
async function measureLoad(browser: Browser, build: string): Promise<void> {
  const web = await serveBuild(build, true);
  try {
    for (const net of NETWORKS) {
      const goes: Array<{ first: number; game: number; files: number; mb: number }> = [];
      for (let i = 0; i < 3; i++) {
        const context = await browser.newContext({ viewport: { width: 640, height: 384 } }), page = await context.newPage();
        const cdp = await context.newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: net.wait, downloadThroughput: net.mbps * 125000, uploadThroughput: net.mbps * 50000 });
        let files = 0, got = 0;
        cdp.on('Network.loadingFinished', e => { files++; got += e.encodedDataLength; });
        await page.goto(web.url, { waitUntil: 'commit' });
        // the picture index.html opens on goes as the game draws its first frame (src/main.ts)
        await page.waitForFunction(() => 'spellhaven' in window && !document.getElementById('opening'), undefined, { timeout: 60000, polling: 20 });
        const [first, game] = await page.evaluate(() => [performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0, performance.now()] as const);
        await page.waitForFunction(() => window.spellhaven.audio().decoded >= 100, undefined, { timeout: 60000 });
        goes.push({ first, game, files, mb: got / 1024 / 1024 });
        await context.close();
      }
      const mid = (of: (g: typeof goes[number]) => number): number => pct(goes.map(of), 0.5);
      console.log(`${net.name} (${net.wait} ms, ${net.mbps} Mbit/s): first picture ${mid(g => g.first).toFixed(0)} ms, game on screen ${mid(g => g.game).toFixed(0)} ms, ${mid(g => g.files)} files and ${mid(g => g.mb).toFixed(2)} MB with the sounds`);
    }
  } finally { await web.close(); }
}

const args = process.argv.slice(2);
const flag = (name: string): boolean => { const i = args.indexOf(name); if (i >= 0) args.splice(i, 1); return i >= 0; };
const opt = (name: string): string | undefined => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const only = opt('--only'), onlyProfile = opt('--profile'), top = Number(opt('--top') ?? 6), json = opt('--json');
const ms = Number(opt('--ms') ?? 3000), file = resolve(opt('--file') ?? 'dist/index.html'), sites = flag('--sites'), load = flag('--load');
if (!existsSync(file)) throw new Error(`${file} is missing: run "npm run build" first`);

const f1 = (x: number): string => x.toFixed(x < 10 ? 2 : 1);
const results: Result[] = [], loads: Array<{ profile: string; loadMs: number; bytes: number }> = [];
// the page and every file beside it that it loads (artifact.html, written beside it by the build, is not)
const sizes = (dir: string): number => readdirSync(dir, { withFileTypes: true })
  .reduce((n, e) => n + (e.isDirectory() ? sizes(join(dir, e.name)) : e.name === 'artifact.html' && dir === dirname(file) ? 0 : statSync(join(dir, e.name)).size), 0);
const bytes = basename(file) === 'index.html' ? sizes(dirname(file)) : statSync(file).size;
const served = await serveBuild(file);
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  if (load) await measureLoad(browser, file);
  else for (const profile of PROFILES.filter(p => !onlyProfile || p.name === onlyProfile)) {
    const context = await browser.newContext({ viewport: { width: profile.width, height: profile.height }, deviceScaleFactor: profile.dpr });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    // tsx wraps named functions in a helper the page does not have
    await page.addInitScript('globalThis.__name = f => f');
    await page.addInitScript(instrument);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
    await cdp.send('HeapProfiler.enable');
    if (profile.slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.slow });
    // opening the page: from the start of the load to the first frame the game could draw
    await cdp.send('Profiler.start');
    await page.goto(served.url);
    await page.waitForFunction(() => 'spellhaven' in window, undefined, { timeout: 60000 });
    const loadMs = await page.evaluate(() => performance.now());
    const boot = (await cdp.send('Profiler.stop')).profile;
    const bdt = boot.timeDeltas ?? [], bself = new Map<number, number>();
    (boot.samples ?? []).forEach((id: number, i: number) => bself.set(id, (bself.get(id) ?? 0) + (bdt[i] ?? 0) / 1000));
    const bootBy = new Map<string, number>();
    for (const n of boot.nodes) { const f = n.callFrame.functionName || '(anonymous)'; if (f !== '(idle)' && f !== '(root)') bootBy.set(f, (bootBy.get(f) ?? 0) + (bself.get(n.id) ?? 0)); }
    loads.push({ profile: profile.name, loadMs, bytes });
    console.log(`\n== ${profile.name}: ${profile.width}x${profile.height} at ${profile.dpr}x, processor slowed ${profile.slow}x ==`);
    console.log(`page and its files: ${(bytes / 1024 / 1024).toFixed(2)} MB`);
    console.log(`page open to first frame: ${loadMs.toFixed(0)} ms. Where the time went: ${[...bootBy].sort((x, y) => y[1] - x[1]).slice(0, top).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ')}`);
    console.log('scene              frame ms mean/p95   +paint mean/p95   calls img/rect/text   alloc KB/frame  GC/s   late');
    for (const scene of SCENES.filter(s => !only || s.name.startsWith(only))) {
      const r = await runScene(page, cdp, profile, scene, ms, top, sites);
      results.push(r);
      console.log(`${r.scene.padEnd(18)} ${`${f1(r.jsMean)} / ${f1(r.jsP95)}`.padEnd(19)} ${`${f1(r.paintMean)} / ${f1(r.paintP95)}`.padEnd(17)} ${`${r.image.toFixed(0)} / ${r.rect.toFixed(0)} / ${r.text.toFixed(0)}`.padEnd(21)} ${r.allocKb.toFixed(1).padEnd(15)} ${r.gcPerSec.toFixed(1).padEnd(6)} ${(r.late * 100).toFixed(0)}%`);
      console.log(`    time, ms a frame: ${r.top.map(t => `${t.name} ${t.ms.toFixed(2)}`).join(', ')}`);
      console.log(`    allocations, KB a frame: ${r.topAlloc.map(t => `${t.name} ${t.kb.toFixed(1)}`).join(', ')}`);
      console.log(`    pictures sent to the graphics card: ${r.sentKb.toFixed(0)} KB a frame`);
    }
    if (errors.length) { console.error(`page errors:\n${errors.join('\n')}`); process.exitCode = 1; }
    await context.close();
  }
} finally {
  await browser.close();
  await served.close();
}
if (json) { writeFileSync(json, JSON.stringify({ loads, results }, null, 1)); console.log(`\nsaved ${json}`); }
