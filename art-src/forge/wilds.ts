// What grows wild, what is gathered, and what lies in the forest, on the beach and down the mine, as clay. Named by the
// sprites they stand in for; the same rules as village.ts.
import type { P3 } from '../../src/engine/figureFile';
import { box, cap, drum, ell, rope, rough, type Shape } from './sdf';
import type { Sculpt } from './sculpt';
import { block, move, prism, type Solid } from './solid';
import { dice, facet, LEAF, lumps, OAK, ROCK, thing } from './village';

type P2 = readonly [number, number];
const RAD = Math.PI / 180;
const HERB = ['#a8ec74', '#4fb35a', '#26694f'] as const, SOIL = ['#b87c50', '#8a5438', '#563234'] as const, CAP = ['#ff8a66', '#e0402f', '#8a2038'] as const, STEM = ['#fffaf0', '#f1dfc4', '#b8988f'] as const;
const GEM = ['#e4fbff', '#6fd4f4', '#3a7fc8', 0.8] as const, DARK = ['#8d90aa', '#5e607d', '#383852'] as const;

/** A leaf: a blade from the root at `a`, arching out to `b`. */
const leaf = (a: P3, b: P3, w: number): Shape[] => { const m: P3 = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 1.6, (a[2] + b[2]) / 2]; return [cap(a, m, w * 0.4, w), cap(m, b, w, 0.3)]; };
const mound = (f: Sculpt, paint: string, r: number, h: number, z = -3): Sculpt => { const w = lumps(2.4, r); return f.on('root', paint, [rough(ell([0, 0, z], [r, h, r * 0.8]), 0.6, (x, y, q) => w(x, y, q) * 0.6)], { cell: 1.3 }); };

