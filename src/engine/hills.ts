// The hills, slopes and ledges of one area as a mesh (stageRise.ts lays it). It is of the whole area, and up to four pictures
// a frame are drawn with it, but the view shows a third of it or less. So each frame says which part it can show (`show`), and
// only the squares there are drawn and shaded. Into the picture of the shadows go only those of them that have any shade.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InterleavedBuffer, InterleavedBufferAttribute } from 'three';
import type { Part } from './stageCamera';
import { ReadyPart } from './stageSeen';

/**
 * An area's ground as the stage is told of it: its size and the size of the mesh's squares (map pixels), and how high it stands at a
 * point, which runs straight from one corner of a square to the next. `key` stands for the hills: the same one again means the very same ground.
 */
export interface Rise { key: object; w: number; h: number; step: number; at: (x: number, y: number) => number }
/** A part of the map with no ground (a stairwell), in map pixels. */
export interface Hole { x0: number; y0: number; x1: number; y1: number }

/** Numbers for each corner: its place (x, y, h), how fast the ground rises along x and y there, and four more: 0, 0, how far up a ledge's face it is (0 to 1), and the steepest that face gets, straight up and down from there. */
const FLOATS = 9;
/** How far the ground runs on beyond the map, as high as it is at the edge: to the haze at the sides and the back, and out of the view in front. */
const BEYOND = 2600, IN_FRONT = 300;
/** How far to each side the ground is looked at to tell how steep it is, and for the top and the foot of a ledge (map pixels). */
const NEAR = 6, LEDGE = 22;
/** How far toward the sun, and in how many steps, the ground is searched for a hill in its way (map pixels). */
const SUN_FAR = 220, SUN_STEPS = 22;
/** Ground this much higher than the sun's light on its way to a corner keeps all of it off (map pixels). */
const DARK = 7;

/** Which squares of the mesh a material draws now, as the corners of their triangles: what the graphics card is given. */
class Picked {
  private readonly index: BufferAttribute;
  private n = 0;
  /** Draw from `geo`, `most` corners at most. */
  constructor(private readonly geo: BufferGeometry, most: number) {
    this.index = new BufferAttribute(new Uint32Array(most), 1).setUsage(DynamicDrawUsage);
    geo.setIndex(this.index); geo.setDrawRange(0, 0);
  }
  /** Pick others: none so far. */
  anew(): void { this.n = 0; }
  /** The square whose six corners stand in `whole` from `at` on. */
  add(whole: Uint32Array, at: number): void { const out = this.index.array; for (let k = at; k < at + 6; k++) out[this.n++] = whole[k] ?? 0; }
  /** All are picked: draw them. */
  done(): void {
    const { geo, index, n } = this;
    geo.setDrawRange(0, n);
    if (!n) return;
    index.clearUpdateRanges(); index.addUpdateRange(0, n); index.needsUpdate = true;
  }
}

/** The place in a sorted list of the last number no higher than `v` (the first when all are). */
function before(list: readonly number[], v: number): number {
  let lo = 0, hi = list.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if ((list[mid] ?? Infinity) <= v) lo = mid; else hi = mid - 1; }
  return lo;
}

/**
 * Which corners of the mesh have level ground all round them, as far as anything there is asked of the ground (LEDGE each
 * way): most of a map. Between the lines of the mesh the ground runs straight, so the corners round one say it all.
 */
function levelRound(high: Float64Array, xs: readonly number[], ys: readonly number[]): Uint8Array {
  const n = xs.length, m = ys.length, level = new Uint8Array(n * m), same = new Uint8Array(n * m);
  // how many lines back and on reach that far from each
  const reach = (v: readonly number[]): [number, number][] => v.map((p, i) => {
    let a = i, b = i;
    while (a > 0 && (v[a] ?? 0) > p - LEDGE) a--;
    while (b < v.length - 1 && (v[b] ?? 0) < p + LEDGE) b++;
    return [a, b];
  });
  const rows = reach(ys);
  reach(xs).forEach(([a, b], i) => {
    for (let j = 0; j < m; j++) { const h = high[j * n + i]; let k = a; while (k <= b && high[j * n + k] === h) k++; same[j * n + i] = k > b ? 1 : 0; }
  });
  rows.forEach(([a, b], j) => {
    for (let i = 0; i < n; i++) { const h = high[j * n + i]; let k = a; while (k <= b && same[k * n + i] && high[k * n + i] === h) k++; level[j * n + i] = k > b ? 1 : 0; }
  });
  return level;
}

