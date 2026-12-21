// Anime, as an old sea adventure would draw it: heads a third of the body and wider than the shoulders, thin arms with big
// hands, short legs in big boots, hair in a few fat locks. The faces are drawn and not modelled: wide eyes with a heavy
// line round them, laid on the skin like ink on a cel. The young are neat; the grown are each one shape, with a nose to match.
import type { P3 } from '../../../src/engine/figureFile';
import { both, box, cap, cut, drum, ell, melt, ring, rope, rough, type Shape } from '../sdf';
import { Sculpt } from '../sculpt';
import { arms, bend, type Build, GEM, GOLD, LEATHER, legs, pleats, skeleton, STEEL, WHITE, WOOD } from './kit';

const HERO: Build = { hip: 10, leg: 2.5, chest: 11, neck: 20.4, arm: [3.7, 18.6], fore: [6.8, 14.4], hand: [8.4, 9.8] };
const PALE = ['#ffe4c6', '#f8c8a2', '#cc8a80'] as const, TAN = ['#ffd9b0', '#f0b283', '#b56f62'] as const;

// ---- drawing on a surface
type Pen = (x: number, y: number) => number;
const oval = (cx: number, cy: number, rx: number, ry: number, turn = 0): Pen => {
  const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180);
  return (x, y) => { const X = (x - cx) * c + (y - cy) * s, Y = (y - cy) * c - (x - cx) * s, a = Math.hypot(X / rx, Y / ry), b = Math.hypot(X / rx ** 2, Y / ry ** 2); return b < 1e-6 ? -Math.min(rx, ry) : a * (a - 1) / b; };
};
/** A stroke through points, each with its own half width. */
const stroke = (...p: ReadonlyArray<readonly [number, number, number]>): Pen => (x, y) => {
  let v = 1e9;
  for (const [i, b] of p.slice(1).entries()) {
    const a = p[i] ?? b, vx = b[0] - a[0], vy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1)));
    v = Math.min(v, Math.hypot(x - a[0] - vx * t, y - a[1] - vy * t) - a[2] - (b[2] - a[2]) * t);
  }
  return v;
};
const within = (a: Pen, b: Pen): Pen => (x, y) => Math.max(a(x, y), b(x, y));
const off = (a: Pen, b: Pen): Pen => (x, y) => Math.max(a(x, y), -b(x, y));
const mirror = (a: Pen): Pen => (x, y) => a(-x, y);
/** What a pen draws on the front of `s`, standing `up` pixels off it. */
const drawn = (s: Shape, up: number, pen: Pen, lo: readonly [number, number], hi: readonly [number, number], back = 0): Shape =>
  ({ d: (x, y, z) => { const d = s.d(x, y, z); return Math.max(d - up, -d - 0.6, pen(x, y), back - z); }, lo: [lo[0], lo[1], back], hi: [hi[0], hi[1], s.hi[2] + up] });