function herb(kind: 'herb' | 'herb-picked' | 'herb-sown'): Sculpt {
  const f = thing(`plants:${kind}`, 26, { leaf: HERB, soil: SOIL }, [['crown', 'root', 0, 1, -3]]);
  const big = kind === 'herb', n = big ? 7 : kind === 'herb-picked' ? 2 : 3, d = dice(n);
  mound(f, 'soil', big ? 9 : kind === 'herb-sown' ? 11 : 6, kind === 'herb-sown' ? 5.4 : 3);
  for (let i = 0; i < n; i++) { const t = i * 360 / n + d(-14, 14), R = big ? d(8.6, 11.6) : 5.6, y = big ? d(9, 15) : 9; f.on('crown', 'leaf', leaf([0, 2, -3], [Math.sin(t * RAD) * R, y, -3 + Math.cos(t * RAD) * R * 0.8], big ? 2.7 : 2), { k: 0.9, cell: 1.1, ink: `leaf${i % 4}` }); }
  if (big) f.on('crown', 'leaf', [...leaf([0, 4, -3], [-3, 21, -2], 2.4), ...leaf([0, 4, -3], [4, 19, -3], 2.4)], { k: 0.9, cell: 1.1, ink: 'top' });
  return f;
}
function shroom(kind: 'shroom' | 'shroom-picked' | 'shroom-sown' | 'shroom-young'): Sculpt {
  const f = thing(`plants:${kind}`, 26, { cap: CAP, stem: STEM, spot: ['#ffffff', '#fff3e4', '#d8b8b0'], soil: SOIL });
  const all = { shroom: [[0, 15, -5, 9], [-9, 7.5, 0, 5.6], [9, 6.6, -1, 5]], 'shroom-picked': [[0, 6, -3, 4.4]], 'shroom-young': [[-3, 11, -4, 6.4], [6, 7, -1, 4.6]], 'shroom-sown': [] } as const;
  mound(f, 'soil', kind === 'shroom-sown' ? 12 : kind === 'shroom-picked' ? 5 : 11, kind === 'shroom-sown' ? 5.6 : 2.4);
  all[kind].forEach(([x, y, z, r], i) => {
    const d = dice(i + 40);
    f.on('root', 'stem', [cap([x, 0, z], [x, y, z], r * 0.42, r * 0.34)], { cell: 0.9 }).on('root', 'cap', [ell([x, y, z], [r, r * 0.82, r]), { ...ell([x, y - r * 0.75, z], [r * 1.2, r * 0.75, r * 1.2]), cut: true, k: 1.2 }], { k: 1, cell: 1.1, ink: `cap${i}` });
    if (kind !== 'shroom-young') f.on('root', 'spot', Array.from({ length: 6 }, (_, k): Shape => { const t = k * 60 + d(-10, 10), a = k === 5 ? 80 : d(28, 48); return ell([x + Math.sin(t * RAD) * Math.cos(a * RAD) * r, y + Math.sin(a * RAD) * r * 0.82, z + Math.cos(t * RAD) * Math.cos(a * RAD) * r], [r * 0.17, r * 0.15, r * 0.17]); }), { k: 0, cell: 0.7, ink: `cap${i}` });
  });
  return f;
}
/** Sticks lying in a heap, each from one spot to another. */
function sticks(name: string, paint: readonly [string, string, string], list: ReadonlyArray<readonly [number, number, number, number, number, number, number]>): Sculpt {
  const f = thing(name, 16, { wood: paint, end: ['#ffe2b0', '#e4b67e', '#9f7058'] });
  list.forEach(([a, b, c, x, y, z, r], i) => { f.on('root', 'wood', [cap([a, b, c], [x, y, z], r, r * 0.72), ...(r > 1.6 ? [cap([(a + x) / 2, (b + y) / 2, (c + z) / 2], [(a + x) / 2 + 3, (b + y) / 2 + 3.4, (c + z) / 2 + 1], r * 0.5, r * 0.3)] : [])], { k: 0.8, cell: 1.1, ink: `s${i % 5}` }); if (r > 1.6) f.on('root', 'end', [ell([a, b, c], [r * 0.85, r * 0.85, r * 0.85])], { cell: 0.9, ink: `s${i % 5}` }); });
  return f;
}
const HEAP = [[-12, 2, 0, 9, 3, -6, 2.3], [11, 2, 1, -8, 3.4, -7, 2.2], [-8, 2, 4, 10, 5, -2, 1.9], [-10, 4.6, -4, 6, 10, -5, 1.7], [9, 5, -2, -5, 10.4, -5, 1.7]] as const, BITS = [[-7, 1, 0, -2, 1, -3, 1.1], [3, 1, 1, 8, 1.2, -1, 1]] as const;
function salt(picked: boolean): Sculpt {
  const f = thing(picked ? 'plants:salt-picked' : 'plants:salt', 18, { salt: picked ? ['#d9d3e2', '#b1a8c2', '#76698f'] : ['#ffffff', '#f0ecf8', '#b3aad2'], rock: ROCK });
  return f.on('root', 'rock', [facet([0, 0, -4], [14, 6, 10], 4)], { cell: 1.5 }).on('root', 'salt', [facet([-1, 7, -5], picked ? [8, 7, 6.4] : [10, 11, 8], 9)], { cell: 1.3 }).on('root', 'salt', [facet([7.4, 4, -1], [5.4, 5.4, 4.6], 15)], { cell: 1.1 });
}
function shell(): Sculpt {
  const f = thing('plants:shell', 14, { shell: ['#fff6ea', '#f6d8c2', '#b98a8c'], pink: ['#ffd9d2', '#eda79f', '#a7646f'] });
  [[-6, 4.4, 1, 6, -14], [6, 4.8, 0, 6.4, 16], [0, 6.4, -7, 6.6, 0]].forEach(([x = 0, y = 0, z = 0, r = 5, t = 0], i) => f.on('root', i === 2 ? 'pink' : 'shell', [rough(ell([x, y, z], [r, r * 0.9, r * 0.5], [-28, 0, t]), 0.7, (a, b) => Math.abs(Math.sin(Math.atan2(a - x, b - y + r) * 9)) * 0.7)], { cell: 0.85 }));
  return f;
}
function turnips(): Sculpt {
  const f = thing('plants:turnips', 24, { leaf: LEAF, white: ['#fff8ff', '#efdcf0', '#ab8fb8'], top: ['#e693d8', '#b453ae', '#6c2c7e'], soil: SOIL }, [['crown', 'root', 0, 11, -4]]);
  mound(f, 'soil', 10, 3, -4).on('root', 'white', [ell([0, 5.4, -4], [6, 5.6, 6])], { cell: 1.1, ink: 'body' }).on('root', 'top', [ell([0, 8.4, -4], [5.9, 3.9, 5.9])], { cell: 1.1, ink: 'body' });
  for (let i = 0; i < 6; i++) { const t = i * 60 + 20; f.on('crown', 'leaf', leaf([0, 11, -4], [Math.sin(t * RAD) * 7, 17 + (i % 2) * 3.4, -4 + Math.cos(t * RAD) * 5.6], 2.2), { k: 0.8, cell: 1.1, ink: `l${i % 3}` }); }
  return f;
}
function cabbages(kind: 'cabbages' | 'cabbages-beetles' | 'cabbages-burnt'): Sculpt {
  const burnt = kind === 'cabbages-burnt', f = thing(kind, 18, { soil: SOIL, leaf: burnt ? ['#7e6258', '#51403f', '#2f2632'] : ['#a4e08a', '#58ab5e', '#2c6a55'], heart: burnt ? ['#8b7065', '#5e4b48', '#372c38'] : ['#d2f3a2', '#8fce6c', '#4b8f58'], bug: ['#ff9d6a', '#d8452f', '#7c1f36'], black: OAK }), w = lumps(3, 5);
  f.on('root', 'soil', [rough(box([0, 1, -5], [30, 2.6, 9], 2.4), 0.8, (x, y, z) => w(x, y, z) * 0.7)], { cell: 2 });
  for (const x of [-19, 0, 19]) {
    for (let i = 0; i < 5; i++) { const t = (i * 72 + x) * RAD; f.on('root', 'leaf', [ell([x + Math.sin(t) * 5, 6.4, -5 + Math.cos(t) * 5], [5, 5.6, 2.2], [-24, t / RAD, 0])], { cell: 1.4, ink: `o${i % 3}` }); }
    f.on('root', 'heart', [ell([x, 8.4, -5], [5.6, 5.4, 5.6])], { cell: 1.3 });
    if (kind === 'cabbages-beetles') f.on('root', 'bug', [ell([x - 2, 12.4, -1.8], [1.9, 1.3, 1.6]), ell([x + 5.4, 9, 0], [1.8, 1.4, 1.5])], { k: 0, cell: 0.8, ink: 'bugs' });
  }
  return f;
}
function brambles(): Sculpt {
  const f = thing('brambles', 28, { stem: ['#a8566a', '#6d2c4a', '#3d1a38'], leaf: ['#8fbf5a', '#4d8245', '#285043'], berry: ['#ff8fa0', '#d8345c', '#7c1c48'] }), d = dice(141);
  for (let i = 0; i < 9; i++) {
    const t = i * 40 + d(-10, 10), s = Math.sin(t * RAD), c = Math.cos(t * RAD), R = d(9, 13), h = d(11, 20), q: Array<readonly [number, number, number, number]> = [[s * 3, 0, -5 + c * 2.4, 1.7], [s * R * 0.55, h, -5 + c * R * 0.45, 1.35], [s * R, h * 0.8, -5 + c * R * 0.8, 1], [s * (R + 2.6), h * 0.35, -5 + c * (R + 1) * 0.8, 0.5]];
    f.on('root', 'stem', rope(q), { cell: 1, ink: `b${i % 5}` });
    f.on('root', 'stem', q.slice(1).map(([x, y, z]) => cap([x, y, z], [x + d(-3, 3), y + 3.2, z + d(0, 2)], 0.8, 0.15)), { k: 0, cell: 0.7, ink: `b${i % 5}` });
    if (i % 2 === 0) f.on('root', 'leaf', [ell([s * R * 0.8, h * 0.9 + 1, -5 + c * R * 0.6], [3, 1.4, 2.4], [0, t, 20])], { cell: 0.9 }); else f.on('root', 'berry', [ell([s * R * 0.7, h + 0.6, -4 + c * R * 0.6], [1.7, 1.7, 1.7])], { cell: 0.8 });
  }
  return f;
}
function driftlog(): Sculpt {
  const f = thing('driftlog', 20, { wood: ['#ece4e2', '#bfb2b8', '#7f7390'], end: ['#f8ecd8', '#d8c0a8', '#94798a'] }), w = lumps(2.4, 2);
  f.on('root', 'wood', [rough(cap([-20, 7, -7], [20, 5, -5], 5.6, 4.6), 0.6, (x, y, z) => w(x * 0.25, y * 1.7, z * 1.7) * 0.7), cap([-14, 9, -7], [-22, 18, -8], 2.6, 1.4), cap([8, 8, -5], [13, 14, -2], 2, 1)], { k: 2, cell: 1.6 }).on('root', 'end', [ell([24, 4.8, -4.8], [1.2, 3.8, 3.8])], { cell: 1 });
  return f;
}
function dune(): Sculpt {
  const f = thing('dune-grass', 22, { grass: ['#b8d47a', '#76a35c', '#446c56'] }, [['crown', 'root', 0, 1, -4]]), d = dice(151);
  f.on('crown', 'grass', Array.from({ length: 17 }, (_, i) => { const t = i * 137.5 * RAD, R = d(4, 12); return cap([Math.sin(t) * 3, 0, -4 + Math.cos(t) * 2.4], [Math.sin(t) * R, d(13, 24), -4 + Math.cos(t) * R * 0.7], 2, 0.4); }), { k: 0.2, cell: 1, ink: 'all' });
  return f;
}

