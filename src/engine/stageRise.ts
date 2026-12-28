// Ground that is not flat (diorama.ts): the hills, slopes and ledges of an area as one mesh, kept on the graphics card until
// another area comes on. The stage asks `at` how high the ground stands under whatever it puts down, and lifts it by that.
//
// The shadows on the ground are worked out as if it were flat (VERT_CAST), and every shader looks one up by its place on
// the map, so they lie over the hills by themselves. What the hills themselves keep the sun from is worked out here, at
// each corner of the mesh, and drawn into the same picture (`shade`).
//
// The mesh is of the whole area, and four pictures a frame are drawn with it, but the view shows a third of it or less. So
// each frame says which part it can show (`show`), and only the squares there are drawn and shaded.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InterleavedBuffer, InterleavedBufferAttribute, Mesh, type ShaderMaterial } from 'three';
import type { Part } from './stageCamera';
import { STRETCH, type Drawn } from './stageLists';

/** An area's ground as the stage is told of it: its size and the size of the mesh's squares (map pixels), and how high it stands at a point. */
export interface Rise { w: number; h: number; step: number; at: (x: number, y: number) => number }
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
/** How much more than was asked for is made ready to draw on every side (map pixels), so a walk has it made anew only now and then. */
const SPARE = 32;

/** The place in a sorted list of the last number no higher than `v` (the first when all are). */
function before(list: readonly number[], v: number): number {
  let lo = 0, hi = list.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if ((list[mid] ?? Infinity) <= v) lo = mid; else hi = mid - 1; }
  return lo;
}

export class StageRise implements Drawn {
  /** The mesh, once for each material it is drawn with. */
  readonly meshes: Mesh[];
  /** How many corners the whole mesh is drawn from: 0 when the ground is flat, and this is not used. */
  length = 0;
  /** The highest the ground stands, in map pixels. */
  max = 0;
  private rise: Rise | null = null;
  private xs: number[] = []; private ys: number[] = [];
  /** The corners of every square, six each, row by row; and those of the squares that are drawn now, which is what the graphics card is given. */
  private whole = new Uint32Array(0); private shown = new BufferAttribute(new Uint32Array(0), 1);
  /** The lines of the mesh the squares drawn now lie between, as places in `xs` and `ys`, and the part of the map they were made ready for. */
  private i0 = 0; private i1 = 0; private j0 = 0; private j1 = 0;
  private x0 = 0; private x1 = -1; private y0 = 0; private y1 = -1;
  /** How much of the sun each corner has lost, for which sun it was worked out (by its number), and the sun and the squares that were last seen to. */
  private shaded = new BufferAttribute(new Uint8Array(4), 4, true); private shadedFor = new Uint32Array(0);
  private sunFor = ''; private sunLean = 0; private sunReach = 0; private suns = 0; private moved = false;

  constructor(mats: ShaderMaterial[]) {
    this.meshes = mats.map(m => {
      const mesh = new Mesh(new BufferGeometry(), m);
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.matrix.copy(STRETCH); mesh.matrixWorldNeedsUpdate = true;
      return mesh;
    });
  }

  /** How high the ground stands at a point of the map. */
  at(x: number, y: number): number { return this.rise ? this.rise.at(x, y) : 0; }
  /** How fast it rises there, in pixels for each pixel east and south. */
  slope(x: number, y: number): [number, number] {
    const r = this.rise;
    return r ? [(r.at(x + NEAR, y) - r.at(x - NEAR, y)) / (2 * NEAR), (r.at(x, y + NEAR) - r.at(x, y - NEAR)) / (2 * NEAR)] : [0, 0];
  }