// ---- the face
interface Look { eyes: 'round' | 'sharp' | 'shut' | 'calm'; mouth: 'smile' | 'smirk' | 'grin' | 'open' | 'line' | 'none'; one?: boolean; wide?: number; brow?: string; /** How far out the nose stands, and how fat it is. */ nose?: readonly [number, number] }
const FACE = {
  skin: PALE, white: ['#ffffff', '#ffffff', '#cfd0ec'], lash: ['#33222c', '#241722', '#170e18'], glint: ['#ffffff', '#ffffff', '#f2f0ff', 0.35], pupil: ['#241630', '#1c1028', '#140a1e'],
  blush: ['#ffc0a4', '#ffa68f', '#d27c80'], lip: ['#a8434c', '#8a2f40', '#5e2038'], tooth: ['#ffffff', '#ffffff', '#d8d8f0'],
} as const;
const skull = (y: number, w: number): Shape => melt([ell([0, y + 0.6, -0.2], [8 * w, 7.2, 7.2]), ell([0, y - 2.8, 1], [7 * w, 4.5, 5.6]), ell([0, y - 6, 2.8], [2.2 * w, 1.2, 2])], 3);
/** A head, its middle at `y`, with a face drawn on it. Its paints are FACE's, and `iris` for the eyes. */
function head(f: Sculpt, y: number, o: Look): void {
  const w = o.wide ?? 1, s = skull(y, w), E = y - 1.1, at = 3.5 * w, [out, fat] = o.nose ?? [1.1, 0.6];
  // ears that stand out, and a nose
  f.on('head', 'skin', [s, ...both(ell([8 * w, y - 1.6, -0.8], [1.7, 2.1, 1.1], [0, 24, -12])), cap([0, y - 9, -0.6], [0, y - 4, -0.4], 1.7)], { k: 0.6, cell: 0.7, ink: 'face' });
  f.on('head', 'skin', [cap([0, E - 1.1, 6.4], [0, E - 2.3, 6.8 + out], fat * 0.7, fat)], { cell: 0.36, ink: out > 1.5 ? 'nose' : 'face' });
  const lay = (paint: string, up: number, pen: Pen, cell = 0.22): void => { f.on('head', paint, [drawn(s, up, pen, [-7.8, y - 7], [7.8, y + 6.5], 1)], { k: 0, cell, ink: 'face' }); };
  const sharp = o.eyes === 'sharp', h = o.eyes === 'round' ? 2.9 : 2.2;
  for (const m of o.one ? [-1] : [-1, 1]) {
    /** Drawn for the eye on the right hand, and turned over for the other. */
    const put = (p: Pen): Pen => (x, v) => p(x * m - at, v - E);
    if (o.eyes === 'shut') lay('lash', 0.4, put(stroke([-2.2, -0.6, 0.24], [-1.1, 0.6, 0.4], [0.1, 0.9, 0.44], [1.3, 0.4, 0.4], [2.4, -0.8, 0.24])));
    else {
      const tilt = sharp ? 0.42 : o.eyes === 'calm' ? -0.2 : 0, arch = sharp ? 0.1 : 0.17, heavy = o.eyes === 'calm' ? 0.62 : 1;
      // an almond: the lid is cut flat, higher at the outer corner
      const top = (x: number): number => h - 0.25 + x * tilt - x * x * arch, lid: Pen = (x, v) => v - top(x), ball = within(oval(0, 0, 2.55, h, sharp ? 10 : 4), lid), look = -0.35;
      lay('white', 0.24, put(ball)); lay('iris', 0.36, put(within(oval(look, 0.1, 1.5, h * 0.8), ball))); lay('pupil', 0.46, put(within(oval(look, 0.15, 0.85, h * 0.52), ball)));
      // the lid is the heaviest line of the face, and runs out past the eye; a thin one closes it below
      lay('lash', 0.62, put(stroke([-2.5, top(-2.4) - 0.5, 0.18], [-1.5, top(-1.5) + 0.05, 0.34 * heavy], [0, top(0) + 0.1, 0.42 * heavy], [1.6, top(1.6) + 0.1, 0.5 * heavy], [2.6, top(2.5) - 0.1, 0.44 * heavy], [2.7 + 0.7 * heavy ** 3, top(2.5) + (sharp ? 0.6 : -0.1), 0.12])));
      lay('lash', 0.5, put(stroke([2.65, top(2.5) - 0.2, 0.3], [2.4, -h * 0.4, 0.2], [1.3, -h * 0.9, 0.2], [0, -h - 0.02, 0.14])));
      lay('glint', 0.72, (x, v) => oval(at * m + look * m - 0.55, E + h * 0.34, 0.58, 0.66)(x, v));
    }
    // the brows do the acting, so they are thick and stand clear of the eye
    if (o.brow) lay(o.brow, 0.62, put(sharp ? stroke([-2.2, 2.5, 0.62], [0.6, 3.9, 0.6], [3.2, 4.9, 0.2]) : stroke([-1.8, h + 1.5, 0.34], [0.2, h + 2.1, 0.55], [2.6, h + 1.3, 0.2])));
  }
  lay('blush', 0.16, (x, v) => oval(5.2 * w, E - 3.3, 1.3, 0.8)(Math.abs(x), v), 0.28);
  const M = y - 5.1;
  if (o.mouth === 'smile') lay('lash', 0.4, stroke([-1.5, M + 0.35, 0.14], [-0.6, M - 0.05, 0.24], [0.6, M - 0.05, 0.24], [1.6, M + 0.45, 0.14]));
  if (o.mouth === 'smirk') lay('lash', 0.4, stroke([-1.4, M - 0.1, 0.16], [0.4, M - 0.1, 0.26], [1.8, M + 0.5, 0.26], [2.4, M + 1.1, 0.14]));
  if (o.mouth === 'line') lay('lash', 0.4, stroke([-1, M, 0.2], [1.1, M + 0.1, 0.2]));
  if (o.mouth === 'open' || o.mouth === 'grin') {
    const big = o.mouth === 'grin' ? 2.4 : 1.6, bowl = within(oval(0, M + 0.7, big, 1.7), (_x, v) => v - M - 0.7);
    lay('lash', 0.34, (x, v) => bowl(x, v) - 0.22); lay('lip', 0.42, bowl); lay('tooth', 0.5, within(bowl, (_x, v) => M + (o.mouth === 'grin' ? -0.25 : 0.2) - v));
  }
}

