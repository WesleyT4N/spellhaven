// The village: every building, tree and thing standing in the town, built all the way round (the backs too, for a camera
// that turns). Places are in game pixels, y up, z toward the viewer; a thing stands on its foot, which for a building is
// the middle of its front wall. The names are those of the sprites they stand in for, under assets/props/.
import type { P3 } from '../../src/engine/figureFile';
import { both, box, cap, cut, drum, ell, ring, rope, rough, type Shape } from './sdf';
import { Sculpt } from './sculpt';
import { block, lathe, move, prism, type Solid } from './solid';

type P2 = readonly [number, number];
const RAD = Math.PI / 180;
/** The same dice every time, one set to each thing. */
export function dice(seed: number): (lo?: number, hi?: number) => number {
  let a = seed * 2654435761 >>> 0;
  return (lo = 0, hi = 1) => { a = a + 0x6d2b79f5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return lo + ((t ^ t >>> 14) >>> 0) / 4294967296 * (hi - lo); };
}
/** Lumps on a surface: smooth waves laid over each other, about 1 high, `s` pixels across. */
export const lumps = (s: number, seed = 0) => (x: number, y: number, z: number): number => (Math.sin(x / s + seed) * Math.cos(z / s * 1.1 - seed) + Math.sin(y / s * 1.2 + z / s * 0.7 + seed * 2) * 0.7 + Math.sin((x - y) / s * 1.7 + seed) * 0.4) * 0.5;

export const OAK = ['#a8703f', '#7b4a2d', '#4e2d2a'] as const, PALE = ['#e0ac68', '#b87a42', '#7a4a34'] as const, IRON = ['#7d86a0', '#4a5068', '#2c2e46'] as const;
const STONE = ['#c9cbd6', '#9a9db2', '#666987'] as const, STONE2 = ['#b9b6c4', '#878599', '#585872'] as const, CREAM = ['#fff6de', '#f2ddb2', '#bf9a86'] as const;
const BRICK = ['#d9785a', '#ad4c40', '#6f2d3a'] as const, GLASS = ['#fff0b0', '#ffc862', '#7fa3cf', 0.9] as const, GOLD = ['#ffe58a', '#e9b23f', '#a86c2c'] as const;
export const LEAF = ['#a5dc5c', '#5fae48', '#2f7349'] as const, LEAF2 = ['#8ccf54', '#4b9a45', '#286546'] as const, PINE = ['#5cb374', '#2f7f5e', '#1c4f51'] as const, PINE2 = ['#4a9f6c', '#276f58', '#18444b'] as const;
export const ROCK = ['#c3c4d2', '#8f91a8', '#5b5d7c'] as const, MOSS = ['#a9cf62', '#6f9c48', '#3f6a48'] as const;
/** A thing of the world, on one bone unless it is given more. `kind:name` puts it with another kind than the props. */
export const thing = (name: string, tall: number, paints: ConstructorParameters<typeof Sculpt>[3], bones: ConstructorParameters<typeof Sculpt>[2] = []): Sculpt => new Sculpt(name.includes(':') ? name.replace(':', '/') : `props/${name}`, tall, [['root', '', 0, 0, 0], ...bones], paints, 1, true);

// ---- what buildings are made of -----------------------------------------------------------------------------------

/** One slope of a roof: a deck, and rows of shingles from the eave up, each row lying over the one below. It starts at the eave (0, y, z), climbs `rise` over `run` away from the viewer, and is `w` wide. */
interface Slope { w: number; y: number; z: number; rise: number; run: number; at?: P3; turn?: number }
function shingles(f: Sculpt, paints: readonly string[], s: Slope, o: { row?: number; wide?: number; thick?: number; seed?: number; ink?: string } = {}): void {
  const r = dice(o.seed ?? 1), L = Math.hypot(s.rise, s.run), a = Math.atan2(s.rise, s.run) / RAD, row = o.row ?? 12, wide = o.wide ?? 15, t = o.thick ?? 1.5, n = Math.max(1, Math.round(L / row)), step = L / n;
  const up: P2 = [s.rise / L, -s.run / L], out: P2 = [s.run / L, s.rise / L]; // along the slope and out of it, as (y, z)
  const spot = (x: number, along: number, off: number): P3 => [x, s.y + up[0] * along + out[0] * off, s.z + up[1] * along + out[1] * off];
  const piles = new Map<string, Solid[]>(paints.map(p => [p, []]));
  const lay = (paint: string, q: Solid): void => { (piles.get(paint) ?? []).push(s.at || s.turn ? move(q, s.at ?? [0, 0, 0], [0, s.turn ?? 0, 0]) : q); };
  const main = paints[0] ?? '';
  for (let i = 0; i < n; i++) {
    const c = Math.max(1, Math.round(s.w / wide)), W = s.w / c, shift = i % 2 ? 0.5 : 0;
    for (let k = 0; k < c + (shift ? 1 : 0); k++) {
      const x0 = Math.max(-s.w / 2, -s.w / 2 + (k - shift) * W), x1 = Math.min(s.w / 2, -s.w / 2 + (k + 1 - shift) * W);
      const roll = r(), paint = roll < 0.13 ? paints[1] ?? main : roll < 0.24 ? paints[2] ?? main : main, slip = r(-0.7, 0.7);
      // each lies a little steeper than the roof, its foot over the head of the one below
      lay(paint, block(spot((x0 + x1) / 2, i * step + step / 2 - 1.2 + slip, t * 0.9), [(x1 - x0) / 2 - 0.35, t, step / 2 + 1.6], { turn: [a - 5.5, 0, 0], skip: 'db', grid: 99 }));
    }
  }
  for (const [p, list] of piles) f.put('root', p, list, o.ink ?? 'roof');
}
/** Two slopes that meet in a ridge running away from the viewer (`z0` to `z1`, front to back), over walls `w` wide and `h` high, `peak` high in the middle, the eaves reaching out by `eave`. */
interface Gable { w: number; h: number; peak: number; z0: number; z1: number; eave: number; at?: P3; turn?: number }
const place = (g: { at?: P3; turn?: number }, s: Solid): Solid => (g.at || g.turn ? move(s, g.at ?? [0, 0, 0], [0, g.turn ?? 0, 0]) : s);
function gableRoof(f: Sculpt, paints: readonly string[], beam: string, g: Gable, o: Parameters<typeof shingles>[3] = {}): void {
  const run = g.w / 2 + g.eave, k = (g.peak - g.h) / (g.w / 2), rise = run * k, y = g.peak - rise, len = g.z0 - g.z1, mid = (g.z0 + g.z1) / 2, a = Math.atan(k) / RAD, L = Math.hypot(run, rise);
  // the deck under the shingles, as thick as a beam
  f.put('root', beam, [place(g, prism([[-run, y - 3.4], [0, g.peak - 3.4], [run, y - 3.4], [run, y], [0, g.peak], [-run, y]].map(([p = 0, q = 0]) => [p, q] as const), g.z1 + 0.8, g.z0 - 0.8, { skip: 'fb', grid: 24 }))], 'eave');
  for (const s of [-1, 1]) {
    // a slope that faces the side: made facing the viewer, then turned
    const t = (g.turn ?? 0) * RAD, x = 0, z = mid, at = g.at ?? [0, 0, 0];
    shingles(f, paints, { w: len, y, z: run, rise, run, turn: (g.turn ?? 0) + s * 90, at: [at[0] + x * Math.cos(t) + z * Math.sin(t), at[1], at[2] - x * Math.sin(t) + z * Math.cos(t)] }, { ...o, seed: (o.seed ?? 1) + s });
    // the boards that close it off, front and back
    f.put('root', beam, [g.z0 + 0.6, g.z1 - 0.6].map(bz => place(g, block([s * run / 2, (y + g.peak) / 2 - 0.6, bz], [L / 2 + 1.4, 3.1, 1.5], { turn: [0, 0, -s * a], bevel: 0.6 }))), 'barge');
  }
  f.put('root', paints[1] ?? beam, Array.from({ length: Math.max(1, Math.round(len / 13)) }, (_, i, ) => { const n = Math.max(1, Math.round(len / 13)); return place(g, prism([[-4.4, -2.4], [4.4, -2.4], [3.6, 1.6], [1.4, 3.6], [-1.4, 3.6], [-3.6, 1.6]], -len / n / 2 + 0.3, len / n / 2 - 0.3, { at: [0, g.peak + 1.4, g.z1 + (i + 0.5) * len / n] })); }), 'ridge');
}
/** Walls with a gable at the front and the back, in one piece. */
const gableWalls = (g: Gable): Solid => place(g, prism([[-g.w / 2, 0], [g.w / 2, 0], [g.w / 2, g.h], [0, g.peak], [-g.w / 2, g.h]], g.z1, g.z0, { skip: 'd' }));

