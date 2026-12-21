// The ground, painted by rule: the tile sheets of assets/tiles/ in the same layouts (src/game/ground.ts tells how they
// are used), and the small things that lie on it. Where two kinds of ground meet, the line comes from one formula for
// every sheet (the corners' share, bent by waves that repeat each tile), so any tile joins any other.
import { dice } from './village';

export interface Picture { w: number; h: number; px: Uint8Array }
type C = readonly [number, number, number];
const T = 32, TAU = Math.PI * 2;
const hex = (s: string): C => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const blank = (w: number, h: number): Picture => ({ w, h, px: new Uint8Array(w * h * 4) });
const set = (p: Picture, x: number, y: number, c: C, a = 255): void => { if (x < 0 || y < 0 || x >= p.w || y >= p.h) return; p.px.set([c[0], c[1], c[2], a], (y * p.w + x) * 4); };

/** A kind of ground: its three tones, and what it looks like at a pixel of one of its plain tiles. */
interface Kind { light: C; base: C; dark: C; at: (x: number, y: number, variant: number) => C }
const kind = (light: string, base: string, dark: string, more: (k: { light: C; base: C; dark: C }) => Kind['at']): Kind => { const k = { light: hex(light), base: hex(base), dark: hex(dark) }; return { ...k, at: more(k) }; };

/** Soft patches that never reach a tile's edge, so that every plain tile joins every other. */
function patches(seed: number, n: number, r: number): (x: number, y: number) => number {
  const d = dice(seed), list = Array.from({ length: n }, () => [d(r + 1, T - r - 1), d(r * 0.7 + 1, T - r * 0.7 - 1), d(0.7, 1.1) * r, d(0, 9)] as const);
  return (x, y) => Math.max(0, ...list.map(([a, b, q, t]) => { const X = x - a, Y = (y - b) * 1.4, w = Math.atan2(Y, X); return 1 - Math.hypot(X, Y) / (q * (0.82 + 0.18 * Math.sin(w * 3 + t))); }));
}
/** Small marks set down here and there, each a list of pixels from its own spot, in one of the tones. */
type Mark = ReadonlyArray<readonly [number, number, 'light' | 'dark' | number]>;
function marks(seed: number, n: number, of: readonly Mark[], extra: readonly C[] = []): (x: number, y: number, k: { light: C; dark: C }) => C | null {
  const d = dice(seed), put = new Map<number, 'light' | 'dark' | number>();
  for (let i = 0; i < n; i++) { const m = of[Math.floor(d() * of.length)] ?? [], x = Math.floor(d(3, T - 5)), y = Math.floor(d(4, T - 3)); for (const [a, b, c] of m) put.set((y + b) * T + x + a, c); }
  return (x, y, k) => { const c = put.get(y * T + x); return c === undefined ? null : c === 'light' ? k.light : c === 'dark' ? k.dark : extra[c] ?? null; };
}
const BLADES: Mark[] = [[[0, 0, 'dark'], [0, -1, 'light'], [2, 0, 'dark'], [2, -1, 'light'], [1, 0, 'light']], [[0, 0, 'light'], [1, -1, 'light'], [2, 0, 'dark']], [[0, 0, 'dark'], [1, 0, 'dark'], [0, -1, 'light']], [[0, 0, 'light'], [0, -1, 'light'], [1, 0, 'dark']]];
const GRAINS: Mark[] = [[[0, 0, 'light'], [0, 1, 'dark']], [[0, 0, 'light'], [1, 0, 'light'], [0, 1, 'dark'], [1, 1, 'dark']], [[0, 0, 'dark'], [1, 0, 'dark']], [[0, 0, 'dark']]];
const variants = <X>(n: number, make: (i: number) => X): ((i: number) => X) => { const all = Array.from({ length: n }, (_, i) => make(i)); return i => all[i % n] ?? make(0); };

