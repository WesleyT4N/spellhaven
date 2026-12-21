// How the living ground looks (src/game/land.ts): ditches and the water in them, ash and flowers on the sheet that is
// painted over the ground; the tall grass as real blades standing on it (src/engine/meadow.ts); and the flames, their smoke and
// sparks as toon shapes with a few real lights among them. It reads the World and changes nothing in it.
import { cell, type Ctx } from '../engine/gfx';
import type { Tuft } from '../engine/meadow';
import { spotHash, type Area } from '../game/area';
import { areaOf } from '../game/areas';
import { LAND } from '../game/data/land';
import { cellBeside, cellMiddle, landIn, openWater, SIDES, tallAt, tallMask, type AreaLand } from '../game/land';
import type { World } from '../game/world';
import type { HdView } from './hdView';

const SHEET = 'tiles/land.png', C = LAND.cell;
/** The sheet's rows (scripts/landart.py). */
const ROW = { ditch: 0, water: 1, ash: 5, embers: 6, straw: 7, flowers: 8, shoots: 9 } as const;
const WATER_FRAMES = 4, WATER_HOLD = 9;
/** The rectangle of the map that shows. */
interface Rect { x: number; y: number; w: number; h: number }

/** The sheet's column for a cell: which of its four sides touch more of the same. */
function joins(area: Area, i: number, same: (o: number) => boolean): number {
  let mask = 0;
  SIDES.forEach(([dx, dy], n) => { const o = cellBeside(area, i, dx, dy); if (o >= 0 && same(o)) mask |= 1 << n; });
  return mask;
}
/** Which of the three drawings of each cell this one gets, as a number of columns further along. */
const way = (i: number): number => Math.floor(spotHash(i, 2, 77) * 3) * 16;
const put = (g: Ctx, row: number, col: number, at: { x: number; y: number }): void => { cell(g, SHEET, col * C, row * C, C, C, at.x - C / 2, at.y - C / 2); };

/** The dry floor under the tall grass, painted into the picture kept of an area's ground (groundView.ts): the ash of what burns covers it. */
export function drawStraw(g: Ctx, area: Area): void {
  const tall = tallMask(area.id);
  if (!tall) return;
  tall.forEach((t, i) => { if (t) put(g, ROW.straw, way(i) + joins(area, i, o => tall[o] === 1), cellMiddle(area, i)); });
}

/** What has happened to the ground, over it: ash and embers, flowers, ditches, the water in them and the green along its banks. */
export function drawLand(g: Ctx, world: World, r: Rect): void {
  const id = world.mage.area, land = landIn(world, id);
  if (!land) return;
  const area = areaOf(id), seen = (at: { x: number; y: number }): boolean => at.x > r.x - C && at.x < r.x + r.w + C && at.y > r.y - C && at.y < r.y + r.h + C;
  const black = (o: number): boolean => land.ash[o] !== undefined || land.fire[o] !== undefined;
  for (const [table, row] of [[land.ash, ROW.ash], [land.fire, ROW.embers]] as const) for (const key of Object.keys(table)) {
    const i = Number(key), at = cellMiddle(area, i);
    if (!seen(at)) continue;
    put(g, row, way(i) + joins(area, i, black), at);
    const up = land.bloom[i];
    // flowers come up one cell after another, not all at once
    if (up !== undefined && world.step - up > 20 + spotHash(i, 5, 3) * 90) put(g, ROW.flowers, Math.floor(spotHash(i, 7, 9) * 16), at);
  }
  const frame = Math.floor(world.step / WATER_HOLD) % WATER_FRAMES;
  const dug = (o: number): boolean => land.ditch[o] !== undefined;
  for (const [key, level] of Object.entries(land.ditch)) {
    const i = Number(key), at = cellMiddle(area, i);
    if (!seen(at)) continue;
    // it runs on into open water as into more ditch
    const mask = joins(area, i, o => dug(o) || isWater(area, o));
    put(g, level > 0 ? ROW.water + frame : ROW.ditch, way(i) + mask, at);
    if (level > 0) for (const [dx, dy] of SIDES) {
      const o = cellBeside(area, i, dx, dy);
      if (o >= 0 && !dug(o) && !black(o) && !isWater(area, o)) put(g, ROW.shoots, Math.floor(spotHash(o, 3, 5) * 16), cellMiddle(area, o));
    }
  }
}
const isWater = (area: Area, i: number): boolean => openWater(area.id, i);