/** A wall's place: `at` is the middle of its foot, `turn` the way it faces (0 the viewer, 90 the right). */
interface Wall { at: P3; turn: number }
const onWall = (w: Wall, s: Solid): Solid => (w.turn ? move(s, w.at, [0, w.turn, 0]) : move(s, w.at));
/** Stones set in a wall over a `w` by `h` part of it whose bottom middle is (x, y): rows of blocks, no two the same. */
function stones(f: Sculpt, paints: readonly [string, string], wall: Wall, r: ReturnType<typeof dice>, a: { x?: number; y?: number; w: number; h: number; row?: number; wide?: number; out?: number; ink?: string; keep?: (x: number, y: number) => boolean }): void {
  const row = a.row ?? 9, n = Math.max(1, Math.round(a.h / row)), H = a.h / n, one: Solid[] = [], two: Solid[] = [];
  for (let i = 0; i < n; i++) {
    let x = -a.w / 2; const end = a.w / 2;
    while (x < end - 1) {
      let w = (a.wide ?? 15) * r(0.7, 1.35); if (end - x - w < 7) w = end - x;
      const X = (a.x ?? 0) + x + w / 2, Y = (a.y ?? 0) + (i + 0.5) * H, out = (a.out ?? 1.4) * r(0.75, 1.3); x += w;
      if (a.keep && !a.keep(X, Y)) continue;
      const b = Math.min(1.5, H * 0.2), hw = w / 2 - 0.5, hh = H / 2 - 0.45;
      (r() < 0.36 ? two : one).push(onWall(wall, stud([X, Y, 0], hw, hh, out, b)));
    }
  }
  f.put('root', paints[0], one, a.ink ?? 'stones').put('root', paints[1], two, a.ink ?? 'stones');
}
/** A stone or a panel standing out of a wall that faces the viewer: `out` proud of it, its edges sloped by `b`. Only what shows. */
function stud(at: P3, w: number, h: number, out: number, b: number): Solid {
  const s = block([at[0], at[1], at[2] + out / 2], [w, h, out / 2], { skip: 'b', grid: 99 }), m = s.mesh;
  // the front face pulled in, and each side with it
  for (let i = 0; i < m.pos.length; i += 3) {
    const x = (m.pos[i] ?? 0) - at[0], y = (m.pos[i + 1] ?? 0) - at[1], z = (m.pos[i + 2] ?? 0) - at[2];
    if (z > out / 2) { m.pos[i] = at[0] + Math.sign(x) * (Math.abs(x) - b); m.pos[i + 1] = at[1] + Math.sign(y) * (Math.abs(y) - b); }
    const nx = m.nrm[i] ?? 0, ny = m.nrm[i + 1] ?? 0; if (Math.abs(nx) + Math.abs(ny) > 0.5) { m.nrm[i] = nx * 0.75; m.nrm[i + 1] = ny * 0.75; m.nrm[i + 2] = 0.66; }
  }
  return s;
}
/** Half of a ring of wedges: the stones over an arch, inner half width `r0`, outer `r1`. */
function arch(x: number, y: number, r0: number, r1: number, n: number, z: number, out: number): Solid[] {
  return Array.from({ length: n }, (_, i) => {
    const a = Math.PI * (1 - i / n) - 0.02, b = Math.PI * (1 - (i + 1) / n) + 0.02, p = (r: number, t: number): P2 => [x + r * Math.cos(t), y + r * Math.sin(t)];
    return prism([p(r0, a), p(r0, b), p(r1, b), p(r1, a)], z, z + out * (i % 2 ? 1 : 1.25), { skip: 'b' });
  });
}
const archOutline = (w: number, h: number): P2[] => [[-w, 0], [w, 0], ...Array.from({ length: 9 }, (_, i): P2 => { const t = Math.PI * i / 8; return [w * Math.cos(t), h - w + w * Math.sin(t)]; })];
/** A window: its glass (lit from inside at night), its frame and its bars, and a sill. */
function window_(f: Sculpt, wall: Wall, x: number, y: number, w: number, h: number, o: { frame?: string; arched?: boolean; box?: boolean; shutters?: string } = {}): void {
  const frame = o.frame ?? 'beam', put = (list: Solid[], paint: string, ink = 'window'): void => { f.put('root', paint, list.map(s => onWall(wall, s)), ink); };
  if (o.arched) {
    put([prism(archOutline(w, h * 2).map(([a, b]) => [a + x, b + y - h] as const), -0.2, 0.9, { skip: 'bd' })], 'glass', 'pane');
    put([...arch(x, y + h - w, w - 0.4, w + 2.6, 7, 0, 2.4), block([x - w - 1.1, y - w / 2, 1.2], [1.5, h - w / 2, 1.2], { skip: 'b' }), block([x + w + 1.1, y - w / 2, 1.2], [1.5, h - w / 2, 1.2], { skip: 'b' })], frame);
  } else {
    put([block([x, y, 0.3], [w, h, 0.6], { skip: 'b' })], 'glass', 'pane');
    put([block([x - w - 0.9, y, 1.1], [1.5, h + 2, 1.3], { skip: 'b' }), block([x + w + 0.9, y, 1.1], [1.5, h + 2, 1.3], { skip: 'b' }), block([x, y + h + 1, 1.2], [w + 3, 1.6, 1.6], { skip: 'b' })], frame);
  }
  put([block([x, y, 1], [0.65, h, 0.7], { skip: 'b' }), block([x, y + (o.arched ? -1 : 0.6), 1], [w, 0.65, 0.7], { skip: 'b' })], frame);
  put([block([x, y - h - 1.2, 1.9], [w + 3.2, 1.3, 2.5], { skip: 'b', bevel: 0.5 })], frame, 'sill');
  if (o.shutters) for (const s of [-1, 1]) put([block([x + s * (w + 5.8), y, 0.9], [3.6, h + 0.6, 0.9], { skip: 'b', bevel: 0.4 }), block([x + s * (w + 5.8), y + h * 0.5, 1.9], [2.8, 0.7, 0.4], { skip: 'b' }), block([x + s * (w + 5.8), y - h * 0.5, 1.9], [2.8, 0.7, 0.4], { skip: 'b' })], o.shutters, 'shutter');
  if (o.box) {
    put([block([x, y - h - 4, 3.2], [w + 1.8, 2.2, 2.4], { skip: 'b', bevel: 0.4 })], frame, 'box');
    const r = dice(x * 7 + y), c = [Math.sin(wall.turn * RAD), Math.cos(wall.turn * RAD)] as const;
    const spot = (u: number, v: number, out: number): P3 => [wall.at[0] + u * c[1] + out * c[0], wall.at[1] + v, wall.at[2] - u * c[0] + out * c[1]];
    const leaf: Shape[] = [], bloom: Shape[] = [];
    for (let i = 0; i < 6; i++) { const u = x - w + i * w * 2 / 5, v = y - h - 1 + r(-0.5, 0.8); leaf.push(ell(spot(u, v, 3.6), [2.2, 1.9, 2.1])); if (i % 2 === 0 || r() < 0.4) bloom.push(ell(spot(u + r(-0.7, 0.7), v + 1.6, 4.6), [1.35, 1.25, 1.35])); }
    f.on('root', 'leaf', leaf, { k: 0.8, cell: 1.1, ink: 'plants' }).on('root', 'bloom', bloom, { k: 0, cell: 0.8, ink: 'plants' });
  }
}
/** A door of planks under an arch or a lintel, with its hinges and its knob. */
function door(f: Sculpt, wall: Wall, x: number, w: number, h: number, o: { arched?: boolean; paint?: string; frame?: string; twin?: boolean } = {}): void {
  const put = (list: Solid[], paint: string, ink: string): void => { f.put('root', paint, list.map(s => onWall(wall, s)), ink); }, n = Math.round(w / 2.4), paint = o.paint ?? 'door';
  put(Array.from({ length: n }, (_, i) => { const W = 2 * w / n, u = -w + (i + 0.5) * W, top = o.arched ? h - w + Math.sqrt(Math.max(0, w * w - Math.max(0, Math.abs(u) - W / 2) ** 2)) : h; return stud([x + u, top / 2, 0], W / 2 - 0.2, top / 2, 1.2, 0.4); }), paint, 'door');
  put([-1, 1].map(s => block([x + s * (w + 1.6), (o.arched ? h - w : h) / 2, 1.3], [2, (o.arched ? h - w : h) / 2, 1.9], { skip: 'bd', bevel: 0.5 })), o.frame ?? 'beam', 'jamb');
  if (o.arched) put(arch(x, h - w, w - 0.4, w + 4, 7, 0, 2.8), o.frame ?? 'beam', 'jamb'); else put([block([x, h + 1.6, 1.5], [w + 5, 2.4, 2.3], { skip: 'b', bevel: 0.6 })], o.frame ?? 'beam', 'jamb');
  const straps = o.twin ? [-1, 1] : [-1];
  put(straps.flatMap(s => [0.24, 0.66].map(k => block([x + s * w * 0.45, h * k, 1.7], [w * (o.twin ? 0.42 : 0.5), 0.9, 0.5], { skip: 'b' }))), 'iron', 'iron');
  const c = [Math.sin(wall.turn * RAD), Math.cos(wall.turn * RAD)] as const, u = x + (o.twin ? 2 : w * 0.62);
  f.on('root', 'gold', [ell([wall.at[0] + u * c[1] + 2.4 * c[0], wall.at[1] + h * 0.44, wall.at[2] - u * c[0] + 2.4 * c[1]], [1.3, 1.3, 1.3])], { cell: 0.6 });
}
/** Beams laid on a wall, each from (x0, y0) to (x1, y1), `r` half as wide. */
const beams = (f: Sculpt, wall: Wall, list: ReadonlyArray<readonly [number, number, number, number]>, r = 2.1, out = 1.5, paint = 'beam'): void => {
  f.put('root', paint, list.map(([a, b, c, d]) => onWall(wall, block([(a + c) / 2, (b + d) / 2, out / 2], [Math.hypot(c - a, d - b) / 2, r, out / 2 + 0.2], { turn: [0, 0, Math.atan2(d - b, c - a) / RAD], skip: 'b', grid: 40 }))), 'beam');
};
/** A stack of bricks with pots on it. */
function chimney(f: Sculpt, at: P3, w: number, h: number, paints: readonly [string, string], pots = 2, seed = 3): void {
  const r = dice(seed), n = Math.round(h / 6), core: Solid[] = [], one: Solid[] = [], two: Solid[] = [];
  core.push(block([at[0], at[1] + h / 2, at[2]], [w - 0.8, h / 2, w - 0.8], { skip: 'd' }));
  for (let i = 0; i < n; i++) for (const t of [0, 90, 180, 270]) for (const s of i % 2 ? [-1, 1] : [-1, 0, 1]) {
    const W = i % 2 ? w / 2 : w / 3; (r() < 0.3 ? two : one).push(onWall({ at: [at[0] + Math.sin(t * RAD) * (w - 0.8), at[1], at[2] + Math.cos(t * RAD) * (w - 0.8)], turn: t }, stud([s * W * (i % 2 ? 1 : 2), (i + 0.5) * h / n, 0], W - 0.3, h / n / 2 - 0.3, 1, 0.4)));
  }
  one.push(block([at[0], at[1] + h + 1.4, at[2]], [w + 2, 2, w + 2], { bevel: 0.7 }));
  f.put('root', paints[1], core, 'stack').put('root', paints[0], one, 'stack').put('root', paints[1], two, 'stack');
  f.put('root', 'pot', Array.from({ length: pots }, (_, i) => lathe([[2.9, 0], [2.4, 5], [3.3, 6], [3.3, 7.4], [2, 7.4], [1.8, 4]], { at: [at[0] + (i - (pots - 1) / 2) * 7, at[1] + h + 3, at[2]], sides: 10 })), 'pot');
}
/** A lantern hanging from a bracket, its lamp at `at`. */
function hanging(f: Sculpt, at: P3, reach: number): void {
  f.put('root', 'iron', [block([at[0], at[1] + 7.5, at[2] - reach / 2], [0.7, 0.7, reach / 2]), block([at[0], at[1] + 5.6, at[2]], [0.4, 1.8, 0.4]), lathe([[3.4, 3], [0.8, 5.4]], { at, sides: 6 }), lathe([[0.01, -4.4], [2.7, -4], [2.7, -3], [0.01, -3]], { at, sides: 6 }), ...[0, 60, 120, 180, 240, 300].map(t => block([at[0] + Math.sin(t * RAD) * 2.6, at[1], at[2] + Math.cos(t * RAD) * 2.6], [0.35, 3.2, 0.35]))], 'lantern');
  f.put('root', 'glass', [lathe([[2, -3], [2.3, 0], [2, 3]], { at, sides: 6 })], 'flame');
}
/** A tuft of leaves and blossom at the foot of a wall. */
function shrub(f: Sculpt, x: number, z: number, r: number, seed: number, bloom = 'bloom'): void {
  const d = dice(seed), leaves = Array.from({ length: 5 }, (_, i) => ell([x + (i - 2) * r * 0.55 + d(-1, 1), r * d(0.45, 0.75), z + d(-1, 1.4)], [r * 0.62, r * 0.6, r * 0.6]));
  f.on('root', 'leaf', leaves, { k: 1.4, cell: 1.5, ink: `shrub${seed}` });
  f.on('root', bloom, Array.from({ length: 5 }, () => ell([x + d(-1.1, 1.1) * r, r * d(0.8, 1.15), z + r * d(0.3, 0.6)], [1.25, 1.2, 1.25])), { k: 0, cell: 0.8, ink: `shrub${seed}` });
}

// ---- the buildings --------------------------------------------------------------------------------------------------