// ---- the hair
/** A fat lock of hair, drawn to a point and bent through `by`. */
const lock = (a: P3, by: P3, b: P3, r: number): Shape[] => rope(([[0, 0.8], [0.3, 1], [0.6, 0.78], [0.85, 0.4], [1, 0.1]] as const).map(([t, w]) => {
  const q = (i: 0 | 1 | 2): number => a[i] * (1 - t) ** 2 + by[i] * 2 * t * (1 - t) + b[i] * t * t;
  return [q(0), q(1), q(2), r * w] as const;
}));
/** Hair close to the skull, `up` pixels off it, open over the face below `brow`. */
const mop = (y: number, w: number, brow: number, up = 0.9): Shape[] => [ell([0, y + 1, -0.8], [8 * w + up, 7.2 + up, 7.1 + up]), cut(ell([0, brow - 7, 8], [7.4 * w, 8, 7.4]), 0.5), cut(box([0, y - 12, 0], [14, 7, 14], 0.3), 0.6)];
/** The turned-up end of a short sleeve, `r` round, at the elbow. */
const cuffs = (f: Sculpt, b: Build, r: number, paint: string): Sculpt => f.on('armA', paint, [cap([-b.arm[0] - (b.fore[0] - b.arm[0]) * 0.72, b.fore[1] + (b.arm[1] - b.fore[1]) * 0.28, 0.4], [-b.fore[0] - 0.2, b.fore[1] - 0.5, 0.5], r, r * 1.12)], { cell: 0.5 }).on('armB', paint, [cap([b.arm[0] + (b.fore[0] - b.arm[0]) * 0.72, b.fore[1] + (b.arm[1] - b.fore[1]) * 0.28, 0.4], [b.fore[0] + 0.2, b.fore[1] - 0.5, 0.5], r, r * 1.12)], { cell: 0.5 });
/** Hands with a thumb, and big ones. */
const fists = (f: Sculpt, b: Build, r: number, paint = 'skin'): void => {
  for (const [e, m] of [['foreA', -1], ['foreB', 1]] as const) f.on(e, paint, [ell([b.hand[0] * m, b.hand[1], 1.5], [r, r * 1.1, r]), cap([(b.hand[0] - r * 0.5) * m, b.hand[1] + 0.3, 2], [(b.hand[0] - r) * m, b.hand[1] - 0.2, 1.8 + r], r * 0.42, r * 0.36)], { k: 0.4, cell: 0.5, ink: `${e}hand` });
};

function mage(): Sculpt {
  const b = HERO, Y = 28.4, f = new Sculpt('mage', 47, skeleton(b, [['tip', 'head', 0, 40, -2]]), {
    ...FACE, iris: ['#3f8fe8', '#2f6fd0', '#24408c'], hair: ['#f2f7ff', '#c3d2f4', '#8794d0'], robe: ['#4f86ec', '#2c57b8', '#1a2f74'], cape: ['#3a62c4', '#223f8e', '#152455'], front: ['#fff6e2', '#f2dcb4', '#b7948c'], trouser: ['#fff6e2', '#ead9bc', '#a89098'], trim: GOLD, boot: LEATHER, belt: LEATHER, wood: WOOD, gem: GEM,
  });
  legs(f, b, 1.75, 5, 4.2);
  f.on('skirt', 'robe', [rough(drum([0, 8.6, 0], 3.6, 6.8, 3.8, 0.6), 0.6, pleats(5, 0.45, 12))], { ink: 'robe', cell: 0.7 }).on('skirt', 'trim', [ring([0, 5.5, 0], 6.55, 0.55)], { cell: 0.5 });
  f.on('torso', 'robe', [cap([0, 12, 0], [0, 17.6, 0], 3.7, 3.5)], { ink: 'robe' }).on('torso', 'belt', [ring([0, 11.8, 0], 3.9, 0.85)], { cell: 0.5 }).on('torso', 'trim', [ring([0, 11.8, 4.4], 1.1, 0.45, [90, 0, 0])], { cell: 0.36 });
  // a short cape with a curl of gold down each edge
  f.on('torso', 'cape', [drum([0, 17.4, -0.5], 2.9, 6.6, 3.4, 0.9), cut(cap([0, 20, 5], [0, 13, 7], 1.2, 3.6), 0.4)], { cell: 0.6, ink: 'cape' }).on('torso', 'trim', [ring([0, 15, -0.5], 6.3, 0.5), cut(cap([0, 20, 5], [0, 13, 7], 1.2, 3.4), 0.1)], { k: 0, cell: 0.42 }).on('torso', 'gem', [ell([0, 19, 4], [1.3, 1.3, 0.9])], { cell: 0.4 });
  arms(f, b, [1.7, 1.4, 2.3, 0], 'robe'); fists(f, b, 1.9);
  for (const [e, m] of [['foreA', -1], ['foreB', 1]] as const) f.on(e, 'trim', [ring([7.9 * m, 11.3, 1.2], 2, 0.5, [8, 0, 20 * m])], { cell: 0.42 });
  head(f, Y, { eyes: 'round', mouth: 'smile' });
  // a fringe of two fat locks parted to one side, and one before each ear
  f.on('head', 'hair', [...mop(Y, 1, Y + 5), ...lock([4, Y + 7, 5], [0, Y + 6.4, 10], [-6.6, Y + 2.8, 7], 2.4), ...lock([4, Y + 7, 4], [6.4, Y + 6.4, 9], [8, Y + 1.6, 5], 2.1), ...both(...lock([7.4, Y + 3, 1], [9.8, Y - 2, 3], [7.6, Y - 6.6, 4], 1.6)), ...both(...lock([5, Y, -5], [8, Y - 5, -8], [10, Y - 6.6, -7], 2.4)), ...lock([0, Y, -6], [0, Y - 6, -9], [1, Y - 8.6, -11.4], 2.7)], { k: 0.7, cell: 0.6, ink: 'hair' });
  // the hat: a wide brim swept up at the sides, and a crown that ends in a swirl
  f.on('head', 'robe', [bend(drum([0, Y + 6, -1.2], 0.9, 13.6, 12.8, 0.7), 4, (x, z) => x * x * 0.016 + z * 0.16 + Math.max(0, z) * 0.1), drum([0, Y + 9, -1.8], 3.4, 7.6, 5.6, 1, [-8, 0, 0])], { k: 1.2, ink: 'hat', cell: 0.8 });
  f.on('tip', 'robe', rope([[0, 39.6, -2, 5.4], [-0.6, 44, -3.4, 4], [1.4, 48, -5, 3.1], [6, 50, -5.6, 2.4], [10.4, 47.4, -5, 1.8], [10.6, 43, -4, 1.3], [7.6, 42, -3.4, 0.9], [7, 44.4, -3.4, 0.45]]), { k: 0.8, ink: 'hat', cell: 0.7 });
  f.on('head', 'trim', [ring([0, Y + 7.8, -1.4], 7.5, 0.95, [-8, 0, 0])], { cell: 0.5 }).on('head', 'gem', [ell([0, Y + 8.6, 6.2], [1.5, 1.7, 0.8])], { cell: 0.4 });
  // a staff that ends in the same swirl, the crystal caught in it
  f.on('tool', 'wood', [cap([9.4, 0, 2.6], [9.4, 29, 2.6], 0.95, 1.1), ...rope([[9.4, 29, 2.6, 1.1], [8, 34, 2.6, 1.2], [10.4, 38.4, 2.6, 1.15], [14.4, 37.4, 2.6, 1], [15, 33.4, 2.6, 0.8], [13, 32, 2.6, 0.5]])], { k: 0.4, cell: 0.5 });
  return f.on('tool', 'gem', [ell([11.6, 34.6, 2.6], [1.9, 2.3, 1.9])], { k: 0, cell: 0.5 });
}

