// Fewer faces for the same shape: the shortest way round a smooth skin that never strays further than about `off` pixels
// from it. Two neighbouring corners become one wherever the faces about them lie nearly in one plane (Garland and Heckbert's
// error quadrics), so a roof ends up with a few large faces and a nose keeps its small ones.
import { slope, type Dist, type Mesh, type Shape } from './sdf';

/** The ten numbers of a quadric, how far a point is, squared, from a set of planes added up, and how many planes that is. */
type Quadric = Float64Array;
const at = (q: Quadric, x: number, y: number, z: number): number => {
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 0, j = 0] = q;
  return a * x * x + 2 * b * x * y + 2 * c * x * z + 2 * d * x + e * y * y + 2 * f * y * z + 2 * g * y + h * z * z + 2 * i * z + j;
};
type V = readonly [number, number, number];
const cross = (a: V, b: V, c: V): [number, number, number] => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
};

interface Pair { cost: number; a: number; b: number; to: V; /** The rounds its two ends were on when it was made: it is stale once either has moved. */ ra: number; rb: number }
/** The cheapest first. */
class Queue {
  private h: Pair[] = [];
  push(p: Pair): void {
    const h = this.h; let i = h.push(p) - 1;
    while (i > 0) { const u = (i - 1) >> 1, up = h[u]; if (!up || up.cost <= p.cost) break; h[i] = up; i = u; }
    h[i] = p;
  }
  pop(): Pair | undefined {
    const h = this.h, top = h[0], last = h.pop();
    if (!top || !last || !h.length) return top;
    let i = 0;
    for (;;) {
      let k = i * 2 + 1; const l = h[k], r = h[k + 1];
      if (!l) break;
      let small = l; if (r && r.cost < l.cost) { small = r; k++; }
      if (small.cost >= last.cost) break;
      h[i] = small; i = k;
    }
    h[i] = last;
    return top;
  }
}