export class Hills {
  /** The mesh as the ground's materials draw it, and as the shade is drawn. */
  readonly ground = new BufferGeometry(); readonly shade = new BufferGeometry();
  /** How many corners the whole mesh is drawn from. */
  readonly length: number;
  /** The highest the ground stands, in map pixels. */
  readonly max: number;
  private readonly xs: number[]; private readonly ys: number[];
  /** The corners of every square, six each, row by row; the squares whose ground is drawn now, and those of them that have any shade. */
  private readonly whole: Uint32Array; private readonly shown: Picked; private readonly dark: Picked;
  /** The lines of the mesh the squares drawn now lie between, as places in `xs` and `ys`, and the part of the map they were made ready for. */
  private i0 = 0; private i1 = 0; private j0 = 0; private j1 = 0;
  private readonly ready = new ReadyPart();
  /** How much of the sun each corner has lost, for which sun it was worked out (by its number), and the sun and the squares that were last seen to. */
  private readonly shaded: BufferAttribute; private readonly shadedFor: Uint32Array;
  private sunFor = ''; private sunLean = 0; private sunReach = 0; private suns = 0; private moved = false;

  constructor(readonly rise: Rise, hole: Hole | null) {
    const lines = (size: number, front: number, a?: number, b?: number): number[] => {
      const v = [-BEYOND, size + front];
      for (let k = 0; k * rise.step <= size; k++) v.push(k * rise.step);
      if (a !== undefined && b !== undefined) v.push(a, b);
      return [...new Set(v)].sort((p, q) => p - q);
    };
    const xs = this.xs = lines(rise.w, BEYOND, hole?.x0, hole?.x1), ys = this.ys = lines(rise.h, IN_FRONT, hole?.y0, hole?.y1);
    const n = xs.length, a = new Float32Array(n * ys.length * FLOATS), whole = this.whole = new Uint32Array((n - 1) * (ys.length - 1) * 6);
    const high = new Float64Array(n * ys.length);
    ys.forEach((y, j) => xs.forEach((x, i) => { high[j * n + i] = rise.at(x, y); }));
    let max = 0;
    const level = levelRound(high, xs, ys);
    for (let j = 0; j < ys.length; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, o = k * FLOATS, x = xs[i] ?? 0, y = ys[j] ?? 0, h = high[k] ?? 0;
      a[o] = x; a[o + 1] = y; a[o + 2] = h;
      if (h > max) max = h;
      if (!level[k]) this.incline(a, o, x, y, h);
      const x1 = xs[i + 1], y1 = ys[j + 1];
      if (x1 === undefined || y1 === undefined) continue;
      if (hole && x >= hole.x0 && x1 <= hole.x1 && y >= hole.y0 && y1 <= hole.y1) continue; // (its six stay corner 0: nothing is drawn)
      // cut each square along the diagonal its corners are nearest to level on, so a ledge that runs aslant has no teeth
      const down = k + n, at = (j * (n - 1) + i) * 6;
      const slant = Math.abs(h - (high[down + 1] ?? 0)) < Math.abs((high[k + 1] ?? 0) - (high[down] ?? 0));
      whole[at] = k; whole[at + 1] = k + 1; whole[at + 2] = slant ? down + 1 : down; whole[at + 3] = slant ? k : down; whole[at + 4] = slant ? down + 1 : k + 1; whole[at + 5] = slant ? down : down + 1;
    }
    this.max = max; this.length = whole.length;
    const { ground, shade } = this, buf = new InterleavedBuffer(a, FLOATS), place = new InterleavedBufferAttribute(buf, 3, 0);
    ground.setAttribute('position', place);
    ground.setAttribute('aUV', new InterleavedBufferAttribute(buf, 2, 3));
    ground.setAttribute('aMisc', new InterleavedBufferAttribute(buf, 4, 5));
    ground.setAttribute('aBase', new InterleavedBufferAttribute(buf, 1, 5)); // always 0: its corners' own heights say it all
    this.shaded = new BufferAttribute(new Uint8Array(n * ys.length * 4), 4, true).setUsage(DynamicDrawUsage);
    this.shadedFor = new Uint32Array(n * ys.length);
    shade.setAttribute('position', place);
    shade.setAttribute('aShade', this.shaded);
    this.shown = new Picked(ground, whole.length); this.dark = new Picked(shade, whole.length);
  }

  /** Laid again: the sun may stand elsewhere by now. */
  anew(): void { this.sunFor = ''; }
  /** They are not kept any longer: the graphics card forgets them. */
  drop(): void { this.ground.dispose(); this.shade.dispose(); }

  /** How fast the ground rises at a point, in pixels for each pixel east and south. */
  slope(x: number, y: number): [number, number] {
    const r = this.rise;
    return [(r.at(x + NEAR, y) - r.at(x - NEAR, y)) / (2 * NEAR), (r.at(x, y + NEAR) - r.at(x, y - NEAR)) / (2 * NEAR)];
  }