const near = (a: C, b: C, k: number): C => [Math.round(a[0] + (b[0] - a[0]) * k), Math.round(a[1] + (b[1] - a[1]) * k), Math.round(a[2] + (b[2] - a[2]) * k)];
const soil = (k: { light: C; base: C; dark: C }, seed: number, n: number, of: readonly Mark[], count: number, extra: readonly C[] = []): Kind['at'] => {
  const p = variants(8, i => patches(seed + i * 3, i % 4 === 0 ? 0 : 1 + i % 2, n)), m = variants(8, i => marks(seed + 100 + i, i % 3 === 0 ? 1 : count, of, extra)), l = near(k.base, k.light, 0.34), s = near(k.base, k.dark, 0.3);
  return (x, y, v) => m(v)(x, y, { light: near(k.base, k.light, 0.8), dark: near(k.base, k.dark, 0.6) }) ?? (p(v)(x, y) > 0.3 ? (v % 2 ? l : s) : k.base);
};
const grass = kind('#86cb5f', '#5aa851', '#3b8449', k => soil(k, 1, 10, BLADES, 5));
const forest = kind('#549465', '#376f52', '#265346', k => soil(k, 21, 10, [...BLADES, [[0, 0, 0], [1, 0, 0]], [[0, 0, 1], [0, 1, 1]]], 6, [hex('#a9743f'), hex('#8a4b3a')]));
const dirt = kind('#ecc48c', '#d5a36d', '#b07a52', k => soil(k, 41, 9, GRAINS, 4));
const sand = kind('#f4dcaa', '#dfc187', '#b8926a', k => soil(k, 61, 10, [[[0, 0, 'dark'], [1, 0, 'dark'], [2, 1, 'dark'], [3, 0, 'dark']], [[0, 0, 'light'], [1, 0, 'light']], [[0, 0, 'dark']]], 3));
const water = kind('#8fd3ee', '#4289c6', '#2f69a8', k => {
  const m = variants(4, i => marks(80 + i, 2, [[[0, 0, 'light'], [1, 0, 'light'], [2, 0, 'light'], [3, 1, 'light']], [[0, 0, 'light'], [1, 0, 'light']], [[0, 1, 'light'], [1, 0, 'light'], [2, 0, 'light'], [3, 0, 'light'], [4, 1, 'light']]])), p = variants(4, i => patches(90 + i, i % 2, 11));
  return (x, y, v) => m(v)(x, y, { light: near(k.base, k.light, 0.62), dark: k.dark }) ?? (p(v)(x, y) > 0.3 ? near(k.base, k.dark, 0.3) : k.base);
});

/** Stones fitted together: `list` is each one's box on a tile that repeats, and a pixel belongs to the stone it lies deepest in. Gives how deep, and which. */
interface Stone { sx: number; w: number; h: number; dx: number; dy: number }
function fitted(list: readonly Stone[], x: number, y: number): { of: number; in: number; u: number; v: number } {
  let best = { of: -1, in: -99, u: 0, v: 0 };
  list.forEach((s, i) => {
    for (const ox of [-T, 0, T]) for (const oy of [-T, 0, T]) {
      const u = x + 0.5 - s.dx - ox - s.w / 2, v = y + 0.5 - s.dy - oy - s.h / 2, a = s.w / 2 - Math.abs(u), b = s.h / 2 - Math.abs(v), q = a < 3 && b < 3 ? 3 - Math.hypot(3 - a, 3 - b) : Math.min(a, b);
      if (q > best.in) best = { of: i, in: q, u: u / s.w * 2, v: v / s.h * 2 };
    }
  });
  return best;
}
/** One pixel of a stone: a dark joint, a light top edge, a shaded foot. */
const stoneAt = (k: { light: C; base: C; dark: C }, f: ReturnType<typeof fitted>, own: number): C => (f.in < 0.85 ? near(k.base, k.dark, 0.5) : f.in < 1.9 && f.v < -0.25 ? near(k.base, k.light, 0.6) : f.in < 1.9 && f.v > 0.3 ? near(k.base, k.dark, 0.18) : near(k.base, own > 0.5 ? k.light : k.dark, Math.abs(own - 0.5) * 0.42));
/** Broken slabs of all shapes: each pixel belongs to the nearest of `n` spots, on a tile that repeats. */
function slabs(seed: number, n: number): (x: number, y: number) => ReturnType<typeof fitted> {
  const d = dice(seed), spots: Array<readonly [number, number]> = [];
  // spots kept well apart, so that no slab is a sliver
  for (let i = 0; i < 400 && spots.length < n; i++) { const a = d(0, T), b = d(0, T); if (spots.every(([x, y]) => Math.hypot(Math.min(Math.abs(a - x), T - Math.abs(a - x)), Math.min(Math.abs(b - y), T - Math.abs(b - y))) > T / Math.sqrt(n) * 0.72)) spots.push([a, b]); }
  return (x, y) => {
    let a = { q: 99, i: 0, u: 0, v: 0 }, b = 99;
    spots.forEach(([sx, sy], i) => { for (const ox of [-T, 0, T]) for (const oy of [-T, 0, T]) { const u = x + 0.5 - sx - ox, v = y + 0.5 - sy - oy, q = Math.hypot(u, v * 1.15); if (q < a.q) { b = a.q; a = { q, i, u, v }; } else if (q < b) b = q; } });
    return { of: a.i, in: (b - a.q) / 2 + 0.25, u: a.u / 6, v: a.v / 6 };
  };
}
const paved = (light: string, base: string, dark: string, where: (x: number, y: number) => ReturnType<typeof fitted>, seed: number): Kind => kind(light, base, dark, k => { const d = dice(seed), own = Array.from({ length: 40 }, () => d()); return (x, y) => { const f = where(x, y); return stoneAt(k, f, own[f.of] ?? 0.5); }; });

