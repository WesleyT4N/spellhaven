// The lists of corners the stage draws from (diorama.ts), and the space they are in. A scene's cards, model faces, shadows
// and glows are written into these as plain numbers, and each list is one Three.js mesh for every material it is
// drawn with, so a frame of thousands of quads is a handful of draw calls and makes nothing new.
//
// A place on the stage is given in MAP pixels: (x, y) on the ground, and h pixels above it. Every mesh carries the same
// matrix, STRETCH, which takes that to the scene's space.
import { BufferGeometry, DynamicDrawUsage, InterleavedBuffer, InterleavedBufferAttribute, Matrix4, Mesh, StaticDrawUsage, type ShaderMaterial } from 'three';

/** The camera: how steeply it looks down (degrees from level) and its field of view. */
export const PITCH = 36, FOV = 14;

const TH = PITCH * Math.PI / 180;
export const SIN = Math.sin(TH), COS = Math.cos(TH);

/** From map pixels (x, y, h) to the scene's space: x stays, h goes up and y goes back, each stretched so that at PITCH one of each covers one game pixel. */
export const STRETCH = new Matrix4().set(1, 0, 0, 0, 0, 0, 1 / COS, 0, 0, 1 / SIN, 0, 0, 0, 0, 0, 1);
export const UNSTRETCH = STRETCH.clone().invert();
/** The two triangles of a quad, by its corners. */
export const CORNERS = [0, 1, 2, 2, 1, 3] as const;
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
 * A list of corners for the graphics card that is filled anew each frame without making anything new, and the
 * Three.js meshes that draw it (one for each material it is drawn with). Only the part filled this frame is sent.
 */
export class Batch implements Drawn {
  a: Float32Array; length = 0;
  private geo!: BufferGeometry; private buf!: InterleavedBuffer;
  readonly meshes: Mesh[];
  /** Filled and sent only now and then (still scenery), not anew each frame. */
  dirty = false;
  /** Filled this frame and not sent yet. */
  filled = false;
  constructor(private stride: number, private attrs: Array<[string, number, number]>, size: number, mats: ShaderMaterial[], readonly kept = false) {
    this.a = new Float32Array(size);
    this.build();
    this.meshes = mats.map(m => {
      const mesh = new Mesh(this.geo, m);
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.matrix.copy(STRETCH); mesh.matrixWorldNeedsUpdate = true;
      return mesh;
    });
  }
  private build(): void {
    this.buf = new InterleavedBuffer(this.a, this.stride).setUsage(this.kept ? StaticDrawUsage : DynamicDrawUsage);
    this.geo = new BufferGeometry();
    for (const [name, size, at] of this.attrs) this.geo.setAttribute(name, new InterleavedBufferAttribute(this.buf, size, at));
    this.geo.setDrawRange(0, 0);
  }
  /** Make room for `n` more numbers. A buffer on the graphics card cannot grow, so a bigger list gets a new one. */
  room(n: number): void {
    if (this.length + n <= this.a.length) return;
    const b = new Float32Array(Math.max(this.a.length * 2, this.length + n));
    b.set(this.a.subarray(0, this.length)); this.a = b;
    this.geo.dispose(); this.build();
    for (const m of this.meshes) m.geometry = this.geo;
  }
  /** Send what was filled since it was last sent, if anything was. */
  send(): void {
    if (this.kept ? !this.dirty : !this.filled) return;
    this.sync();
    this.dirty = this.filled = false;
  }
  /** Send what was filled this frame, and draw only that. */
  sync(): void {
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.length); this.buf.needsUpdate = true;
    this.geo.setDrawRange(0, this.length / this.stride);
  }
}

/** The quads of cards, model faces and shadows. */
export class QuadList extends Batch {
  /** How high the ground stands under what is being put on the list: its corners' heights are above that. */
  base = 0;
  constructor(size: number, mats: ShaderMaterial[], kept = false) { super(FLOATS, WORLD, size, mats, kept); }

  /** One quad, from plain numbers: nothing is made on the way, so a frame of thousands leaves no garbage. Corners are top left, top right, bottom left, bottom right. */
  quad(x0: number, y0: number, h0: number, x1: number, y1: number, h1: number, x2: number, y2: number, h2: number, x3: number, y3: number, h3: number,
    u0: number, v0: number, u1: number, v1: number, u2: number, v2: number, u3: number, v3: number, tex: number, s0: number, s1: number, s2: number, s3: number, glow: number, sh: number): void {
    this.room(6 * FLOATS);
    const a = this.a, g = this.base; let n = this.length;
    // two triangles: corners 0 1 2, then 2 1 3
    a[n++] = x0; a[n++] = y0; a[n++] = h0; a[n++] = u0; a[n++] = v0; a[n++] = tex; a[n++] = s0; a[n++] = glow; a[n++] = sh; a[n++] = g;
    a[n++] = x1; a[n++] = y1; a[n++] = h1; a[n++] = u1; a[n++] = v1; a[n++] = tex; a[n++] = s1; a[n++] = glow; a[n++] = sh; a[n++] = g;
    a[n++] = x2; a[n++] = y2; a[n++] = h2; a[n++] = u2; a[n++] = v2; a[n++] = tex; a[n++] = s2; a[n++] = glow; a[n++] = sh; a[n++] = g;
    a[n++] = x2; a[n++] = y2; a[n++] = h2; a[n++] = u2; a[n++] = v2; a[n++] = tex; a[n++] = s2; a[n++] = glow; a[n++] = sh; a[n++] = g;
    a[n++] = x1; a[n++] = y1; a[n++] = h1; a[n++] = u1; a[n++] = v1; a[n++] = tex; a[n++] = s1; a[n++] = glow; a[n++] = sh; a[n++] = g;
    a[n++] = x3; a[n++] = y3; a[n++] = h3; a[n++] = u3; a[n++] = v3; a[n++] = tex; a[n++] = s3; a[n++] = glow; a[n++] = sh; a[n++] = g;
    this.length = n;
  }
  /** One quad, from its four corners and their places on the atlas. */
  quadOf(p: Four<Corner>, uv: Four<AtlasPoint>, tex: number, sway: Four<number>, glow: number, sh: number): void {
    const a = p[0], b = p[1], c = p[2], d = p[3], t = uv[0], u = uv[1], v = uv[2], w = uv[3];
    this.quad(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2], t[0], t[1], u[0], u[1], v[0], v[1], w[0], w[1], tex, sway[0], sway[1], sway[2], sway[3], glow, sh);
  }
}

/** The soft balls of light: each a square that its shader turns to the camera. */
export class GlowList extends Batch {
  constructor(size: number, mats: ShaderMaterial[]) { super(9, [['position', 3, 0], ['aCorner', 3, 3], ['aCol', 3, 6]], size, mats); }

  ball(x: number, y: number, h: number, size: number, r: number, g: number, b: number): void {
    this.room(54);
    const a = this.a; let n = this.length;
    for (const i of CORNERS) { a[n++] = x; a[n++] = y; a[n++] = h; a[n++] = i % 2 ? 1 : -1; a[n++] = i > 1 ? 1 : -1; a[n++] = size; a[n++] = r; a[n++] = g; a[n++] = b; }
    this.length = n;
  }
}
