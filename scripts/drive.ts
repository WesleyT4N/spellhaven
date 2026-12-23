// Drive the real game in a headless browser: run a script against the dev build, print what happened and save
// screenshots. This is how to check that something looks and behaves right without a person at the keyboard.
//
//   npm run build
//   npm run drive -- "tp 31 9; face n; cast; wait 30; shot fireball; wait 60; state"
//   npm run drive -- --seed 7 --size 960x576 "pause; shot paused; ui confirm; debug; shot debug"
//   npm run drive -- --snapshot supper-first "interact; live 200; shot supper"   (begins in a snapshot, src/dev/snapshots.ts)
//
// On top of the script language in src/dev/script.ts (walk, wait, cast, dodge, rune, interact, sleep, clock, face, tp, area, day, mana, xp, hint, take, deed, give), the driver adds:
//   shot <name>      save shots/<name>.png (the game canvas)
//   mapshot <name>   save shots/<name>.png: the whole area the mage is in, ground and props, at one pixel a pixel
//   state            print one line saying where the game is
//   map              print the area as text
//   pause            press the pause key
//   bag              press the bag key
//   grimoire         press the grimoire key
//   requests         press the request log key
//   craft            press the craft key (the bag on its Craft tab, from day 5)
//   ui <what>        one menu input: confirm, cancel, up, down, left, right
//   tap <x> <y>      tap a point of the screen, in game pixels
//   drag <x1> <y1> <x2> <y2>   press at one point, move, and let go at another (game pixels): drags an item in the bag screen
//   touch <x> <y> [steps]   a real finger on the screen at a point (game pixels), held for some steps (1 if not
//                    given), then lifted. The first one also brings up the touch buttons
//   press <button> [steps]  the same on a touch button: cast (which is the use button while there is something to use), dodge, lock, clear, rune0 to rune3, pause, bag, grimoire, requests
//   stick <dir> <steps>     push the touch walk stick a direction (n, ne, e ...) for some steps
//   flick <button> <dir>    a finger down on a touch button that slides 24 game pixels a direction (n, nw, w ..., or an
//                    angle in degrees, 90 up and 180 left) and lifts:
//                    with runes pressed, the cast button flicked n (90) casts them as a bolt, 120 a wall, 150 a ring, w (180) a spray
//   fingerdown <button> [dir] [px]   a finger put down on a touch button and, given a direction (or an angle), slid px game pixels
//                    that way (8 if not given), then left down so a shot shows what a held finger shows
//   fingerup         take up the finger `fingerdown` left down
//   live <n>         let n steps pass with the real input path running (after a touch, where `wait` would do too)
//   debug            toggle the dev overlay (collision boxes, state, recent events)
//   title            go to the title screen (ui and tap then work its menu; shot works; the rest need a game)
//   newgame          start a new game as the title screen's New game does (the story's arrival on day 1)
//   keys <code>...   one step of menu input with these key codes pressed (KeyA, Backspace, Enter): types on the naming screen
//   replay <file> [seconds]  open a recording (the Cheats menu's "Copy the last minutes") held that many seconds in; `ui` works its bar
//   film <n>         play the recording on by n steps
//   audio            print the music and the sounds asked for since the last reset
//   lab <tab> [key]  open the asset lab on a tab (sprites, anims, fx, models, sounds, play) and an entry; `lab close` leaves it
//   labstep <n>      advance the lab n steps
//   labcast <spell>  in the lab's test ground (`lab play`), cast a spell by its id: `lab play; labcast steam; labstep 60`
//   labview <k=v>... lab view settings, e.g. `labview zoom=3 bg=dark dir=south stand=staff`
//   labset <file> <path> <value>   tweak a value, e.g. `labset fx/effects.json effects.fireball-shot.fps 20`
// While the lab is open, `shot` saves the whole page, panels included.
//
// The game's own clock is stopped while a script runs, so every run with the same seed gives the same result.
// tests/e2e.ts uses openGame() from this file.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright';
import type { DevHook } from '../src/dev/hook';
import { serveBuild } from './serve';

