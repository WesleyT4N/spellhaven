// How a figure is put together: a skeleton, paints, and lumps of clay (sdf.ts), each on a bone and in a paint.
// `smooth` and `cubes` make the two kinds of mesh from the same lumps.
import type { Bone, Figure, P3, Paint } from '../../src/engine/figureFile';
import { must } from '../../src/must';
import { cubeMesh, melt, smoothMesh, type Mesh, type Shape } from './sdf';
import type { Solid } from './solid';
import { bared, thin } from './thin';

type Joint = readonly [name: string, parent: string, x: number, y: number, z: number];
/** A colour as "#rrggbb", or three of them (light, base, dark); with a number after it, how much it shines. */
type Colour = string | readonly [string, number] | readonly [string, string, string] | readonly [string, string, string, number];
interface Lump { bone: number; paint: number; ink: number; shape: Shape; cell: number; small: boolean; /** Its faces, if it is built of solids and not of clay. */ mesh?: Mesh }

const hex = (c: string): P3 => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const mix = (a: P3, b: P3, k: number): P3 => [Math.round(a[0] + (b[0] - a[0]) * k), Math.round(a[1] + (b[1] - a[1]) * k), Math.round(a[2] + (b[2] - a[2]) * k)];
/** The three tones of a colour: its light goes warm and its dark goes toward a cool violet, as a painter would shade it. */
function tones(name: string, c: Colour): Paint {
  if (typeof c === 'string' || c.length === 2) {
    const base = hex(typeof c === 'string' ? c : c[0]);
    const dark = mix([Math.round(base[0] * 0.62), Math.round(base[1] * 0.6), Math.round(base[2] * 0.72)], [52, 34, 92], 0.18);
    return { name, base, light: mix(base, [255, 240, 196], 0.28), dark, glow: typeof c === 'string' ? 0 : c[1] };
  }
  return { name, light: hex(c[0]), base: hex(c[1]), dark: hex(c[2]), glow: c[3] ?? 0 };
}