function maren(): Sculpt {
  const b: Build = { hip: 7, leg: 3, chest: 8, neck: 18.6, arm: [6, 16.4], fore: [9.4, 13], hand: [10.6, 9.4] }, Y = 25.6, W = 1.04, f = new Sculpt('maren', 38, skeleton(b), {
    ...FACE, iris: ['#6a8a5c', '#4a6a44', '#2c4434'], hair: ['#f6f4fb', '#cdc9de', '#8a86ac'], dress: ['#5cb878', '#2f8a58', '#1a5048'], apron: ['#fffaf0', '#f6ead2', '#bda69c'], trim: ['#ff8f6c', '#e0573f', '#8f2f3c'], trouser: ['#fffaf0', '#f6ead2', '#bda69c'], boot: ['#a05a4a', '#743a38', '#46232e'], wood: WOOD, glass: GOLD,
  });
  legs(f, b, 1.7, 2.6, 4);
  // a bell of a skirt and a bosom: the two halves of an hourglass, and no waist between
  f.on('skirt', 'dress', [rough(drum([0, 6.2, 0], 4.8, 9.4, 6.4, 1.6), 0.6, pleats(7, 0.5, 11))], { ink: 'dress', cell: 0.8 }).on('torso', 'dress', [ell([0, 13.4, 0.2], [7, 5.6, 6])], { ink: 'dress' });
  f.on('skirt', 'apron', [cap([0, 9.6, 2], [0, 4.6, 5.6], 4.6, 4.6), cut(box([0, 0, 6], [12, 2.6, 12], 0.2), 0.3)], { cell: 0.7, ink: 'apron' }).on('torso', 'apron', [cap([0, 11.6, 2.4], [0, 14.6, 2.8], 4.2, 3.6), ring([0, 9.6, 0], 6.5, 0.7)], { k: 0.5, cell: 0.6, ink: 'apron' });
  f.on('torso', 'apron', both(...lock([0.4, 10, -6.4], [4, 14, -9.6], [6.6, 10.4, -8], 1.7)), { cell: 0.55, ink: 'bow' }).on('torso', 'trim', [ring([0, 18, 0], 3.6, 1.2), ell([0, 17, 4.6], [1.5, 1.3, 1])], { cell: 0.5 });
  cuffs(arms(f, b, [2.6, 1.7, 1.4, 0], 'dress', 'skin'), b, 2.5, 'dress'); fists(f, b, 1.9);
  head(f, Y, { eyes: 'shut', mouth: 'smile', brow: 'hair', wide: W, nose: [1.6, 1.25] });
  f.on('head', 'hair', [...mop(Y, W, Y + 4.4), ...both(...lock([0.6, Y + 7.6, 4.4], [6.4, Y + 7, 7.4], [8.6, Y - 0.6, 4], 2.4)), ...both(...lock([8.4, Y + 1, 1], [10.6, Y - 2, 2], [8.6, Y - 4, 3.6], 1.3))], { k: 0.7, cell: 0.6, ink: 'hair' });
  // the bun is a swirl, pinned through
  f.on('head', 'hair', [ell([0, Y + 10.4, -2.4], [4.6, 3.6, 4.4]), ...rope([[4, Y + 11, -2.4, 1.8], [2, Y + 13.4, 1, 1.9], [-2.4, Y + 14, -1.6, 1.8], [0, Y + 15, -4, 1.4], [1.6, Y + 16.4, -2, 0.7]])], { k: 0.6, cell: 0.55, ink: 'bun' }).on('head', 'trim', [cap([-7, Y + 9, -2.4], [7, Y + 12.4, -2.4], 0.55), ell([7.4, Y + 12.6, -2.4], [1.4, 1.4, 1.4])], { cell: 0.42 });
  f.on('head', 'glass', both(ring([3.5, Y - 1.9, 7.6], 2.5, 0.3, [90, 0, 0])), { k: 0, cell: 0.32, ink: 'glass' });
  return f.on('tool', 'wood', [cap([11.4, 2, 2.6], [11.4, 19, 2.6], 0.85), ell([11.4, 22, 2.8], [2.7, 3.4, 1.3])], { k: 0.8, cell: 0.5 });
}