function inn(): Sculpt {
  const f = thing('inn', 170, { wall: CREAM, beam: OAK, roof: ['#e06a56', '#b23f42', '#6d2541'], roof2: ['#d05a4e', '#9d3540', '#5f203e'], roof3: ['#ee7f62', '#c24c47', '#7a2b43'], stone: STONE, stone2: STONE2, brick: BRICK, brick2: ['#c4644e', '#963e3b', '#5f2636'], pot: ['#e88a5e', '#c05f45', '#7d3a3d'], glass: GLASS, door: ['#a5663a', '#77432a', '#4a2828'], iron: IRON, gold: GOLD, leaf: LEAF, bloom: ['#ffd6e4', '#f288a8', '#b04e7e'] });
  const W = 184, H = 96, D = 94, P = 142, r = dice(11), over = 3;
  // two floors, the upper one standing out over the lower
  f.put('root', 'wall', [block([0, 22, -D / 2], [W / 2, 22, D / 2], { skip: 'd' })], 'wall');
  f.put('root', 'wall', [move(prism([[-D / 2 - over, 44], [D / 2 + over, 44], [D / 2 + over, H], [0, P], [-D / 2 - over, H]], -W / 2 - over, W / 2 + over), [0, 0, -D / 2], [0, 90, 0])], 'wall');
  const front: Wall = { at: [0, 0, 0], turn: 0 }, back: Wall = { at: [0, 0, -D], turn: 180 }, right: Wall = { at: [W / 2, 0, -D / 2], turn: 90 }, left: Wall = { at: [-W / 2, 0, -D / 2], turn: 270 };
  const up = (w: Wall): Wall => ({ turn: w.turn, at: [w.at[0] + Math.sin(w.turn * RAD) * over, 0, w.at[2] + Math.cos(w.turn * RAD) * over] });
  for (const [w, L] of [[front, W], [back, W], [right, D], [left, D]] as const) {
    stones(f, ['stone', 'stone2'], w, r, { w: L + 2.4, h: 14, row: 7, out: 2 });
    const u = up(w), h = L / 2 + over, n = L > 150 ? [-0.5, 0.5] : [0];
    beams(f, w, [[-L / 2 + 1, 28, L / 2 - 1, 28], ...[-1, 1].map(s => [s * (L / 2 - 1.8), 14, s * (L / 2 - 1.8), 44] as const)]);
    f.put('root', 'beam', [onWall(u, block([0, 44, 0.4], [h + 0.8, 3, 2.2], { bevel: 0.6, skip: 'b' }))], 'jetty');
    beams(f, u, [[-h, H - 2, h, H - 2], ...[-1, 1].map(s => [s * (h - 2), 46, s * (h - 2), H] as const), ...n.map(k => [k * L * 0.62, 46, k * L * 0.62, H] as const), ...[-1, 1].map(s => [s * (h - 4), 48, s * (h - 21), H - 4] as const)]);
    if (L < 150) beams(f, u, [[-h * 0.62, H + 22, h * 0.62, H + 22], [0, H, 0, P - 4], [-h * 0.55, H, -4, H + 21], [h * 0.55, H, 4, H + 21]]);
  }
  for (const s of [-1, 1]) {
    window_(f, front, s * 60, 28, 10, 8.6, { box: true }); window_(f, up(front), s * 57, 69, 10, 10, { shutters: 'roof' });
    window_(f, back, s * 48, 28, 9, 8); window_(f, up(back), s * 48, 67, 9, 9);
    window_(f, right, s * 28, 28, 8, 8); window_(f, left, s * 28, 28, 8, 8); window_(f, up(right), s * 26, 66, 7, 8); window_(f, up(left), s * 26, 66, 7, 8);
  }
  gableRoof(f, ['roof', 'roof2', 'roof3'], 'beam', { w: D + over * 2, h: H, peak: P, z0: W / 2 + 11, z1: -W / 2 - 11, eave: 7, at: [0, 0, -D / 2], turn: 90 }, { seed: 5 });
  // the porch: a gable of its own over the door
  const g: Gable = { w: 58, h: 68, peak: 106, z0: 8, z1: -30, eave: 6 };
  f.put('root', 'wall', [gableWalls(g)], 'porch');
  gableRoof(f, ['roof', 'roof2', 'roof3'], 'beam', { ...g, z0: 17 }, { seed: 9 });
  const pf: Wall = { at: [0, 0, 8], turn: 0 };
  stones(f, ['stone', 'stone2'], pf, r, { w: 60, h: 14, row: 7, out: 1.8, keep: x => Math.abs(x) > 16 });
  beams(f, pf, [[-27, 14, -27, 67], [27, 14, 27, 67], [-28, 67, 28, 67], [-20, 68, 0, 95], [20, 68, 0, 95]]);
  door(f, pf, 0, 12.5, 48, { arched: true });
  window_(f, pf, 0, 79, 5, 6, { arched: true });
  hanging(f, [-20.5, 46, 14], 6);
  // the inn's own sign, a mug on a board, beside the door
  f.put('root', 'gold', [move(prism([[-4, -5], [4, -5], [4, 4], [-4, 4]], 0, 1), [20.5, 42, 9.4])], 'plaque').put('root', 'stone', [block([0, 1.4, 15], [17, 1.6, 7], { bevel: 0.8 }), block([0, 3.6, 12.5], [14, 1.4, 4.5], { bevel: 0.7 })], 'step');
  chimney(f, [-72, 106, -D / 2 - 8], 10, 46, ['brick', 'brick2'], 2, 3); chimney(f, [72, 106, -D / 2 - 8], 10, 46, ['brick', 'brick2'], 2, 4);
  shrub(f, -44, 4, 7, 21); shrub(f, 44, 4, 7, 22); shrub(f, -82, 4, 6, 23); shrub(f, 82, 4, 6, 24);
  return f;
}

/** A roof of thatch: thick, soft, in layers, over a gable whose ridge runs left to right. */
function thatch(f: Sculpt, w: number, d: number, h: number, peak: number, at: P3, seed: number, eave = 12, ink = 'thatch'): void {
  const run = d / 2 + eave, k = (peak - h) / (d / 2), a = Math.atan(k) / RAD, L = run * Math.hypot(1, k), wave = lumps(3.1, seed);
  for (const [paint, from, to, thick, wide] of [['straw', 0, 1, 5.2, 0], ['straw2', 0.36, 1, 7.2, -3], ['straw', 0.7, 1.02, 9, -6]] as const) {
    const list = [-1, 1].map(s => {
      const m = (from + to) / 2, y = peak - run * k + run * k * m, z = s * run * (1 - m);
      return rough(box([at[0], at[1] + y, at[2] + z], [w / 2 + wide, thick, (to - from) * L / 2 + 2], 3.6, [s * a, 0, 0]), 1.4, (x, yy, zz) => wave(x * 0.7, yy * 0.35, zz * 0.35) * 0.9);
    });
    f.on('root', paint, list, { k: 5, cell: 3.7, ink: `${ink}${from}` });
  }
  f.on('root', 'rope', [rough(cap([at[0] - w / 2 - 1, at[1] + peak + 5, at[2]], [at[0] + w / 2 + 1, at[1] + peak + 5, at[2]], 6.4), 1, (x) => Math.abs(((x + 400) / 11) % 1 - 0.5) * 2.4 - 0.6)], { cell: 2.2, ink: `${ink}r` });
}
function cottage(): Sculpt {
  const f = thing('cottage', 140, { wall: ['#fff7e4', '#f5e2bd', '#c9a18f'], beam: OAK, straw: ['#f5c95e', '#dca03e', '#985f35'], straw2: ['#eebc50', '#cf9238', '#8b5532'], rope: ['#d69c46', '#bf8439', '#7c4d32'], stone: STONE, stone2: STONE2, pot: ['#e88a5e', '#c05f45', '#7d3a3d'], glass: GLASS, door: ['#7fb089', '#4a8069', '#2c5355'], iron: IRON, gold: GOLD, leaf: LEAF, bloom: ['#fff2ff', '#c9a0ee', '#7d5bb4'] });
  const W = 146, D = 82, H = 66, P = 112, r = dice(31), front: Wall = { at: [0, 0, 0], turn: 0 }, back: Wall = { at: [0, 0, -D], turn: 180 }, right: Wall = { at: [W / 2, 0, -D / 2], turn: 90 }, left: Wall = { at: [-W / 2, 0, -D / 2], turn: 270 };
  f.put('root', 'wall', [move(prism([[-D / 2, 0], [D / 2, 0], [D / 2, H], [0, P], [-D / 2, H]], -W / 2, W / 2, { skip: 'd' }), [0, 0, -D / 2], [0, 90, 0])], 'wall');
  for (const [w, L] of [[front, W], [back, W], [right, D], [left, D]] as const) {
    stones(f, ['stone', 'stone2'], w, r, { w: L + 2.4, h: 13, row: 6.5, out: 1.8 });
    // corners built up in stone, and a few set loose in the plaster
    for (const s of [-1, 1]) stones(f, ['stone', 'stone2'], w, r, { x: s * (L / 2 - 5), y: 13, w: 12, h: 34, row: 7, wide: 9, out: 1.5, keep: () => r() < 0.75 });
    window_(f, w, (L > 120 ? -1 : 0) * 47, 30, 8, 10, { arched: true, box: w === front }); if (L > 120) window_(f, w, 47, 30, 8, 10, { arched: true, box: w === front });
  }
  thatch(f, W + 22, D, H + 1, P, [0, 0, -D / 2], 4, 9);
  // the porch under its own thatch
  const g: Gable = { w: 44, h: 56, peak: 86, z0: 7, z1: -30, eave: 0 };
  f.put('root', 'wall', [gableWalls(g)], 'porch');
  const wave = lumps(3, 8);
  f.on('root', 'straw2', [-1, 1].map(s => rough(box([s * 15.5, 77, -6], [24, 4.8, 23], 3.2, [0, 0, -s * 40]), 1.4, (x, y, z) => wave(x * 0.5, y * 0.5, z * 1.7) * 0.9)), { k: 4, cell: 2.6, ink: 'porchroof' });
  f.on('root', 'rope', [rough(cap([0, 96, 17], [0, 96, -28], 4.4), 1, (_x, _y, z) => Math.abs(((z + 400) / 9) % 1 - 0.5) * 2 - 0.5)], { cell: 1.9, ink: 'porchr' });
  const pf: Wall = { at: [0, 0, 7], turn: 0 };
  beams(f, pf, [[-20.6, 0, -20.6, 56], [20.6, 0, 20.6, 56], [-20, 57, 0, 84], [20, 57, 0, 84]], 2.2, 2);
  door(f, pf, 0, 11.5, 44, { arched: true }); window_(f, pf, 0, 64, 4.4, 5.4, { arched: true });
  f.put('root', 'stone', [block([0, 1.3, 13], [15, 1.5, 6], { bevel: 0.8 })], 'step');
  chimney(f, [56, 84, -D / 2 - 12], 11, 40, ['stone', 'stone2'], 1, 7);
  shrub(f, -30, 4, 7, 41); shrub(f, 31, 4, 7, 42); shrub(f, -66, 4, 6, 43); shrub(f, 66, 4, 7, 44);
  // roses up the corner of the porch
  const d = dice(77), up = Array.from({ length: 13 }, (_, i): P3 => [23.5 + Math.sin(i * 0.8) * 2, 5 + i * 4, 6.5]);
  f.on('root', 'leaf', up.map(p => ell(p, [3.1, 2.9, 2.6])), { k: 1.6, cell: 1.4, ink: 'vine' }).on('root', 'bloom', up.filter((_, i) => i % 2 === 1).map(p => ell([p[0] + d(-1.5, 1.5), p[1] + d(-1, 1), p[2] + 2.5], [1.6, 1.5, 1.4])), { k: 0, cell: 0.8, ink: 'vine' });
  return f;
}

