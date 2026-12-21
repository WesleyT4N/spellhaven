// How the weather looks (src/game/weather.ts): rain and its splashes, banks of fog, the mark of a bolt on its way and
// the bolt itself, the stormglass with its little sky, and today's and tomorrow's skies beside the clock. It reads the
// World and changes nothing in it. The places of the rain and the fog come from the step alone, so they need no list.
//
// `air` is how much of each there is right now, eased so that a sky comes and goes instead of switching. HdView takes
// it too, for the light of the open air (hdView.ts, `air`).
//
// The rain here is a stand-in: the stage is getting rain and wet ground of its own, which `air.rain` will drive.
import { sprite, H, view, type Ctx } from '../engine/gfx';
import { DASHED, RING } from '../engine/toonFx';
import { spotHash, type Prop } from '../game/area';
import { STEP_HZ } from '../game/clock';
import { SKIES, WEATHER, type GlassElement, type SkyId } from '../game/data/skies';
import type { GameEvent } from '../game/events';
import { areaHere } from '../game/here';
import { forecast, skyHere, weatherNow } from '../game/sky';
import { STORMGLASS } from '../game/weather';
import type { World } from '../game/world';
import type { HdView } from './hdView';
import { iconCentred, kitSprite, panel, type Rect } from './ui';

/** How much rain, fog and wind is in the air, each 0 to 1, and the light of a bolt just landed (1, fading to 0). */
export interface Air { rain: number; fog: number; wind: number; flash: number }

/** What each sky puts in the air. */
const AIR: Record<SkyId, { rain: number; fog: number; wind: number }> = {
  clear: { rain: 0, fog: 0, wind: 0 }, rain: { rain: 0.6, fog: 0, wind: 0 }, fog: { rain: 0, fog: 1, wind: 0 }, storm: { rain: 1, fog: 0, wind: 1 },
};
/** Steps the air takes to turn from one sky to another, a bolt stands, and its light and sparks last. */
const TURN = 150, BOLT = 16, AFTER = 40;
/** Steps the sky the glass has settled on is shown over it. */
const SHOWN = 130;
/** Streaks of rain at their most, and how high they start, in map pixels. */
const STREAKS = 330, RAIN_TOP = 230, SPLASHES = 26, BANKS = 26;
/** The stormglass in map pixels: the middle of its plate behind its foot, how high the plate is, and the radius of its glass. */
const GLASS = { back: 20, h: 22, r: 20 } as const;
const BEAD: Record<GlassElement, readonly [number, number, number]> = { fire: [1, 0.52, 0.18], water: [0.3, 0.68, 1], wind: [0.68, 0.95, 0.85] };

/** `v` brought into the box of `size` that starts at `from`, as if the map were tiled with it. */
const wrapped = (v: number, from: number, size: number): number => from + ((v - from) % size + size) % size;

export class WeatherView {
  readonly air: Air = { rain: 0, fog: 0, wind: 0, flash: 0 };
  private area = '';
  private struck: Array<{ x: number; y: number; t: number }> = [];
  /** The sky last settled on in the glass, and how long ago. */
  private settled: { sky: SkyId; t: number } | null = null;