export class Sculpt {
  readonly bones: Bone[] = [];
  readonly paints: Paint[] = [];
  readonly lumps: Lump[] = [];
  private inks: string[] = [];
  constructor(readonly name: string, readonly tall: number, joints: readonly Joint[], paints: Record<string, Colour>, readonly fine = 1, /** It stands where it is put for good, so the ground shades its foot. */ readonly grounded = false) {
    for (const [n, p, x, y, z] of joints) this.bones.push({ name: n, parent: this.bones.findIndex(b => b.name === p), at: [x, y, z] });
    for (const [n, c] of Object.entries(paints)) this.paints.push(tones(n, c));
  }
  /** Add a lump: `shapes` melted over `k` pixels. Lumps of one `ink` get no line between them. */
  on(bone: string, paint: string, shapes: readonly Shape[], o: { k?: number; cell?: number; ink?: string } = {}): this {
    const b = this.bones.findIndex(x => x.name === bone), p = this.paints.findIndex(x => x.name === paint);
    if (b < 0 || p < 0) throw new Error(`${this.name}: no bone ${bone} or no paint ${paint}`);
    const shape = melt(shapes, o.k ?? 1.5), size = Math.min(...[0, 1, 2].map(i => (shape.hi[i] ?? 0) - (shape.lo[i] ?? 0)));
    const ink = o.ink ?? `${bone}/${paint}/${this.lumps.length}`;
    let n = this.inks.indexOf(ink); if (n < 0) n = this.inks.push(ink) - 1;
    n %= 252; // six of them look different to the ink, so they may start over
    this.shades.push(...(shapes.length ? [shape] : []));
    this.lumps.push({ bone: b, paint: p, ink: n, shape, cell: o.cell ?? Math.max(0.3, Math.min(1.05, size / 5)) * this.fine, small: size < 3 });
    return this;
  }
  /** Add things built of solids (solid.ts). They keep their own faces, however coarse the rest is. */
  put(bone: string, paint: string, solids: readonly Solid[], ink?: string): this {
    if (!solids.length) return this;
    const pieces = solids.map(s => s.shape);
    this.on(bone, paint, [], { ink, cell: 1 });
    const l = must(this.lumps.pop(), 'the lump just added'), mesh: Mesh = { pos: [], nrm: [], index: [] };
    for (const s of solids) { const at = mesh.pos.length / 3; for (const v of s.mesh.pos) mesh.pos.push(v); for (const v of s.mesh.nrm) mesh.nrm.push(v); for (const v of s.mesh.index) mesh.index.push(v + at); }
    const side = (i: 0 | 1 | 2, hi: boolean): number => hi ? Math.max(...pieces.map(s => s.hi[i])) : Math.min(...pieces.map(s => s.lo[i]));
    this.lumps.push({ ...l, small: false, mesh, shape: { d: (x, y, z) => Math.min(...pieces.map(s => s.d(x, y, z))), lo: [side(0, false), side(1, false), side(2, false)], hi: [side(0, true), side(1, true), side(2, true)] } });
    this.shades.push(...pieces);
    return this;
  }
  /** Every shape there is, for working out the shade. */
  private readonly shades: Shape[] = [];
  /** How open each corner is, 255 in the open and less the deeper it lies in a nook: other shapes close in front of it take the light away. `ground` counts the ground as one. */
  private shade(f: Figure, ground: boolean): void {
    const all = this.shades, REACH = 11, out = new Uint8Array(f.pos.length / 3);
    // the shapes near each cell of the space, so that a corner asks only its neighbours
    const near = new Map<string, Shape[]>(), W = 16;
    for (const s of all) {
      const r = (i: 0 | 1 | 2): [number, number] => [Math.floor((s.lo[i] - REACH) / W), Math.floor((s.hi[i] + REACH) / W)], X = r(0), Y = r(1), Z = r(2);
      for (let x = X[0]; x <= X[1]; x++) for (let y = Y[0]; y <= Y[1]; y++) for (let z = Z[0]; z <= Z[1]; z++) { const k = `${x},${y},${z}`; const l = near.get(k); if (l) l.push(s); else near.set(k, [s]); }
    }
    for (let i = 0; i < out.length; i++) {
      const [x = 0, y = 0, z = 0, a = 0, b = 0, c = 0] = [...f.pos.subarray(i * 3, i * 3 + 3), ...f.nrm.subarray(i * 3, i * 3 + 3)];
      const mine = near.get(`${Math.floor(x / W)},${Math.floor(y / W)},${Math.floor(z / W)}`) ?? [];
      let shut = 0;
      for (const [h, w] of [[1.6, 0.4], [4.5, 0.35], [10, 0.25]] as const) {
        const X = x + a * h, Y = y + b * h, Z = z + c * h; let d = ground ? Math.max(0, Y) : h;
        for (const s of mine) { const e = s.d(X, Y, Z); if (e < d) d = e; if (d <= 0) { d = 0; break; } }
        shut += w * (1 - Math.min(1, d / h));
      }
      out[i] = Math.round(255 * (1 - shut * (ground ? 1 : 0.42))); // a body moves, so what is hidden as it stands is only lightly shaded
    }
    f.shade = out;
  }
  private gather(flat: boolean, meshes: ReadonlyArray<{ m: Mesh; of: Lump }>): Figure {
    let n = 0, t = 0;
    for (const { m } of meshes) { n += m.pos.length; t += m.index.length; }
    const f: Figure = { name: this.name, tall: this.tall, flat, bones: this.bones, paints: this.paints, pos: new Float32Array(n), nrm: new Float32Array(n), part: new Uint8Array(n), index: new Uint32Array(t) };
    let v = 0, i = 0;
    for (const { m, of } of meshes) {
      f.pos.set(m.pos.map(q => Math.round(q * 100) / 100), v); f.nrm.set(m.nrm.map(q => Math.round(q * 100) / 100), v);
      for (let k = 0; k < m.pos.length; k += 3) { f.part[v + k] = of.bone; f.part[v + k + 1] = of.paint; f.part[v + k + 2] = of.ink; }
      f.index.set(m.index.map(q => q + v / 3), i);
      v += m.pos.length; i += m.index.length;
    }
    if (!flat) this.shade(f, this.grounded);
    return f;
  }
  /** The figure with a smooth skin, its cells `coarse` times as wide as the lumps ask for. With `off`, it is then redrawn with as few faces as keep it that many pixels from true (thin.ts), and without those hidden inside another lump of the same bone. */
  smooth(coarse = 1, off = 0): Figure {
    return this.gather(false, this.lumps.map(l => {
      const skin = l.mesh ?? smoothMesh(l.shape, l.cell * coarse);
      if (!off) return { m: skin, of: l };
      const over = this.lumps.filter(o => o !== l && o.bone === l.bone && [0, 1, 2].every(i => (o.shape.lo[i] ?? 0) < (l.shape.hi[i] ?? 0) && (o.shape.hi[i] ?? 0) > (l.shape.lo[i] ?? 0)));
      const m = bared(l.mesh ?? thin(skin, l.shape, off, 13), (x, y, z) => { let d = this.grounded ? y + 0.5 : 1; for (const o of over) d = Math.min(d, o.shape.d(x, y, z)); return d; }, 0.8);
      return { m, of: l };
    }));
  }
  /** The figure built of cubes, `size` pixels wide. Later lumps lie over earlier ones, and thin ones are thickened so they still show. */
  cubes(size: number): Figure {
    const out: Array<{ m: Mesh; of: Lump }> = [];
    this.bones.forEach((_, b) => {
      const mine = this.lumps.filter(l => l.bone === b);
      if (!mine.length) return;
      const side = (i: 0 | 1 | 2, hi: boolean): number => hi ? Math.max(...mine.map(l => l.shape.hi[i])) : Math.min(...mine.map(l => l.shape.lo[i]));
      const pick = (x: number, y: number, z: number): number => {
        for (let i = mine.length - 1; i >= 0; i--) { const l = must(mine[i], 'a lump'); if (l.shape.d(x, y, z) < (l.small ? size * 0.32 : 0)) return i; }
        return -1;
      };
      for (const m of cubeMesh([side(0, false), side(1, false), side(2, false)], [side(0, true), side(1, true), side(2, true)], size, pick)) out.push({ m, of: must(mine[m.of], 'the cube\'s lump') });
    });
    return this.gather(true, out);
  }
}