function tobin(): Sculpt {
  const b: Build = { hip: 12, leg: 2.4, chest: 13, neck: 25.4, arm: [4.4, 23.4], fore: [7.8, 17.6], hand: [9.2, 11.4] }, Y = 32, W = 0.92, f = new Sculpt('tobin', 47, skeleton(b), {
    ...FACE, skin: TAN, iris: ['#9a6a3c', '#6e4526', '#40281f'], hair: ['#c07a3e', '#8a4f28', '#4f2b26'], shirt: ['#ffa656', '#ec7430', '#9c3c34'], trouser: ['#6fa2e4', '#3f70bc', '#28457e'], straw: ['#fff0a4', '#f0c75c', '#b07e3c'], band: ['#ea5a48', '#c03838', '#742438'], boot: LEATHER, wood: WOOD, steel: STEEL,
  });
  // a pear on two sticks: all belly and boots
  legs(f, b, 1.7, 5.4, 4.8);
  f.on('hips', 'trouser', [ell([0, 13.6, 0.4], [6, 4.4, 5.2])], { ink: 'bib' }).on('torso', 'trouser', [cap([0, 15, 0.8], [0, 19, 0.6], 5.3, 4), cut(box([0, 24.4, 0], [9, 3, 9], 0.2), 0.3)], { ink: 'bib' }).on('torso', 'shirt', [cap([0, 16, 0], [0, 22.4, 0], 5, 3.7)]);
  f.on('torso', 'trouser', both(...rope([[2.4, 20.6, 4.6, 0.85], [2.8, 24, 3, 0.85], [2.8, 25.2, 0, 0.85], [2.6, 23, -3.6, 0.85], [1.6, 16, -5, 0.85]])), { k: 0.2, cell: 0.46, ink: 'strap' }).on('torso', 'straw', both(ell([2.4, 20.4, 4.9], [0.9, 0.9, 0.6])), { cell: 0.36 }).on('torso', 'band', [ring([0, 25, 0], 3, 1.3), ...lock([1, 24.6, 3], [2, 22, 5], [3.6, 19.4, 4.6], 1.2)], { k: 0.4, cell: 0.5 });
  cuffs(arms(f, b, [1.9, 1.5, 1.3, 0], 'shirt', 'skin'), b, 2.2, 'shirt'); fists(f, b, 2.3);
  head(f, Y, { eyes: 'calm', mouth: 'grin', brow: 'hair', wide: W, nose: [2.6, 1.7] });
  // a chin of beard, and sideburns that flick out
  f.on('head', 'hair', [...mop(Y, W, Y + 5.2), ...both(...lock([7.2, Y + 1, 0.6], [9, Y - 4, 2], [10.4, Y - 4.4, 0], 1.7)), ...lock([2, Y + 7, 5], [-1, Y + 6.4, 9], [-5.4, Y + 4, 6.4], 1.9), ...lock([0, Y, -6], [0, Y - 5, -8.6], [0, Y - 6, -11], 2.6)], { k: 0.7, cell: 0.6, ink: 'hair' }).on('head', 'hair', [ell([0, Y - 7.4, 3.4], [2.6, 1.6, 1.8]), ...lock([0, Y - 7.4, 4], [0, Y - 10, 5], [1, Y - 11, 8], 1.8)], { k: 0.6, cell: 0.5, ink: 'beard' });
  f.on('head', 'straw', [bend(rough(drum([0, Y + 6.6, -1], 1, 13.4, 12.6, 0.7), 0.3, (x, _y, z) => 0.25 * Math.sin(Math.atan2(z, x) * 14)), 4, (x, z) => x * x * 0.018 + z * 0.12 + Math.max(0, z) * 0.12), drum([0, Y + 9.6, -1.4], 3.4, 6.8, 5.4, 1.6)], { k: 1, cell: 0.75 }).on('head', 'band', [ring([0, Y + 9, -1.4], 6.75, 1)], { cell: 0.5 });
  f.on('head', 'straw', [cap([1.6, Y - 5.2, 7.4], [6, Y - 4, 11.4], 0.32), ell([6.4, Y - 3.9, 11.8], [1.3, 0.6, 0.7], [0, -40, 14])], { k: 0.3, cell: 0.32 });
  f.on('tool', 'wood', [cap([10.2, 3, 2.8], [10.2, 30, 2.8], 0.9), cap([8, 30.6, 2.8], [12.4, 30.6, 2.8], 0.9)], { k: 0.3, cell: 0.5 });
  return f.on('tool', 'steel', [box([10.2, 1.6, 3], [2.8, 3.2, 0.6], 0.5), cap([10.2, 4.6, 2.9], [10.2, 6.4, 2.8], 1.3, 1)], { k: 0.5, cell: 0.5 });
}

