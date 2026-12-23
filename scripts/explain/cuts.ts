// The usual scene of an explainer video, written short: one or more cuts, each a place the game is put in, the keys
// pressed there and where the camera looks, and then whatever is drawn over the picture. A scene that needs more
// writes its own play and draw (sections/loop-world-step.ts).
import { TILE } from '../../src/game/area';
import { SPELLS, type ShapeId } from '../../src/game/data/spells';
import type { Intent } from '../../src/game/intent';
import { must } from '../../src/must';
import type { Scene } from './section';
import { COLORS, ease, H, mix, W, type Point, type Shot } from './shot';

export type Keys = (step: number) => Partial<Intent>;

export interface Cut {
  /** The word it comes on, and which time the line says it. The first cut has none: it opens the scene. */
  on?: string; nth?: number;
  /** Dev script for the place. A cut without one goes on in the game as it stands. */
  setup?: string;
  /** Done right after the setup: open a menu, or write into the World. */
  ready?(s: Shot): void;
  /** How fast the game runs: 1 is its own speed, 0 stands still. */
  speed?: number | ((s: Shot, t: number) => number);
  keys?: Keys;
  /** Done every frame before the game moves on, `t` seconds into the cut. */
  each?(s: Shot, t: number): void;
  /** Where the camera looks, in map pixels, and how close. Left out, it stays on the mage. */
  look?(s: Shot, t: number): { x: number; y: number; h?: number; zoom: number };
  /** The title screen or a cutscene is up, not the game: it is shown whole, and stepped with these menu presses. */
  shown?: true;
  /** How strongly the game's own HUD and menus show, 0 to 1. */
  hud?: number;
}

/** Close whatever page the place opened with and, if the HUD will show, let its first messages go. */
export function settle(s: Shot, messages: boolean): void {
  for (let n = 0; n < 900 && s.hook.overlays() > 0; n++) s.hook.ui({ confirm: n % 10 === 9 });
  for (let n = 0; messages && n < 600 && s.hook.toasts().length > 0; n++) s.hook.step(1);
}

/** A scene made of cuts. `over` draws on top: `i` is the cut's number, `t` the seconds since it began. */
export function scene(o: { say: string; screens?: Scene['screens']; written?: Scene['written']; tail?: number; cuts: readonly Cut[]; over?(s: Shot, i: number, t: number): void }): Scene {
  let now = 0;
  const from = (s: Shot, i: number): number => { const c = must(o.cuts[i], 'a cut'); return c.on === undefined ? 0 : s.at(c.on, c.nth) - 0.08; };
  const begin = (s: Shot, i: number): void => {
    const c = must(o.cuts[i], 'a cut');
    now = i;
    if (i > 0 && c.setup !== undefined) { s.stand(c.setup); s.events = []; }
    // a day's omen or a story card may wait there: the scene is about something else, so it is read and closed
    if (c.setup !== undefined && c.shown === undefined) settle(s, (c.hud ?? 0) > 0);
    if (c.setup !== undefined || c.keys) s.steps = 0;
    c.ready?.(s);
  };
  return {
    say: o.say, ...(o.written ? { written: o.written } : {}), ...(o.screens ? { screens: o.screens } : {}), tail: o.tail ?? 1.1, setup: must(o.cuts[0], 'a first cut').setup ?? '',
    play(s) {
      if (s.frame === 0) begin(s, 0);
      while (now + 1 < o.cuts.length && s.t >= from(s, now + 1)) begin(s, now + 1);
      const c = must(o.cuts[now], 'a cut'), t = s.t - from(s, now);
      c.each?.(s, t);
      if (c.shown) { if (s.hook.scene() === 'title') { s.hook.ui({}); s.hook.ui({}); return; } }
      const speed = typeof c.speed === 'function' ? c.speed(s, t) : c.speed ?? 1;
      if (speed > 0) s.run(speed, c.keys);
    },
    draw(s) {
      const c = must(o.cuts[now], 'a cut'), t = s.t - from(s, now);
      if (c.shown) { s.cam = { zoom: 1, x: W / 2, y: H / 2 }; s.picture(1); o.over?.(s, now, t); return; }
      const m = s.world.mage, hud = c.hud ?? 0;
      const to = c.look?.(s, t) ?? { x: m.x, y: m.y, h: 14, zoom: hud > 0 ? 1 : 1.18 };
      s.look(to.x, to.y, to.h ?? 0, to.zoom);
      s.picture(hud);
      o.over?.(s, now, t);
    },
  };
}