/** How much of a pixel the marked corners own: over 0.5 is theirs. `i` counts them as every atlas does (NW 1, NE 2, SW 4, SE 8). */
function share(i: number, x: number, y: number): number {
  const u = (x + 0.5) / T, v = (y + 0.5) / T, c = (b: number): number => (i & b ? 1 : 0);
  const wave = 0.075 * Math.sin(TAU * (u + v)) + 0.035 * Math.sin(TAU * (v * 2 - u) + 1.7) + 0.035 * Math.sin(TAU * (u * 2 + v) + 0.6);
  return (c(1) * (1 - u) + c(2) * u) * (1 - v) + (c(4) * (1 - u) + c(8) * u) * v + (i > 0 && i < 15 ? wave : 0);
}
/** About how many pixels a point is from the line (above 0 on the marked side), and how much of that way is downward on the picture. It comes from the share alone, which runs on unbroken from tile to tile, so no seam shows. */
function line(i: number, x: number, y: number): { d: number; down: number } {
  const u = (x + 0.5) / T, v = (y + 0.5) / T, c = (b: number): number => (i & b ? 1 : 0);
  const gx = (c(2) - c(1)) * (1 - v) + (c(8) - c(4)) * v, gy = (c(4) - c(1)) * (1 - u) + (c(8) - c(2)) * u;
  return { d: (share(i, x, y) - 0.5) * 30, down: gy / (Math.hypot(gx, gy) || 1) };
}
type Paint = (i: number, x: number, y: number) => { c: C; a?: number } | null;
function atlas(paint: Paint, p = blank(4 * T, 4 * T), top = 0): Picture {
  for (let i = 0; i < 16; i++) for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const q = paint(i, x, y); if (q) set(p, (i % 4) * T + x, top + (i >> 2) * T + y, q.c, q.a ?? 255); }
  return p;
}
const strip = (k: Kind, n: number): Picture => { const p = blank(n * T, T); for (let v = 0; v < n; v++) for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) set(p, v * T + x, y, k.at(x, y, v)); return p; };
/** A kind of ground lying a little lower than the grass round it: the turf ends in a bright lip and drops a shadow where it stands above. */
const inTurf = (k: Kind, deep = 2.6): Paint => (i, x, y) => {
  if (i === 0) return { c: grass.at(x, y, 0) };
  const { d, down } = line(i, x, y);
  if (d <= 0) return { c: i === 15 ? k.at(x, y, 0) : d > -1.5 ? near(grass.light, [255, 255, 220], 0.12) : d > -2.6 ? near(grass.base, grass.light, 0.4) : grass.at(x, y, 0) };
  const shade = Math.max(0.6, deep * (0.45 + 0.8 * Math.max(0, down)));
  return { c: i < 15 && d < shade ? near(k.dark, [58, 44, 84], 0.28) : i < 15 && d < shade + 1.4 ? near(k.base, k.dark, 0.55) : k.at(x, y, 0) };
};
/** The same ground laid over another, with a worn edge of its own. */
const over = (k: Kind, edge: C): Paint => (i, x, y) => { if (i === 0) return null; const { d } = line(i, x, y); return d <= 0 && i < 15 ? null : { c: i < 15 && d < 1.2 ? edge : k.at(x, y, 0) }; };