function isolde(): Sculpt {
  const b: Build = { hip: 10.4, leg: 2.7, chest: 11.4, neck: 22.4, arm: [5.4, 20], fore: [9, 15.4], hand: [10.6, 9.6] }, Y = 29.6, f = new Sculpt('isolde', 42, skeleton(b, [['tail', 'head', 0, 35, -6]]), {
    ...FACE, skin: TAN, iris: ['#f0a03c', '#c06a24', '#6e3424'], hair: ['#ff7048', '#dc3636', '#82203c'], shirt: ['#fff6e4', '#eedcb8', '#b0918a'], apron: ['#94644c', '#633f36', '#3a262e'], trouser: ['#7c6c94', '#51446c', '#332a4a'], boot: ['#7c5a4c', '#50383a', '#30202e'], wood: WOOD, steel: STEEL, trim: GOLD, lens: ['#bff4ff', '#6ad4ee', '#3486b4'],
  });
  legs(f, b, 2.1, 5.6, 4.6);
  // shoulders first, and everything under them runs to a point
  f.on('hips', 'trouser', [ell([0, 11, 0], [4.7, 2.8, 3.6])]).on('torso', 'shirt', [cap([0, 13, 0], [0, 15, 0], 3.4), cap([-3.4, 19, 0], [3.4, 19, 0], 3.6)], { k: 4, ink: 'shirt' });
  f.on('torso', 'apron', [cap([0, 12.8, 0.9], [0, 14, 0.9], 3.5), cap([-1.8, 17.6, 1], [1.8, 17.6, 1], 3.5), cut(box([0, 16, -5], [9, 12, 6], 0.1), 0.2)], { k: 3, cell: 0.6, ink: 'apron' }).on('skirt', 'apron', [cap([0, 11.6, 1.8], [0, 6.4, 3.2], 3.1, 3.9), cut(box([0, 2, 4], [9, 2.6, 9], 0.2), 0.3), cut(box([0, 8, -5], [9, 9, 6], 0.1), 0.2)], { cell: 0.6, ink: 'apron' }).on('torso', 'trim', [ring([0, 11.8, 0.2], 4.2, 0.85), box([0, 11.8, 4.6], [1.5, 1.4, 0.6], 0.4)], { cell: 0.46 });
  cuffs(arms(f, b, [2.7, 1.8, 1.7, 0], 'shirt', 'skin'), b, 2.6, 'shirt');
  for (const [e, m] of [['foreA', -1], ['foreB', 1]] as const) f.on(e, 'apron', [cap([9.3 * m, 14.2, 0.8], [9.8 * m, 12.4, 1.2], 2.9, 2.2)], { cell: 0.55, ink: `${e}hand` });
  fists(f, b, 2.7, 'apron');
  head(f, Y, { eyes: 'sharp', mouth: 'smirk', brow: 'hair', nose: [1.3, 0.75] });
  f.on('head', 'hair', [...mop(Y, 1, Y + 5), ...lock([-1, Y + 7, 4], [6, Y + 5, 8.6], [8.6, Y + 1, 4.6], 2.1), ...lock([1, Y + 7, 4], [-6, Y + 5, 8.6], [-8.6, Y + 1, 4.6], 2.1), ...both(...lock([7.8, Y + 2, 1], [9.8, Y - 3, 3], [7.4, Y - 7.4, 4.4], 1.5))], { k: 0.7, cell: 0.6, ink: 'hair' });
  f.on('head', 'steel', [ring([0, Y + 5.6, -0.8], 8, 0.8, [-10, 0, 0]), ...both(drum([3, Y + 6.6, 7.6], 1.3, 2.9, 2.7, 0.5, [66, 0, 0]))], { k: 0.2, cell: 0.46, ink: 'goggles' }).on('head', 'lens', both(ell([3, Y + 7.1, 8.8], [2, 2, 0.7], [-24, 0, 0])), { cell: 0.42, ink: 'lens' });
  // a flame of a tail, straight up and over
  f.on('tail', 'hair', [...rope([[0, 36, -6, 2.4], [0, 41, -8.6, 4], [0.6, 42, -13.6, 4.2], [1, 36, -16.6, 3.4], [0, 30, -16, 2], [-1, 26.6, -13.8, 0.3]]), ...lock([1.6, 42, -10], [5, 46, -13], [6.4, 45.6, -18], 2.3), ...lock([-1.6, 41, -11], [-5, 43, -15], [-5.6, 41, -20], 2.2)], { k: 0.8, cell: 0.7, ink: 'tail' }).on('tail', 'trim', [ring([0, 37, -6.4], 2.5, 0.8, [28, 0, 0])], { cell: 0.46 });
  f.on('tool', 'wood', [cap([11.2, 1, 3], [11.2, 20, 3], 1)], { cell: 0.5 });
  return f.on('tool', 'steel', [box([11.2, 22, 3], [4.6, 3.6, 3.6], 0.7), ...[-1, 1].map(m => box([11.2 + 5 * m, 22, 3], [1, 4.3, 4.3], 0.6))], { k: 0.3, cell: 0.6 });
}