  onEvents(events: readonly GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'bolt-struck') this.struck.push({ x: e.x, y: e.y, t: 0 });
      else if (e.type === 'glass-charged' && e.sky !== e.was) this.settled = { sky: e.sky, t: 0 };
      else if (e.type === 'glass-emptied') this.settled = null;
      else if (e.type === 'area-changed' || e.type === 'day-started') { this.struck.length = 0; this.settled = null; }
    }
  }

  /** One step: the air turns toward the sky over the mage. In a new area it is already there. */
  step(world: World): void {
    const to = AIR[skyHere(world)], a = this.air, by = this.area === world.mage.area ? 1 / TURN : 1;
    this.area = world.mage.area;
    const near = (v: number, t: number): number => (v < t ? Math.min(t, v + by) : Math.max(t, v - by));
    a.rain = near(a.rain, to.rain); a.fog = near(a.fog, to.fog); a.wind = near(a.wind, to.wind);
    for (const b of this.struck) b.t++;
    this.struck = this.struck.filter(b => b.t < AFTER);
    a.flash = this.struck.reduce((n, b) => Math.max(n, 1 - b.t / 24), 0);
    if (this.settled && ++this.settled.t > SHOWN) this.settled = null;
  }

  /** Everything of the weather that stands in the world, onto the stage. */
  draw(v: HdView, world: World): void {
    const glass = areaHere(world).props.find(p => p.id === STORMGLASS);
    if (glass) this.glass(v, world, glass);
    if (this.air.rain > 0) this.rain(v, world);
    if (this.air.fog > 0) this.fog(v, world);
    this.lightning(v, world);
  }

  private rain(v: HdView, world: World): void {
    const t = world.step / STEP_HZ, r = v.covered, a = this.air, slant = -170 * a.wind, fall = 560 + 120 * a.wind;
    // the streaks fill the part of the map in view and a little behind it, each falling on its own beat
    const w = r.w + 80, h = r.h + 120, n = Math.round(STREAKS * a.rain), life = RAIN_TOP / fall;
    for (let i = 0; i < n; i++) {
      const own = spotHash(i, 1, 71), k = t / life + own * 9, turn = Math.floor(k), f = k - turn, up = RAIN_TOP * (1 - f);
      const x = wrapped(spotHash(i, turn % 97, 72) * w, r.x - 40, w) + slant * (f - 1) * life, y = wrapped(spotHash(i, turn % 97, 73) * h, r.y - 40, h);
      v.toon.flat(0, x, y, up, slant, 0, -fall, 1.5, 0, 2.6 + own * 1.4, 0.78, 0.88, 1, 0.34 + 0.2 * own, 0.25);
    }
    // and rings where some of it lands
    const m = Math.round(SPLASHES * a.rain);
    for (let i = 0; i < m; i++) {
      const k = t * 2.4 + spotHash(i, 2, 74) * 9, turn = Math.floor(k), f = k - turn;
      if (f > 0.75) continue;
      v.toon.onGround(RING, r.x + spotHash(i, turn % 89, 75) * r.w, r.y + spotHash(i, turn % 89, 76) * r.h, 0.6, 1 + f * 6, 1.1 * (1 - f), 0, 0.72, 0.84, 0.95, 1, 0.1);
    }
  }

  private fog(v: HdView, world: World): void {
    const t = world.step / STEP_HZ, r = v.covered, k = this.air.fog, w = r.w + 260, h = r.h + 200, m = world.mage;
    for (let i = 0; i < BANKS; i++) {
      const own = spotHash(i, 3, 81), x = wrapped(spotHash(i, 4, 82) * w + t * (5 + own * 7), r.x - 130, w), y = wrapped(spotHash(i, 5, 83) * h + Math.sin(t * 0.13 + i) * 10, r.y - 60, h);
      // it opens round the mage, so he and what is close to him stay clear, and thins at the edges it comes round at
      const far = Math.min(1, Math.max(0, Math.hypot(x - m.x, (y - m.y) * 1.2) / 150 - 0.35)), edge = Math.min(1, (x - r.x + 130) / 110, (r.x - 130 + w - x) / 110);
      const g = 0.15 * k * far * edge * (0.75 + 0.25 * Math.sin(t * 0.3 + i * 2));
      if (g > 0.004) v.halo(x, y, 16 + own * 22, 105 + own * 70, g * 0.92, g, g * 1.08);
    }
  }

  private lightning(v: HdView, world: World): void {
    const t = world.step / STEP_HZ, toon = v.toon;
    for (const b of world.weather.bolts) {
      // the ground it will strike: a broken ring as wide as the bolt reaches, one closing on the middle, and sparks climbing
      const k = 1 - b.t / WEATHER.warn, on = Math.min(1, k * 6);
      toon.onGround(DASHED, b.x, b.y, 0.8, WEATHER.strike * on, 3.2, t * 1.6, 1, 0.88, 0.42, 1, 1.4);
      toon.onGround(RING, b.x, b.y, 0.9, Math.max(3, WEATHER.strike * (1 - k)), 2, 0, 1, 0.97, 0.75, 1, 1.6);
      for (let i = 0; i < 9; i++) {
        const f = (t * (1.1 + k) + spotHash(i, 6, 91)) % 1, at = i * 0.7 + t * 1.2, d = WEATHER.strike * 0.9 * (1 - f * 0.7), s = 2 * k * (1 - f);
        if (s > 0.2) toon.mesh('spark', b.x + Math.cos(at) * d, b.y + Math.sin(at) * d, 3 + f * 46 * k, 0, 0, 0, 1, s, s, s * 1.5, 1, 0.92, 0.55, 2);
      }
      v.light(b.x, b.y, 14, 70, 0.8 * k, 0.7 * k, 0.4 * k);
    }
    for (const b of this.struck) {
      const k = 1 - b.t / AFTER;
      v.light(b.x, b.y, 40, 260, 1.05 * k * k, 1.1 * k * k, 1.35 * k * k);
      if (b.t < BOLT) this.bolt(v, b.x, b.y, 1 - b.t / BOLT);
      for (let i = 0; i < 10; i++) {
        const a = i * 0.63 + spotHash(i, b.x, 92), f = b.t / AFTER, d = 6 + f * (26 + 20 * spotHash(i, b.y, 93)), s = 2.4 * k;
        toon.mesh('spark', b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, 4 + 90 * f * (1 - f), 0, 0, 0, 1, s, s, s, 1, 0.95, 0.65, 2);
      }
      if (b.t < 20) toon.onGround(RING, b.x, b.y, 0.9, WEATHER.strike * (0.4 + 0.6 * Math.sqrt(b.t / 20)), 5 * (1 - b.t / 20) + 0.5, 0, 0.95, 0.95, 1, 1, 1.6);
    }
  }

  /** The bolt: a crooked line from the clouds to the ground with two forks, thinning as it dies. */
  private bolt(v: HdView, x: number, y: number, k: number): void {
    const top = 300, n = 9, wide = 6.5 * k + 1;
    let px = x + (spotHash(x, y, 94) - 0.5) * 60, ph = top;
    for (let i = 1; i <= n; i++) {
      const f = i / n, nx = i === n ? x : x + (spotHash(i, x + y, 95) - 0.5) * 62 * (1 - f * 0.6), nh = top * (1 - f);
      v.toon.trail(px, y, ph, nx, y, nh, wide, wide * 0.92, 0.86, 0.9, 1, 1, 1, 1, 0.92, 1, 2.4);
      if (i === 4 || i === 6) {
        const way = i === 4 ? -1 : 1, fx = nx + way * 26, fh = nh - 30;
        v.toon.trail(nx, y, nh, fx, y, fh, wide * 0.55, wide * 0.4, 0.8, 0.86, 1, 1, 0.8, 0.86, 1, 1, 2);
        v.toon.trail(fx, y, fh, fx + way * 9, y, fh - 26, wide * 0.4, 0.6, 0.8, 0.86, 1, 1, 0.8, 0.86, 1, 1, 2);
      }
      px = nx; ph = nh;
    }
  }

  /** The stormglass's glass, the magic he has put in it, and the little sky that makes. */
  private glass(v: HdView, world: World, p: Prop): void {
    const t = world.step / STEP_HZ, x = p.x, y = p.y - GLASS.back, h = GLASS.h, held = world.weather.glass, sky = held.length ? forecast(world) : null, toon = v.toon;
    toon.dome(x, y, h, GLASS.r, 0.72, 0.9, 1, 0.3, 0.5, t);
    held.forEach((e, i) => {
      const a = t * 1.3 + i * Math.PI * 2 / held.length, [r, g, b] = BEAD[e];
      toon.mesh('ember', x + Math.cos(a) * 15, y + Math.sin(a) * 15, h + 3.2 + Math.sin(t * 2 + i), 0, 0, 0, 1, 2.6, 2.6, 2.6, r, g, b, 1.3);
      v.light(x + Math.cos(a) * 15, y + Math.sin(a) * 15 + 18, h + 6, 60, r * 0.35, g * 0.35, b * 0.35);
    });
    if (sky === 'clear') {
      toon.mesh('core', x, y, h + 10, 0, 0, Math.sin(t * 0.4), Math.cos(t * 0.4), 6, 6, 6, 1, 0.83, 0.34, 1.6);
      v.halo(x, y, h + 10, 22, 0.55, 0.42, 0.16);
    } else if (sky === 'fog') {
      for (let i = 0; i < 7; i++) { const a = t * 0.5 + i * 0.9, d = 3 + (i * 5 % 9); toon.flat(0, x + Math.cos(a) * d, y + Math.sin(a) * d, h + 4 + i * 1.5, 0, 0, 0, 16, 0, 1, 0.86, 0.9, 0.96, 0.4, 0.4); }
    } else if (sky) {
      const c = sky === 'storm' ? [0.4, 0.38, 0.52] as const : [0.86, 0.9, 0.97] as const;
      for (const [dx, dy, s] of [[-6, 0.8, 4.6], [0.3, -1, 6], [6.2, 1, 4.3]] as const) toon.mesh('puff', x + dx + Math.sin(t * 0.8) * 0.8, y + dy, h + 13, 0, 0, 0, 1, s, s, s * 0.8, c[0], c[1], c[2], 0.3);
      for (let i = 0; i < 11; i++) { const f = (t * 1.7 + spotHash(i, 7, 96)) % 1; toon.flat(0, x + (i - 5) * 1.9, y + (i % 3 - 1) * 4 + 2, h + 10 * (1 - f), 0, 0, -60, 1.6, 0, 2, 0.45, 0.76, 1, 0.9, 0.8); }
      if (sky === 'storm') {
        // a small bolt that swings slowly under its cloud
        const s = Math.sin(t * 1.4) * 3.4;
        toon.trail(x + s * 0.3, y + 6, h + 10, x + s + 2.4, y + 6, h + 6, 2.6, 2.2, 1, 0.9, 0.5, 1, 1, 0.95, 0.6, 1, 2);
        toon.trail(x + s + 2.4, y + 6, h + 6, x + s - 0.8, y + 6, h + 0.8, 2.2, 1, 1, 0.95, 0.6, 1, 1, 0.95, 0.6, 1, 2);
      }
    }
    if (this.settled) {
      // tomorrow's sky, rising out of the glass
      const k = this.settled.t / SHOWN, up = 10 * (1 - (1 - Math.min(1, k * 4)) ** 2), a = Math.min(1, k * 8, (1 - k) * 5), name = iconOf(this.settled.sky);
      v.drawn({ x: Math.round(x) - 16, y: Math.round(p.y - 124), w: 32, h: 128 }, p.y + 2, g => { g.globalAlpha = a; sprite(g, kitSprite(name), Math.round(x) - 6, Math.round(p.y - 82 - up)); g.globalAlpha = 1; }, { glow: 1 });
    }
  }

  /** Fog closing round the mage: painted over the picture of the world, clear about him and thick at the edges of the screen. `at` is where he is on the screen. */
  veil(c: Ctx, at: { x: number; y: number }, light: readonly [number, number, number]): void {
    const k = this.air.fog;
    if (k <= 0) return;
    const [r, g, b] = light.map(n => Math.round(Math.min(255, 40 + n * 0.72))), of = (a: number): string => `rgba(${r}, ${g}, ${b}, ${a * k})`;
    const grad = c.createRadialGradient(at.x, at.y, 60, at.x, at.y, Math.max(view.w, H) * 0.62);
    grad.addColorStop(0, of(0.04)); grad.addColorStop(0.3, of(0.34)); grad.addColorStop(0.62, of(0.72)); grad.addColorStop(1, of(0.88));
    c.fillStyle = grad;
    c.fillRect(0, 0, view.w, H);
  }
}

const iconOf = (id: SkyId): string => SKIES.find(s => s.id === id)?.icon ?? 'icon_sky_clear';

/** Whether there is anything to tell about the weather yet: not in the clear days a new game opens on. */
export const showsForecast = (world: World): boolean => world.weather.natural
  ? world.time.day >= WEATHER.calmDays || weatherNow(world) !== 'clear' || forecast(world) !== 'clear'
  : weatherNow(world) !== 'clear' || forecast(world) !== 'clear';

/** Today's sky and tomorrow's, beside the clock, whose panel is `clock`. */
export function drawForecast(c: Ctx, world: World, clock: Rect): void {
  if (!showsForecast(world)) return;
  const b: Rect = { x: clock.x - 86, y: clock.y, w: 82, h: clock.h };
  panel(c, 'panel_parchment', b);
  const mid = b.y + b.h / 2;
  iconCentred(c, iconOf(weatherNow(world)), b.x + 23, mid, 2);
  c.fillStyle = '#a8642f';
  for (let i = 0; i < 4; i++) c.fillRect(b.x + 39 + i, Math.round(mid) - 3 + i, 1, 7 - i * 2);
  iconCentred(c, iconOf(forecast(world)), b.x + 59, mid, 2);
}