/** `mesh`, the skin of `shape`, with as few faces as keep it within `off` pixels and no edge longer than `long` (shade is kept at the corners, so a wall needs some along it). */
export function thin(mesh: Mesh, shape: Shape, off: number, long: number): Mesh {
  const n = mesh.pos.length / 3, P: V[] = [], Q: Quadric[] = [], round = new Uint32Array(n), gone = new Uint8Array(n), of: Array<Set<number>> = [];
  for (let i = 0; i < n; i++) { P.push([mesh.pos[i * 3] ?? 0, mesh.pos[i * 3 + 1] ?? 0, mesh.pos[i * 3 + 2] ?? 0]); Q.push(new Float64Array(11)); of.push(new Set()); }
  const O: V = [0, 0, 0], p = (i: number): V => P[i] ?? O;
  const faces: Array<[number, number, number] | null> = [];
  for (let i = 0; i < mesh.index.length; i += 3) {
    const a = mesh.index[i] ?? 0, b = mesh.index[i + 1] ?? 0, c = mesh.index[i + 2] ?? 0, [x, y, z] = cross(p(a), p(b), p(c)), l = Math.hypot(x, y, z);
    if (l < 1e-9) continue;
    const f = faces.push([a, b, c]) - 1, A = x / l, B = y / l, C = z / l, D = -(A * p(a)[0] + B * p(a)[1] + C * p(a)[2]);
    const plane = [A * A, A * B, A * C, A * D, B * B, B * C, B * D, C * C, C * D, D * D, 1];
    for (const v of [a, b, c]) { of[v]?.add(f); const q = Q[v]; if (q) plane.forEach((k, j) => { q[j] = (q[j] ?? 0) + k; }); }
  }
  const queue = new Queue(), max = off * off;
  const offer = (a: number, b: number): void => {
    const qa = Q[a], qb = Q[b], u = p(a), v = p(b);
    if (!qa || !qb) return;
    const q = qa.map((k, j) => k + (qb[j] ?? 0)), mid: V = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, (u[2] + v[2]) / 2];
    let to = u, cost = at(q, ...u);
    for (const w of [v, mid]) { const c = at(q, ...w); if (c < cost) { cost = c; to = w; } }
    // among equals the shortest goes first, which keeps the faces well shaped
    cost = Math.max(0, cost) / (q[10] ?? 1) + 1e-6 * ((u[0] - v[0]) ** 2 + (u[1] - v[1]) ** 2 + (u[2] - v[2]) ** 2);
    if (cost < max) queue.push({ cost, a, b, to, ra: round[a] ?? 0, rb: round[b] ?? 0 });
  };
  const around = (v: number): Set<number> => { const s = new Set<number>(); for (const f of of[v] ?? []) for (const w of faces[f] ?? []) if (w !== v) s.add(w); return s; };
  for (const f of faces) if (f) for (const [a, b] of [[f[0], f[1]], [f[1], f[2]], [f[2], f[0]]] as const) if (a < b) offer(a, b);
  /** Would the faces of `v` still face the way they do with it at `to`, and be no longer than allowed? */
  const holds = (v: number, other: number, to: V): boolean => {
    for (const f of of[v] ?? []) {
      const t = faces[f];
      if (!t || t.includes(other)) continue;
      const was = cross(p(t[0]), p(t[1]), p(t[2])), now = cross(t[0] === v ? to : p(t[0]), t[1] === v ? to : p(t[1]), t[2] === v ? to : p(t[2])), l = Math.hypot(...was) * Math.hypot(...now);
      if (l < 1e-12 || (was[0] * now[0] + was[1] * now[1] + was[2] * now[2]) / l < 0.7) return false;
      for (const w of t) if (w !== v) { const q = p(w); if (Math.hypot(q[0] - to[0], q[1] - to[1], q[2] - to[2]) > long) return false; }
    }
    return true;
  };
  for (let e = queue.pop(); e; e = queue.pop()) {
    const { a, b, to } = e;
    if (gone[a] || gone[b] || round[a] !== e.ra || round[b] !== e.rb) continue;
    // only where the two share exactly their two faces, or the skin would pinch
    const nb = around(b); let both = 0;
    for (const w of around(a)) if (nb.has(w)) both++;
    if (both !== 2 || !holds(a, b, to) || !holds(b, a, to)) continue;
    P[a] = to; gone[b] = 1; round[a] = (round[a] ?? 0) + 1;
    const qa = Q[a], qb = Q[b];
    if (qa && qb) qb.forEach((k, j) => { qa[j] = (qa[j] ?? 0) + k; });
    for (const f of of[b] ?? []) {
      const t = faces[f];
      if (!t) continue;
      if (t.includes(a)) { faces[f] = null; for (const w of t) of[w]?.delete(f); continue; }
      faces[f] = [t[0] === b ? a : t[0], t[1] === b ? a : t[1], t[2] === b ? a : t[2]]; of[a]?.add(f);
    }
    for (const w of around(a)) offer(a, w);
  }
  const out: Mesh = { pos: [], nrm: [], index: [] }, now = new Map<number, number>();
  for (const f of faces) if (f) for (const v of f) {
    let k = now.get(v);
    if (k === undefined) { now.set(v, k = now.size); const q = p(v); out.pos.push(...q); out.nrm.push(...slope(shape.d, ...q, 0.15)); }
    out.index.push(k);
  }
  return out;
}

/** `mesh` without the faces nobody can see, those with every corner deeper than `deep` inside something else. */
export function bared(mesh: Mesh, inside: Dist, deep: number): Mesh {
  const hid = new Uint8Array(mesh.pos.length / 3).map((_, i) => inside(mesh.pos[i * 3] ?? 0, mesh.pos[i * 3 + 1] ?? 0, mesh.pos[i * 3 + 2] ?? 0) < -deep ? 1 : 0);
  if (!hid.includes(1)) return mesh;
  const out: Mesh = { pos: [], nrm: [], index: [] }, now = new Map<number, number>();
  for (let i = 0; i < mesh.index.length; i += 3) {
    const f = mesh.index.slice(i, i + 3);
    if (f.every(v => hid[v])) continue;
    for (const v of f) {
      let k = now.get(v);
      if (k === undefined) { now.set(v, k = now.size); for (const x of [0, 1, 2]) { out.pos.push(mesh.pos[v * 3 + x] ?? 0); out.nrm.push(mesh.nrm[v * 3 + x] ?? 0); } }
      out.index.push(k);
    }
  }
  return out;
}
