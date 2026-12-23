// Ground that is not flat (diorama.ts): the hills, slopes and ledges of an area as one mesh, kept on the graphics card until
// another area comes on. The stage asks `at` how high the ground stands under whatever it puts down, and lifts it by that.
//
// The shadows on the ground are worked out as if it were flat (VERT_CAST), and every shader looks one up by its place on
// the map, so they lie over the hills by themselves. What the hills themselves keep the sun from is worked out here, at
// each corner of the mesh, and drawn into the same picture (`shade`).
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InterleavedBuffer, InterleavedBufferAttribute, Mesh, type ShaderMaterial } from 'three';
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

export class StageRise implements Drawn {
  /** The mesh, once for each material it is drawn with. */
  readonly meshes: Mesh[];
  /** How many corners are drawn: 0 when the ground is flat, and this is not used. */
  length = 0;
  /** The highest the ground stands, in map pixels. */
  max = 0;
  private rise: Rise | null = null;
  private xs: number[] = []; private ys: number[] = [];
  private shaded = new BufferAttribute(new Uint8Array(4), 4, true); private sunFor = '';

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
    this.rise = rise; this.length = this.max = 0; this.sunFor = '';
    if (!rise) return;
    const lines = (size: number, front: number, a?: number, b?: number): number[] => {
      const v = [-BEYOND, size + front];
      for (let k = 0; k * rise.step <= size; k++) v.push(k * rise.step);
      if (a !== undefined && b !== undefined) v.push(a, b);
      return [...new Set(v)].sort((p, q) => p - q);
    };
    const xs = this.xs = lines(rise.w, BEYOND, hole?.x0, hole?.x1), ys = this.ys = lines(rise.h, IN_FRONT, hole?.y0, hole?.y1);
    const n = xs.length, a = new Float32Array(n * ys.length * FLOATS), index: number[] = [];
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
      if (hole && x >= hole.x0 && x1 <= hole.x1 && y >= hole.y0 && y1 <= hole.y1) return;
      // cut each square along the diagonal its corners are nearest to level on, so a ledge that runs aslant has no teeth
      const k = j * n + i, down = k + n;
      if (Math.abs(h - rise.at(x1, y1)) < Math.abs(rise.at(x1, y) - rise.at(x, y1))) index.push(k, k + 1, down + 1, k, down + 1, down);
      else index.push(k, k + 1, down, down, k + 1, down + 1);
    }));
    const geo = new BufferGeometry(), buf = new InterleavedBuffer(a, FLOATS);
    geo.setAttribute('position', new InterleavedBufferAttribute(buf, 3, 0));
    geo.setAttribute('aUV', new InterleavedBufferAttribute(buf, 2, 3));
    geo.setAttribute('aMisc', new InterleavedBufferAttribute(buf, 4, 5));
    geo.setAttribute('aBase', new InterleavedBufferAttribute(buf, 1, 5)); // always 0: its corners' own heights say it all
    this.shaded = new BufferAttribute(new Uint8Array(n * ys.length * 4), 4, true).setUsage(DynamicDrawUsage);
    geo.setAttribute('aShade', this.shaded);
    geo.setIndex(new BufferAttribute(new Uint32Array(index), 1));
    this.meshes[0]?.geometry.dispose();
    for (const m of this.meshes) m.geometry = geo;
    this.length = index.length;
  }

  /** Work out where the hills keep the sun off the ground, if it has moved since: its light leans `lean` east and reaches `reach` toward the viewer for each pixel it falls. */
  sun(lean: number, reach: number): void {
    const r = this.rise, key = `${lean.toFixed(1)} ${reach.toFixed(1)}`;
    if (!r || key === this.sunFor) return;
    this.sunFor = key;
    const far = Math.hypot(lean, reach), out = this.shaded.array, n = this.xs.length;
    if (far < 0.05) { out.fill(0); this.shaded.needsUpdate = true; return; }
    // the way back toward the sun, and how much higher its light is for each pixel that way
    const bx = -lean / far, by = -reach / far, up = 1 / far, step = Math.min(SUN_FAR, this.max * far + 8) / SUN_STEPS;
    this.ys.forEach((y, j) => this.xs.forEach((x, i) => {
      const h = r.at(x, y);
      let over = 0;
      for (let s = 1; s <= SUN_STEPS; s++) {
        const d = s * step, more = r.at(x + bx * d, y + by * d) - h - d * up;
        if (more > over) over = more;
      }
      out[(j * n + i) * 4] = 255 * Math.min(1, over / 7);
    }));
    this.shaded.needsUpdate = true;
  }

  /** Nothing to send: it is sent when it is laid. */
  send(): void { /* kept on the graphics card */ }
}