function smithy(): Sculpt {
  const f = thing('smithy', 175, { wall: ['#a9acc0', '#7b7e97', '#51536f'], stone: STONE, stone2: STONE2, beam: ['#9c6539', '#6d402a', '#432728'], roof: ['#66709c', '#424b78', '#292c54'], roof2: ['#5a648f', '#39416c', '#24274b'], roof3: ['#7681ab', '#4e5887', '#30345f'], pot: IRON, glass: ['#ffe8a0', '#ff9f43', '#6e8fb8', 0.9], door: ['#9a5f38', '#6c3d28', '#432427'], iron: IRON, gold: GOLD, leaf: LEAF, bloom: GOLD });
  const W = 184, D = 112, H = 74, P = 142, r = dice(51), front: Wall = { at: [0, 0, 0], turn: 0 }, back: Wall = { at: [0, 0, -D], turn: 180 }, right: Wall = { at: [W / 2, 0, -D / 2], turn: 90 }, left: Wall = { at: [-W / 2, 0, -D / 2], turn: 270 };
  const g: Gable = { w: W, h: H, peak: P, z0: 0, z1: -D, eave: 10 };
  f.put('root', 'wall', [gableWalls(g)], 'wall');
  const under = (y: number): number => (W / 2) * (1 - Math.max(0, y - H) / (P - H));
  for (const w of [front, back]) stones(f, ['stone', 'stone2'], w, r, { w: W + 2, h: H + 8, row: 9.5, wide: 17, keep: (x, y) => Math.abs(x) < under(y + 5) - 6 && !(w === front && Math.abs(x) < 30 && y < 58) && !(Math.abs(Math.abs(x) - 62) < 15 && Math.abs(y - 38) < 13) });
  for (const w of [right, left]) stones(f, ['stone', 'stone2'], w, r, { w: D + 2, h: H - 4, row: 9.5, wide: 17, keep: (x, y) => !(Math.abs(x) < 15 && Math.abs(y - 38) < 13) });
  for (const w of [front, back]) { for (const s of [-1, 1]) window_(f, w, s * 62, 38, 9, 8); beams(f, w, [[-W / 2 + 24, H + 11, W / 2 - 24, H + 11], [-46, H + 12, 0, P - 6], [46, H + 12, 0, P - 6], [0, H + 12, 0, P - 6]], 2.9, 2.6); }
  window_(f, right, 0, 38, 10, 8); window_(f, left, 0, 38, 10, 8);
  gableRoof(f, ['roof', 'roof2', 'roof3'], 'beam', { ...g, z0: 13, z1: -D - 9 }, { row: 15, wide: 20, thick: 1.9, seed: 21 });
  door(f, front, 0, 23, 52, { twin: true }); door(f, back, 0, 10, 46);
  // posts that carry the eave over the doors, on blocks of stone
  for (const s of [-1, 1]) {
    f.put('root', 'beam', [block([s * 34, 39, 7], [3.6, 34, 3.6], { bevel: 0.9 }), block([s * 26, 66, 7], [2.2, 11, 2.2], { turn: [0, 0, s * 46], bevel: 0.6 })], 'post').put('root', 'stone', [block([s * 34, 3.6, 7], [5.6, 4, 5.6], { bevel: 1.4 })], 'post');
  }
  f.put('root', 'beam', [block([0, 75, 7], [46, 3.6, 3.8], { bevel: 0.9 })], 'lintel');
  hanging(f, [0, 94, 13], 9);
  f.put('root', 'gold', [move(prism([[-8, -3], [-3, -6], [8, -6], [6, -2], [10, 3], [-6, 3], [-12, 1]], 0, 1.6), [0, 112, 3])], 'anvil');
  chimney(f, [52, 96, -D + 30], 14, 62, ['stone', 'stone2'], 1, 13);
  return f;
}

function farmhouse(): Sculpt {
  const f = thing('farmhouse', 160, { wall: ['#c08350', '#95592f', '#5e3530'], plank: ['#cf9159', '#a06436', '#673a32'], beam: ['#8e5a38', '#643a28', '#3f2428'], pale: ['#f3dcb4', '#d3ab79', '#91685a'], roof: ['#f0964a', '#cf722f', '#8a4032'], roof2: ['#e4863f', '#bd6229', '#7a362e'], roof3: ['#f8a85c', '#db833c', '#9a4c35'], stone: STONE, stone2: STONE2, glass: GLASS, door: ['#b9774a', '#85492d', '#532d2b'], iron: IRON, pot: IRON, gold: GOLD, leaf: LEAF, bloom: ['#fff3a8', '#ffcf47', '#d0822e'] });
  const W = 164, D = 100, H = 66, P = 134, r = dice(61), front: Wall = { at: [0, 0, 0], turn: 0 }, back: Wall = { at: [0, 0, -D], turn: 180 }, right: Wall = { at: [W / 2, 0, -D / 2], turn: 90 }, left: Wall = { at: [-W / 2, 0, -D / 2], turn: 270 };
  const g: Gable = { w: W, h: H, peak: P, z0: 0, z1: -D, eave: 9 };
  f.put('root', 'wall', [gableWalls(g)], 'wall');
  // upright planks, some paler than others
  const planks = (w: Wall, L: number, top: (x: number) => number): void => {
    const n = Math.round(L / 8.4), one: Solid[] = [], two: Solid[] = [];
    for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * L / n, h = top(x) - 9; (r() < 0.45 ? one : two).push(onWall(w, stud([x, 9 + h / 2, 0], L / n / 2 - 0.35, h / 2, 1.1 + r(0, 0.5), 0.4))); }
    f.put('root', 'wall', one, 'planks').put('root', 'plank', two, 'planks');
  };
  for (const w of [front, back]) planks(w, W - 2, x => H + (P - H) * (1 - (Math.abs(x) + 4) / (W / 2)));
  for (const w of [right, left]) planks(w, D - 2, () => H);
  for (const [w, L] of [[front, W], [back, W], [right, D], [left, D]] as const) stones(f, ['stone', 'stone2'], w, r, { w: L + 3, h: 10, row: 10, out: 2.6 });
  for (const w of [front, back]) {
    beams(f, w, [[-W / 2 + 3, H + 2, W / 2 - 3, H + 2], [-W / 2 + 2.6, 9, -W / 2 + 2.6, H], [W / 2 - 2.6, 9, W / 2 - 2.6, H]], 2.8, 2.8, 'pale');
    for (const s of [-1, 1]) window_(f, w, s * 52, 34, 9, 8.6, { frame: 'pale', box: w === front });
    window_(f, w, 0, 86, 8, 8, { frame: 'pale', shutters: 'pale' });
  }
  window_(f, right, 0, 34, 9, 8.6, { frame: 'pale' }); window_(f, left, 0, 34, 9, 8.6, { frame: 'pale' });
  gableRoof(f, ['roof', 'roof2', 'roof3'], 'pale', { ...g, z0: 11, z1: -D - 9 }, { row: 13, wide: 17, seed: 33 });
  door(f, front, 0, 20, 54, { arched: true, twin: true, frame: 'pale' }); door(f, back, 0, 11, 46, { frame: 'pale' });
  f.put('root', 'iron', [lathe([[5, 0], [5, 40], [6.6, 41], [6.6, 43.5], [5, 44.5]], { at: [48, 82, -44], sides: 14 }), lathe([[8.4, 49], [0.6, 55]], { at: [48, 82, -44], sides: 14 }), ...[0, 120, 240].map(t => block([48 + Math.sin(t * RAD) * 4.4, 129, -44 + Math.cos(t * RAD) * 4.4], [0.6, 4, 0.6]))], 'flue');
  shrub(f, -30, 4, 7, 61); shrub(f, 30, 4, 7, 62); shrub(f, 74, 4, 6, 63);
  return f;
}

