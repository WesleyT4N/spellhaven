// The forge's clay: shapes given as distances (how far a point is from the surface, below 0 inside), melted together,
// and the two ways they become a mesh. `smoothMesh` wraps a skin round them (surface nets, each corner then pulled
// onto the true surface and given its true slope); `cubeMesh` fills them with cubes.
import type { P3 } from '../../src/engine/figureFile';

export type Dist = (x: number, y: number, z: number) => number;
export interface Shape { d: Dist; lo: P3; hi: P3; /** Carved out of what came before it. */ cut?: boolean; /** Melts into what came before over this many pixels, in place of its lump's own. */ k?: number }

/** Turned about x, then y, then z, in degrees. */
export type Turn = readonly [number, number, number];
const RAD = Math.PI / 180;

/** `d`, a shape round its own middle, set down at `at` and turned; `r` is how far it reaches from there. */
export function put(at: P3, turn: Turn | undefined, r: P3, d: Dist): Shape {
  const [px, py, pz] = at;
  if (!turn) return { d: (x, y, z) => d(x - px, y - py, z - pz), lo: [px - r[0], py - r[1], pz - r[2]], hi: [px + r[0], py + r[1], pz + r[2]] };
  const R = Math.hypot(...r), [ax, ay, az] = turn, cx = Math.cos(ax * RAD), sx = Math.sin(ax * RAD), cy = Math.cos(ay * RAD), sy = Math.sin(ay * RAD), cz = Math.cos(az * RAD), sz = Math.sin(az * RAD);
  return {
    d: (x, y, z) => {
      // the turns undone, last first
      const X = x - px, Y = y - py, Z = z - pz;
      const x1 = X * cz + Y * sz, y1 = -X * sz + Y * cz;
      const x2 = x1 * cy - Z * sy, z2 = x1 * sy + Z * cy;
      return d(x2, y1 * cx + z2 * sx, -y1 * sx + z2 * cx);
    }, lo: [px - R, py - R, pz - R], hi: [px + R, py + R, pz + R],
  };
}

/** A ball, stretched. */
export const ell = (at: P3, r: P3, turn?: Turn): Shape => put(at, turn, r, (x, y, z) => {
  const a = Math.hypot(x / r[0], y / r[1], z / r[2]), b = Math.hypot(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2);
  return b < 1e-6 ? -Math.min(...r) : a * (a - 1) / b;
});
/** A limb: from `a`, `ra` thick, to `b`, `rb` thick, with round ends. */
export const cap = (a: P3, b: P3, ra: number, rb = ra): Shape => {
  const vx = b[0] - a[0], vy = b[1] - a[1], vz = b[2] - a[2], L = vx * vx + vy * vy + vz * vz || 1, R = Math.max(ra, rb);
  return {
    d: (x, y, z) => {
      const X = x - a[0], Y = y - a[1], Z = z - a[2], t = Math.max(0, Math.min(1, (X * vx + Y * vy + Z * vz) / L));
      return Math.hypot(X - vx * t, Y - vy * t, Z - vz * t) - (ra + (rb - ra) * t);
    },
    lo: [Math.min(a[0], b[0]) - R, Math.min(a[1], b[1]) - R, Math.min(a[2], b[2]) - R], hi: [Math.max(a[0], b[0]) + R, Math.max(a[1], b[1]) + R, Math.max(a[2], b[2]) + R],
  };
};
/** A bent limb through several points, each with its own thickness. */
export const rope = (pts: ReadonlyArray<readonly [number, number, number, number]>): Shape[] => pts.slice(1).map((b, i) => {
  const a = pts[i] ?? b;
  return { ...cap([a[0], a[1], a[2]], [b[0], b[1], b[2]], a[3], b[3]), ...(i ? { k: 0.3 } : {}) };
});
/** A box with half sizes `h` and edges rounded by `r`. */
export const box = (at: P3, h: P3, r = 0.5, turn?: Turn): Shape => put(at, turn, h, (x, y, z) => {
  const X = Math.abs(x) - h[0] + r, Y = Math.abs(y) - h[1] + r, Z = Math.abs(z) - h[2] + r;
  return Math.hypot(Math.max(X, 0), Math.max(Y, 0), Math.max(Z, 0)) + Math.min(0, Math.max(X, Y, Z)) - r;
});
/** A ring lying level, `R` across its half, `r` thick, drawn out by `sz` front to back. */
export const ring = (at: P3, R: number, r: number, turn?: Turn, sz = 1): Shape => put(at, turn, [R + r, r, (R + r) * sz], (x, y, z) => Math.hypot(Math.hypot(x, z / sz) - R, y) * Math.min(1, sz) - r);
/** An upright drum: half as tall as `h`, `r0` round at its foot and `r1` at its top, its edges rounded by `e`. */
export const drum = (at: P3, h: number, r0: number, r1 = r0, e = 0.4, turn?: Turn): Shape => put(at, turn, [Math.max(r0, r1), h, Math.max(r0, r1)], (x, y, z) => {
  const a = r0 - e, b = r1 - e, H = h - e, q = Math.hypot(x, z);
  const cax = Math.max(0, q - (y < 0 ? a : b)), cay = Math.abs(y) - H;
  const kx = b - a, ky = 2 * H, t = Math.max(0, Math.min(1, ((b - q) * kx + (H - y) * ky) / (kx * kx + ky * ky)));
  const cbx = q - b + kx * t, cby = y - H + ky * t, s = cbx < 0 && cay < 0 ? -1 : 1;
  return s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby)) - e;
});
/** The same shape, carved away. */
export const cut = (s: Shape, k = 0.4): Shape => ({ ...s, cut: true, k });
/** The shape and its mirror image across the figure's middle. */
export const both = (...list: Shape[]): Shape[] => list.flatMap(s => [s, { ...s, d: (x: number, y: number, z: number) => s.d(-x, y, z), lo: [-s.hi[0], s.lo[1], s.lo[2]] as const, hi: [-s.lo[0], s.hi[1], s.hi[2]] as const }]);
/** The surface pushed in and out: `f` pixels at each point. */
export const rough = (s: Shape, by: number, f: Dist): Shape => ({ ...s, d: (x, y, z) => s.d(x, y, z) + f(x, y, z), lo: [s.lo[0] - by, s.lo[1] - by, s.lo[2] - by], hi: [s.hi[0] + by, s.hi[1] + by, s.hi[2] + by] });