function wick(): Sculpt {
  const b: Build = { hip: 6.6, leg: 2.1, chest: 7.4, neck: 14, arm: [3.2, 12.6], fore: [5.6, 9.6], hand: [6.8, 6.4] }, Y = 21.4, f = new Sculpt('wick', 33, skeleton(b, [['tail', 'torso', 2, 14, -3]]), {
    ...FACE, iris: ['#6cc46a', '#3f9450', '#25563f'], hair: ['#d08a48', '#9a5a2c', '#5a322a'], tunic: ['#ffe560', '#f6bf30', '#b4742c'], scarf: ['#ff7058', '#d84040', '#80283c'], trouser: ['#7a9ad8', '#4a68ac', '#2e4076'], boot: LEATHER, strap: LEATHER,
  });
  legs(f, b, 1.6, 3.6, 3.7);
  f.on('skirt', 'tunic', [drum([0, 6.4, 0], 2.4, 5.2, 3.3, 0.6)], { ink: 'tunic', cell: 0.55 }).on('torso', 'tunic', [cap([0, 8.6, 0], [0, 11.6, 0], 3.3, 3)], { ink: 'tunic' }).on('torso', 'strap', [ring([0, 8, 0], 3.5, 0.65), ring([0, 10.4, 0], 3.9, 0.55, [0, 0, 40]), box([4.6, 6.6, 0.8], [1.5, 2.2, 2.4], 0.8)], { k: 0.2, cell: 0.45 });
  f.on('torso', 'scarf', [ring([0, 14, 0], 3.4, 1.7)], { cell: 0.55, ink: 'scarf' }).on('tail', 'scarf', [...lock([1, 14, -4], [4, 13, -10], [9, 15, -13], 2), ...lock([1, 14, -4], [2, 9, -8], [6, 7.6, -11], 1.8)], { cell: 0.55, ink: 'scarf' });
  arms(f, b, [1.5, 1.3, 1.5, 0], 'tunic'); fists(f, b, 1.7);
  head(f, Y, { eyes: 'round', mouth: 'open', brow: 'hair', nose: [0.7, 0.5] });
  // a mop that goes every way at once
  f.on('head', 'hair', [...mop(Y, 1, Y + 5), ...lock([-2, Y + 7, 5], [-1, Y + 7.6, 10], [1.4, Y + 4, 9.6], 2.2), ...lock([-3, Y + 7, 4], [-6, Y + 7, 8.4], [-7, Y + 3, 7], 2.1), ...lock([3, Y + 7, 4], [6, Y + 7.6, 8], [8, Y + 2.8, 6], 2.1),
    ...lock([5, Y + 6, 0], [10, Y + 9, 0], [14, Y + 6, -1], 2.7), ...lock([-5, Y + 6, 0], [-10, Y + 10, 0], [-14, Y + 8, -1], 2.7), ...lock([6, Y + 2, -2], [10, Y + 1, -4], [13, Y - 2.4, -5], 2.5), ...lock([-6, Y + 2, -2], [-10, Y + 1.6, -4], [-13, Y - 1.4, -5], 2.5),
    ...lock([1, Y + 7, 0], [3, Y + 13, 0], [9, Y + 13.6, 0], 2.8), ...lock([-2, Y + 7, -1], [-4, Y + 13, -2], [-8, Y + 14, -3], 2.6), ...lock([0, Y + 5, -5], [0, Y + 9, -11], [2, Y + 7, -15], 2.9), ...lock([1, Y, -6], [2, Y - 3, -11], [4, Y - 5, -13], 2.7), ...lock([-2, Y, -6], [-4, Y - 3, -10], [-7, Y - 4.4, -11], 2.5)], { k: 0.7, cell: 0.65, ink: 'hair' });
  return f;
}