/** Dark lines run over a stone that is about to break. */
const cracks = (f: Sculpt, list: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>>): void => { list.forEach(l => f.on('root', 'crack', rope(l.map(([x, y, z]) => [x, y, z, 0.75] as const)), { cell: 0.7, ink: 'body' })); };
const CRACK = ['#3a344e', '#2a2440', '#1c1730'] as const;
function mineStone(broken: boolean): Sculpt {
  const f = thing(broken ? 'mine-stone-cracked' : 'mine-stone', 18, { rock: ['#b0aabd', '#827a94', '#4e4766'], rock2: ['#9d96ad', '#716984', '#423c5a'], crack: CRACK });
  f.on('root', 'rock', [facet([-2, 4.6, -5], [11, 10.6, 9], 6)], { cell: 1.4, ink: 'body' }).on('root', 'rock2', [facet([8, 2.6, -2], [6.4, 6.6, 5.6], 13)], { cell: 1.3 });
  if (broken) cracks(f, [[[-6, 12.6, -2], [-4, 8.6, 2.2], [-5.4, 4, 3.6]], [[-4, 8.6, 2.2], [1, 6.4, 3.2], [2.4, 2, 3.6]]]);
  return f;
}
function mineOre(broken: boolean): Sculpt {
  const f = thing(broken ? 'mine-ore-cracked' : 'mine-ore', 26, { rock: DARK, rock2: ['#7c7f9a', '#50526e', '#2e2f48'], ore: ['#eafcff', '#7cc8f0', '#3c78b8', 0.55], crack: CRACK });
  f.on('root', 'rock', [facet([-1, 8, -5], [12, 16, 10], 23)], { cell: 1.5, ink: 'body' }).on('root', 'rock2', [facet([9, 3, -1], [7, 7.4, 6], 27)], { cell: 1.3 });
  ([[-5, 14, 1.6, 3], [4, 9, 3.2, 2.8], [-7, 5, 3, 2.4], [1.4, 19.4, -3, 2.6], [9.6, 6, 3.4, 2]] as const).forEach(([x, y, z, r], i) => f.on('root', 'ore', [facet([x, y, z], [r * 1.25, r * 1.4, r], 30 + i)], { cell: 0.8 }));
  if (broken) cracks(f, [[[2, 17, 0], [0, 12, 3.4], [1, 5, 4.6], [-2, 1, 5]], [[0, 12, 3.4], [-6, 9.6, 3.4]]]);
  return f;
}
/** A crystal: six sides and a point, `r` thick and `h` long, standing at `at` and leaning. */
const crystal = (at: P3, r: number, h: number, lean: number, way: number): Solid[] => {
  const bar = prism(Array.from({ length: 6 }, (_, i): P2 => [r * Math.cos(i * Math.PI / 3), r * Math.sin(i * Math.PI / 3)]), 0, h * 0.72, { grid: 9, skip: 'b' });
  return [bar, point(r, h)].map(q => move(move(q, [0, 0, 0], [-90, 0, 0]), at, [lean, way, 0]));
};
/** The point of a crystal, along z. */
function point(r: number, h: number): Solid {
  const pos: number[] = [], nrm: number[] = [], index: number[] = [], z = h * 0.72;
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, b = a + Math.PI / 3, m = (a + b) / 2, l = Math.hypot(h * 0.28, r * 0.87), at = pos.length / 3;
    pos.push(r * Math.cos(a), r * Math.sin(a), z, r * Math.cos(b), r * Math.sin(b), z, 0, 0, h);
    for (let k = 0; k < 3; k++) nrm.push(Math.cos(m) * h * 0.28 / l, Math.sin(m) * h * 0.28 / l, r * 0.87 / l);
    index.push(at, at + 1, at + 2);
  }
  return { mesh: { pos, nrm, index }, shape: { ...drum([0, 0, 0], 1, 1, 1), d: (x, y, q) => Math.max(Math.hypot(x, y) - r * (1 - (q - z) / (h - z)), z - q), lo: [-r, -r, z], hi: [r, r, h] } };
}
function mineCrystal(broken: boolean): Sculpt {
  const f = thing(broken ? 'mine-crystal-cracked' : 'mine-crystal', 30, { rock: DARK, gem: GEM, crack: ['#4a86b8', '#2f6298', '#254a7c'] });
  f.on('root', 'rock', [facet([0, 1.4, -5], [14, 6.6, 10], 31)], { cell: 1.5 });
  ([[0, 3, -6, 3.8, 24, -4, 0], [-6, 2, -4, 3, 17, 20, -70], [6, 2, -4, 3.2, 19, 18, 75], [-2, 2, 0, 2.4, 11, 26, -14], [5, 2, 1, 2, 9, 30, 30]] as const).forEach(([x, y, z, r, h, l, w], i) => f.put('root', 'gem', crystal([x, y, z], r, broken && i === 0 ? h * 0.7 : h, l, w), `g${i}`));
  if (broken) f.on('root', 'crack', rope([[-2, 14, -2.2, 0.6], [1, 10, -2, 0.6], [-1, 6, -1.6, 0.6]]), { cell: 0.6, ink: 'g0' });
  return f;
}
function runeStone(overgrown: boolean): Sculpt {
  const f = thing(overgrown ? 'rune-stone-overgrown' : 'rune-stone', 62, { rock: ROCK, moss: ['#a9cf62', '#6f9c48', '#3f6a48'], rune: overgrown ? ['#8f91a8', '#6d6f8c', '#494b68'] : ['#e8fbff', '#7fd8ff', '#4f8fc0', 1], stem: ['#a8566a', '#6d2c4a', '#3d1a38'], berry: ['#ff8fa0', '#d8345c', '#7c1c48'] }), w = lumps(5, 2), d = dice(161);
  f.on('root', 'rock', [rough(box([0, 28, -6], [11, 28, 6.4], 4.6, [-3, 0, 2]), 1.4, (x, y, z) => w(x, y * 0.7, z) * 1 + Math.max(0, y - 34) * 0.12)], { k: 0, cell: 1.9, ink: 'body' }).on('root', 'rock', [facet([-12, 1, -3], [7, 7, 6], 7), facet([13, 1, -4], [8, 6, 6.4], 9)], { k: 0.4, cell: 1.6 });
  f.on('root', 'moss', [ell([-1, 1, -4], [19, 3.6, 12])], { cell: 1.9 }).on('root', 'moss', [rough(ell([-5, 52, -7], [7, 4.4, 6.4], [0, 0, 24]), 0.8, (x, y, z) => w(x * 2, y, z * 2)), ell([8, 34, -4], [4, 6.4, 5])], { k: 0.6, cell: 1.5 });
  // the rune cut in its face
  f.put('root', 'rune', [block([0, 36, 1], [0.9, 7.4, 0.8]), block([0, 25.4, 1.4], [0.9, 2, 0.8]), ...[-1, 1].map(s => block([s * 3.4, 38, 0.9], [0.9, 5, 0.8], { turn: [0, 0, s * 46] })), block([0, 28.4, 1.3], [4.4, 0.9, 0.8])], 'rune');
  if (overgrown) for (let i = 0; i < 6; i++) {
    const y = 6 + i * 7, s = i % 2 ? 1 : -1; f.on('root', 'stem', rope([[-s * 13, y - 4, -4, 1.7], [-s * 6, y, 3, 1.6], [s * 5, y + 5, 3, 1.5], [s * 13, y + 9, -5, 1.2]]), { cell: 1.1, ink: `v${i}` });
    f.on('root', 'moss', [ell([s * d(-6, 6), y + 3, 4], [3, 2, 1.8], [0, 0, d(-40, 40)])], { cell: 0.9 }); if (i % 2) f.on('root', 'berry', [ell([d(-7, 7), y + 1, 5], [1.7, 1.7, 1.7])], { cell: 0.8 });
  }
  return f;
}

export const WILDS: ReadonlyArray<() => Sculpt> = [
  () => herb('herb'), () => herb('herb-picked'), () => herb('herb-sown'), () => shroom('shroom'), () => shroom('shroom-picked'), () => shroom('shroom-sown'), () => shroom('shroom-young'),
  () => sticks('plants:deadwood', OAK, HEAP), () => sticks('plants:deadwood-picked', OAK, BITS), () => sticks('plants:driftwood', ['#f4ece4', '#cdbfbe', '#8b7d92'], HEAP), () => sticks('plants:driftwood-picked', ['#f4ece4', '#cdbfbe', '#8b7d92'], BITS),
  () => salt(false), () => salt(true), shell, turnips, () => cabbages('cabbages'), () => cabbages('cabbages-beetles'), () => cabbages('cabbages-burnt'), brambles, driftlog, dune,
  () => mineStone(false), () => mineStone(true), () => mineOre(false), () => mineOre(true), () => mineCrystal(false), () => mineCrystal(true), () => runeStone(true), () => runeStone(false),
];