/** How many real lights a fire gets, however far it has run: the cells burning are shared out among them. */
const FIRE_LIGHTS = 5;
/** Steps between two plantings of the meadow while something in it burns. */
const REPLANT = 5;

export class LandView {
  private planted = '';

  /** The tall grass and the fire in it, onto the stage. */
  draw(v: HdView, world: World): void {
    const id = world.mage.area, tall = tallMask(id);
    if (!tall) { this.planted = ''; return; }
    const area = areaOf(id), land = landIn(world, id), fires = land ? Object.keys(land.fire).length : 0;
    const key = land ? `${id} ${Object.keys(land.ash).length} ${Object.keys(land.bloom).length} ${Object.keys(land.ditch).length} ${fires} ${fires ? Math.floor(world.step / REPLANT) : 0} ${world.time.day}` : id;
    const meadow = v.toon.meadow;
    if (key !== this.planted) { this.planted = key; meadow.plant(tuftsOf(world, id, area, tall, land)); }
    const b = world.land.breeze, left = b.until - world.step;
    meadow.show(world.step / 60, world.mage, { x: b.x, y: b.y, k: Math.max(0, Math.min(1, left / 40)) });
    if (land && fires) flames(v, world, area, land);
  }
}

function tuftsOf(world: World, id: string, area: Area, tall: Uint8Array, land: AreaLand | undefined): Tuft[] {
  const out: Tuft[] = [];
  tall.forEach((t, i) => {
    if (!t) return;
    const at = cellMiddle(area, i), since = land?.ash[i];
    if (since !== undefined && land?.ditch[i] === undefined) {
      // burned ground: black stubble the day it burned, more and more green among it after
      const days = Math.max(world.time.day - since, land?.bloom[i] === undefined ? 0 : 1);
      for (let k = 0; k <= days; k++) {
        const own = spotHash(i, k, 31);
        if (own > 0.62) continue;
        out.push({ x: at.x + (spotHash(i, k, 32) - 0.5) * 14, y: at.y + (spotHash(i, k, 33) - 0.5) * 14, tall: k === 0 ? 3 + own * 6 : 4 + days * 2.5 + own * 4, burnt: k === 0 ? 2 : -1, own });
      }
      return;
    }
    if (!tallAt(world, id, i)) return;
    const left = land?.fire[i], burnt = left === undefined ? 0 : Math.min(1, 1.1 - left / LAND.burn);
    for (let k = 0; k < 3; k++) {
      const own = spotHash(i, k, 21);
      out.push({ x: at.x + (k - 1) * 5.2 + (own - 0.5) * 4, y: at.y + (spotHash(i, k, 22) - 0.5) * C, tall: 13 + spotHash(i, k, 23) * 8, burnt, own });
    }
  });
  return out;
}

const mixed = (a: number, b: number, k: number): number => a + (b - a) * k;