/** Every ground sheet, by its path under assets/. `cobbles` is the layout of the paving's stones (assets/tiles/cobble-stones.json). */
export function groundSheets(cobbles: readonly Stone[], width: number, height: number): Record<string, Picture> {
  const cobble = paved('#e9e2ec', '#c7bdd0', '#8b7f9e', (x, y) => fitted(cobbles, x, y), 5), floor = paved('#8f8fae', '#706f91', '#474567', slabs(3, 7), 7), rock = paved('#565476', '#3d3a5a', '#211d38', slabs(9, 4), 9);
  const cream = blank(width, height), creamKind = { light: hex('#fff6d8'), base: hex('#ecd9b0'), dark: hex('#a98f86') };
  cobbles.forEach((s, i) => { for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const f = fitted(cobbles, s.dx + x, s.dy + y); if (f.of === i && f.in >= 0.85) set(cream, s.sx + x, y, stoneAt(creamKind, f, 0.5)); } });
  const foam: C = [255, 255, 255], waves = blank(4 * T, 4 * T * 12);
  for (let f = 0; f < 12; f++) atlas((i, x, y) => {
    if (i === 0 || i === 15) return null;
    const { d } = line(i, x, y), t = f / 12, a = 3.4 + 3 * Math.sin(TAU * t), b = -2 - 2.4 * Math.sin(TAU * t + 0.9);
    if (Math.abs(d - a) < 0.8) return { c: foam, a: 190 };
    if (d < 0.5 && Math.abs(d - b) < 0.7) return { c: foam, a: 215 };
    return d < 0 && d > b ? { c: water.light, a: 120 } : null;
  }, waves, f * 4 * T);
  return {
    'tiles/grass-fill.png': strip(grass, 8), 'tiles/dirt-fill.png': strip(dirt, 5), 'tiles/cobble-fill.png': strip(cobble, 1), 'tiles/water-fill.png': strip(water, 4), 'tiles/forest-fill.png': strip(forest, 6), 'tiles/sand-fill.png': strip(sand, 6), 'tiles/stone-fill.png': strip(floor, 1),
    'tiles/dirt.png': atlas(inTurf(dirt)), 'tiles/cobble.png': atlas(inTurf(cobble, 2.2)), 'tiles/water.png': atlas(inTurf(water, 4)), 'tiles/forest.png': atlas(inTurf(forest, 1.4)), 'tiles/sand.png': atlas(inTurf(sand, 2)), 'tiles/stone.png': atlas(inTurf(floor, 2.4)),
    'tiles/dirt-over.png': atlas(over(dirt, near(dirt.base, dirt.dark, 0.7))), 'tiles/cobble-over.png': atlas(over(cobble, cobble.dark)), 'tiles/sand-over.png': atlas(over(sand, near(sand.base, sand.dark, 0.6))), 'tiles/water-over.png': atlas(over(water, water.dark)),
    'tiles/cobble-stones.png': cream,
    'tiles/shore.png': atlas((i, x, y) => { if (i === 0) return { c: sand.at(x, y, 0) }; const { d } = line(i, x, y); return { c: i === 15 ? water.at(x, y, 0) : d < -4 ? sand.at(x, y, 0) : d < 0 ? near(sand.base, sand.dark, 0.75) : d < 1.4 ? near(water.light, foam, 0.6) : d < 5 ? near(water.base, water.light, 0.55) : water.at(x, y, 0) }; }),
    'tiles/shore-waves.png': waves,
    'tiles/cave.png': atlas((i, x, y) => { if (i === 0) return { c: floor.at(x, y, 0) }; if (i === 15) return { c: rock.at(x, y, 0) }; const { d, down } = line(i, x, y); return { c: d > 2 ? rock.at(x, y, 0) : d > 0 ? near(rock.light, floor.light, 0.5) : d > -5 * Math.max(0.3, -down) ? near(floor.dark, [28, 22, 48], 0.45) : floor.at(x, y, 0) }; }),
    ...decals(),
  };
}