function tower(): Sculpt {
  const f = thing('tower', 300, { wall: ['#fff3d6', '#ecd9ae', '#b3928a'], stone: ['#fff8e2', '#f3e2ba', '#bd9c90'], stone2: ['#f9ebc6', '#e2cb9c', '#a78580'], beam: OAK, roof: ['#5f8fe0', '#3459a8', '#222f6e'], roof2: ['#5383d4', '#2c4d98', '#1d2962'], roof3: ['#74a3ee', '#4069ba', '#29397c'], glass: ['#e9f7ff', '#8fd6ff', '#6a93c9', 0.9], door: ['#a5663a', '#77432a', '#4a2828'], iron: IRON, gold: GOLD, leaf: LEAF, bloom: ['#fff2ff', '#c9a0ee', '#7d5bb4'] });
  const R = 62, Z = -R + 2, r = dice(71), H = 200, at = (t: number, rad: number, y: number): Wall => ({ at: [Math.sin(t) * rad, y, Z + Math.cos(t) * rad], turn: t / RAD });
  const wide = (y: number): number => R + 5 - 12 * Math.min(1, y / 120);
  f.put('root', 'wall', [lathe([0, 12, 30, 60, 90, 120, 150, 178].map(y => [wide(y), y] as const), { at: [0, 0, Z], sides: 40 }), lathe([[55, 178], [66, 190], [66, 214], [58, 214]], { at: [0, 0, Z], sides: 40 })], 'wall');
  // courses of stone, most of them only hinted at
  const one: Solid[] = [], two: Solid[] = [], n = 17, rows = 16;
  for (let i = 0; i < rows; i++) for (let k = 0; k < n; k++) {
    if (r() < 0.42 && i > 1) continue;
    const y = 5 + i * 11, t = (k + (i % 2) / 2) * Math.PI * 2 / n, near = Math.abs(((t + Math.PI) % (Math.PI * 2)) - Math.PI);
    if (near < 0.36 && y < 62) continue;
    (r() < 0.4 ? two : one).push(onWall(at(t, wide(y) - 1.4, 0), stud([0, y, 0], wide(y) * Math.PI / n - 0.7, 4.9, 2.6, 0.7)));
  }
  f.put('root', 'stone', one, 'stones').put('root', 'stone2', two, 'stones');
  const winds: Array<readonly [number, number]> = [[0, 92], [0, 142], [1.75, 70], [-1.75, 110], [Math.PI, 80], [2.4, 140], [-2.4, 150], [0.9, 120], [-0.9, 122]];
  for (const [t, y] of winds) window_(f, at(t, wide(y) + 0.4, 0), 0, y, 6, 11, { arched: true, frame: 'stone' });
  const f0 = at(0, wide(0) - 0.6, 0);
  door(f, f0, 0, 13, 48, { arched: true, frame: 'stone' });
  f.put('root', 'stone', [block([0, 1.6, 9], [20, 1.8, 8], { bevel: 1 }), block([0, 4.4, 5], [16, 1.6, 5], { bevel: 0.9 })], 'step');
  // the crown of the wall: corbels under it, merlons on it
  f.put('root', 'stone', Array.from({ length: 20 }, (_, i) => onWall(at(i * Math.PI / 10, 58, 0), block([0, 183, 3], [3, 6, 5], { turn: [28, 0, 0], bevel: 0.8 }))), 'corbels');
  f.put('root', 'stone', Array.from({ length: 14 }, (_, i) => onWall(at((i + 0.5) * Math.PI / 7, 62.5, 0), block([0, 221, 0], [8.4, 8.5, 5], { bevel: 1.2 }))), 'merlons');
  f.put('root', 'stone2', [lathe([[67.2, 208], [68.4, 210], [68.4, 213], [67.2, 215]], { at: [0, 0, Z], sides: 40 })], 'band');
  // the roof: rings of slates up a cone, a little hollow in its slope
  const cone = (y: number): number => 57 * (1 - y / 92) ** 1.12 + 0.4, piles: Record<string, Solid[]> = { roof: [], roof2: [], roof3: [] };
  f.put('root', 'roof2', [lathe([0, 15, 30, 45, 60, 75, 91].map(y => [cone(y), 212 + y] as const), { at: [0, 0, Z], sides: 32 })], 'roof');
  for (let i = 0; i < 9; i++) {
    const y = i * 10, a = cone(y), b = cone(Math.min(91, y + 11.5)), c = Math.max(7, Math.round(a * 2 * Math.PI / 15));
    for (let k = 0; k < c; k++) {
      const t = (k + (i % 2) / 2) * Math.PI * 2 / c, w0 = a * Math.PI / c - 0.4, w1 = Math.max(0.5, b * Math.PI / c - 0.2), lean = Math.atan2(a - b, 11.5) / RAD, L = Math.hypot(a - b, 11.5), roll = r();
      piles[roll < 0.14 ? 'roof2' : roll < 0.26 ? 'roof3' : 'roof']?.push(onWall(at(t, a + 1.6, 212 + y - 0.8), prism([[-w0, 0], [w0, 0], [w1, L], [-w1, L]], -1.5, 1.3, { turn: [-lean + 4, 0, 0], skip: 'b', grid: 99 })));
    }
  }
  for (const [p, list] of Object.entries(piles)) f.put('root', p, list, 'roof');
  f.put('root', 'gold', [lathe([[3.4, 0], [2, 4], [4, 7], [4, 9], [1.2, 12], [0.9, 24], [0.1, 30]], { at: [0, 301, Z], sides: 12 })], 'finial');
  // ivy up the left side
  const d = dice(78), ivy = Array.from({ length: 34 }, (_, i): P3 => { const t = -0.75 - 0.35 * Math.sin(i * 0.35) + d(-0.22, 0.22) * (1 - i / 44), y = 4 + i * 3.6, q = wide(y) + 1.6; return [Math.sin(t) * q, y, Z + Math.cos(t) * q]; });
  f.on('root', 'leaf', ivy.map((p, i) => ell(p, [5 - i * 0.07, 4.6 - i * 0.06, 4 - i * 0.05])), { k: 2, cell: 1.9, ink: 'vine' });
  shrub(f, -36, 0, 8, 71); shrub(f, 36, 0, 8, 72);
  return f;
}

// ---- the square -----------------------------------------------------------------------------------------------------