  /** Lay another area's ground, or none when it is flat. */
  lay(rise: Rise | null, hole: Hole | null): void {
    this.rise = rise; this.length = this.max = 0; this.sunFor = ''; this.x1 = this.y1 = -1; this.x0 = this.y0 = 0;
    if (!rise) return;
    const lines = (size: number, front: number, a?: number, b?: number): number[] => {
      const v = [-BEYOND, size + front];
      for (let k = 0; k * rise.step <= size; k++) v.push(k * rise.step);
      if (a !== undefined && b !== undefined) v.push(a, b);
      return [...new Set(v)].sort((p, q) => p - q);
    };
    const xs = this.xs = lines(rise.w, BEYOND, hole?.x0, hole?.x1), ys = this.ys = lines(rise.h, IN_FRONT, hole?.y0, hole?.y1);
    const n = xs.length, a = new Float32Array(n * ys.length * FLOATS), whole = this.whole = new Uint32Array((n - 1) * (ys.length - 1) * 6);
    ys.forEach((y, j) => xs.forEach((x, i) => {
      const o = (j * n + i) * FLOATS, h = rise.at(x, y), [gx, gy] = this.slope(x, y), g = Math.hypot(gx, gy);
      a[o] = x; a[o + 1] = y; a[o + 2] = h; a[o + 3] = gx; a[o + 4] = gy;
      if (h > this.max) this.max = h;
      if (g > 0.3) {
        const top = rise.at(x + gx / g * LEDGE, y + gy / g * LEDGE), foot = rise.at(x - gx / g * LEDGE, y - gy / g * LEDGE);
        a[o + 7] = Math.max(0, Math.min(1, (h - foot) / Math.max(1, top - foot)));
        for (let d = -LEDGE; d <= LEDGE; d += 4) a[o + 8] = Math.max(a[o + 8] ?? 0, Math.hypot(...this.slope(x + gx / g * d, y + gy / g * d)));
      } else {
        // level ground beside a ledge is its top or its foot: without this the face would come back in bits past its lip
        let top = h, foot = h;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const v = rise.at(x + dx * LEDGE, y + dy * LEDGE); top = Math.max(top, v); foot = Math.min(foot, v); }
        a[o + 7] = h - foot > top - h ? 1 : 0;
      }
      const x1 = xs[i + 1], y1 = ys[j + 1];
      if (x1 === undefined || y1 === undefined) return;
      if (hole && x >= hole.x0 && x1 <= hole.x1 && y >= hole.y0 && y1 <= hole.y1) return; // (its six stay corner 0: nothing is drawn)
      // cut each square along the diagonal its corners are nearest to level on, so a ledge that runs aslant has no teeth
      const k = j * n + i, down = k + n, at = (j * (n - 1) + i) * 6;
      if (Math.abs(h - rise.at(x1, y1)) < Math.abs(rise.at(x1, y) - rise.at(x, y1))) whole.set([k, k + 1, down + 1, k, down + 1, down], at);
      else whole.set([k, k + 1, down, down, k + 1, down + 1], at);
    }));
    const geo = new BufferGeometry(), buf = new InterleavedBuffer(a, FLOATS);
    geo.setAttribute('position', new InterleavedBufferAttribute(buf, 3, 0));
    geo.setAttribute('aUV', new InterleavedBufferAttribute(buf, 2, 3));
    geo.setAttribute('aMisc', new InterleavedBufferAttribute(buf, 4, 5));
    geo.setAttribute('aBase', new InterleavedBufferAttribute(buf, 1, 5)); // always 0: its corners' own heights say it all
    this.shaded = new BufferAttribute(new Uint8Array(n * ys.length * 4), 4, true).setUsage(DynamicDrawUsage);
    geo.setAttribute('aShade', this.shaded);
    this.shadedFor = new Uint32Array(n * ys.length);
    this.shown = new BufferAttribute(new Uint32Array(whole.length), 1).setUsage(DynamicDrawUsage);
    geo.setIndex(this.shown);
    this.meshes[0]?.geometry.dispose();
    for (const m of this.meshes) m.geometry = geo;
    this.length = whole.length;
  }

  /**
   * This frame can show no more of the map than this part of it: draw the squares there. What was made
   * ready before is kept while it will do: it holds all of that, and not far more.
   */
  show({ x0, y0, x1, y1 }: Part): void {
    if (!this.length || (x0 >= this.x0 && x1 <= this.x1 && y0 >= this.y0 && y1 <= this.y1 && this.x1 - this.x0 <= x1 - x0 + 4 * SPARE && this.y1 - this.y0 <= y1 - y0 + 4 * SPARE)) return;
    this.x0 = x0 - SPARE; this.x1 = x1 + SPARE; this.y0 = y0 - SPARE; this.y1 = y1 + SPARE;
    const { xs, ys, whole } = this, across = xs.length - 1;
    const i0 = this.i0 = Math.min(across - 1, before(xs, this.x0)), i1 = this.i1 = Math.min(across, before(xs, this.x1) + 1);
    const j0 = this.j0 = Math.min(ys.length - 2, before(ys, this.y0)), j1 = this.j1 = Math.min(ys.length - 1, before(ys, this.y1) + 1);
    const { shown } = this, out = shown.array;
    let n = 0;
    for (let j = j0; j < j1; j++) for (let k = (j * across + i0) * 6, end = (j * across + i1) * 6; k < end; k++) out[n++] = whole[k] ?? 0;
    shown.clearUpdateRanges(); shown.addUpdateRange(0, n); shown.needsUpdate = true;
    this.meshes[0]?.geometry.setDrawRange(0, n);
    this.moved = true;
  }

  /**
   * Work out where the hills keep the sun off the ground that is drawn, if the sun or the view has moved since: its light
   * leans `lean` east and reaches `reach` toward the viewer for each pixel it falls. A corner is worked out once for each
   * place of the sun, when it first comes into view, so the sun's move costs the ground on the screen and not the whole map.
   */
  sun(lean: number, reach: number): void {
    const r = this.rise, key = `${lean.toFixed(1)} ${reach.toFixed(1)}`;
    if (!r || (key === this.sunFor && !this.moved)) return;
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
  }

  /** Nothing to send: it is sent when it is laid. */
  send(): void { /* kept on the graphics card */ }
}