/** The small things on the ground: spots of colour, each with its shade under it, no outline. */
function decals(): Record<string, Picture> {
  const make = (w: number, h: number, list: ReadonlyArray<readonly [number, number, number, number, string]>, shade = '#2f6b45'): Picture => {
    const p = blank(w, h);
    for (const [x, y, rx, ry] of list) for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) if (Math.hypot((a + 0.5 - x) / (rx + 0.3), (b + 0.5 - y - 1.1) / (ry + 0.2)) <= 1) set(p, a, b, hex(shade), 150);
    for (const [x, y, rx, ry, c] of list) for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) { const q = Math.hypot((a + 0.5 - x) / rx, (b + 0.5 - y) / ry); if (q <= 1) set(p, a, b, (b + 0.5 - y) / ry < -0.35 ? near(hex(c), [255, 255, 255], 0.28) : hex(c)); }
    return p;
  };
  const bloom = (x: number, y: number, c: string, heart: string): Array<readonly [number, number, number, number, string]> => [...[0, 1, 2, 3, 4].map(i => [x + Math.cos(i * TAU / 5 - 1.57) * 1.7, y + Math.sin(i * TAU / 5 - 1.57) * 1.5, 1.15, 1.05, c] as const), [x, y, 0.95, 0.9, heart]];
  return {
    'decals/daisies.png': make(14, 14, [...bloom(4, 5, '#fff8f0', '#f7c548'), ...bloom(10, 8.6, '#fff8f0', '#f7c548')]), 'decals/buttercups.png': make(14, 14, [...bloom(9.4, 4.4, '#ffd95e', '#e8933a'), ...bloom(4.4, 8.4, '#ffd95e', '#e8933a')]),
    'decals/tuft.png': make(10, 10, [[2.4, 5.6, 1, 2.8, '#7cc45c'], [5, 4.6, 1.1, 3.6, '#8bd163'], [7.6, 5.8, 1, 2.6, '#6fb856']]), 'decals/pebbles.png': make(10, 10, [[3.4, 5, 2.4, 1.9, '#b8b4c6'], [7.4, 6.8, 1.6, 1.3, '#9e9ab0']], '#5b4d68'),
    'decals/twigs.png': make(12, 11, [2, 3.2, 4.4, 5.6, 6.8, 8, 9.2].map((x, i) => [x, 7.4 - i * 0.6, 1.1, 0.95, '#8a5a3a'] as const).concat([[6.6, 7, 0.9, 0.9, '#8a5a3a'], [7.4, 8, 0.8, 0.8, '#8a5a3a']]), '#4b3a4c'), 'decals/moss.png': make(18, 15, [[6, 7.4, 4.6, 3.2, '#6fae55'], [11.4, 6, 3.8, 2.8, '#7dbd5b'], [10, 10, 3.2, 2.2, '#64a24f']], '#5a5672'),
    'decals/leaves.png': make(10, 12, [[3.6, 4, 2, 1.4, '#d98a45'], [6.6, 7.6, 2, 1.4, '#c25b3b']], '#1f4a3e'), 'decals/mushrooms.png': make(12, 12, [[4, 7.4, 1, 1.8, '#f3e4cc'], [4, 5, 2.6, 1.8, '#d9574a'], [8.6, 8.6, 0.8, 1.3, '#f3e4cc'], [8.6, 6.8, 1.9, 1.3, '#d9574a']], '#1f4a3e'),
    'decals/lilypad.png': make(20, 20, [[8, 10, 6, 4.4, '#5fb06a'], [15, 13.4, 3, 2.2, '#6fbf72'], [9.6, 9, 1.8, 1.4, '#ffb9cf']], '#2f6aa8'), 'decals/starfish.png': make(12, 12, [0, 1, 2, 3, 4].flatMap(i => [1.4, 2.9].map((r, k) => [6 + Math.cos(i * TAU / 5 - 1.57) * r, 5.6 + Math.sin(i * TAU / 5 - 1.57) * r * 0.9, 1.5 - k * 0.45, 1.4 - k * 0.45, '#f08a5c'] as const)), '#c79a74'),
    'decals/seaweed.png': make(12, 12, [[3, 6, 1, 2.6, '#5f9a62'], [5.6, 5, 1, 3.4, '#6fab68'], [8.4, 6.4, 1, 2.4, '#5f9a62']], '#c79a74'),
  };
}