/** Where the touch stick is pushed for each direction. */
const STICK: Partial<Record<string, readonly [number, number]>> = { n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0], nw: [-1, -1] };
/** A direction for a finger: one of STICK's, or an angle in degrees (90 up, 180 left). */
const way = (d: string | undefined): readonly [number, number] | undefined =>
  d !== undefined && d !== '' && Number.isFinite(Number(d)) ? [Math.cos(Number(d) * Math.PI / 180), -Math.sin(Number(d) * Math.PI / 180)] : STICK[d ?? ''];
const DRIVER_ONLY = ['replay', 'film', 'shot', 'mapshot', 'state', 'map', 'pause', 'bag', 'grimoire', 'requests', 'craft', 'ui', 'tap', 'drag', 'touch', 'press', 'flick', 'fingerdown', 'fingerup', 'stick', 'live', 'debug', 'audio', 'lab', 'labstep', 'labcast', 'labview', 'labset', 'title', 'newgame', 'keys'];
/** "20" is a number, "true" a switch, anything else text. */
const value = (v: string): number | boolean | string => (v === 'true' ? true : v === 'false' ? false : v !== '' && Number.isFinite(Number(v)) ? Number(v) : v);

export interface Game {
  browser: Browser;
  page: Page;
  /** The page's address (the build is served over http on this machine, see scripts/serve.ts). */
  url: string;
  /** Page errors and console errors seen so far. */
  errors: string[];
  /** Run a script. Returns the lines it printed (events, state, map). */
  run(script: string): Promise<string[]>;
  /** Evaluate against the dev hook: game.hook(r => r.describe()). */
  hook<T>(fn: (r: DevHook) => T): Promise<T>;
  /** Save the canvas as a PNG. */
  shot(path: string): Promise<void>;
  close(): Promise<void>;
}