function well(): Sculpt {
  const f = thing('well', 74, { stone: STONE, stone2: STONE2, wall: ['#8b8ea4', '#666983', '#44465f'], water: ['#bdf0ff', '#4fa8dc', '#2f63a8'], beam: OAK, roof: ['#e06a56', '#b23f42', '#6d2541'], roof2: ['#d05a4e', '#9d3540', '#5f203e'], roof3: ['#ee7f62', '#c24c47', '#7a2b43'], rope: ['#e8c98d', '#bd9259', '#7c5642'], iron: IRON });
  const r = dice(81), Z = -13, one: Solid[] = [], two: Solid[] = [];
  f.put('root', 'wall', [lathe([[21, 0], [20, 19], [15, 19], [15, 6]], { at: [0, 0, Z], sides: 28 })], 'wall').put('root', 'water', [lathe([[15.5, 9], [0.01, 9]], { at: [0, 0, Z], sides: 20 })], 'water');
  for (let i = 0; i < 3; i++) for (let k = 0; k < 13; k++) { const t = (k + (i % 2) / 2) * Math.PI * 2 / 13; (r() < 0.35 ? two : one).push(onWall({ at: [Math.sin(t) * 19.6, 0, Z + Math.cos(t) * 19.6], turn: t / RAD }, stud([0, 3.3 + i * 6.3, 0], 4.5, 2.8, 2.6, 0.9))); }
  for (let k = 0; k < 11; k++) { const t = k * Math.PI * 2 / 11; one.push(onWall({ at: [Math.sin(t) * 18.6, 0, Z + Math.cos(t) * 18.6], turn: t / RAD }, block([0, 20.8, 0], [5, 2.3, 4.2], { bevel: 1 }))); }
  f.put('root', 'stone', one, 'stones').put('root', 'stone2', two, 'stones');
  f.put('root', 'beam', [...[-1, 1].map(s => block([s * 17.5, 39, Z], [2.2, 20, 2.4], { bevel: 0.6 })), prism(Array.from({ length: 8 }, (_, i): P2 => [2 * Math.cos((i + 0.5) * Math.PI / 4), 2 * Math.sin((i + 0.5) * Math.PI / 4)]), -21, 21, { at: [0, 44, Z], turn: [0, 90, 0] })], 'frame');
  gableRoof(f, ['roof', 'roof2', 'roof3'], 'beam', { w: 28, h: 56, peak: 70, z0: 24, z1: -24, eave: 5, at: [0, 0, Z], turn: 90 }, { row: 7, wide: 9, thick: 1.1, seed: 4 });
  f.on('root', 'rope', [cap([0, 44, Z], [0, 32, Z], 0.7), ring([-3, 44, Z], 2.3, 0.7, [0, 0, 90]), ring([-1, 44, Z], 2.3, 0.7, [0, 0, 90]), ring([1, 44, Z], 2.3, 0.7, [0, 0, 90])], { k: 0, cell: 0.7 });
  f.put('root', 'beam', [lathe([[3.6, -4], [4.6, 3.4], [3.8, 3.4], [3.4, -1]], { at: [0, 28, Z], sides: 12 })], 'pail').put('root', 'iron', [lathe([[4.1, -2.2], [4.5, -1], [4.3, -1]], { at: [0, 28.4, Z], sides: 12 })], 'hoop');
  return f;
}
function stall(): Sculpt {
  const f = thing('stall', 96, { beam: OAK, plank: PALE, cloth: ['#fffaf0', '#f4e6d0', '#c2a29c'], red: ['#ee6d58', '#c63f42', '#7c2743'], bread: ['#ffd08a', '#dc9440', '#94552f'], clay: ['#e08a5e', '#b45a42', '#74333b'], leaf: LEAF, apple: ['#ff8f6e', '#d83c3c', '#852442'], straw: GOLD, blue: ['#8fc0f0', '#4a7cc4', '#2c4686'] });
  const W = 84, D = 40;
  for (const x of [-1, 1]) f.put('root', 'beam', [block([x * (W / 2 - 3), 30, -3], [2.6, 30, 2.6], { bevel: 0.6 }), block([x * (W / 2 - 3), 41, -D + 3], [2.6, 41, 2.6], { bevel: 0.6 })], 'post');
  f.put('root', 'plank', Array.from({ length: 10 }, (_, i) => stud([-W / 2 + 7.8 + i * (W - 15.6) / 9, 12, -5], 3.5, 11, 1.6, 0.4)), 'front').put('root', 'beam', [block([0, 13, -16], [W / 2 - 5, 12, 10]), block([0, 25.6, -14], [W / 2 + 1, 1.8, 14], { bevel: 0.6 }), block([0, 1.6, -4], [W / 2 - 2, 1.6, 2])], 'counter');
  f.put('root', 'plank', [block([0, 43, -D + 7], [W / 2 - 5, 1.4, 7]), ...Array.from({ length: 9 }, (_, i) => block([-W / 2 + 8 + i * (W - 16) / 8, 38, -D + 1], [4, 38, 1], { skip: 'd' }))], 'shelf');
  // the awning: stripes that sag a little, with a scalloped edge
  const n = 9, L = W + 10, sw = L / n;
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + (i + 0.5) * sw, paint = i % 2 ? 'cloth' : 'red', half = Array.from({ length: 7 }, (_, k): P2 => { const t = Math.PI + k * Math.PI / 6; return [sw / 2 * Math.cos(t), 6 * Math.sin(t)]; });
    f.put('root', paint, [block([x, 70.8, -12], [sw / 2, 0.9, 22], { turn: [28, 0, 0] }), prism([[sw / 2, 3], [-sw / 2, 3], ...half], -0.8, 0.8, { at: [x, 58.4, 7.6], turn: [6, 0, 0] })], 'awning');
  }
  // bread, jars, apples in a crate, a melon
  f.on('root', 'bread', [ell([-28, 30, -9], [6, 3.2, 3.6]), ell([-26, 30, -16], [6, 3.2, 3.6]), ell([-15, 30.4, -11], [4.2, 3.6, 4.2]), ell([-27, 34, -13], [5.6, 3, 3.4])], { k: 0.2, cell: 1, ink: 'bread' });
  f.put('root', 'clay', [lathe([[4, 0], [5.6, 4], [5.4, 9], [3.4, 12], [3.9, 14]], { at: [22, 27.4, -14], sides: 14 }), lathe([[3, 0], [4.4, 3], [4, 7], [2.8, 9], [3.2, 10.4]], { at: [32, 27.4, -10], sides: 14 })], 'jars').put('root', 'blue', [lathe([[3.4, 0], [4.8, 4], [4.4, 8], [3, 10], [3.4, 12]], { at: [-24, 44.4, -D + 8], sides: 14 }), lathe([[3.4, 0], [4.4, 4], [4.2, 8], [3, 10], [3.4, 12]], { at: [8, 44.4, -D + 8], sides: 14 })], 'jars2').put('root', 'straw', [lathe([[3.8, 0], [4.8, 3], [4.6, 9], [4, 10]], { at: [-8, 44.4, -D + 8], sides: 14 }), lathe([[3.8, 0], [4.8, 3], [4.6, 9], [4, 10]], { at: [24, 44.4, -D + 8], sides: 14 })], 'jars3');
  f.put('root', 'plank', [block([3, 30, -5], [8.4, 2.8, 0.8]), block([3, 30, -18], [8.4, 2.8, 0.8]), block([-5, 30, -11.5], [0.8, 2.8, 6]), block([11, 30, -11.5], [0.8, 2.8, 6]), block([-38, 6, 4], [9, 6, 6], { bevel: 0.5 })], 'crate');
  const d = dice(91);
  f.on('root', 'apple', Array.from({ length: 9 }, (_, i) => ell([-2 + (i % 3) * 5 + d(-0.5, 0.5), 32.4 + (i > 5 ? 0.8 : 0), -15 + Math.floor(i / 3) * 3.8], [2.6, 2.5, 2.6])), { k: 0, cell: 0.95, ink: 'apples' }).on('root', 'leaf', [ell([-41, 13, 3], [4.2, 3.6, 3.8]), ell([-35, 13, 5], [4, 3.4, 3.6]), ell([-37, 14.6, 1], [3.8, 3.4, 3.6])], { k: 0.3, cell: 1.1, ink: 'greens' });
  f.put('root', 'clay', [lathe([[5, 0], [7.4, 5], [6.6, 10], [3.6, 13], [4.4, 15.4]], { at: [40, 0, 4], sides: 16 })], 'pot');
  return f;
}
function board(): Sculpt {
  const f = thing('board', 58, { beam: OAK, plank: PALE, paper: ['#fffdf2', '#f5ead0', '#c4aa9c'], ink: ['#9a86a8', '#6d5a80', '#463a5c'], pin: ['#ff8f7a', '#d8463e', '#8a2a42'], roof: ['#e06a56', '#b23f42', '#6d2541'], leaf: LEAF });
  f.put('root', 'beam', [...[-1, 1].map(s => block([s * 18.5, 24, -4], [2.2, 24, 2.2], { bevel: 0.6 })), block([0, 42, -4], [18, 1.8, 1.8]), block([0, 17, -4], [18, 1.8, 1.8])], 'frame');
  f.put('root', 'plank', Array.from({ length: 4 }, (_, i) => block([0, 21 + i * 5.8, -4.4], [17, 2.7, 1], { bevel: 0.4 })), 'planks');
  for (const s of [-1, 1]) f.put('root', 'roof', [block([0, 49.4, -4 + s * 4.6], [24, 1.2, 6.6], { turn: [s * 34, 0, 0], bevel: 0.5 })], 'roof');
  f.put('root', 'beam', [block([0, 53, -4], [24.6, 1.4, 1.8], { bevel: 0.5 })], 'ridge');
  for (const [x, y, w, h, t] of [[-8, 31, 5, 7, 4], [4.6, 32.4, 4.8, 5.4, -5], [8.6, 25.4, 4, 4.4, 6]] as const) {
    f.put('root', 'paper', [block([x, y, -2.8], [w, h, 0.4], { turn: [0, 0, t] })], `note${x}`).put('root', 'ink', [0.35, 0, -0.35].map(k => block([x, y + k * h, -2.3], [w * 0.62, 0.45, 0.15], { turn: [0, 0, t] })), `note${x}`);
    f.on('root', 'pin', [ell([x, y + h - 1.4, -2], [0.95, 0.95, 0.8])], { cell: 0.5 });
  }
  return f;
}
function lamp(name = 'lamp', lit = true, tall = 80): Sculpt {
  const f = thing(name, tall, { iron: IRON, glass: lit ? ['#fff6c8', '#ffce5e', '#b9a27e', 1] : ['#cfe0ee', '#93a9c9', '#5f7299'], gold: GOLD }), y = tall - 15;
  f.put('root', 'iron', [lathe([[5.4, 0], [5.4, 2.4], [3.6, 3.6], [3, 8], [1.7, 10], [1.5, y - 8], [2.6, y - 7], [2.6, y - 5.4], [1.5, y - 4.4], [1.5, y - 1], [4.4, y], [4.4, y + 1.2], [0.1, y + 1.2]], { sides: 12 }), lathe([[6.2, y + 10.4], [5.8, y + 11.8], [1.6, y + 15], [1.4, y + 16], [2, y + 17], [0.1, y + 18.6]], { sides: 6 }), ...[0, 60, 120, 180, 240, 300].map(t => block([Math.sin(t * RAD) * 4.4, y + 6, Math.cos(t * RAD) * 4.4], [0.45, 5, 0.45], { turn: [6 * Math.cos(t * RAD), 0, -6 * Math.sin(t * RAD)] }))], 'iron');
  f.put('root', 'glass', [lathe([[3.4, y + 1.4], [4.2, y + 10.4]], { sides: 6 })], 'glass');
  return f;
}
function hearth(lit: boolean): Sculpt {
  const f = thing(lit ? 'hearth' : 'hearth-cold', 44, { stone: STONE, stone2: STONE2, ash: ['#6d6680', '#47415c', '#2d2742'], wood: OAK, ember: lit ? ['#ffe28a', '#ff8a3a', '#c23c2c', 1] : ['#8a8296', '#5d5670', '#3a344e'], iron: IRON });
  const Z = -12, r = dice(101), one: Shape[] = [], two: Shape[] = [], lump = lumps(3, 2);
  for (let k = 0; k < 13; k++) { const t = k * Math.PI * 2 / 13; (k % 3 === 1 ? two : one).push(rough(box([Math.sin(t) * 20, 3.6, Z + Math.cos(t) * 17], [4.6 * r(0.85, 1.1), 4.2 * r(0.8, 1.2), 4], 2, [0, t / RAD, r(-8, 8)]), 0.6, (x, y, z) => lump(x, y, z) * 0.5)); }
  one.forEach((s, i) => f.on('root', 'stone', [s], { cell: 1.6, ink: `s${i}` })); two.forEach((s, i) => f.on('root', 'stone2', [s], { cell: 1.6, ink: `t${i}` }));
  f.on('root', 'ash', [ell([0, 0.4, Z], [17, 2.6, 14])], { cell: 2 }).on('root', 'ember', [ell([0, 2.4, Z], [9, 2.4, 7.4]), ell([-5, 3, Z + 3], [3, 2, 2.6])], { cell: 1.4 });
  [[-9, -5, 24], [8, -4, -30], [0, 7, 88]].forEach(([x = 0, z = 0, t = 0], i) => f.on('root', 'wood', [cap([x - 7 * Math.cos(t * RAD), 3.4, Z + z + 7 * Math.sin(t * RAD)], [x * 0.1 + 5 * Math.cos(t * RAD), 9, Z + z * 0.1 - 5 * Math.sin(t * RAD)], 2.4, 2)], { cell: 1.1, ink: `log${i}` }));
  // the pot over it, on three legs
  for (const t of [40, 160, 280]) f.on('root', 'iron', [cap([Math.sin(t * RAD) * 21, 0.5, Z + Math.cos(t * RAD) * 18], [0, 44, Z], 0.95)], { cell: 0.9, ink: `leg${t}` });
  f.on('root', 'iron', [cap([0, 43, Z], [0, 32, Z], 0.55)], { cell: 0.6 }).put('root', 'iron', [lathe([[0.1, 15], [5, 16], [8, 20], [7.6, 26], [6.4, 28], [7.6, 29.4], [6.2, 29.4], [5.6, 25], [0.1, 24]], { at: [0, 0, Z], sides: 18 })], 'pot');
  return f;
}
function forge(hot: boolean): Sculpt {
  const f = thing(hot ? 'forge-hot' : 'forge', 84, { stone: STONE, stone2: STONE2, wall: ['#8b8ea4', '#666983', '#44465f'], brick: BRICK, brick2: ['#c4644e', '#963e3b', '#5f2636'], dark: ['#3b3450', '#2a2440', '#1c1730'], ember: hot ? ['#fff0a0', '#ff8f34', '#d03a28', 1] : ['#6d6680', '#4b4560', '#302a46'], iron: IRON, pot: IRON });
  const r = dice(111), w: Wall = { at: [0, 0, 0], turn: 0 }, D = 38;
  f.put('root', 'wall', [block([0, 6, -D / 2], [30, 6, D / 2], { skip: 'd' }), block([-21.5, 22, -D / 2], [8.5, 12, D / 2 - 2]), block([21.5, 22, -D / 2], [8.5, 12, D / 2 - 2]), block([0, 22, -D + 3], [16, 12, 3])], 'wall');
  stones(f, ['stone', 'stone2'], w, r, { w: 61, h: 12, row: 6, wide: 12, out: 1.8 });
  for (const s of [-1, 1]) { stones(f, ['stone', 'stone2'], { at: [0, 0, -2], turn: 0 }, r, { x: s * 21.5, y: 12, w: 17, h: 22, row: 7, wide: 9, out: 1.7 }); stones(f, ['stone', 'stone2'], { at: [s * 30, 0, -D / 2], turn: s * 90 }, r, { w: D - 3, h: 34, row: 7, wide: 12, out: 1.6 }); }
  stones(f, ['stone', 'stone2'], { at: [0, 0, -D], turn: 180 }, r, { w: 60, h: 34, row: 7, wide: 13, out: 1.6 });
  f.put('root', 'stone', arch(0, 20, 13, 19.5, 9, -3.2, 3.6), 'arch').put('root', 'dark', [block([0, 21, -D + 8], [13, 12, 2.4])], 'dark').put('root', 'stone2', [block([0, 38, -D / 2], [31.5, 4.4, D / 2 + 0.6], { bevel: 1.4 })], 'cap');
  f.put('root', 'wall', [block([0, 32, -4.4], [15, 4, 2])], 'wall');
  f.on('root', 'ember', [ell([0, 13, -15], [12, 5, 9]), ell([-6, 15, -9], [4, 3, 3.4]), ell([6, 15.4, -11], [4.6, 3.4, 3.8])], { cell: 1.7 });
  f.put('root', 'wall', [prism([[-21, 0], [21, 0], [12, 17], [-12, 17]], -15, 15, { at: [0, 42, -D / 2] })], 'hood');
  chimney(f, [0, 59, -D / 2], 11, 20, ['brick', 'brick2'], 0, 17);
  return f;
}
function barrel(): Sculpt {
  const f = thing('barrel', 28, { wood: PALE, iron: IRON, dark: OAK }), Z = -8;
  f.put('root', 'wood', [lathe([[8.4, 0.2], [10, 7], [10.4, 12.5], [10, 18], [8.4, 25], [7.4, 25], [7.2, 23.4], [0.1, 23.4]], { at: [0, 0, Z], sides: 16 })], 'staves').put('root', 'iron', [lathe([[9.8, 4.4], [10.5, 7.2], [9.9, 7.2]], { at: [0, 0, Z], sides: 16 }), lathe([[10.1, 17.8], [9.5, 20.8], [9, 20.8]], { at: [0, 0, Z], sides: 16 })], 'hoops');
  f.put('root', 'dark', Array.from({ length: 8 }, (_, k) => onWall({ at: [0, 0, Z], turn: k * 45 + 11 }, block([0, 12.5, 10.1], [0.35, 5.4, 0.4]))), 'staves');
  return f;
}
function hay(): Sculpt {
  const f = thing('hay', 36, { straw: ['#ffe58c', '#e9bb4c', '#a8713a'], straw2: ['#ffd76a', '#d7a23c', '#915c34'], rope: ['#c98a4a', '#96592f', '#5e3730'] }), w = lumps(2.4, 1);
  // a round bale lying on its side, its spiral toward the viewer
  f.on('root', 'straw', [rough(drum([0, 16, -13], 12, 16.4, 16.4, 2.4, [90, 0, 0]), 0.9, (x, y, z) => w(x, y, z * 0.3) * 0.7)], { cell: 1.8 });
  f.on('root', 'straw2', [4.4, 8.4, 12.4].map(R => ring([0, 16, -0.8], R, 0.9, [90, 0, 0])), { k: 0, cell: 1.1, ink: 'coil' }).on('root', 'rope', [-7, -19].map(z => ring([0, 16, z], 16.8, 0.75, [90, 0, 0])), { k: 0, cell: 1.2, ink: 'rope' });
  return f;
}
function fence(): Sculpt {
  const f = thing('fence', 28, { wood: PALE, wood2: ['#d49c5a', '#a96c3a', '#6f412f'] }), r = dice(121), a: Solid[] = [], b: Solid[] = [];
  for (let i = 0; i < 7; i++) { const x = -26 + i * 8.7, h = r(19, 22.5), w = 2.6; (i % 2 ? a : b).push(prism([[-w, 0], [w, 0], [w, h], [0, h + 3.4], [-w, h]], -1, 1, { at: [x, 0, 0], turn: [0, 0, r(-2.5, 2.5)] })); }
  f.put('root', 'wood', a, 'pales').put('root', 'wood2', b, 'pales').put('root', 'wood2', [block([0, 7.4, -1.8], [30.4, 1.5, 0.9]), block([0, 15.6, -1.8], [30.4, 1.5, 0.9])], 'rails');
  return f;
}
function flowers(): Sculpt {
  const f = thing('flowers', 22, { leaf: LEAF, bloom: ['#ffb09a', '#f0625e', '#b33a5a'], bloom2: ['#fff6c2', '#ffd25a', '#d98a35'], heart: ['#fff2b0', '#ffcf47', '#c9812f'] }), d = dice(131);
  const at = Array.from({ length: 6 }, (_, i): readonly [number, number, number] => { const t = i * 2.4, q = 2 + i * 1.5; return [Math.sin(t) * q, d(8, 15.5) + (i < 3 ? 3 : 0), -4 + Math.cos(t) * q * 0.7]; });
  f.on('root', 'leaf', at.map(([x, y, z]) => cap([x * 0.45, 0, z * 0.5 - 2], [x, y - 1, z], 0.75, 0.55)), { k: 0.4, cell: 0.8, ink: 'all' });
  f.on('root', 'leaf', Array.from({ length: 11 }, (_, i) => { const t = i * 0.57 + d(-0.2, 0.2), R = d(6, 9.5); return cap([Math.sin(t) * 1.5, 0.6, -4 + Math.cos(t) * 1.2], [Math.sin(t) * R, d(3.4, 7), -4 + Math.cos(t) * R * 0.7], 1.7, 0.35); }), { k: 0.6, cell: 0.9, ink: 'all' });
  at.forEach(([x, y, z], i) => { f.on('root', i % 3 === 2 ? 'bloom2' : 'bloom', Array.from({ length: 5 }, (_, k) => { const t = k * 72 * RAD + i; return ell([x + Math.cos(t) * 2.5, y + Math.sin(t) * 1.1 + 0.4, z + Math.sin(t) * 2.5], [2.2, 1.2, 2.2]); }), { k: 0.5, cell: 1, ink: 'all' }).on('root', 'heart', [ell([x, y + 1.3, z], [1.5, 1.2, 1.5])], { cell: 0.8, ink: 'all' }); });
  return f;
}
function sign(kind = ''): Sculpt {
  const f = thing(kind ? `sign-${kind}` : 'sign', kind ? 72 : 56, { beam: OAK, plank: PALE, icon: kind === 'inn' ? GOLD : kind === 'smithy' ? IRON : kind === 'tower' ? ['#b9a2ff', '#7d5fd8', '#47358c'] : ['#8fc36a', '#4f8f4c', '#2c5b46'], white: CREAM, iron: IRON, leaf: LEAF });
  if (!kind) {
    f.put('root', 'beam', [block([0, 26, 0], [2.4, 26, 2.4], { bevel: 0.7 })], 'post').put('root', 'plank', [prism([[-13, -5], [11, -5], [18, 0], [11, 5], [-13, 5]], -1.3, 1.3, { at: [1, 40, 3], turn: [0, 0, 3] })], 'arrow').put('root', 'beam', [-6, 0, 6].map(x => block([x, 40.4 + x * 0.05, 4.6], [1.6, 0.6, 0.4])), 'words');
    f.on('root', 'leaf', [cap([-3, 0, 2], [-6, 5, 3], 1.3, 0.3), cap([2, 0, 2.4], [5, 6, 3.4], 1.3, 0.3), cap([0, 0, 3], [0, 4, 5], 1.3, 0.3)], { k: 0.5, cell: 0.8 });
    return f;
  }
  f.put('root', 'beam', [block([0, 35, 0], [2.4, 35, 2.4], { bevel: 0.7 }), block([17, 63, 0], [20, 2, 2], { bevel: 0.6 }), block([7, 56.5, 0], [1.3, 8.4, 1.3], { turn: [0, 0, -45] })], 'post');
  f.put('root', 'iron', [12, 30].map(x => block([x, 58.4, 0], [0.5, 3, 0.5])), 'chain').put('root', 'plank', [block([21, 45, 0], [14, 11, 1.4], { bevel: 0.6 })], 'plate').put('root', 'white', [block([21, 45, 0], [11.4, 8.4, 1.8])], 'plate2');
  const z = 1.8, front = (s: Solid): Solid => move(s, [21, 45, z]);
  if (kind === 'inn') f.put('root', 'icon', [front(block([-1.4, -0.5, 0.6], [4, 5, 0.8], { bevel: 0.5 })), ...[[4.2, 2.4, 1.6, 0.8], [5.2, -0.4, 0.8, 2.8], [4.2, -3, 1.6, 0.8]].map(([x = 0, y = 0, w = 1, h = 1]) => front(block([x, y, 0.5], [w, h, 0.6])))], 'icon').put('root', 'white', [front(block([-1.4, 4.8, 0.8], [4.6, 1.5, 1.1], { bevel: 0.6 }))], 'foam');
  else if (kind === 'smithy') f.put('root', 'icon', [front(prism([[-3.4, -6], [3.4, -6], [2, -2], [6.4, 1.6], [7, 4.4], [-5, 4.4], [-8.4, 2.6], [-2.4, -1]].map(([a = 0, b = 0]) => [a, b] as const), 0, 1.2))], 'icon');
  else if (kind === 'store') f.put('root', 'icon', [front(prism(Array.from({ length: 12 }, (_, i): P2 => [5.2 * Math.cos(i * Math.PI / 6), 5 * Math.sin(i * Math.PI / 6) - 1.6]), 0, 1.4)), front(block([0, 4.4, 0.6], [2, 1.6, 0.8]))], 'icon');
  else f.put('root', 'icon', [front(prism([[-5, -6], [5, -6], [5, -4], [0, 7.4], [-5, -4]], 0, 1.2)), front(block([0, -5, 0.8], [8, 1.2, 0.9]))], 'icon');
  return f;
}

