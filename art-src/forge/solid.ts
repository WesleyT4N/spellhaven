// The forge's timber and stone: solids with flat faces and true edges, for what is built rather than grown. Each is its
// faces, ready to draw, and a distance (as in sdf.ts), so that the forge can work out how deep in a corner a point lies.
import type { P3 } from '../../src/engine/figureFile';
import { put, type Dist, type Mesh, type Shape, type Turn } from './sdf';

export interface Solid { mesh: Mesh; shape: Shape }
type P2 = readonly [number, number];
type V = [number, number, number];
const RAD = Math.PI / 180;

/** Turned about x, then y, then z. */
function turned(p: P3, t: Turn | undefined): V {
  if (!t) return [p[0], p[1], p[2]];
  const [ax, ay, az] = t, cx = Math.cos(ax * RAD), sx = Math.sin(ax * RAD), cy = Math.cos(ay * RAD), sy = Math.sin(ay * RAD), cz = Math.cos(az * RAD), sz = Math.sin(az * RAD);
  const y = p[1] * cx - p[2] * sx, z = p[1] * sx + p[2] * cx, x = p[0] * cy + z * sy;
  return [x * cz - y * sz, x * sz + y * cz, -p[0] * sy + z * cy];
}
const sub = (a: P3, b: P3): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const lerp = (a: P3, b: P3, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const far = (a: P3, b: P3): number => Math.hypot(...sub(a, b));

/** Add a flat face (its corners in order, turning left as seen from outside), cut into pieces no wider than `grid` so that shade can gather in its corners. */
function face(m: Mesh, c: readonly P3[], grid: number): void {
  const [a, b, d] = [c[0], c[1], c[c.length - 1]];
  if (!a || !b || !d) return;
  const u = sub(b, a), v = sub(d, a), n: V = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, N: V = [n[0] / l, n[1] / l, n[2] / l];
  const e = c[2];
  if (c.length === 4 && e) {
    const nu = Math.max(1, Math.ceil(Math.max(far(a, b), far(d, e)) / grid)), nv = Math.max(1, Math.ceil(Math.max(far(a, d), far(b, e)) / grid)), at = m.pos.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { m.pos.push(...lerp(lerp(a, b, i / nu), lerp(d, e, i / nu), j / nv)); m.nrm.push(...N); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = at + j * (nu + 1) + i; m.index.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); }
    return;
  }
  for (let t = 1; t < c.length - 1; t++) {
    const p = c[t], q = c[t + 1];
    if (!p || !q) continue;
    const k = Math.max(1, Math.ceil(Math.max(far(a, p), far(p, q), far(q, a)) / grid)), at = m.pos.length / 3, id = (i: number, j: number): number => at + j * (k + 1) - j * (j - 1) / 2 + i;
    for (let j = 0; j <= k; j++) for (let i = 0; i <= k - j; i++) { m.pos.push(...[0, 1, 2].map(x => (a[x] ?? 0) + ((p[x] ?? 0) - (a[x] ?? 0)) * i / k + ((q[x] ?? 0) - (a[x] ?? 0)) * j / k)); m.nrm.push(...N); }
    for (let j = 0; j < k; j++) for (let i = 0; i < k - j; i++) { m.index.push(id(i, j), id(i + 1, j), id(i, j + 1)); if (i < k - j - 1) m.index.push(id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)); }
  }
}
const GRID = 13;

export interface BlockOpts { turn?: Turn; /** Its edges cut off by this much. */ bevel?: number; /** Faces nobody sees: any of l r d u b f (left, right, down, up, back, front). */ skip?: string; grid?: number }
/** A block with half sizes `h` round `at`. */
export function block(at: P3, h: P3, o: BlockOpts = {}): Solid {
  const m: Mesh = { pos: [], nrm: [], index: [] }, b = o.bevel ?? 0, skip = o.skip ?? '', grid = o.grid ?? GRID;
  const add = (c: readonly P3[]): void => { face(m, c.map(p => { const q = turned(p, o.turn); return [q[0] + at[0], q[1] + at[1], q[2] + at[2]] as const; }), grid); };
  const letter = [['l', 'r'], ['d', 'u'], ['b', 'f']] as const;
  // the corner on sides (sx, sy, sz), pulled in along every axis but `keep`
  const corner = (s: P3, keep: number): V => [0, 1, 2].map(i => (s[i] ?? 0) * ((h[i] ?? 0) - (i === keep ? 0 : b))).reduce<V>((v, q, i) => { v[i as 0 | 1 | 2] = q; return v; }, [0, 0, 0]);
  const on = (axis: number, s: number): boolean => !skip.includes(letter[axis]?.[s > 0 ? 1 : 0] ?? '?');
  const sides = (axis: number, s: number, x: number, y: number): V => { const v: V = [0, 0, 0]; v[axis as 0 | 1 | 2] = s; v[((axis + 1) % 3) as 0 | 1 | 2] = x; v[((axis + 2) % 3) as 0 | 1 | 2] = y; return v; };
  for (const axis of [0, 1, 2]) for (const s of [-1, 1]) {
    if (!on(axis, s)) continue;
    const q = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => corner(sides(axis, s, x, y), axis));
    add(s > 0 ? q : q.reverse());
  }
  if (b > 0) for (const axis of [0, 1, 2]) for (const s of [-1, 1]) for (const t of [-1, 1]) {
    // the edge along `axis` between the side `s` of the next axis and the side `t` of the one after
    const p = (axis + 1) % 3, r = (axis + 2) % 3;
    if (!on(p, s) || !on(r, t)) continue;
    const q = [corner(sides(axis, -1, s, t), p), corner(sides(axis, 1, s, t), p), corner(sides(axis, 1, s, t), r), corner(sides(axis, -1, s, t), r)];
    add(s * t > 0 ? q.reverse() : q);
  }
  if (b > 0) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    if (!on(0, x) || !on(1, y) || !on(2, z)) continue;
    const q = [corner([x, y, z], 0), corner([x, y, z], 1), corner([x, y, z], 2)];
    add(x * y * z > 0 ? q : q.reverse());
  }
  const d: Dist = (x, y, z) => { const X = Math.abs(x) - h[0], Y = Math.abs(y) - h[1], Z = Math.abs(z) - h[2]; return Math.hypot(Math.max(X, 0), Math.max(Y, 0), Math.max(Z, 0)) + Math.min(0, Math.max(X, Y, Z)); };
  return { mesh: m, shape: put(at, o.turn, h, d) };
}