  /** Write how the ground rises at a corner that is not level all round, and where on a ledge it is. */
  private incline(a: Float32Array, o: number, x: number, y: number, h: number): void {
    const r = this.rise, [gx, gy] = this.slope(x, y), g = Math.hypot(gx, gy);
    a[o + 3] = gx; a[o + 4] = gy;
    if (g > 0.3) {
      const top = r.at(x + gx / g * LEDGE, y + gy / g * LEDGE), foot = r.at(x - gx / g * LEDGE, y - gy / g * LEDGE);
      a[o + 7] = Math.max(0, Math.min(1, (h - foot) / Math.max(1, top - foot)));
      let most = 0;
      for (let d = -LEDGE; d <= LEDGE; d += 4) { const [sx, sy] = this.slope(x + gx / g * d, y + gy / g * d); most = Math.max(most, Math.hypot(sx, sy)); }
      a[o + 8] = most;
    } else {
      // level ground beside a ledge is its top or its foot: without this the face would come back in bits past its lip
      const e = r.at(x + LEDGE, y), w = r.at(x - LEDGE, y), s = r.at(x, y + LEDGE), n = r.at(x, y - LEDGE);
      a[o + 7] = h - Math.min(h, e, w, s, n) > Math.max(h, e, w, s, n) - h ? 1 : 0;
    }
  }

  /**
   * This frame can show no more of the map than this part of it: draw the squares there. What was made ready before is
   * kept while it will do.
   */
  show(p: Part): void {
    if (!this.ready.moved(p)) return;
    const { xs, ys, whole, ready } = this, across = xs.length - 1;
    const i0 = this.i0 = Math.min(across - 1, before(xs, ready.x0)), i1 = this.i1 = Math.min(across, before(xs, ready.x1) + 1);
    const j0 = this.j0 = Math.min(ys.length - 2, before(ys, ready.y0)), j1 = this.j1 = Math.min(ys.length - 1, before(ys, ready.y1) + 1);
    this.shown.anew();
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) this.shown.add(whole, (j * across + i) * 6);
    this.shown.done();
    this.moved = true;
  }

  /**
   * Work out where the hills keep the sun off the ground that is drawn, if the sun or the view has moved since: its light
   * leans `lean` east and reaches `reach` toward the viewer for each pixel it falls. A corner is worked out once for each
   * place of the sun, when it first comes into view, so the sun's move costs the ground on the screen and not the whole map. A square
   * with no shade at any corner would leave the picture as it is, so it is not drawn into it.
   */
  sun(lean: number, reach: number): void {
    const r = this.rise, key = `${lean.toFixed(1)} ${reach.toFixed(1)}`;
    if (key === this.sunFor && !this.moved) return;
    if (key !== this.sunFor) { this.sunFor = key; this.suns++; this.sunLean = lean; this.sunReach = reach; }
    this.moved = false;
    const { xs, ys, shadedFor, suns } = this, out = this.shaded.array, n = xs.length, far = Math.hypot(this.sunLean, this.sunReach), high = far < 0.05;
    // the way back toward the sun, and how much higher its light is for each pixel that way
    const bx = -this.sunLean / far, by = -this.sunReach / far, up = 1 / far, step = Math.min(SUN_FAR, this.max * far + 8) / SUN_STEPS;
    let some = false;
    for (let j = this.j0; j <= this.j1; j++) for (let i = this.i0; i <= this.i1; i++) {
      const k = j * n + i, x = xs[i], y = ys[j];
      if (shadedFor[k] === suns || x === undefined || y === undefined) continue;
      shadedFor[k] = suns; some = true;
      let over = 0;
      if (!high) {
        const h = r.at(x, y);
        // (past the height of the highest ground nothing is in the light's way)
        for (let s = 1; s <= SUN_STEPS && over < DARK && h + s * step * up < this.max; s++) {
          const d = s * step, more = r.at(x + bx * d, y + by * d) - h - d * up;
          if (more > over) over = more;
        }
      }
      out[k * 4] = 255 * Math.min(1, over / DARK);
    }
    if (some) this.shaded.needsUpdate = true;
    this.dark.anew();
    for (let j = this.j0; j < this.j1; j++) for (let i = this.i0; i < this.i1; i++) {
      const k = j * n + i;
      if (out[k * 4] || out[(k + 1) * 4] || out[(k + n) * 4] || out[(k + n + 1) * 4]) this.dark.add(this.whole, (j * (n - 1) + i) * 6);
    }
    this.dark.done();
  }
}