// ---- what grows and lies about --------------------------------------------------------------------------------------

/** A crown of leaves: round clumps, each its own lump so that a line runs between them, on a bone that sways. */
function clumps(f: Sculpt, list: ReadonlyArray<readonly [number, number, number, number]>, paints: readonly [string, string], cell: number, seed: number, flat = 0.86): void {
  const w = lumps(2.6, seed), deep = lumps(5, seed + 3);
  list.forEach(([x, y, z, r], i) => f.on('crown', paints[i % 2] ?? 'leaf', [rough(ell([x, y, z], [r, r * flat, r]), 1.6, (a, b, c) => w(a, b, c) * 1.0 + deep(a, b, c) * 0.9)], { cell, ink: `clump${i % 5}` }));
}
const TREE_BONES = [['trunk', 'root', 0, 11, -4], ['crown', 'trunk', 0, 34, -4]] as const;
function tree(): Sculpt {
  const f = thing('tree', 86, { bark: ['#b07a4c', '#7d4e34', '#4b2d2e'], leaf: LEAF, leaf2: LEAF2, fruit: ['#ffef9e', '#f6c64a', '#b97a34'] }, TREE_BONES), Z = -4, bark = lumps(2.2, 6);
  f.on('root', 'bark', [drum([0, 5.4, Z], 5.8, 7, 5.4, 1), ...[0, 75, 150, 215, 290].map(t => cap([Math.sin(t * RAD) * 3, 4, Z + Math.cos(t * RAD) * 3], [Math.sin(t * RAD) * 9.6, 0, Z + Math.cos(t * RAD) * 8.4], 3, 1.5))], { k: 2.6, cell: 2, ink: 'bark' });
  f.on('trunk', 'bark', [rough(cap([0, 10, Z], [0, 40, Z], 5.4, 4.4), 0.5, (x, y, z) => bark(x * 1.6, y * 0.35, z * 1.6) * 0.5), cap([0, 28, Z], [-13, 42, Z + 2], 2.8, 2), cap([0, 30, Z], [13, 43, Z - 1], 2.8, 2)], { k: 2.4, cell: 2, ink: 'bark' });
  clumps(f, [[0, 60, Z - 7, 19], [-15, 53, Z, 14.5], [15, 54, Z - 1, 14.5], [-7, 69, Z - 1, 13.5], [9, 67, Z + 1, 13.5], [0, 53, Z + 9, 13], [-18, 48, Z - 10, 10], [18, 48, Z - 10, 10]], ['leaf', 'leaf2'], 2.7, 4);
  return f;
}
function pine(): Sculpt {
  const f = thing('pine', 104, { bark: ['#9c6544', '#6d4133', '#42272e'], leaf: PINE, leaf2: PINE2 }, [['trunk', 'root', 0, 11, -4], ['crown', 'trunk', 0, 26, -4]]), Z = -4;
  f.on('root', 'bark', [drum([0, 5.4, Z], 5.8, 6.4, 4.8, 1), ...[20, 110, 200, 290].map(t => cap([Math.sin(t * RAD) * 3, 3, Z + Math.cos(t * RAD) * 3], [Math.sin(t * RAD) * 8, 0, Z + Math.cos(t * RAD) * 7], 2.6, 1.3))], { k: 2.4, cell: 2, ink: 'bark' }).on('trunk', 'bark', [cap([0, 10, Z], [0, 34, Z], 4.8, 3.8)], { cell: 2, ink: 'bark' });
  // four skirts of branches, each with a drooping hem of points, turned against each other
  [[22, 26, 27, 9], [41, 23, 22, 8], [59, 20.5, 17, 7], [76, 24, 11.6, 6]].forEach(([y = 0, h = 0, r = 0, n = 6], i) => {
    const skirt = drum([0, y + h / 2, Z], h / 2, r, i === 3 ? 1 : r * 0.24, 1.4);
    f.on('crown', i % 2 ? 'leaf2' : 'leaf', [{ ...skirt, lo: [-r - 3, y - 5, Z - r - 3], hi: [r + 3, y + h + 2, Z + r + 3], d: (x, yy, z) => { const t = Math.atan2(x, z - Z), q = Math.hypot(x, z - Z) / r, wave = Math.abs(Math.sin((t + i * 0.7) * n / 2)); return skirt.d(x * (1 + 0.16 * (1 - wave) * q), yy + 5.4 * q * q * (wave - 0.35), Z + (z - Z) * (1 + 0.16 * (1 - wave) * q)) * 0.8; } }], { cell: 2.5, ink: `skirt${i}` });
  });
  return f;
}
function stump(name: string, r: number): Sculpt {
  const f = thing(name, 14, { bark: ['#b07a4c', '#7d4e34', '#4b2d2e'], cut: ['#ffe2a6', '#e6b571', '#a87247'], ring: ['#d9a25e', '#b97f45', '#7f5038'] }), Z = -4;
  f.on('root', 'bark', [drum([0, 5.4, Z], 5.8, r + 1.4, r, 0.6), ...[0, 75, 150, 215, 290].map(t => cap([Math.sin(t * RAD) * 3, 4, Z + Math.cos(t * RAD) * 3], [Math.sin(t * RAD) * (r + 4), 0, Z + Math.cos(t * RAD) * (r + 3)], 3, 1.5))], { k: 2.4, cell: 1.6 });
  f.put('root', 'cut', [lathe([[r - 0.8, 10.6], [r - 0.9, 11.8], [0.1, 11.8]], { at: [0, 0, Z], sides: 18 })], 'cut').on('root', 'ring', [ring([0, 11.8, Z], r * 0.62, 0.4), ring([0, 11.8, Z], r * 0.3, 0.4)], { k: 0, cell: 0.7, ink: 'cut' });
  return f;
}
function bush(): Sculpt {
  const f = thing('bush', 28, { leaf: LEAF, leaf2: LEAF2, }, [['crown', 'root', 0, 2, -6]]);
  clumps(f, [[0, 13, -8, 12], [-9, 9, -5, 9], [9, 9, -6, 9.4], [0, 8.6, -0.5, 9]], ['leaf', 'leaf2'], 2, 9, 0.9);
  return f;
}
/** A stone with flat faces, broken off here and there: a ball with slices taken from it. */
export function facet(at: P3, r: P3, seed: number, turn = 0): Shape {
  const d = dice(seed), planes = Array.from({ length: 13 }, (): readonly [number, number, number, number] => { const a = d(0, Math.PI * 2), b = d(-0.3, 1), c = Math.sqrt(1 - Math.min(1, b * b)); return [Math.cos(a) * c, b, Math.sin(a) * c, d(0.68, 0.86)]; });
  const base = ell(at, r, [0, turn, 0]);
  return { ...base, d: (x, y, z) => { const X = (x - at[0]) / r[0], Y = (y - at[1]) / r[1], Z = (z - at[2]) / r[2]; let v = Math.hypot(X, Y, Z) - 1; for (const [a, b, c, k] of planes) v = Math.max(v, X * a + Y * b + Z * c - k); return v * Math.min(...r); } };
}
function rock(): Sculpt {
  const f = thing('rock', 24, { rock: ROCK, rock2: ['#aeb0c4', '#7c7e98', '#4f506e'], moss: MOSS }), w = lumps(6, 3);
  f.on('root', 'rock', [facet([-2, 6, -9], [15, 17, 12], 5, 0)], { cell: 1.7 }).on('root', 'rock2', [facet([10, 3.6, -4], [9.4, 10, 8], 8, 0)], { cell: 1.6 }).on('root', 'rock', [facet([-12, 2, -2], [6, 6, 5.4], 12, 0)], { cell: 1.4 });
  f.on('root', 'moss', [rough(ell([-5, 15.4, -10], [8, 3.4, 7], [0, 0, 12]), 0.7, (x, y, z) => w(x * 2, y, z * 2) * 0.8)], { cell: 1.4 });
  return f;
}

