// How a figure is put together: a skeleton, paints, and lumps of clay (sdf.ts), each on a bone and in a paint.
// `smooth` and `cubes` make the two kinds of mesh from the same lumps.
import type { Bone, Figure, P3, Paint } from '../../src/engine/figureFile';
import { must } from '../../src/must';
import { cubeMesh, melt, smoothMesh, type Mesh, type Shape } from './sdf';

type Joint = readonly [name: string, parent: string, x: number, y: number, z: number];
/** A colour as "#rrggbb", or three of them (light, base, dark); with a number after it, how much it shines. */
type Colour = string | readonly [string, number] | readonly [string, string, string] | readonly [string, string, string, number];
interface Lump { bone: number; paint: number; ink: number; shape: Shape; cell: number; small: boolean }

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
  constructor(readonly name: string, readonly tall: number, joints: readonly Joint[], paints: Record<string, Colour>, readonly fine = 1) {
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
    this.lumps.push({ bone: b, paint: p, ink: n, shape, cell: o.cell ?? Math.max(0.3, Math.min(1.05, size / 5)) * this.fine, small: size < 3 });
    return this;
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
    return f;
  }
  /** The figure with a smooth skin, its cells `coarse` times as wide as the lumps ask for (a coarser skin has fewer faces to draw). */
  smooth(coarse = 1): Figure { return this.gather(false, this.lumps.map(l => ({ m: smoothMesh(l.shape, l.cell * coarse), of: l }))); }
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