/** How far a point of the plane is from an outline (below 0 inside it). */
function outline(p: readonly P2[], x: number, y: number): number {
  let d = Infinity, inside = false;
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length] ?? a, ex = b[0] - a[0], ey = b[1] - a[1], wx = x - a[0], wy = y - a[1], t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t));
    if (a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  });
  return inside ? -d : d;
}
/** An outline (no dents, turning left as seen from the front) pushed through from `z0` to `z1`. `r` smooths its sides, for an arch or a log. */
export function prism(p: readonly P2[], z0: number, z1: number, o: { at?: P3; turn?: Turn; skip?: string; grid?: number } = {}): Solid {
  const m: Mesh = { pos: [], nrm: [], index: [] }, at = o.at ?? [0, 0, 0], skip = o.skip ?? '', mid = (z0 + z1) / 2, hz = (z1 - z0) / 2;
  const add = (c: readonly P3[]): void => { face(m, c.map(q => { const w = turned(q, o.turn); return [w[0] + at[0], w[1] + at[1], w[2] + at[2]] as const; }), o.grid ?? GRID); };
  if (!skip.includes('f')) add(p.map(([x, y]) => [x, y, z1]));
  if (!skip.includes('b')) add(p.map(([x, y]) => [x, y, z0] as const).reverse());
  p.forEach((a, i) => { const b = p[(i + 1) % p.length] ?? a; if (skip.includes('d') && Math.abs(a[1] - b[1]) < 0.01 && b[0] > a[0]) return; add([[a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1]]); });
  const d: Dist = (x, y, z) => { const a = outline(p, x, y), b = Math.abs(z - mid) - hz; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(0, Math.max(a, b)); };
  const R = Math.max(...p.map(q => Math.hypot(...q)), Math.abs(z0), Math.abs(z1));
  return { mesh: m, shape: put(at, o.turn, [R, R, R], d) };
}
/** An outline spun round the upright: `p` is how wide it is at each height, from the foot up. Bends sharper than about 35 degrees keep their edge. */
export function lathe(p: readonly P2[], o: { at?: P3; turn?: Turn; sides?: number; /** Turned so a flat side faces front. */ flat?: boolean } = {}): Solid {
  const m: Mesh = { pos: [], nrm: [], index: [] }, at = o.at ?? [0, 0, 0], n = o.sides ?? 20;
  const way = (i: number): P2 => { const a = p[i], b = p[i + 1]; if (!a || !b) return [1, 0]; const x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const soft = (a: P2, b: P2): P2 => { if (a[0] * b[0] + a[1] * b[1] < 0.82) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1]; if (!a || !b) continue;
    const w = way(i), na = i > 0 ? soft(w, way(i - 1)) : w, nb = i < p.length - 2 ? soft(w, way(i + 1)) : w;
    const q = m.pos.length / 3;
    for (let s = 0; s <= n; s++) {
      const mid = o.flat ? (Math.floor(s) + 0) / n : s / n, t = mid * Math.PI * 2, c = Math.sin(t), z = Math.cos(t);
      for (const [r, v] of [[a, na], [b, nb]] as const) {
        const P = turned([c * r[0], r[1], z * r[0]], o.turn), N = turned([c * v[0], v[1], z * v[0]], o.turn);
        m.pos.push(P[0] + at[0], P[1] + at[1], P[2] + at[2]); m.nrm.push(...N);
      }
    }
    for (let s = 0; s < n; s++) { const k = q + s * 2; m.index.push(k, k + 2, k + 3, k, k + 3, k + 1); }
  }
  const lo = p[0] ?? [0, 0], hi = p[p.length - 1] ?? [0, 0], edge: P2[] = [[0, lo[1]], ...p, [0, hi[1]]];
  const R = Math.max(...p.map(q => q[0])), H = Math.max(...p.map(q => Math.abs(q[1])));
  return { mesh: m, shape: put(at, o.turn, [R, H, R], (x, y, z) => outline(edge, Math.hypot(x, z), y)) };
}
/** A solid moved and turned as one. */
export function move(s: Solid, at: P3, turn?: Turn): Solid {
  const m: Mesh = { pos: [], nrm: [], index: s.mesh.index };
  for (let i = 0; i < s.mesh.pos.length; i += 3) {
    const P = turned([s.mesh.pos[i] ?? 0, s.mesh.pos[i + 1] ?? 0, s.mesh.pos[i + 2] ?? 0], turn), N = turned([s.mesh.nrm[i] ?? 0, s.mesh.nrm[i + 1] ?? 0, s.mesh.nrm[i + 2] ?? 0], turn);
    m.pos.push(P[0] + at[0], P[1] + at[1], P[2] + at[2]); m.nrm.push(...N);
  }
  const { lo, hi } = s.shape, c: V = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], w = turned(c, turn), h: V = [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2];
  return { mesh: m, shape: put([w[0] + at[0], w[1] + at[1], w[2] + at[2]], turn, h, (x, y, z) => s.shape.d(x + c[0], y + c[1], z + c[2])) };
}