/** The flames over every burning cell, in shapes whose places come from the step alone, so nothing has to be kept. */
function flames(v: HdView, world: World, area: Area, land: AreaLand): void {
  const toon = v.toon, t = world.step / 60, r = v.covered, lights = new Map<number, { x: number; y: number; n: number; big: number }>();
  const b = world.land.breeze, blow = Math.max(0, Math.min(1, (b.until - world.step) / 40));
  for (const [key, left] of Object.entries(land.fire)) {
    const i = Number(key), at = cellMiddle(area, i);
    if (at.x < r.x - 40 || at.x > r.x + r.w + 40 || at.y < r.y - 40 || at.y > r.y + r.h + 80) continue;
    // it leaps up as the cell catches and sinks as it burns down
    const age = LAND.burn - left, big = Math.min(1, age / 14) * Math.min(1, left / 50) * (0.8 + 0.4 * spotHash(i, 1, 41));
    // one broad tongue of deep orange to a cell, a pale one at its heart, and a small one leaping off beside them
    for (let k = 0; k < 3; k++) {
      const h1 = spotHash(i, k, 42), life = (k === 2 ? 0.36 : 0.62) + 0.22 * h1, f = (t / life + h1 * 7) % 1, turn = Math.floor(t / life + h1 * 7);
      const wide = k === 2 ? 14 : 6, x = at.x + (spotHash(i, turn, 43 + k) - 0.5) * wide, y = at.y + (spotHash(i, turn, 53 + k) - 0.5) * 7 + (k === 1 ? 3 : 0);
      const full = k === 0 ? 11.5 : k === 1 ? 6.4 : 4.6;
      const size = big * full * Math.sin(Math.PI * Math.min(1, 0.22 + f * 0.8)), up = (k === 1 ? 4 : 6) + f * (k === 2 ? 26 : 9) * big;
      if (size < 0.6) continue;
      const lean = 0.14 * Math.sin(t * 8 + i + k) + blow * b.x * 0.5;
      const [cr, cg, cb] = k === 1 ? [1, 0.86, 0.42] : k === 0 ? [mixed(1, 0.9, f), mixed(0.5, 0.24, f), 0.1] : [1, 0.62, 0.16];
      toon.mesh('flame', x + blow * b.x * up * 0.6, y + blow * b.y * up * 0.6, up, 0, Math.sin(lean), 0, Math.cos(lean), size * 0.85, size * 0.7, size * (1.25 + 0.2 * Math.sin(t * 11 + i * 3)), cr ?? 1, cg ?? 0, cb ?? 0, 1.5);
    }
    // a spark off some cells, and smoke off fewer
    const own = spotHash(i, 9, 61);
    if (own < 0.45) { const f = (t * 0.9 + own * 9) % 1; toon.mesh('spark', at.x + Math.sin(f * 9 + i) * 6, at.y, 12 + f * 42, 0, 0, 0, 1, 1.3 * (1 - f), 1.3 * (1 - f), 1.8 * (1 - f), 1, 0.75, 0.3, 2.2); }
    if (own > 0.6) {
      // see-through haze, wider and thinner as it climbs
      const f = (t * 0.3 + own * 5) % 1, thin = Math.min(1, f * 5) * (1 - f) * 0.3 * big;
      if (thin > 0.02) toon.flat(0, at.x + f * 12 + blow * b.x * f * 50, at.y, 22 + f * 52, 0, 0, 0, 16 + f * 30, 0, 1, 0.34, 0.31, 0.33, thin, 0);
    }
    // neighbours share a light: the ground is cut into squares of six cells
    const spot = Math.floor(at.x / 96) * 1000 + Math.floor(at.y / 96), l = lights.get(spot) ?? { x: 0, y: 0, n: 0, big: 0 };
    l.x += at.x; l.y += at.y; l.n++; l.big += big; lights.set(spot, l);
  }
  const flick = 1 + 0.1 * Math.sin(t * 17) + 0.06 * Math.sin(t * 43);
  for (const l of [...lights.values()].sort((p, q) => q.big - p.big).slice(0, FIRE_LIGHTS)) {
    const k = Math.min(0.75, 0.25 + l.big * 0.05) * flick;
    v.light(l.x / l.n, l.y / l.n + 4, 26, 60 + Math.min(50, l.n * 4), 1.3 * k, 0.55 * k, 0.16 * k);
  }
}