/** Shapes melted together, in order, over `k` pixels. */
export function melt(list: readonly Shape[], k: number): Shape {
  const adds = list.filter(s => !s.cut);
  const side = (i: 0 | 1 | 2, hi: boolean): number => hi ? Math.max(...adds.map(s => s.hi[i])) : Math.min(...adds.map(s => s.lo[i]));
  return {
    d: (x, y, z) => {
      let v = 1e9;
      for (const s of list) {
        const e = s.d(x, y, z), w = s.k ?? k;
        if (s.cut) { const h = w > 0 ? Math.max(w - Math.abs(v + e), 0) / w : 0; v = Math.max(v, -e) + h * h * w / 4; }
        else { const h = w > 0 ? Math.max(w - Math.abs(v - e), 0) / w : 0; v = Math.min(v, e) - h * h * w / 4; }
      }
      return v;
    },
    lo: [side(0, false), side(1, false), side(2, false)], hi: [side(0, true), side(1, true), side(2, true)],
  };
}

/** The slope of the surface at a point: which way it faces. */
export function slope(d: Dist, x: number, y: number, z: number, e = 0.05): [number, number, number] {
  const a = d(x + e, y, z) - d(x - e, y, z), b = d(x, y + e, z) - d(x, y - e, z), c = d(x, y, z + e) - d(x, y, z - e), l = Math.hypot(a, b, c) || 1;
  return [a / l, b / l, c / l];
}

export interface Mesh { pos: number[]; nrm: number[]; index: number[] }

