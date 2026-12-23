// How the living ground looks (src/game/land.ts): ditches and the water in them, ash and flowers on the sheet that is
// painted over the ground; the tall grass as real blades standing on it (src/engine/tallGrass.ts); and the flames, their smoke and
// sparks as toon shapes with a few real lights among them. It reads the World and changes nothing in it.
import { cell, type Ctx } from '../engine/gfx';
import type { TallGrass } from '../engine/tallGrass';
import { spotHash, type Area } from '../game/area';
import { areaOf } from '../game/areas';
import { LAND } from '../game/data/land';
import { cellBeside, cellMiddle, landIn, openWater, SIDES, tallAt, tallMask, type AreaLand } from '../game/land';
import { builtArea } from '../game/here';
import type { World } from '../game/world';
import { repainted } from './hdSheets';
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
  const tall = tallMask(area);
  if (!tall) return;
  tall.forEach((t, i) => { if (t) put(g, ROW.straw, way(i) + joins(area, i, o => tall[o] === 1), cellMiddle(area, i)); });
}

/** Steps after its cell was watered by which every flower on it is up (see `flowersUp`). */
const FLOWERS_IN = 110;
/** Flowers come up one cell after another, not all at once. */
const flowersUp = (world: World, i: number, since: number): boolean => world.step - since > 20 + spotHash(i, 5, 3) * (FLOWERS_IN - 20);

/** The side of one tile of the kept picture, in cells. */
const SHEAF = 8;
interface Sheaf { cv: HTMLCanvasElement; g: Ctx; x: number; y: number; cells: number }

/**
 * What has happened to the ground, over it: ash and embers, flowers, dry ditches and the green along a wet one's banks
 * are kept as pictures of 8 by 8 cells, in which only the cells that changed are painted again, and ground that lies
 * still is not sent to the graphics card (hdSheets.ts, `repainted`). The water, which moves, is drawn over them.
 */
export class LandGround {
  private sheaves = new Map<number, Sheaf>();
  private area: Area | null = null;
  /** What each cell of the pictures holds now, as painted. */
  private painted = new Map<number, string>();
  private wet: Array<{ x: number; y: number; col: number }> = [];
  private seen = '';

  draw(c: Ctx, world: World, r: Rect): void {
    const id = world.mage.area, land = landIn(world, id);
    if (!land) return;
    const area = areaOf(id), shows = (x: number, y: number, side: number): boolean => x < r.x + r.w && x + side > r.x && y < r.y + r.h && y + side > r.y;
    if (area !== this.area) { this.area = area; this.seen = ''; this.sheaves.clear(); this.painted.clear(); }
    const key = stateKey(world, land);
    if (key !== this.seen) { this.seen = key; this.paint(world, area, land); }
    for (const s of this.sheaves.values()) if (s.cells > 0 && shows(s.x, s.y, SHEAF * C)) c.drawImage(s.cv, s.x, s.y);
    const frame = Math.floor(world.step / WATER_HOLD) % WATER_FRAMES;
    for (const at of this.wet) if (shows(at.x - C / 2, at.y - C / 2, C)) put(c, ROW.water + frame, at.col, at);
  }

  /** The picture a point of the area is on, made if there is none yet. */
  private sheaf(x: number, y: number): Sheaf | null {
    const side = SHEAF * C, cx = Math.floor(x / side), cy = Math.floor(y / side), key = cy * 1000 + cx, had = this.sheaves.get(key);
    if (had) return had;
    if (typeof document === 'undefined') return null;
    const cv = document.createElement('canvas');
    cv.width = cv.height = side;
    const g = cv.getContext('2d');
    if (!g) return null;
    g.imageSmoothingEnabled = false;
    g.translate(-cx * side, -cy * side);
    const made = { cv, g, x: cx * side, y: cy * side, cells: 0 };
    this.sheaves.set(key, made);
    return made;
  }

  private paint(world: World, area: Area, land: AreaLand): void {
    const now = new Map<number, Array<readonly [row: number, col: number]>>();
    const lay = (i: number, row: number, col: number): void => { const had = now.get(i); if (had) had.push([row, col]); else now.set(i, [[row, col]]); };
    const black = (o: number): boolean => land.ash[o] !== undefined || land.fire[o] !== undefined;
    for (const [table, row] of [[land.ash, ROW.ash], [land.fire, ROW.embers]] as const) for (const key in table) {
      const i = Number(key), up = land.bloom[i];
      lay(i, row, way(i) + joins(area, i, black));
      if (up !== undefined && flowersUp(world, i, up)) lay(i, ROW.flowers, Math.floor(spotHash(i, 7, 9) * 16));
    }
    const dug = (o: number): boolean => land.ditch[o] !== undefined;
    this.wet = [];
    for (const key in land.ditch) {
      // it runs on into open water as into more ditch
      const i = Number(key), col = way(i) + joins(area, i, o => dug(o) || openWater(area.id, o));
      if ((land.ditch[key] ?? 0) <= 0) { lay(i, ROW.ditch, col); continue; }
      this.wet.push({ ...cellMiddle(area, i), col });
      for (const [dx, dy] of SIDES) {
        const o = cellBeside(area, i, dx, dy);
        if (o >= 0 && !dug(o) && !black(o) && !openWater(area.id, o) && !now.has(o)) lay(o, ROW.shoots, Math.floor(spotHash(o, 3, 5) * 16));
      }
    }
    for (const i of this.painted.keys()) if (!now.has(i)) this.cell(area, i, []);
    for (const [i, what] of now) this.cell(area, i, what);
  }