/** Presses by step: `{ 10: { rune: 0 }, 18: { cast: true } }`, with a walk held under them if one is given. */
export const press = (at: Readonly<Record<number, Partial<Intent>>>, held: Keys = () => ({})): Keys => n => ({ ...held(n), ...at[n] });

const RUNES = ['fire', 'water', 'earth', 'wind'] as const;
export type Rune = typeof RUNES[number];
/** The presses of one spell from a step on: its runes, its shape if it is not the runes' own, and cast. For `press`. */
export function spell(at: number, runes: readonly Rune[], shape?: ShapeId): Record<number, Partial<Intent>> {
  const out: Record<number, Partial<Intent>> = { [at + runes.length * 5]: shape === undefined ? { cast: true } : { shape, cast: true } };
  runes.forEach((r, i) => { out[at + i * 5] = { rune: RUNES.indexOf(r) }; });
  return out;
}

/** The presses of several spells, each with the step it starts at. For `press`. */
export const spells = (...list: ReadonlyArray<readonly [at: number, ...runes: Rune[]]>): Record<number, Partial<Intent>> =>
  Object.fromEntries(list.flatMap(([at, ...runes]) => Object.entries(spell(at, runes))));

/** Send off every monster that lives where the mage is. */
export function alone(s: Shot): void {
  const here = must(s.world.areas[s.world.mage.area], 'the area he is in');
  here.actors = here.actors.filter(a => a.kind !== 'monster');
}

/** A new game, as the title starts one, with its opening read and closed, and then a script. */
export function fresh(s: Shot, script: string): void {
  s.hook.newGame(1);
  s.hook.step(1); // the opening comes up in the first step
  settle(s, false);
  if (script) s.hook.run(script);
}

/** The day of a raid, with its three signs already seen (each is a cutscene that would hold the scene up), and then a script. */
export function raidDay(s: Shot, script: string): void {
  s.hook.reset(1);
  s.hook.run('day 6');
  s.world.defense.omens = { day: s.world.time.day, shown: ['morning', 'scout', 'dusk'] };
  s.hook.run(`area town; teach; mana 999; ${script}`);
}

/** From a night whose last wave is out to the page that adds the week up: nobody is left, the morning comes, and the night's own page is read. */
export function weekPage(s: Shot): void {
  for (let n = 0; n < 4000 && s.hook.overlays() < 2; n++) { if (n % 20 === 0) alone(s); s.hook.step(1); }
  for (let n = 0; n < 900 && s.hook.overlays() > 1; n++) s.hook.ui({ confirm: n % 10 === 9 });
}

/** He has found these spells already, so casting one says nothing at the top of the screen, and the spell book has something in it. */
export const knows = (s: Shot): void => { s.world.spells.known = SPELLS.slice(0, 11).flatMap(p => [p.id, `${p.id}:spray`]); };

/** Stand monsters so many tiles from the mage, and nobody but them. */
export function near(s: Shot, ...foes: ReadonlyArray<readonly [row: string, dx: number, dy: number]>): void {
  const m = s.world.mage;
  alone(s);
  s.hook.run(foes.map(([row, dx, dy]) => `monster ${row} ${(m.x / TILE + dx).toFixed(2)} ${(m.y / TILE + dy).toFixed(2)}`).join('; '));
}