function fen(): Sculpt {
  const b: Build = { hip: 6, leg: 2.6, chest: 7, neck: 16.6, arm: [4.6, 15], fore: [8.2, 11.6], hand: [9.6, 8] }, Y = 22.6, W = 1.02, f = new Sculpt('fen', 33, skeleton(b), {
    ...FACE, skin: ['#ffe0be', '#f0be98', '#b57a78'], iris: ['#9a7cd8', '#6a4cac', '#3c2a6c'], hair: WHITE, robe: ['#a48ae0', '#6c52b0', '#3d2c70'], sash: ['#7ad0c0', '#3f9c98', '#285a6c'], trouser: ['#5a5272', '#3a3350', '#241e38'], boot: ['#7c5a4c', '#50383a', '#30202e'], wood: WOOD, patch: ['#54465e', '#2a2036', '#1a1226'], trim: GOLD,
  });
  legs(f, b, 1.5, 2.4, 3.8);
  f.on('skirt', 'robe', [rough(drum([0, 5.6, -0.4], 4.6, 8, 5, 1), 0.6, pleats(5, 0.4, 9))], { ink: 'robe', cell: 0.75 }).on('torso', 'robe', [cap([0, 8.6, -0.4], [0, 13.4, -0.8], 5, 4.4)], { ink: 'robe' }).on('torso', 'sash', [ring([0, 8.4, -0.4], 5.1, 1)], { cell: 0.5 }).on('skirt', 'trim', [ring([0, 1.6, -0.4], 7.8, 0.6)], { cell: 0.5 });
  arms(f, b, [2, 1.9, 3, 0], 'robe'); fists(f, b, 1.7);
  for (const [e, m] of [['foreA', -1], ['foreB', 1]] as const) f.on(e, 'trim', [ring([9.2 * m, 8.9, 1.1], 2.8, 0.5, [8, 0, 20 * m])], { cell: 0.42 });
  head(f, Y, { eyes: 'sharp', mouth: 'none', brow: 'skin', wide: W, one: true, nose: [3, 1.6] });
  f.on('head', 'patch', [drawn(skull(Y, W), 0.6, (x, y) => Math.min(oval(3.5, Y - 1.2, 2.7, 2.6)(x, y), stroke([-8, Y + 5.6, 0.4], [0, Y + 2.6, 0.4], [8.4, Y - 0.6, 0.4])(x, y)), [-8.4, Y - 5], [8.6, Y + 7])], { k: 0, cell: 0.3, ink: 'patch' });
  // brows like wings, whiskers like waves, and a beard that curls up at the foot
  f.on('head', 'hair', both(...lock([1, Y + 2.4, 7.6], [6, Y + 3.4, 9.4], [12, Y + 7.6, 5], 1.5)), { k: 0.5, cell: 0.45, ink: 'brow' }).on('head', 'hair', [...both(...lock([7.6, Y + 1, -2], [12, Y, -3], [14, Y + 3.6, -5], 2.6)), ...both(...lock([7, Y - 2, -2.6], [11, Y - 5, -4], [13.4, Y - 3.6, -6], 2.4)), ell([0, Y - 1.6, -3.8], [7.8, 4.4, 4.8])], { k: 0.7, cell: 0.6, ink: 'back' });
  f.on('head', 'hair', [ell([0, Y - 6, 4.4], [5.6, 2.8, 3.6]), ...rope([[0, Y - 7, 5, 4.4], [0, Y - 12, 7, 3.6], [0.6, Y - 16.4, 8.6, 2.4], [2.6, Y - 18, 11, 1.4], [4.4, Y - 16, 11.6, 0.4]])], { k: 1, cell: 0.6, ink: 'beard' }).on('head', 'hair', both(...lock([0.4, Y - 4.4, 7.8], [5, Y - 6.4, 10], [9.4, Y - 2.6, 7.4], 1.7)), { k: 0.4, cell: 0.45, ink: 'lip' });
  return f.on('tool', 'wood', [cap([10.2, 0, 2.6], [10.2, 19, 2.6], 0.95, 1.1), ...rope([[10.2, 19, 2.6, 1.1], [9.6, 23, 2.6, 1.3], [6.6, 24.4, 2.6, 1.2], [5, 22, 2.6, 0.9], [6.4, 20.8, 2.6, 0.5]])], { k: 0.4, cell: 0.5 });
}

export const ANIME: ReadonlyArray<() => Sculpt> = [mage, maren, tobin, isolde, wick, fen];