export async function openGame(o: { seed?: number; width?: number; height?: number; file?: string; outDir?: string; snapshot?: string } = {}): Promise<Game> {
  const file = resolve(o.file ?? 'dist/index.html');
  if (!existsSync(file)) throw new Error(`${file} is missing: run "npm run build" first`);
  const outDir = o.outDir ?? 'shots';
  const served = await serveBuild(file);
  const browser = await chromium.launch();
  // 1280 by 768 is the game's 640 by 384 screen at exactly 2x
  const page = await browser.newPage({ viewport: { width: o.width ?? 1280, height: o.height ?? 768 }, deviceScaleFactor: 1 });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(o.snapshot ? `${served.url}#snapshot-${o.snapshot}` : served.url);
  await page.waitForFunction(() => 'spellhaven' in window, undefined, { timeout: 15000 });
  if (o.snapshot) await page.evaluate(() => { window.spellhaven.manual(); });
  else await page.evaluate(seed => window.spellhaven.reset(seed), o.seed ?? 1);

  // `fn` is sent to the page as its source and called there with the hook, so what comes back is what it returns
  // (by way of the page's copy of it): Playwright is told so, since a function given as text has no type of its own
  const hook = <T>(fn: (r: DevHook) => T): Promise<T> => page.evaluate<T>(`(${fn.toString()})(window.spellhaven)`);
  // two frames, so the canvas shows the state after the last step. With the clock stopped the game draws only when
  // asked (dev.redraw in src/dev/hook.ts), so a picture is asked for, in case something was written straight into the World
  const settle = (): Promise<void> => page.evaluate(() => new Promise<void>(r => {
    window.spellhaven.redraw();
    requestAnimationFrame(() => requestAnimationFrame(() => r()));
  }));
  const shot = async (path: string): Promise<void> => {
    await settle();
    if (await page.evaluate(() => !!window.spellhavenLab?.isOpen())) await page.screenshot({ path });
    else await page.locator('#game').screenshot({ path });
  };

  async function run(script: string): Promise<string[]> {
    const out: string[] = [];
    let pending: string[] = [];
    const flush = async (): Promise<void> => {
      if (!pending.length) return;
      const text = pending.join(';');
      pending = [];
      out.push(...await page.evaluate(s => window.spellhaven.run(s), text));
    };
    for (const line of script.split(/[;\n]/).map(s => s.trim()).filter(Boolean)) {
      const [cmd = '', a, b, ...more] = line.split(/\s+/);
      if (!DRIVER_ONLY.includes(cmd)) { pending.push(line); continue; }
      await flush();
      if (cmd === 'shot') {
        mkdirSync(outDir, { recursive: true });
        const path = `${outDir}/${a ?? 'shot'}.png`;
        await shot(path);
        out.push(`saved ${path}`);
      } else if (cmd === 'mapshot') {
        mkdirSync(outDir, { recursive: true });
        const path = `${outDir}/${a ?? 'map'}.png`;
        writeFileSync(path, Buffer.from((await hook(r => r.areaShot())).split(',')[1] ?? '', 'base64'));
        out.push(`saved ${path}`);
      } else if (cmd === 'state') out.push(await hook(r => r.describe()));
      else if (cmd === 'map') out.push(await hook(r => r.map()));
      else if (cmd === 'pause') await hook(r => r.pause());
      else if (cmd === 'bag') await hook(r => r.bag());
      else if (cmd === 'grimoire') await hook(r => r.grimoire());
      else if (cmd === 'requests') await hook(r => r.requests());
      else if (cmd === 'craft') await hook(r => r.craft());
      else if (cmd === 'debug') await hook(r => r.debug());
      else if (cmd === 'title') await hook(r => r.title());
      else if (cmd === 'newgame') await hook(r => r.newGame());
      else if (cmd === 'keys') await page.evaluate(k => window.spellhaven.ui({ keys: k }), [a, b, ...more].filter((k): k is string => !!k));
      else if (cmd === 'replay') {
        const read = await page.evaluate(([code, s]) => window.spellhaven.watch(code, s), [readFileSync(a ?? '', 'utf8'), Number(b ?? 0)] as const);
        if (!read) throw new Error(`"${line}": this build cannot read that recording`);
      } else if (cmd === 'film') { const at = await page.evaluate(n => { const f = window.spellhaven.film(n); return [f.at, f.of]; }, Number(a ?? 1)); out.push(`film at step ${at.join(' of ')}`); }
      else if (cmd === 'audio') {
        const a = await hook(r => r.audio());
        const name = (p: string): string => p.replace(/^audio\/(sfx|music)\//, '').replace('.mp3', '');
        out.push(`audio ${a.running ? 'running' : 'not started'}${a.muted ? ', muted' : ''} | music ${a.wanted ? name(a.wanted) : 'none'} | ` +
          a.log.filter((e: { kind: string }) => e.kind === 'sfx').map((e: { path: string }) => name(e.path)).join(' '));
      }
      else if (cmd === 'ui') await page.evaluate(k => window.spellhaven.ui({ [k]: true }), a ?? '');
      else if (cmd === 'lab') {
        if (a === 'close') await page.evaluate(() => window.spellhavenLab.close());
        else await page.evaluate(([tab, key]) => window.spellhavenLab.open(tab, key), [a, b]);
        out.push(JSON.stringify(await page.evaluate(() => window.spellhavenLab.state())));
      } else if (cmd === 'labcast') await page.evaluate(id => window.spellhavenLab.cast(id), a ?? '');
      else if (cmd === 'labstep') await page.evaluate(n => window.spellhavenLab.step(n), Number(a ?? 1));
      else if (cmd === 'labview') await page.evaluate(o => window.spellhavenLab.view(o), Object.fromEntries([a, b, ...more].filter((kv): kv is string => !!kv).map(kv => { const [k = '', v = ''] = kv.split('='); return [k, k === 'along' ? v.split(',') : value(v)]; })));
      else if (cmd === 'labset') { const args: [string, string, number | boolean | string] = [a ?? '', b ?? '', value(more.join(' '))]; await page.evaluate(([file, path, v]) => window.spellhavenLab.set(file, path, v), args); }
      else if (cmd === 'touch') await page.evaluate(([x, y, n]) => window.spellhaven.finger({ x, y }, n), [Number(a), Number(b), Number(more[0] ?? 1)] as const);
      else if (cmd === 'press') {
        const found = await page.evaluate(([id, n]) => {
          const r = window.spellhaven, at = r.touchButtons().find(t => t.id === id);
          if (at) r.finger({ x: at.x, y: at.y }, n);
          return !!at;
        }, [a ?? '', Number(b ?? 1)] as const);
        if (!found) throw new Error(`"${line}": "${a}" is not a touch button`);
      } else if (cmd === 'flick') {
        const v = way(b);
        if (!v) throw new Error(`"${line}": "${b}" is not a direction (${Object.keys(STICK).join(', ')})`);
        const len = Math.hypot(v[0], v[1]);
        const found = await page.evaluate(([id, x, y]) => {
          const r = window.spellhaven, at = r.touchButtons().find(t => t.id === id);
          if (at) r.finger({ x: at.x, y: at.y }, 2, { x: at.x + x, y: at.y + y });
          return !!at;
        }, [a ?? '', v[0] * 24 / len, v[1] * 24 / len] as const);
        if (!found) throw new Error(`"${line}": "${a}" is not a touch button`);
      } else if (cmd === 'fingerdown') {
        const v = b ? way(b) : [0, 0];
        if (!v) throw new Error(`"${line}": "${b}" is not a direction (${Object.keys(STICK).join(', ')})`);
        const len = Math.hypot(v[0] ?? 0, v[1] ?? 0) || 1, px = Number(more[0] ?? 8);
        const found = await page.evaluate(([id, x, y]) => {
          const r = window.spellhaven, at = r.touchButtons().find(t => t.id === id);
          if (at) r.holdFinger({ x: at.x, y: at.y }, x || y ? { x: at.x + x, y: at.y + y } : undefined);
          return !!at;
        }, [a ?? '', (v[0] ?? 0) * px / len, (v[1] ?? 0) * px / len] as const);
        if (!found) throw new Error(`"${line}": "${a}" is not a touch button`);
      } else if (cmd === 'fingerup') await page.evaluate(() => window.spellhaven.liftFinger());
      else if (cmd === 'stick') {
        const v = STICK[a ?? ''];
        if (!v) throw new Error(`"${line}": "${a}" is not a direction (${Object.keys(STICK).join(', ')})`);
        await page.evaluate(([x, y, n]) => window.spellhaven.finger({ x: 64, y: 320 }, n, { x: 64 + x * 30, y: 320 + y * 30 }), [v[0], v[1], Number(b ?? 1)] as const);
      } else if (cmd === 'live') await page.evaluate(n => window.spellhaven.live(n), Number(a ?? 1));
      else if (cmd === 'drag') {
        const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = line.split(/\s+/).slice(1).map(Number);
        await page.evaluate(([from, to]) => {
          const r = window.spellhaven, mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
          r.ui({ tap: from, point: from }); r.ui({ point: mid }); r.ui({ point: to }); r.ui({ drop: to });
        }, [{ x: x1, y: y1 }, { x: x2, y: y2 }] as const);
      } else if (cmd === 'tap') await page.evaluate(p => window.spellhaven.ui({ tap: p }), { x: Number(a), y: Number(b) });
    }
    await flush();
    return out;
  }

  return { browser, page, url: served.url, errors, run, hook, shot, close: async () => { await browser.close(); await served.close(); } };
}

// run from the command line
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const opt = (name: string): string | undefined => { const i = args.indexOf(name); if (i < 0) return undefined; return args.splice(i, 2)[1]; };
  const seed = Number(opt('--seed') ?? 1);
  const [width, height] = (opt('--size') ?? '1280x768').split('x').map(Number);
  const file = opt('--file'), snapshot = opt('--snapshot');
  const game = await openGame({ seed, width, height, file, snapshot });
  try {
    for (const line of await game.run(args.join(' '))) console.log(line);
    // the last line says where the game is; a script that ends in the lab has no game running to describe
    if (!await game.page.evaluate(() => !!window.spellhavenLab?.isOpen())) console.log(await game.hook(r => r.scene() === 'play' ? r.describe() : r.scene() === 'replay' ? 'watching a recording' : 'on the title screen'));
    if (game.errors.length) { console.error(`page errors:\n${game.errors.join('\n')}`); process.exitCode = 1; }
  } finally {
    await game.close();
  }
}