/** 0 to 1 as a word is said, and back to 0 as another one is. */
export function while_(s: Shot, on: readonly [string, number?] | number, off?: readonly [string, number?] | number): number {
  const when = (w: readonly [string, number?] | number): number => (typeof w === 'number' ? w : s.at(w[0], w[1]) - 0.08);
  return ease(s.t, when(on), 0.3) * (off === undefined ? 1 : 1 - ease(s.t, when(off), 0.25));
}

export interface Row { text: string; right?: string; lit?: boolean; dim?: boolean }
/** A sheet of paper with a name and rows on it, sliding in from the nearer side as `k` goes 0 to 1. */
export function sheet(s: Shot, x: number, y: number, name: string, rows: readonly Row[], k: number, least = 0): void {
  if (k <= 0) return;
  const wide = Math.max(least, s.width(name, 34, true), ...rows.map(r => s.width(r.text, 27) + (r.right === undefined ? 0 : s.width(r.right, 27) + 40))) + 44, high = 64 + rows.length * 38 + (rows.length ? 10 : 0);
  const left = x < 0 ? W + x - wide : x, at = mix(left > W / 2 ? W + 20 : -wide - 20, left, k);
  s.paper(at, y, wide, high);
  s.text(name, at + 22, y + 34, { size: 34, title: true });
  rows.forEach((r, i) => {
    const line = y + 82 + i * 38;
    if (r.lit === true) { s.c.fillStyle = COLORS.gold; s.c.fillRect(at + 10, line - 18, wide - 20, 36); }
    const color = r.dim === true ? COLORS.muted : COLORS.ink;
    s.text(r.text, at + 22, line, { size: 27, color });
    if (r.right !== undefined) s.text(r.right, at + wide - 22, line, { size: 27, align: 'right', color: r.dim === true ? COLORS.muted : COLORS.wood });
  });
}

/** A few words on a strip of paper, its middle at a point. */
export function note(s: Shot, at: Point, words: string, k: number, o: { size?: number; fill?: string } = {}): void {
  if (k <= 0) return;
  const size = o.size ?? 32, wide = s.width(words, size, true) + 40, high = size + 28;
  s.c.save(); s.c.globalAlpha = k;
  s.paper(at.x - wide / 2, at.y - high / 2 + (1 - k) * 12, wide, high, o.fill ?? COLORS.cream);
  s.text(words, at.x, at.y + 1 + (1 - k) * 12, { size, title: true, align: 'center' });
  s.c.restore();
}

/** Words said one after another, each as a strip along the bottom that lights as it is said. */
export function strip(s: Shot, words: ReadonlyArray<{ on: readonly [string, number?] | number; text: string }>, y = H - 66, k = 1): void {
  const gap = 18, sum = (size: number): number => words.reduce((n, w) => n + s.width(w.text, size, true) + 40 + gap, -gap);
  const size = Math.min(32, Math.floor(32 * (W - 60) / sum(32))), wide = words.map(w => s.width(w.text, size, true) + 40), all = sum(size);
  const last = words.filter(w => while_(s, w.on) > 0.4).length - 1;
  let x = (W - all) / 2;
  words.forEach((w, i) => { const at = wide[i] ?? 0; note(s, { x: x + at / 2, y }, w.text, while_(s, w.on) * k, { size, fill: i === last ? COLORS.gold : COLORS.cream }); x += at + gap; });
}

/** A label over something on the map, with a line down to it. */
export function over(s: Shot, at: { x: number; y: number; h?: number }, name: string, rows: ReadonlyArray<{ text: string; lit?: boolean }>, k: number, up = 150, side = -40): void {
  const p = s.spot(at.x, at.y, at.h ?? 30), wide = Math.max(s.width(name, 28, true), ...rows.map(r => s.width(r.text, 26))) + 36, high = 50 + rows.length * 34;
  s.tag(p, { x: Math.max(20, Math.min(W - wide - 20, p.x + side)), y: Math.max(20, Math.min(H - high - 20, p.y - up - high / 2)) }, name, rows, k);
}