  /** Paint one cell afresh, if it is not painted so already. */
  private cell(area: Area, i: number, what: ReadonlyArray<readonly [row: number, col: number]>): void {
    const as = what.join(' '), was = this.painted.get(i) ?? '';
    if (as === was) return;
    const at = cellMiddle(area, i), s = this.sheaf(at.x, at.y);
    if (!s) return;
    s.g.clearRect(at.x - C / 2, at.y - C / 2, C, C);
    for (const [row, col] of what) put(s.g, row, col, at);
    s.cells += (as ? 1 : 0) - (was ? 1 : 0);
    if (as) this.painted.set(i, as); else this.painted.delete(i);
    repainted(s.cv);
  }
}

/** Steps between two looks at ground that is changing: a fire running, flowers coming up. */
const LOOK_EVERY = 5;
const size = (o: Record<string, number>): number => { let n = 0; for (const _ in o) n++; return n; };
/** A word that changes whenever the ground of an area may look different. */
function stateKey(world: World, land: AreaLand): string {
  const fires = size(land.fire);
  let wet = 0, sprouting = false;
  for (const key in land.ditch) if ((land.ditch[key] ?? 0) > 0) wet++;
  for (const key in land.bloom) if (world.step - (land.bloom[key] ?? 0) <= FLOWERS_IN + LOOK_EVERY) { sprouting = true; break; }
  return `${size(land.ash)} ${size(land.bloom)} ${size(land.ditch)} ${wet} ${fires} ${fires || sprouting ? Math.floor(world.step / LOOK_EVERY) : 0} ${world.time.day}`;
}

/** How many real lights a fire gets, however far it has run: the cells burning are shared out among them. */
const FIRE_LIGHTS = 5;
export class LandView {
  private planted = '';
  private grown: Area | null = null;

  /** The tall grass and the fire in it, onto the stage. */
  draw(v: HdView, world: World): void {
    const id = world.mage.area, area = builtArea(world, id), tall = tallMask(area);
    if (!tall) { this.planted = ''; return; }
    const land = landIn(world, id), key = `${id} ${land ? stateKey(world, land) : ''}`;
    const grass = v.toon.tallGrass;
    if (key !== this.planted || area !== this.grown) { this.planted = key; this.grown = area; plantAll(grass, world, id, area, tall, land); }
    const b = world.land.breeze, left = b.until - world.step;
    grass.show(world.step / 60, world.mage, { x: b.x, y: b.y, k: Math.max(0, Math.min(1, left / 40)) });
    if (land) flames(v, world, area, land);
  }
}

function plantAll(grass: TallGrass, world: World, id: string, area: Area, tall: Uint8Array, land: AreaLand | undefined): void {
  grass.clear();
  tall.forEach((t, i) => {
    if (!t) return;
    const at = cellMiddle(area, i), since = land?.ash[i];
    if (since !== undefined && land?.ditch[i] === undefined) {
      // burned ground: black stubble the day it burned, more and more green among it after
      const days = Math.max(world.time.day - since, land?.bloom[i] === undefined ? 0 : 1);
      for (let k = 0; k <= days; k++) {
        const own = spotHash(i, k, 31);
        if (own > 0.62) continue;
        grass.plant(at.x + (spotHash(i, k, 32) - 0.5) * 14, at.y + (spotHash(i, k, 33) - 0.5) * 14, k === 0 ? 3 + own * 6 : 4 + days * 2.5 + own * 4, k === 0 ? 2 : -1, own);
      }
      return;
    }
    if (!tallAt(world, id, i, tall)) return;
    const left = land?.fire[i], burnt = left === undefined ? 0 : Math.min(1, 1.1 - left / LAND.burn);
    for (let k = 0; k < 3; k++) {
      const own = spotHash(i, k, 21);
      grass.plant(at.x + (k - 1) * 5.2 + (own - 0.5) * 4, at.y + (spotHash(i, k, 22) - 0.5) * C, 13 + spotHash(i, k, 23) * 8, burnt, own);
    }
  });
  grass.done();
}

const mixed = (a: number, b: number, k: number): number => a + (b - a) * k;

/** The flames over every burning cell, in shapes whose places come from the step alone, so nothing has to be kept. */
function flames(v: HdView, world: World, area: Area, land: AreaLand): void {
  const toon = v.toon, t = world.step / 60, r = v.covered, lights = new Map<number, { x: number; y: number; n: number; big: number }>();
  const b = world.land.breeze, blow = Math.max(0, Math.min(1, (b.until - world.step) / 40));
  for (const key in land.fire) {
    const i = Number(key), left = land.fire[key] ?? 0, at = cellMiddle(area, i);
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