/** A skin round a shape, in cells `cell` pixels wide. */
export function smoothMesh(s: Shape, cell: number): Mesh {
  const o = s.lo.map(v => v - cell * 1.5), n = s.hi.map((v, i) => Math.ceil((v + cell * 1.5 - (o[i] ?? 0)) / cell) + 1);
  const [ox = 0, oy = 0, oz = 0] = o, [nx = 1, ny = 1, nz = 1] = n;
  const v = new Float32Array(nx * ny * nz), id = (i: number, j: number, k: number): number => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[id(i, j, k)] = s.d(ox + i * cell, oy + j * cell, oz + k * cell);
  const at = (i: number): number => v[i] ?? 1, m: Mesh = { pos: [], nrm: [], index: [] }, corner = new Int32Array(nx * ny * nz).fill(-1);
  const step: readonly number[] = [1, nx, nx * ny];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, c = 0;
    // the middle of where the surface crosses the cell's twelve edges
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, b0 = e & 1, b1 = (e >> 1) & 1, p = [0, 0, 0]; p[(ax + 1) % 3] = b0; p[(ax + 2) % 3] = b1;
      const [pi = 0, pj = 0, pk = 0] = p, a0 = id(i + pi, j + pj, k + pk), va = at(a0), vb = at(a0 + (step[ax] ?? 1));
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb); p[ax] = t;
      sx += p[0] ?? 0; sy += p[1] ?? 0; sz += p[2] ?? 0; c++;
    }
    if (!c) continue;
    let x = ox + (i + sx / c) * cell, y = oy + (j + sy / c) * cell, z = oz + (k + sz / c) * cell;
    // pulled onto the true surface, never further than half a cell, and given its slope there
    for (let r = 0; r < 3; r++) { const g = slope(s.d, x, y, z), e = Math.max(-cell / 2, Math.min(cell / 2, s.d(x, y, z))); x -= g[0] * e; y -= g[1] * e; z -= g[2] * e; }
    corner[id(i, j, k)] = m.pos.length / 3;
    m.pos.push(x, y, z); m.nrm.push(...slope(s.d, x, y, z, 0.15));
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = id(i, j, k);
    for (const ax of [0, 1, 2] as const) {
      const va = at(a), vb = at(a + (step[ax] ?? 1));
      if (va < 0 === vb < 0) continue;
      const u = step[ax === 2 ? 0 : ax === 0 ? 1 : 2] ?? 1, w = step[ax === 2 ? 1 : ax === 0 ? 2 : 0] ?? 1;
      const q = [a - u - w, a - w, a, a - u].map(c => corner[c] ?? -1);
      if (q.some(c => c < 0)) continue;
      const [q0 = 0, q1 = 0, q2 = 0, q3 = 0] = q;
      if (va < 0) m.index.push(q0, q1, q2, q0, q2, q3); else m.index.push(q0, q2, q1, q0, q3, q2);
    }
  }
  return m;
}

/** What one cube of a figure is: `pick` gives a number for a filled point and -1 for an empty one. Cubes are `size` wide, on a grid through 0. */
export function cubeMesh(lo: P3, hi: P3, size: number, pick: Dist): Array<Mesh & { of: number }> {
  const a = lo.map(v => Math.floor(v / size) - 1), b = hi.map(v => Math.ceil(v / size) + 1);
  const [ax = 0, ay = 0, az = 0] = a, [bx = 0, by = 0, bz = 0] = b, seen = new Map<string, number>();
  const at = (i: number, j: number, k: number): number => {
    const key = `${i},${j},${k}`; let v = seen.get(key);
    if (v === undefined) seen.set(key, v = i < ax || i > bx || j < ay || j > by || k < az || k > bz ? -1 : pick((i + 0.5) * size, (j + 0.5) * size, (k + 0.5) * size));
    return v;
  };
  const out = new Map<number, Mesh>();
  for (let k = az; k <= bz; k++) for (let j = ay; j <= by; j++) for (let i = ax; i <= bx; i++) {
    const of = at(i, j, k);
    if (of < 0) continue;
    let m = out.get(of); if (!m) out.set(of, m = { pos: [], nrm: [], index: [] });
    for (const d of [0, 1, 2] as const) for (const s of [-1, 1]) {
      const n = [0, 0, 0]; n[d] = s;
      if (at(i + (n[0] ?? 0), j + (n[1] ?? 0), k + (n[2] ?? 0)) >= 0) continue;
      const base = m.pos.length / 3, c = [i, j, k];
      for (const [u, w] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
        const p = [...c]; p[d] = (p[d] ?? 0) + (s > 0 ? 1 : 0); p[(d + 1) % 3] = (p[(d + 1) % 3] ?? 0) + u; p[(d + 2) % 3] = (p[(d + 2) % 3] ?? 0) + w;
        m.pos.push(...p.map(q => q * size)); m.nrm.push(...n);
      }
      if (s > 0) m.index.push(base, base + 1, base + 2, base, base + 2, base + 3); else m.index.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }
  return [...out].map(([of, m]) => ({ of, ...m }));
}
