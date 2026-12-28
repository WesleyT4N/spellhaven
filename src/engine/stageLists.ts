// The lists of corners the stage draws from (diorama.ts), and the space they are in. A scene's cards, model faces, shadows
// and glows are written into these as plain numbers, and each list is one Three.js mesh for every material it is
// drawn with, so a frame of thousands of quads is a handful of draw calls and makes nothing new. What stands still is kept
// on the graphics card in lists of its own (StillList), which draw only the quads the view can show.
//
// A place on the stage is given in MAP pixels: (x, y) on the ground, and h pixels above it. Every mesh carries the same
// matrix, STRETCH, which takes that to the scene's space.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InterleavedBuffer, InterleavedBufferAttribute, Matrix4, Mesh, StaticDrawUsage, type ShaderMaterial } from 'three';
import type { Part } from './stageCamera';
import { CORNERS, PLACE, SeenQuads, type Spread } from './stageSeen';

/** The camera: how steeply it looks down (degrees from level) and its field of view. */
export const PITCH = 36, FOV = 14;

const TH = PITCH * Math.PI / 180;
export const SIN = Math.sin(TH), COS = Math.cos(TH);

/** From map pixels (x, y, h) to the scene's space: x stays, h goes up and y goes back, each stretched so that at PITCH one of each covers one game pixel. */
export const STRETCH = new Matrix4().set(1, 0, 0, 0, 0, 0, 1 / COS, 0, 0, 1 / SIN, 0, 0, 0, 0, 0, 1);
export const UNSTRETCH = STRETCH.clone().invert();
/** Four of a thing, one for each corner of a quad: top left, top right, bottom left, bottom right. */
export type Four<T> = readonly [T, T, T, T];
/** A corner in map pixels, [x, y, h], and a place on an atlas, [u, v]. */
export type Corner = readonly [number, number, number];
export type AtlasPoint = readonly [number, number];
/** Each of a quad's four corners, as `f` makes it from the same corner of `q`. */
export function eachCorner<T, U>(q: Four<T>, f: (t: T) => U): [U, U, U, U] { return [f(q[0]), f(q[1]), f(q[2]), f(q[3])]; }
const FLOATS = 10; // x, y, h, u, v, tex, sway, emissive, shadow strength, how high the ground under it stands
const WORLD: Array<[string, number, number]> = [['position', 3, 0], ['aUV', 2, 3], ['aMisc', 4, 5], ['aBase', 1, 9]];

/** Something the stage can draw: how much of it there is, its meshes (one for each material), and sending what is new of it. */
export interface Drawn { readonly length: number; readonly meshes: readonly Mesh[]; send(): void }

/**
 * A list of quads for the graphics card, four corners each, that is filled anew each frame without making anything new, and
 * the Three.js meshes that draw it (one for each material it is drawn with). Only the part filled this frame is sent.
 */
export class Batch implements Drawn {
  a: Float32Array; length = 0;
  protected buf!: InterleavedBuffer;
  /** The corners as the meshes draw them: `ways` of them, all of the same buffer. */
  protected geos: BufferGeometry[] = [];
  readonly meshes: Mesh[];
  /** Filled and not sent yet. */
  filled = false;
  /** `ways` says for each material which of the geometries its mesh draws (the first, unless given): lists that draw other quads with one material than with another have more than one. */
  constructor(protected readonly stride: number, private readonly attrs: Array<[string, number, number]>, size: number, mats: ShaderMaterial[], private readonly ways: readonly number[] = [], private readonly kept = false) {
    this.a = new Float32Array(size);
    this.build();
    this.meshes = mats.map(m => {
      const mesh = new Mesh(undefined, m);
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.matrix.copy(STRETCH); mesh.matrixWorldNeedsUpdate = true;
      return mesh;
    });
    this.dress();
  }
  /** How many quads are on it. */
  get quads(): number { return this.length / this.stride / 4; }
  private build(): void {
    this.buf = new InterleavedBuffer(this.a, this.stride).setUsage(this.kept ? StaticDrawUsage : DynamicDrawUsage);
    // which corners make each quad's two triangles: all of them in turn (a kept list picks its own, see StillList)
    const most = this.kept ? 0 : Math.floor(this.a.length / this.stride / 4), index = new Uint32Array(most * 6);
    for (let i = 0, k = 0; i < most; i++) for (const c of CORNERS) index[k++] = i * 4 + c;
    const every = new BufferAttribute(index, 1);
    this.geos = Array.from({ length: Math.max(0, ...this.ways) + 1 }, () => {
      const geo = new BufferGeometry();
      for (const [name, size, at] of this.attrs) geo.setAttribute(name, new InterleavedBufferAttribute(this.buf, size, at));
      geo.setIndex(every); geo.setDrawRange(0, 0);
      return geo;
    });
  }
  private dress(): void { this.meshes.forEach((m, i) => { m.geometry = this.geos[this.ways[i] ?? 0] ?? m.geometry; }); }
  /** Make room for `n` more numbers. A buffer on the graphics card cannot grow, so a bigger list gets a new one. */
  room(n: number): void {
    if (this.length + n <= this.a.length) return;
    const b = new Float32Array(Math.max(this.a.length * 2, this.length + n));
    b.set(this.a.subarray(0, this.length)); this.a = b;
    for (const g of this.geos) g.dispose();
    this.build(); this.dress();
  }
  /** Send what was filled since it was last sent, if anything was. */
  send(): void { if (this.filled) this.sync(); }
  /** Send what was filled this frame, and draw only that. */
  sync(): void {
    this.upload();
    for (const g of this.geos) g.setDrawRange(0, this.quads * 6);
  }
  protected upload(): void {
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.length); this.buf.needsUpdate = true;
    this.filled = false;
  }
}