// ---- small things ---------------------------------------------------------------------------------------------------

function trough(full: boolean): Sculpt {
  const f = thing(full ? 'trough' : 'trough-empty', 16, { wood: PALE, dark: OAK, water: ['#c9f4ff', '#58b2e2', '#3069ac'] }), Z = -8;
  f.put('root', 'wood', [block([0, 8, Z + 7.4], [23, 4.6, 1.3], { bevel: 0.5, turn: [8, 0, 0] }), block([0, 8, Z - 7.4], [23, 4.6, 1.3], { bevel: 0.5, turn: [-8, 0, 0] }), block([-22, 8, Z], [1.4, 4.8, 7.6], { bevel: 0.5 }), block([22, 8, Z], [1.4, 4.8, 7.6], { bevel: 0.5 })], 'side').put('root', 'dark', [block([0, 4, Z], [22, 1, 7]), ...[-15, 15].map(x => block([x, 2.4, Z], [2, 2.6, 9], { bevel: 0.5 }))], 'feet');
  if (full) f.put('root', 'water', [block([0, 9.6, Z], [21, 0.8, 6.8])], 'water');
  return f;
}
function washing(kind: '' | '-wet' | '-scorched'): Sculpt {
  const dim = (c: readonly [string, string, string]): readonly [string, string, string] => (kind === '-scorched' ? ['#8d7a72', '#5d4a4c', '#382c3a'] : c);
  const f = thing(`washing${kind}`, 46, { beam: OAK, rope: ['#f0dcb0', '#c9a873', '#8a664e'], red: dim(['#ee7a66', '#c8484a', '#7d2a46']), blue: dim(['#9cc6f2', '#5a8cd0', '#34508f']), white: dim(CREAM), gold: dim(GOLD) }, [['cloth', 'root', 0, 36, -2]]), w = lumps(3, 2);
  f.put('root', 'beam', [-1, 1].flatMap(s => [block([s * 29, 20, -2], [1.7, 20, 1.7], { bevel: 0.5, turn: [0, 0, -s * 4] }), block([s * 28, 37, -2], [4, 1.1, 1.1])]), 'post');
  f.on('root', 'rope', rope([[-28, 38, -2, 0.55], [-14, 35.6, -2, 0.55], [0, 35, -2, 0.55], [14, 35.6, -2, 0.55], [28, 38, -2, 0.55]]), { k: 0, cell: 0.8 });
  const sag = kind === '-wet' ? 1.8 : 0;
  ([['red', -19, 5, 8], ['white', -7.4, 4.8, 10], ['blue', 4.6, 5.4, 9], ['gold', 17.4, 4.6, 7]] as const).forEach(([p, x, a, h]) => f.on('cloth', p, [rough(box([x, 35.4 - h - sag / 2, -2], [a, h + sag / 2, 0.95], 0.8), 1, (X, Y, Z) => w(X * 1.5, Y * 0.3, Z) * 0.35 - Math.max(0, 34 - Y) * 0.01), ...(p === 'red' || p === 'blue' ? both(box([a + 1.6, 0, 0], [2.6, 2.4, 0.9], 0.7, [0, 0, -30])).map(s => ({ ...s, d: (X: number, Y: number, Z: number) => s.d(X - x, Y - 31.4, Z + 2), lo: [s.lo[0] + x, s.lo[1] + 31.4, s.lo[2] - 2] as const, hi: [s.hi[0] + x, s.hi[1] + 31.4, s.hi[2] - 2] as const })) : [])], { k: 1, cell: 1.2 }));
  return f;
}
function orders(): Sculpt {
  const f = thing('orders', 44, { beam: OAK, plank: PALE, paper: ['#fffdf2', '#f5ead0', '#c4aa9c'], ink: ['#9a86a8', '#6d5a80', '#463a5c'], cover: ['#e2715c', '#b23f45', '#6d2744'] }), T: [number, number, number] = [32, 0, 0];
  f.put('root', 'beam', [block([0, 2, -4], [9, 2, 6], { bevel: 0.7 }), block([0, 16, -4], [2.6, 14, 2.6], { bevel: 0.7 })], 'post').put('root', 'plank', [block([0, 31, -4], [13, 1.4, 9.4], { turn: T, bevel: 0.6 }), block([0, 26.4, 3.8], [13, 1.8, 1], { bevel: 0.5 })], 'top');
  f.put('root', 'cover', [block([0, 33, -3.4], [10.8, 0.7, 7.4], { turn: T })], 'book').put('root', 'paper', [-1, 1].map(s => block([s * 5, 34.4, -3], [4.8, 0.9, 6.6], { turn: [32, 0, s * 5] })), 'pages');
  f.put('root', 'ink', [-1, 1].flatMap(s => [-3.6, -1.2, 1.2].map(z => block([s * 5, 35.4 - z * 0.53, -2.6 + z * 0.85], [3.2, 0.2, 0.45], { turn: [32, 0, s * 5] }))), 'pages').on('root', 'paper', [cap([11, 34, -6], [16, 46, -8], 0.9, 1.6)], { cell: 0.7 });
  return f;
}
function cat(name: string): Sculpt {
  const f = thing(name, 26, { fur: ['#ffc06a', '#ee9440', '#a6562f'], white: ['#ffffff', '#fbeedd', '#c9ab9c'], dark: ['#d97b34', '#b75c2a', '#7c3a2c'], eye: ['#4a3a5c', '#2a2036', '#1a1226'], nose: ['#ffb39a', '#f0957f', '#c06a68'] }, [['tail', 'root', 7, 2, -7]]), Z = -5;
  f.on('root', 'fur', [ell([0, 7, Z], [6.4, 7.4, 6.2]), ell([-4, 2.6, Z + 3], [3, 2.6, 4]), ell([4, 2.6, Z + 3], [3, 2.6, 4]), cap([-2.4, 8, Z + 4], [-2.4, 1.4, Z + 6], 1.9, 1.7), cap([2.4, 8, Z + 4], [2.4, 1.4, Z + 6], 1.9, 1.7)], { k: 1.4, cell: 1, ink: 'fur' }).on('root', 'white', [ell([0, 8.6, Z + 4.6], [3, 4.2, 2.2])], { cell: 0.8, ink: 'bib' });
  f.on('root', 'fur', [ell([0, 17.6, Z + 1], [7, 5.8, 5.8]), ...both(cap([4.2, 20.6, Z + 0.6], [5.8, 25.4, Z + 0.4], 2.4, 0.6))], { k: 1, cell: 0.9, ink: 'head' }).on('root', 'white', [ell([0, 15.6, Z + 5.6], [3, 2, 1.7])], { cell: 0.6, ink: 'head' });
  f.on('root', 'eye', both(ell([3, 18, Z + 6], [1, 1.5, 0.7])), { k: 0, cell: 0.4, ink: 'head' }).on('root', 'nose', [ell([0, 16.6, Z + 7.1], [0.8, 0.6, 0.5])], { cell: 0.35, ink: 'head' }).on('root', 'dark', [ell([0, 22.4, Z + 3], [0.8, 1.6, 2.4], [-30, 0, 0]), ...both(ell([2.2, 22, Z + 3], [0.7, 1.3, 2.2], [-30, 0, 0]))], { k: 0, cell: 0.5, ink: 'head' });
  f.on('tail', 'fur', rope([[4, 2.4, Z - 4, 2], [10, 2.4, Z, 1.9], [12, 5.4, Z + 3, 1.8], [11, 9, Z + 3, 1.6]]), { k: 0.8, cell: 0.8 });
  return f;
}

export const VILLAGE: ReadonlyArray<() => Sculpt> = [
  inn, cottage, smithy, farmhouse, tower, well, stall, board, lamp, () => lamp('lantern', false, 76), () => lamp('lantern-lit', true, 76), () => hearth(true), () => hearth(false), () => forge(false), () => forge(true),
  barrel, hay, fence, flowers, () => sign(), () => sign('inn'), () => sign('smithy'), () => sign('store'), () => sign('tower'), tree, pine, () => stump('trees/oak-stump', 5.4), () => stump('trees/pine-stump', 4.8), () => stump('stump', 5.4), bush, rock,
  () => trough(true), () => trough(false), () => washing(''), () => washing('-wet'), () => washing('-scorched'), orders, () => cat('cat'), () => cat('cat-stuck'),
];