/** The quads of cards, model faces and shadows. */
export class QuadList extends Batch {
  /** How high the ground stands under what is being put on the list: its corners' heights are above that. */
  base = 0;
  constructor(size: number, mats: ShaderMaterial[], ways?: readonly number[], kept = false) { super(FLOATS, WORLD, size, mats, ways, kept); }

  /** One quad, from plain numbers: nothing is made on the way, so a frame of thousands leaves no garbage. Corners are top left, top right, bottom left, bottom right. */
  quad(x0: number, y0: number, h0: number, x1: number, y1: number, h1: number, x2: number, y2: number, h2: number, x3: number, y3: number, h3: number,
    u0: number, v0: number, u1: number, v1: number, u2: number, v2: number, u3: number, v3: number, tex: number, s0: number, s1: number, s2: number, s3: number, glow: number, sh: number): void {
    this.room(4 * FLOATS);
    const a = this.a, g = this.base; let n = this.length;
    a[n++] = x0; a[n++] = y0; a[n++] = h0; a[n++] = u0; a[n++] = v0; a[n++] = tex; a[n++] = s0; a[n++] = glow; a[n++] = sh; a[n++] = g;
    a[n++] = x1; a[n++] = y1; a[n++] = h1; a[n++] = u1; a[n++] = v1; a[n++] = tex; a[n++] = s1; a[n++] = glow; a[n++] = sh; a[n++] = g;
    a[n++] = x2; a[n++] = y2; a[n++] = h2; a[n++] = u2; a[n++] = v2; a[n++] = tex; a[n++] = s2; a[n++] = glow; a[n++] = sh; a[n++] = g;
    a[n++] = x3; a[n++] = y3; a[n++] = h3; a[n++] = u3; a[n++] = v3; a[n++] = tex; a[n++] = s3; a[n++] = glow; a[n++] = sh; a[n++] = g;
    this.length = n;
  }
}

/** Quads that stand still: sent once when they are recorded, and from then on only those a frame can show are drawn (`show`). */
export class StillList extends QuadList {
  private places = new Float32Array(0);
  private seen: SeenQuads[];
  constructor(size: number, mats: ShaderMaterial[], ways?: readonly number[]) {
    super(size, mats, ways, true);
    this.seen = this.picks();
  }
  private picks(): SeenQuads[] { return this.geos.map(g => new SeenQuads(g, Math.floor(this.a.length / this.stride / 4))); }
  override room(n: number): void {
    const had = this.geos;
    super.room(n);
    if (this.geos !== had) this.seen = this.picks();
  }

  /** All of them have been put on the list: note where each stands. */
  recorded(): void {
    const { a, quads: n } = this;
    this.filled = true;
    if (this.places.length < n * PLACE) this.places = new Float32Array(n * PLACE);
    const out = this.places;
    for (let i = 0; i < n; i++) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, h = 0;
      for (let c = 0; c < 4; c++) {
        const k = (i * 4 + c) * FLOATS, x = a[k] ?? 0, y = a[k + 1] ?? 0;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        h = Math.max(h, Math.abs((a[k + 2] ?? 0) + (a[k + 9] ?? 0)));
      }
      const k = i * PLACE;
      out[k] = x0; out[k + 1] = y0; out[k + 2] = x1; out[k + 3] = y1; out[k + 4] = h;
    }
    for (const s of this.seen) s.anew();
  }

  /** Draw only what may show in this part of the map, for the meshes that go `way`. */
  show(p: Part, spread: Spread, way = 0): void {
    this.seen[way]?.show(this.places, this.quads, p, spread);
  }
  /** Send them, if they were recorded again. What is drawn of them is `show`'s to say. */
  override sync(): void { this.upload(); }
}

/** The soft balls of light: each a square that its shader turns to the camera. */
export class GlowList extends Batch {
  constructor(size: number, mats: ShaderMaterial[]) { super(9, [['position', 3, 0], ['aCorner', 3, 3], ['aCol', 3, 6]], size, mats); }

  ball(x: number, y: number, h: number, size: number, r: number, g: number, b: number): void {
    this.room(36);
    const a = this.a; let n = this.length;
    for (let i = 0; i < 4; i++) { a[n++] = x; a[n++] = y; a[n++] = h; a[n++] = i % 2 ? 1 : -1; a[n++] = i > 1 ? 1 : -1; a[n++] = size; a[n++] = r; a[n++] = g; a[n++] = b; }
    this.length = n;
  }
}
