// The cast: every character of the game as clay. Places are in game pixels, y up, z toward the viewer, the figure
// facing south. A name ending in A is the side on the viewer's left, in B the side on the right.
import { both, box, cap, cut, drum, ell, ring, rope, rough } from './sdf';
import { Sculpt } from './sculpt';

const SKIN = ['#ffdcb4', '#f3bd8f', '#c67f68'] as const, INK = '#2a2036', WHITE = ['#ffffff', '#f4f1ea', '#b9b4d0'] as const, WOOD = ['#c98f4e', '#9a6233', '#5c3626'] as const;
const LEATHER = ['#a8703f', '#7c4c2c', '#4b2b26'] as const, GOLD = ['#ffe58a', '#e9b23f', '#a86c2c'] as const, STEEL = ['#d5dbe4', '#8f99ad', '#525a78'] as const;

type J = readonly [string, string, number, number, number];
/** The skeleton of anyone who walks on two legs. `s` scales it. */
const people = (s = 1, extra: J[] = []): J[] => [
  ['root', '', 0, 0, 0], ['hips', 'root', 0, 7 * s, 0], ['skirt', 'hips', 0, 9 * s, 0], ['torso', 'hips', 0, 8 * s, 0], ['head', 'torso', 0, 17 * s, 0],
  ['armA', 'torso', -5.2 * s, 15.6 * s, 0], ['foreA', 'armA', -7.8 * s, 11.6 * s, 0.5], ['armB', 'torso', 5.2 * s, 15.6 * s, 0], ['foreB', 'armB', 7.8 * s, 11.6 * s, 0.5],
  ['legA', 'hips', -2.9 * s, 7 * s, 0], ['legB', 'hips', 2.9 * s, 7 * s, 0], ['tool', 'foreB', 9 * s, 8.4 * s, 1.5], ...extra,
];
/** A face looking south, its eyes `y` high and `z` out: big dark eyes with a glint, warm cheeks, a small nose. */
function face(f: Sculpt, y: number, z: number, o: { x?: number; brow?: string; browTilt?: number; nose?: number; smile?: boolean; patch?: boolean } = {}): Sculpt {
  const x = o.x ?? 3.3, sides = o.patch ? [-x] : [-x, x];
  f.on('head', 'eye', sides.map(X => ell([X, y, z], [1.25, 1.95, 0.8])), { k: 0, cell: 0.42, ink: 'face' });
  f.on('head', 'glint', sides.map(X => ell([X + 0.45, y + 0.8, z + 0.62], [0.55, 0.6, 0.35])), { k: 0, cell: 0.28, ink: 'face' });
  f.on('head', 'blush', both(ell([x + 1.9, y - 2.4, z - 1.15], [1.5, 0.9, 0.7])), { k: 0, cell: 0.4, ink: 'face' });
  if (o.nose !== 0) f.on('head', 'skin', [ell([0, y - 1.3, z + 0.7], [o.nose ?? 0.85, (o.nose ?? 0.85) * 0.85, 0.8])], { cell: 0.4, ink: 'face' });
  if (o.smile !== false) f.on('head', 'eye', [cap([-0.9, y - 3.3, z + 0.05], [0, y - 3.7, z + 0.15], 0.3), cap([0, y - 3.7, z + 0.15], [0.9, y - 3.3, z + 0.05], 0.3)], { k: 0.2, cell: 0.28, ink: 'face' });
  if (o.brow) f.on('head', o.brow, both(cap([x - 1.3, y + 2.9 - (o.browTilt ?? 0), z + 0.1], [x + 1.4, y + 2.9 + (o.browTilt ?? 0), z - 0.5], 0.5)), { k: 0, cell: 0.35, ink: 'face' });
  return f;
}
const FACE = { eye: ['#4a3a5c', INK, '#1a1226'], glint: ['#ffffff', '#ffffff', '#e8e4ff', 0.3], blush: ['#ffb39a', '#f0957f', '#c06a68'] } as const;
/** Two legs in boots. */
const legs = (f: Sculpt, trouser: string, boot: string, s = 1, r = 2.1): Sculpt => {
  for (const [b, x] of [['legA', -2.9 * s], ['legB', 2.9 * s]] as const) {
    f.on(b, trouser, [cap([x, 7.5 * s, 0], [x, 3 * s, 0], r)]);
    f.on(b, boot, [cap([x, 3.1 * s, 0], [x, 1.9 * s, 0], r * 1.12), ell([x, 1.35 * s, 1.3], [r * 1.12, 1.35 * s, r * 1.6])], { k: 1 });
  }
  return f;
};
/** Two arms: a sleeve to the elbow, one to the wrist, wide at its end, and a hand. */
const arms = (f: Sculpt, sleeve: string, cuff = sleeve, s = 1, wide = 2.3): Sculpt => {
  for (const [a, b, m] of [['armA', 'foreA', -1], ['armB', 'foreB', 1]] as const) {
    f.on(a, sleeve, [cap([5.2 * s * m, 15.4 * s, 0], [7.8 * s * m, 11.6 * s, 0.5], 2.35 * s, 2.1 * s)], { ink: a });
    f.on(b, cuff, [cap([7.8 * s * m, 11.6 * s, 0.5], [8.8 * s * m, 9.5 * s, 1.3], 2.05 * s, wide * s)], { ink: cuff === sleeve ? a : b });
    f.on(b, 'skin', [ell([9.1 * s * m, 8 * s, 1.7], [1.75 * s, 1.8 * s, 1.75 * s])], { cell: 0.6 });
  }
  return f;
};
const HEAD = [0, 24, 0] as const;

function mage(): Sculpt {
  const f = new Sculpt('mage', 47, people(1, [['tip', 'head', 0.6, 37, -1.5]]), {
    skin: SKIN, ...FACE, hair: WHITE, robe: ['#4f86e0', '#2f59b4', '#1f2f78'], deep: ['#3a66c0', '#24459a', '#192562'], trim: GOLD, boot: LEATHER, strap: LEATHER, wood: WOOD, gem: ['#d6fbff', '#5fd0f5', '#2d7fd0', 0.75],
  });
  legs(f, 'deep', 'boot');
  f.on('skirt', 'robe', [drum([0, 6.3, 0], 3.4, 7.6, 5.7, 1.2)], { k: 2, ink: 'robe' }).on('skirt', 'trim', [ring([0, 3.7, 0], 7.1, 0.75)], { cell: 0.7 });
  f.on('torso', 'robe', [cap([0, 9, 0], [0, 14.6, 0], 5.9, 4.7)], { ink: 'robe' });
  f.on('torso', 'strap', [ring([0, 9.6, 0], 5.8, 0.8)], { cell: 0.6 }).on('torso', 'trim', [box([0, 9.6, 5.9], [1.3, 1.2, 0.7], 0.3)], { cell: 0.45 });
  f.on('torso', 'deep', [drum([0, 15.6, 0], 1.7, 7, 4.2, 0.9)], { k: 1 });
  arms(f, 'robe', 'robe', 1, 3);
  for (const [b, m] of [['foreA', -1], ['foreB', 1]] as const) f.on(b, 'trim', [ring([8.9 * m, 9.2, 1.4], 2.45, 0.55, [20, 0, 22 * m])], { cell: 0.5 });
  f.on('head', 'skin', [ell(HEAD, [8.3, 7.4, 7.7]), ...both(ell([8.1, 23, 0], [1.4, 1.9, 1.3]))], { ink: 'face' });
  f.on('head', 'hair', [ell([0, 25, -0.9], [9.2, 8.1, 8.4]), cut(ell([0, 21.6, 8.4], [7.3, 6.9, 6.9]), 0.6), cap([-7.4, 23, 3.6], [-7.6, 18.4, 3], 1.7, 0.8), cap([7.4, 23, 3.6], [7.6, 18.4, 3], 1.7, 0.8), cap([-3.4, 28.8, 6.6], [-0.6, 26.4, 7.7], 1.7, 0.6), cap([1.6, 29, 6.8], [4.6, 26.6, 7], 1.8, 0.6)], { k: 1.4, cell: 0.75 });
  face(f, 22.6, 7.35, { brow: 'hair', browTilt: 0.2 });
  // the hat: a wide brim that dips front and back, a tall crown that bends over at the tip, a gold band
  f.on('head', 'robe', [rough(drum([0, 29.4, -0.6], 0.95, 13.4, 12.2, 0.8), 1.4, (x, _y, z) => -(z * z - x * x) * 0.0058), drum([0, 33.4, -1], 4.2, 8, 4.7, 1)], { k: 2.4, ink: 'hat', cell: 0.95 });
  f.on('tip', 'robe', rope([[0, 36.6, -1, 4.5], [1.4, 41, -2.4, 3], [4.4, 44.4, -4, 1.9], [8, 44.6, -5, 0.95]]), { k: 1.2, ink: 'hat' });
  f.on('head', 'trim', [ring([0, 31.2, -0.9], 7.75, 0.95)], { cell: 0.7 }).on('head', 'gem', [ell([0, 31.4, 7], [1.7, 1.7, 0.9])], { cell: 0.45 });
  // his staff: a crook of wood with a crystal floating in it
  f.on('tool', 'wood', [cap([9.8, -0.4, 2.2], [9.8, 25, 2.2], 0.95, 1.05), ...rope([[9.8, 25, 2.2, 1.1], [7.6, 28.4, 2.2, 1.05], [9.4, 32.4, 2.2, 0.95], [12.6, 31, 2.2, 0.75]]), cap([9.8, 25, 2.2], [12.4, 27.4, 2.2], 0.9, 0.5)], { k: 0.8, cell: 0.6 });
  return f.on('tool', 'gem', [ell([10.2, 29.2, 2.3], [1.75, 2.4, 1.75])], { cell: 0.55 });
}

function maren(): Sculpt {
  const f = new Sculpt('maren', 38, people(0.97), {
    skin: ['#ffd9b8', '#efb78f', '#bf7d6c'], ...FACE, hair: ['#e6e4ea', '#b4b2c2', '#77748f'], dress: ['#5fae68', '#37804f', '#1f5146'], apron: ['#fffaf0', '#f3e6cb', '#c4a99a'], boot: LEATHER, wood: WOOD, glass: GOLD,
  });
  legs(f, 'dress', 'boot', 0.97);
  f.on('skirt', 'dress', [drum([0, 6, 0], 3.9, 8.4, 6.2, 1.6)], { ink: 'dress' }).on('torso', 'dress', [cap([0, 9.4, 0], [0, 13.6, 0], 6.5, 5.2)], { ink: 'dress' });
  f.on('skirt', 'apron', [box([0, 6.2, 6.6], [4.7, 3.5, 1.4], 1.2, [-14, 0, 0])], { k: 1 }).on('torso', 'apron', [box([0, 12.2, 5.2], [3.2, 2.9, 1.1], 0.9, [-8, 0, 0]), ring([0, 9.3, 0], 6.25, 0.7)], { k: 0.8 });
  f.on('torso', 'apron', [ell([-1.7, 9.4, -6.8], [2, 1.2, 0.8], [0, 0, 24]), ell([1.7, 9.4, -6.8], [2, 1.2, 0.8], [0, 0, -24])], { k: 0.3, cell: 0.5 });
  arms(f, 'dress', 'dress', 0.97);
  f.on('head', 'skin', [ell([0, 23.4, 0], [8.2, 7.3, 7.6]), ...both(ell([8, 22.6, 0], [1.3, 1.8, 1.3]))], { ink: 'face' });
  f.on('head', 'hair', [ell([0, 24.6, -1], [9, 7.9, 8.2]), cut(ell([0, 20.6, 8.6], [7.4, 7.2, 7]), 0.6), ell([-3.6, 28.6, 4.8], [4.4, 2.6, 3.4], [0, 0, 24]), ell([3.6, 28.6, 4.8], [4.4, 2.6, 3.4], [0, 0, -24])], { k: 0.9, cell: 0.8 });
  f.on('head', 'hair', [rough(ell([0, 34, -2.4], [4.7, 4, 4.7]), 0.4, (x, y, z) => 0.35 * Math.sin((Math.atan2(z + 2.4, x) * 2 + y * 0.6) * 2))], { cell: 0.7 });
  face(f, 21.9, 7.2, { brow: 'hair' });
  f.on('head', 'glass', [ring([-3.3, 21.9, 8.1], 2.5, 0.35, [90, 0, 0]), ring([3.3, 21.9, 8.1], 2.5, 0.35, [90, 0, 0]), cap([-0.9, 22.2, 8.4], [0.9, 22.2, 8.4], 0.3)], { k: 0.1, cell: 0.34, ink: 'face' });
  return f.on('tool', 'wood', [cap([9.4, 5.6, 2.2], [9.9, 14.6, 2.6], 0.75, 0.7), ell([10.1, 16.8, 2.7], [2, 2.6, 1.1])], { k: 0.8, cell: 0.5 });
}

function tobin(): Sculpt {
  const f = new Sculpt('tobin', 40, people(1.02), {
    skin: ['#f8c394', '#dd9a6c', '#a5614f'], ...FACE, hair: ['#a3683c', '#744325', '#452522'], shirt: ['#ff9a4d', '#e06a2c', '#96382f'], denim: ['#6c93cc', '#4468a6', '#2b3f76'], straw: ['#ffe79c', '#e8bd5c', '#a9763b'], band: ['#d8523f', '#b13434', '#6f2338'], boot: LEATHER, wood: WOOD, steel: STEEL,
  });
  legs(f, 'denim', 'boot', 1.02, 2.5);
  f.on('hips', 'denim', [cap([0, 8.4, 0], [0, 10, 0], 6.1)], { ink: 'denim' }).on('torso', 'shirt', [cap([0, 10.5, 0], [0, 14.6, 0], 6, 5.2)]);
  f.on('torso', 'denim', [box([0, 11.8, 4.8], [3.5, 3.1, 1.5], 0.8, [-8, 0, 0]), ...both(cap([3, 14.6, 4.8], [3.6, 17.2, 0.4], 0.85), cap([3.6, 17.2, 0.4], [2.6, 12, -5.5], 0.85))], { k: 0.5, cell: 0.7 }).on('torso', 'straw', both(ell([2.7, 14, 6.2], [0.7, 0.7, 0.5])), { cell: 0.35 });
  arms(f, 'shirt', 'shirt', 1.04);
  f.on('head', 'skin', [ell([0, 24.4, 0], [8.2, 7.3, 7.6]), ...both(ell([8, 23.4, 0], [1.4, 1.9, 1.3]))], { ink: 'face' });
  f.on('head', 'hair', [ell([0, 25.6, -1.2], [8.8, 7.6, 7.9]), cut(ell([0, 23.2, 8.4], [7.4, 7.4, 7]), 0.6)], { cell: 0.85 });
  f.on('head', 'hair', [ell([0, 19.6, 3.4], [7.4, 4.9, 5.4]), cut(ell([0, 23.6, 8.2], [5.6, 3.7, 4.4]), 1), ell([-2, 20.9, 8], [2.4, 1.05, 1.2], [0, 0, 14]), ell([2, 20.9, 8], [2.4, 1.05, 1.2], [0, 0, -14])], { k: 0.8, cell: 0.7 });
  face(f, 23.6, 7.3, { brow: 'hair', nose: 1.5, smile: false });
  f.on('head', 'straw', [rough(drum([0, 29.6, -0.4], 0.95, 13.8, 13, 0.8), 1.5, (x, _y, z) => -(x * x - z * z) * 0.0052), drum([0, 32.8, -0.4], 3.2, 7.7, 6, 1.7)], { k: 1.6, cell: 0.95 });
  f.on('head', 'band', [ring([0, 31.2, -0.4], 7.35, 0.95)], { cell: 0.7 });
  f.on('tool', 'wood', [cap([10, 1, 2.4], [10, 22, 2.4], 0.85), cap([8.2, 22.4, 2.4], [11.8, 22.4, 2.4], 0.8)], { k: 0.4, cell: 0.55 });
  return f.on('tool', 'steel', [box([10, -0.6, 2.4], [2.5, 3, 0.7], 0.6), cut(ell([10, -5, 2.4], [1, 1, 1]), 1)], { cell: 0.55 });
}

function isolde(): Sculpt {
  const f = new Sculpt('isolde', 37, people(1.03, [['tail', 'head', 0, 25, -7]]), {
    skin: ['#eeb287', '#cf8a62', '#944f4a'], ...FACE, hair: ['#e2573f', '#b22f35', '#6a1d3a'], shirt: ['#fff4df', '#e8d3b0', '#ab8a83'], apron: ['#8a6250', '#5f4038', '#38242e'], cloth: ['#d9d3e4', '#5a4a5c', '#332a40'], boot: ['#6d5148', '#46323a', '#2a1c2c'], wood: WOOD, steel: STEEL, trim: GOLD,
  });
  legs(f, 'cloth', 'boot', 1.03, 2.45);
  f.on('torso', 'shirt', [cap([0, 9.2, 0], [0, 14.8, 0], 5.4, 5.3)]).on('skirt', 'apron', [drum([0, 6.6, 0], 3.5, 6.9, 5.8, 1)], { ink: 'apron' });
  f.on('torso', 'apron', [box([0, 11.6, 4.5], [3.9, 4, 1.5], 0.9, [-4, 0, 0]), ring([0, 9.5, 0], 5.6, 0.8)], { k: 0.7, ink: 'apron' }).on('torso', 'trim', [box([0, 9.6, 6.2], [1.1, 1, 0.5], 0.3)], { cell: 0.4 });
  arms(f, 'shirt', 'skin', 1.05, 1.9);
  for (const [b, m] of [['foreA', -1], ['foreB', 1]] as const) f.on(b, 'apron', [cap([8.6 * m, 10.8, 0.9], [9.4 * m, 8.9, 1.5], 2.35, 2.3), ell([9.6 * m, 8, 1.8], [2.1, 2.1, 2.1])], { k: 0.6, cell: 0.65 });
  f.on('head', 'skin', [ell([0, 24.6, 0], [8.1, 7.3, 7.6]), ...both(ell([7.9, 23.6, 0], [1.3, 1.8, 1.3]))], { ink: 'face' });
  f.on('head', 'hair', [ell([0, 25.8, -1], [9, 7.9, 8.2]), cut(ell([0, 22, 8.6], [7.2, 7, 7]), 0.6), cap([-7.2, 26, 4], [-7.7, 19.8, 3.2], 1.8, 0.7), cap([7.2, 26, 4], [7.7, 19.8, 3.2], 1.8, 0.7), cap([1, 30, 6.5], [5, 27, 6.9], 2, 0.8)], { k: 1.3, cell: 0.8 });
  f.on('head', 'cloth', [rough(ring([0, 28.9, -0.6], 8.6, 1.15, [8, 0, 0], 0.93), 0.5, (_x, y) => Math.abs(y - 28.9) * 0.12 - 0.12), ell([0, 27.6, -9.2], [2.2, 1.5, 1.2])], { k: 0.6, cell: 0.65 });
  f.on('tail', 'hair', rope([[0, 26.4, -8.4, 2], [0.8, 22, -10.6, 3], [0.3, 16.6, -10.4, 2.3], [-0.6, 13, -9, 0.8]]), { k: 1.2, cell: 0.8 });
  face(f, 23, 7.3, { brow: 'hair', browTilt: 0.55 });
  f.on('tool', 'wood', [cap([9.8, 4.4, 2.4], [9.8, 16.4, 2.4], 0.85)], { cell: 0.5 });
  return f.on('tool', 'steel', [box([9.8, 17.4, 2.4], [4, 1.9, 1.9], 0.5)], { cell: 0.65 });
}

function wick(): Sculpt {
  const s = 0.86, f = new Sculpt('wick', 34, people(s), {
    skin: SKIN, ...FACE, hair: ['#b0713d', '#7d4a28', '#472829'], tunic: ['#ffd95a', '#eab02f', '#a9682c'], trouser: ['#7aa05a', '#4f743f', '#2f4a3b'], boot: LEATHER, wood: WOOD, flame: ['#fff3b0', '#ffb93f', '#ef6a2a', 0.8], steel: STEEL,
  });
  legs(f, 'trouser', 'boot', s, 2);
  f.on('torso', 'tunic', [cap([0, 9, 0], [0, 12.6, 0], 5.2, 4.5)], { ink: 'tunic' }).on('skirt', 'tunic', [drum([0, 6.6, 0], 2.3, 6, 5, 0.8)], { ink: 'tunic' }).on('torso', 'boot', [ring([0, 8.2, 0], 5.15, 0.8), box([3, 7, 5], [1.4, 1.4, 0.8], 0.4)], { k: 0.3, cell: 0.55 });
  arms(f, 'tunic', 'tunic', s);
  f.on('head', 'skin', [ell([0, 21, 0], [8.2, 7.4, 7.6]), ...both(ell([8, 20, 0], [1.4, 1.9, 1.3]))], { ink: 'face' });
  // a mop of curls
  const curls = [[-7, 24, 3, 3.4], [-4, 27.6, 5, 3.4], [0.6, 28.6, 5.6, 3.3], [4.8, 27.2, 4.8, 3.4], [7.4, 23.8, 2.6, 3.4], [-7.8, 21, -3, 3.8], [7.8, 21, -3, 3.8], [0, 30.4, -1, 4.6], [-5, 28.8, -2, 4], [5, 28.8, -2, 4], [-3.6, 20.4, -7, 4], [3.6, 20.4, -7, 4], [0, 25.6, -7.4, 4.6]] as const;
  f.on('head', 'hair', [ell([0, 23.4, -1.6], [8.4, 7.4, 7.4]), cut(ell([0, 18.6, 8.8], [7, 6.8, 6.6]), 0.5), ...curls.map(([x, y, z, r]) => ell([x, y, z], [r, r * 0.92, r]))], { k: 0.7, cell: 0.85 });
  return face(f, 19.6, 7.3, { brow: 'hair', x: 3.4 });
}

function fen(): Sculpt {
  const f = new Sculpt('fen', 35, people(0.94), {
    skin: ['#f6cda8', '#dca383', '#a66a64'], ...FACE, hair: WHITE, robe: ['#8d78b8', '#62508e', '#3b2f63'], deep: ['#6f5c9c', '#4b3c74', '#2d2350'], boot: LEATHER, wood: WOOD, patch: ['#54465e', INK, '#1a1226'], trim: GOLD,
  });
  legs(f, 'deep', 'boot', 0.94);
  f.on('skirt', 'robe', [drum([0, 5.9, 0], 3.9, 7.7, 6.1, 1.2)], { ink: 'robe' }).on('torso', 'robe', [cap([0, 9, 0], [0, 13.6, -0.6], 6.1, 5.2), ell([0, 14, -3], [5, 3.6, 3.6])], { ink: 'robe' });
  f.on('torso', 'wood', [ring([0, 11.4, 0], 6.4, 0.75, [0, 0, 38])], { cell: 0.55 });
  arms(f, 'robe', 'robe', 0.94, 2.7);
  f.on('head', 'skin', [ell([0, 22.8, 0], [8.2, 7.5, 7.7]), ...both(ell([8, 21.8, 0], [1.5, 2.1, 1.4]))], { ink: 'face' });
  f.on('head', 'hair', [ell([0, 21.6, -2.6], [8.8, 5.2, 6.8]), cut(ell([0, 24, 7], [7.6, 9, 8]), 0.6), ...both(ell([7.6, 21.4, 1.4], [2, 3, 2.4]))], { k: 1, cell: 0.8 });
  f.on('head', 'hair', [...rope([[0, 18.4, 5.4, 5], [0, 13.6, 7, 3.9], [0.4, 9.4, 7.4, 2.2], [0.9, 7.4, 7, 0.8]]), ell([-2.4, 19.2, 8.2], [2.9, 1.2, 1.3], [0, 0, 18]), ell([2.4, 19.2, 8.2], [2.9, 1.2, 1.3], [0, 0, -18])], { k: 1, cell: 0.75 });
  face(f, 21.9, 7.35, { brow: 'hair', nose: 1.4, smile: false, patch: true, browTilt: -0.3 });
  f.on('head', 'patch', [ell([3.3, 21.9, 7.1], [2.3, 2.2, 0.9]), ring([0, 23.6, 0], 8.15, 0.42, [0, 0, 20], 0.94)], { k: 0.2, cell: 0.45, ink: 'face' });
  return f.on('tool', 'wood', [cap([9, -0.4, 2.2], [9, 15, 2.2], 0.8, 0.9), ...rope([[9, 15, 2.2, 0.95], [8.4, 17.4, 2.2, 1], [6.2, 17.4, 2.2, 0.8]])], { k: 0.5, cell: 0.5 });
}

// ---- the forest's ----

/** The skeleton of a small creature with arms. */
const beast = (body: number, headY: number, armX: number, armY: number, extra: J[] = []): J[] => [
  ['root', '', 0, 0, 0], ['hips', 'root', 0, body, 0], ['torso', 'hips', 0, body, 0], ['head', 'torso', 0, headY, 0], ['armA', 'torso', -armX, armY, 0], ['armB', 'torso', armX, armY, 0],
  ['legA', 'hips', -3.4, body * 0.6, 0], ['legB', 'hips', 3.4, body * 0.6, 0], ...extra,
];
/** Leaf-shaped tufts all over a ball, in rows, tips down. */
const tufts = (c: readonly [number, number, number], r: readonly [number, number, number], rows: ReadonlyArray<readonly [number, number]>, len: number, w: number, skip?: (x: number, y: number, z: number) => boolean) =>
  rows.flatMap(([lat, n], row) => Array.from({ length: n }, (_, i) => {
    const a = (i + (row % 2) / 2) / n * Math.PI * 2, u = lat * Math.PI / 180, x = Math.sin(a) * Math.cos(u), y = Math.sin(u), z = Math.cos(a) * Math.cos(u);
    const p = [c[0] + x * r[0], c[1] + y * r[1], c[2] + z * r[2]] as const;
    return skip?.(p[0], p[1], p[2]) ? undefined : cap([p[0], p[1], p[2]], [p[0] + x * len * 0.75, p[1] - len * 0.75, p[2] + z * len * 0.75], w, 0.35);
  })).filter(s => s !== undefined);

function brambleImp(): Sculpt {
  const f = new Sculpt('bramble-imp', 36, beast(12, 16, 8.5, 15), {
    leaf: ['#7ccf4f', '#3f9140', '#1c5540'], deep: ['#4e9b45', '#2b6b3b', '#143f38'], maw: ['#2c4038', '#152a2a', '#0c1a20'], eye: ['#fff9b4', '#ffe14a', '#f0a52a', 0.95], pupil: INK, twig: ['#b9824d', '#85552f', '#4e302c'], thorn: ['#fff3d0', '#e4c98d', '#a07c61'],
  });
  for (const [b, x] of [['legA', -3.6], ['legB', 3.6]] as const) f.on(b, 'twig', [cap([x, 6, 0], [x, 2, 0], 1.7, 1.4), ell([x, 1.2, 1.4], [2, 1.2, 2.8])], { k: 1 });
  f.on('torso', 'deep', [ell([0, 15, 0], [9.6, 10.6, 8.6])], { cell: 1 });
  f.on('torso', 'leaf', tufts([0, 15, 0], [8.6, 9.6, 7.8], [[62, 6], [36, 10], [10, 12], [-16, 11], [-42, 8]], 4.6, 2.3, (x, y, z) => z > 4.6 && Math.abs(x) < 7.4 && y > 9 && y < 21), { k: 0.5, cell: 0.75 });
  f.on('torso', 'maw', [ell([0, 15.6, 5.6], [7.4, 5.2, 3.4])], { ink: 'mask' }).on('torso', 'eye', both(ell([3.3, 16.8, 8.5], [2.3, 1.7, 0.9], [0, 0, 22])), { k: 0, cell: 0.42, ink: 'mask' }).on('torso', 'pupil', both(ell([2.9, 16.7, 9.3], [0.6, 1.1, 0.4])), { k: 0, cell: 0.3, ink: 'mask' });
  f.on('torso', 'thorn', [-3.6, -1.3, 1.3, 3.6].map(x => cap([x, 13.6, 8.2 - Math.abs(x) * 0.2], [x, 11.9, 8.4 - Math.abs(x) * 0.2], 0.85, 0.2)), { k: 0, cell: 0.35, ink: 'mask' });
  f.on('head', 'twig', both(...rope([[3.6, 24, 0, 1.3], [6.6, 29.6, -0.4, 1.05], [6, 34.6, 0, 0.5]]), cap([6.6, 29.6, -0.4], [10.6, 32.6, 0.4], 0.9, 0.4), cap([5.2, 27, -0.2], [2.8, 30.4, 0.6], 0.8, 0.35)), { k: 0.4, cell: 0.55 });
  for (const [b, m] of [['armA', -1], ['armB', 1]] as const) f.on(b, 'twig', [cap([8 * m, 15, 0.6], [11.4 * m, 9.4, 2.6], 1.4, 1.1), ...[-1, 0, 1].map(i => cap([11.4 * m, 9.4, 2.6], [(12 + i * 1.2) * m, 6, 4 + (1 - Math.abs(i)) * 1.2], 0.75, 0.3))], { k: 0.5, cell: 0.5 }).on(b, 'leaf', [cap([7.4 * m, 16.6, 0], [11 * m, 12, 1.6], 2.7, 0.8)], { cell: 0.7 });
  return f;
}

function capling(): Sculpt {
  const f = new Sculpt('capling', 33, beast(8, 15, 6.6, 11), {
    cap: ['#ff7a5c', '#dd3b3a', '#8c2045'], spot: ['#ffffff', '#fdeed8', '#d6adac'], gill: ['#ffe9c8', '#eec4a0', '#b07f7e'], flesh: ['#fffaea', '#fae3c4', '#c79a90'], eye: INK, glint: ['#ffffff', '#ffffff', '#ffffff', 0.3], blush: ['#ffb7a0', '#f59a86', '#c8736c'],
  });
  for (const [b, x] of [['legA', -3.2], ['legB', 3.2]] as const) f.on(b, 'flesh', [ell([x, 1.9, 0.8], [2.5, 2, 3])], { cell: 0.7 });
  f.on('torso', 'flesh', [ell([0, 7.6, 0], [7.4, 6.2, 6.8]), cap([0, 9, 0], [0, 15, 0], 6, 5.2)], { k: 3, ink: 'body' });
  for (const [b, m] of [['armA', -1], ['armB', 1]] as const) f.on(b, 'flesh', [cap([6.2 * m, 10.6, 0.6], [9 * m, 7.6, 1.8], 1.6, 1.75)], { cell: 0.65 });
  f.on('torso', 'eye', [...both(ell([2.7, 11, 5.6], [0.95, 1.6, 0.7])), cap([-0.8, 8.1, 6.7], [0, 8.6, 6.8], 0.3), cap([0, 8.6, 6.8], [0.8, 8.1, 6.7], 0.3)], { k: 0, cell: 0.36, ink: 'body' }).on('torso', 'glint', both(ell([2.95, 11.7, 6.2], [0.4, 0.45, 0.3])), { k: 0, cell: 0.24, ink: 'body' }).on('torso', 'blush', both(ell([4.7, 9, 4.8], [1.3, 0.8, 0.7])), { k: 0, cell: 0.4, ink: 'body' });
  f.on('head', 'gill', [drum([0, 16.4, 0], 1.3, 9, 12.4, 0.7)], { cell: 0.9 });
  f.on('head', 'cap', [ell([0, 17.6, 0], [14, 13.6, 13.4]), cut(box([0, 6.6, 0], [20, 10.2, 20], 0.1), 1.6)], { cell: 1.05 });
  const spots = [[0, 48, 3.6], [52, 40, 2.6], [-48, 36, 2.9], [24, 16, 2], [-20, 14, 2.3], [76, 14, 2.4], [-82, 12, 2.2], [130, 40, 3], [180, 24, 2.7], [-128, 34, 2.8], [-160, 60, 2.4]] as const;
  return f.on('head', 'spot', spots.map(([a, l, r]) => { const A = a * Math.PI / 180, L = l * Math.PI / 180; return ell([Math.sin(A) * Math.cos(L) * 13.6, 17.6 + Math.sin(L) * 13.2, Math.cos(A) * Math.cos(L) * 13], [r, r, 0.9], [-l, a, 0]); }), { k: 0, cell: 0.55 });
}

function lanternShade(): Sculpt {
  const f = new Sculpt('lantern-shade', 37, beast(13, 21, 7, 19, [['skirt', 'hips', 0, 13, 0], ['tool', 'armB', 12.4, 13, 4]]), {
    cloak: ['#8a62b8', '#5d3f8c', '#341f5c'], deep: ['#3a2757', '#24173c', '#150d28'], mask: ['#ffffff', '#f1ecf7', '#b3a4cf'], eye: ['#4e3a6a', '#2b1b42', '#1a1030'], iron: ['#7d7596', '#4c4566', '#2a2442'], light: ['#eafcff', '#7fd8ff', '#3c93e8', 1],
  });
  f.on('skirt', 'cloak', [rough(drum([0, 8.6, 0], 6, 8.6, 6.6, 1), 1.6, (x, y, z) => Math.max(0, 8 - y) * 0.2 * Math.sin(Math.atan2(z, x) * 7 + 0.6))], { cell: 0.8, ink: 'cloak' });
  f.on('torso', 'cloak', [cap([0, 13, 0], [0, 18, 0], 6.9, 5.7)], { ink: 'cloak' });
  f.on('head', 'cloak', [ell([0, 26, -0.6], [9.6, 9.4, 9.2]), cap([0, 32, -3], [0.6, 36, -8], 4, 1), cut(ell([0, 25.2, 8], [6.9, 7.4, 6.4]), 1)], { k: 3, cell: 0.9 });
  f.on('head', 'deep', [ell([0, 25.4, 2.4], [7, 7.2, 4.4])], { ink: 'mask0' });
  f.on('head', 'mask', [ell([0, 24.8, 5.2], [5.7, 5.9, 3])], { cell: 0.7, ink: 'mask' }).on('head', 'eye', [...both(ell([2.3, 25.2, 7.9], [1.25, 2, 0.7])), ell([0, 21.8, 7.7], [0.8, 0.5, 0.4])], { k: 0, cell: 0.38, ink: 'mask' });
  for (const [b, m] of [['armA', -1], ['armB', 1]] as const) f.on(b, 'cloak', [cap([6.4 * m, 18.4, 0.4], [11.4 * m, 13.8, 3], 2.6, 2.9)], { ink: b }).on(b, 'deep', [ell([12.3 * m, 13, 3.8], [1.7, 1.7, 1.7])], { cell: 0.6 });
  f.on('tool', 'iron', [ring([12.4, 11.6, 4.4], 1.2, 0.4, [90, 0, 0]), drum([12.4, 9.4, 4.4], 0.9, 2.9, 1.3, 0.3), drum([12.4, 2.9, 4.4], 0.7, 2.7, 2.9, 0.3), ...[45, 135, 225, 315].map(a => cap([12.4 + 2.4 * Math.cos(a * Math.PI / 180), 3, 4.4 + 2.4 * Math.sin(a * Math.PI / 180)], [12.4 + 2.4 * Math.cos(a * Math.PI / 180), 8.8, 4.4 + 2.4 * Math.sin(a * Math.PI / 180)], 0.4))], { k: 0.2, cell: 0.4, ink: 'lamp' });
  return f.on('tool', 'light', [ell([12.4, 5.9, 4.4], [1.9, 2.5, 1.9])], { cell: 0.55, ink: 'lamp' });
}

// ---- the beach's and the mine's ----

function shellCrab(): Sculpt {
  const j: J[] = [['root', '', 0, 0, 0], ['hips', 'root', 0, 8, 0], ['torso', 'hips', 0, 8, 0], ['shell', 'torso', 0, 10, -3], ['armA', 'torso', -8, 9, 3], ['foreA', 'armA', -13, 12, 6], ['armB', 'torso', 8, 9, 3], ['foreB', 'armB', 13, 12, 6]];
  for (let i = 0; i < 3; i++) j.push([`legA${i}`, 'hips', -8, 6.5, 3 - i * 4], [`legB${i}`, 'hips', 8, 6.5, 3 - i * 4]);
  const f = new Sculpt('shell-crab', 27, j, { red: ['#ff8a63', '#e24b3c', '#93264a'], belly: ['#ffe5c0', '#f5b98d', '#b87068'], shell: ['#ffe9cf', '#e0a986', '#9a5f72'], swirl: ['#d99a86', '#b4676c', '#743f60'], eye: INK, white: WHITE });
  f.on('torso', 'red', [ell([0, 8, 2], [9.8, 5.4, 7.2])], { ink: 'body' }).on('torso', 'belly', [ell([0, 6, 4.2], [7, 3.4, 5.6])], { ink: 'belly' });
  f.on('torso', 'red', both(cap([3, 12, 6.4], [3.8, 17, 7.4], 0.8)), { k: 0, cell: 0.45 }).on('torso', 'white', both(ell([3.8, 18, 7.6], [1.9, 2.1, 1.9])), { k: 0, cell: 0.55, ink: 'eye' }).on('torso', 'eye', both(ell([3.8, 18, 9.2], [0.9, 1.4, 0.6])), { k: 0, cell: 0.35, ink: 'eye' });
  f.on('shell', 'shell', [ell([0, 14.4, -3.6], [10.6, 9.6, 8.8]), ell([6, 20, -5.4], [5.6, 5, 5]), ell([9.4, 23.4, -6.4], [2.8, 2.6, 2.6])], { k: 1, cell: 0.95 });
  f.on('shell', 'swirl', [ring([0.6, 14.6, -3.6], 9.6, 1.1, [0, 0, 58], 0.85), ring([5.4, 19.4, -5.2], 5.4, 0.9, [0, 0, 52], 0.9), ring([-3.6, 11.6, -2.6], 9, 1, [0, 0, 64], 0.82)], { k: 0.3, cell: 0.7 });
  for (let i = 0; i < 3; i++) for (const [s, m] of [['A', -1], ['B', 1]] as const) f.on(`leg${s}${i}`, 'red', rope([[7 * m, 6.6, 3 - i * 4, 1.5], [12.4 * m, 7.8, 4.4 - i * 5, 1.2], [15 * m, 0.7, 5.4 - i * 6, 0.6]]), { k: 0.5, cell: 0.6 });
  for (const [s, m] of [['A', -1], ['B', 1]] as const) {
    f.on(`arm${s}`, 'red', [cap([8 * m, 9, 4], [13 * m, 12, 6.4], 1.9, 1.7)], { cell: 0.7 });
    f.on(`fore${s}`, 'red', [ell([14.4 * m, 16.6, 7], [4.4, 5.4, 3.2], [0, 0, -12 * m]), cut(cap([13.6 * m, 19, 7.4], [12.6 * m, 25, 7.6], 0.8, 2.4), 0.5)], { cell: 0.7 });
  }
  return f;
}

function rubbleMite(): Sculpt {
  const j: J[] = [['root', '', 0, 0, 0], ['hips', 'root', 0, 7, 0], ['torso', 'hips', 0, 7, 0], ['head', 'torso', 0, 8, 6]];
  for (let i = 0; i < 3; i++) j.push([`legA${i}`, 'hips', -7, 6, 4 - i * 4.5], [`legB${i}`, 'hips', 7, 6, 4 - i * 4.5]);
  const f = new Sculpt('rubble-mite', 24, j, { rock: ['#b5b9cc', '#7d8199', '#474a6a'], slab: ['#93849c', '#665a78', '#3b3350'], shell: ['#6e5a55', '#47373c', '#2a1f2c'], eye: ['#ffe9a0', '#ff9d33', '#e0522d', 0.95], jaw: ['#fff0cf', '#dcbf90', '#9a765f'], moss: ['#a5d95c', '#5da04a', '#2f6446'] });
  f.on('torso', 'shell', [ell([0, 8, -1], [9.6, 5.8, 9])]);
  const stones = [[0, 13, 1, 6, 4.6, 5.4, 12], [-6, 12, -1.6, 4.6, 4.4, 4.8, -20], [6.2, 11.6, -1, 4.4, 4.2, 4.6, 26], [0.6, 12, -7, 5.4, 4.6, 4, 8], [-3.6, 17, -2.6, 3, 2.6, 3, 34]] as const;
  stones.forEach(([x, y, z, a, b, c, t], i) => f.on('torso', i % 2 ? 'slab' : 'rock', [box([x, y, z], [a, b, c], 1.1, [t * 0.6, t * 2, t])], { cell: 0.9 }));
  f.on('torso', 'moss', [ell([1.6, 17.4, 1.4], [3.4, 1.1, 2.8], [10, 0, -10])], { cell: 0.5 });
  f.on('head', 'shell', [ell([0, 7.4, 8], [5.6, 4.6, 4.2])]).on('head', 'rock', [box([0, 10.6, 8.4], [5, 1.9, 3.4], 0.8, [18, 0, 0])], { cell: 0.7 });
  f.on('head', 'eye', both(ell([2.5, 7.8, 11.8], [1.3, 1.1, 0.7], [0, 0, 18])), { k: 0, cell: 0.36 }).on('head', 'jaw', both(...rope([[3.4, 5, 11, 1.3], [4.6, 3.6, 13.6, 1], [2, 2.8, 15.6, 0.4]])), { k: 0.3, cell: 0.5 });
  for (let i = 0; i < 3; i++) for (const [s, m] of [['A', -1], ['B', 1]] as const) f.on(`leg${s}${i}`, 'shell', rope([[7 * m, 6.4, 4 - i * 4.5, 1.4], [12.6 * m, 8.6, 5.4 - i * 5.6, 1.1], [14.6 * m, 0.7, 6.4 - i * 6.6, 0.55]]), { k: 0.5, cell: 0.6 });
  return f;
}

function dripSlime(): Sculpt {
  const f = new Sculpt('drip-slime', 24, [['root', '', 0, 0, 0], ['hips', 'root', 0, 0, 0], ['torso', 'hips', 0, 0, 0], ['head', 'torso', 0, 8, 0]], {
    goo: ['#b9f7e4', '#4cc7bd', '#23758f'], core: ['#8feadf', '#2fa3a8', '#1b5f83'], eye: ['#2b4a66', '#143049', '#0d1f33'], glint: ['#ffffff', '#ffffff', '#ffffff', 0.5], shine: ['#ffffff', '#e8fff8', '#bff3e6', 0.25],
  });
  f.on('torso', 'goo', [ell([0, 7.4, 0], [11.4, 9.4, 9.8]), cut(box([0, -6, 0], [30, 6.2, 30], 0.1), 1.6), ell([-9.6, 2, 5.4], [4, 2.2, 3.2]), ell([10, 1.8, 3.4], [3.8, 2, 3.2]), ell([2, 1.7, 9.8], [4, 1.9, 2.6]), cap([1, 14, -0.6], [3.4, 20.6, -1.6], 5, 1)], { k: 4, cell: 0.95, ink: 'goo' });
  f.on('head', 'eye', [...both(ell([3.7, 9.4, 8.7], [1.4, 2.1, 0.8])), cap([-1.2, 6.2, 9.7], [0, 5.6, 9.9], 0.4), cap([0, 5.6, 9.9], [1.2, 6.2, 9.7], 0.4)], { k: 0, cell: 0.4, ink: 'goo' }).on('head', 'glint', both(ell([4.1, 10.4, 9.3], [0.6, 0.7, 0.4])), { k: 0, cell: 0.28, ink: 'goo' });
  return f.on('torso', 'shine', [ell([-5.6, 13, 5.2], [1.9, 1.1, 0.7], [-40, -30, 34])], { cell: 0.45, ink: 'goo' });
}

// ---- the raiders' ----

function duskMoth(): Sculpt {
  const f = new Sculpt('dusk-moth', 38, [['root', '', 0, 0, 0], ['hips', 'root', 0, 16, 0], ['torso', 'hips', 0, 18, 0], ['head', 'torso', 0, 24, 1], ['wingA', 'torso', -3, 21, -2], ['wingB', 'torso', 3, 21, -2], ['legA', 'torso', -2.4, 14, 1], ['legB', 'torso', 2.4, 14, 1]], {
    fur: ['#e6d4f2', '#a98bc9', '#614a8c'], ruff: ['#fffaf0', '#f0dfd6', '#b69bb8'], wing: ['#a07ae0', '#6b48b0', '#3b2874'], edge: ['#5c4492', '#3d2a6c', '#241746'], spot: ['#ffe9a3', '#ffb84d', '#e06d3f', 0.5], eye: ['#ffd27d', '#f5813c', '#c43d3a', 0.7], leg: INK,
  });
  f.on('torso', 'fur', [ell([0, 16, -0.5], [4.8, 6.6, 4.6]), ell([0, 10.6, -0.8], [3.4, 4.2, 3.2])], { k: 2 }).on('torso', 'edge', [ring([0, 13.4, -0.6], 4.2, 0.7), ring([0, 10.4, -0.8], 3.3, 0.6)], { k: 0, cell: 0.5 });
  f.on('torso', 'ruff', [rough(ell([0, 20.8, 0.6], [6.2, 3.6, 5.4]), 0.8, (x, y, z) => 0.6 * Math.sin(Math.atan2(z, x) * 9 + y))], { cell: 0.7 });
  f.on('head', 'fur', [ell([0, 26, 1], [5.8, 5.2, 5])]).on('head', 'eye', both(ell([3.4, 26, 4.2], [2.2, 2.6, 1.6])), { k: 0, cell: 0.5 });
  f.on('head', 'ruff', both(...[0, 1, 2, 3].map(i => cap([1.6 + i * 1.7, 30 + i * 1.7, 1.4], [3.6 + i * 2.2, 29.8 + i * 1.7, 1.8], 0.55, 0.3)), cap([1.4, 29.6, 1.2], [8, 36.6, 1.4], 0.6, 0.4)), { k: 0.3, cell: 0.42 });
  for (const [b, m] of [['wingA', -1], ['wingB', 1]] as const) {
    f.on(b, 'edge', [ell([13 * m, 23.6, -2.6], [11.4, 7.6, 0.8], [0, 0, 26 * m]), ell([9.6 * m, 13.6, -2.8], [7.6, 6, 0.75], [0, 0, -30 * m])], { k: 1, cell: 0.75 });
    f.on(b, 'wing', [ell([12 * m, 23.2, -2.4], [9.6, 6, 1.15], [0, 0, 26 * m]), ell([9 * m, 13.8, -2.6], [6, 4.5, 1.1], [0, 0, -30 * m])], { k: 1, cell: 0.75 });
    f.on(b, 'spot', [ell([14.6 * m, 24.6, -2.2], [2.9, 2.9, 1.5]), ell([10 * m, 13, -2.3], [1.9, 1.9, 1.4])], { k: 0, cell: 0.55 });
  }
  for (const [b, x] of [['legA', -2.4], ['legB', 2.4]] as const) f.on(b, 'leg', [cap([x, 14, 2.4], [x * 1.4, 9.4, 4], 0.6, 0.45)], { cell: 0.42 });
  return f;
}

function barkRam(): Sculpt {
  const f = new Sculpt('bark-ram', 34, [['root', '', 0, 0, 0], ['hips', 'root', 0, 12, 0], ['torso', 'hips', 0, 12, 0], ['head', 'torso', 0, 17, 7], ['legA0', 'hips', -6, 9, 6], ['legB0', 'hips', 6, 9, 6], ['legA1', 'hips', -6, 9, -7], ['legB1', 'hips', 6, 9, -7]], {
    bark: ['#b98352', '#85552f', '#4c2d2e'], pale: ['#e0b886', '#b9855a', '#754b44'], horn: ['#f7e3b8', '#d3b07a', '#8d6a58'], leaf: ['#a5dc58', '#5aa045', '#2a6142'], hoof: ['#5a4150', '#392838', '#221725'], eye: ['#fff0a0', '#ffc63f', '#e07a2d', 0.9],
  });
  f.on('torso', 'bark', [rough(ell([0, 14.4, -1.4], [9.4, 8, 11.6]), 0.8, (x, y, z) => 0.55 * Math.sin(Math.atan2(y - 14, x) * 8 + z * 0.35))], { cell: 0.95 });
  for (const [b, x, z] of [['legA0', -6, 6], ['legB0', 6, 6], ['legA1', -6, -7], ['legB1', 6, -7]] as const) f.on(b, 'bark', [cap([x, 10, z], [x, 3.4, z], 2.9, 2.2)]).on(b, 'hoof', [drum([x, 1.5, z + 0.3], 1.5, 2.7, 2.3, 0.5)], { cell: 0.6 });
  f.on('head', 'bark', [ell([0, 18, 10], [6.2, 6, 5.6])], { ink: 'face' }).on('head', 'pale', [ell([0, 13.8, 14], [4, 3.6, 3.8])], { ink: 'snout' }).on('head', 'hoof', both(ell([1.5, 14, 17.4], [0.75, 0.6, 0.5])), { k: 0, cell: 0.32, ink: 'snout' });
  f.on('head', 'eye', both(ell([3.4, 18.6, 14.4], [1.4, 1.1, 0.8], [0, 0, 24])), { k: 0, cell: 0.38, ink: 'face' }).on('head', 'hoof', both(cap([1.7, 19.6, 15], [5, 21, 14], 0.65)), { k: 0, cell: 0.4, ink: 'face' });
  const horn = Array.from({ length: 9 }, (_, i) => { const a = -0.3 + i * 0.62, r = 5.6 - i * 0.28; return [8.6 + Math.sin(a) * r * 0.9 + i * 0.25, 19.4 + Math.cos(a) * r, 9.6 - i * 0.12, 2.5 - i * 0.23] as const; });
  f.on('head', 'horn', both(...rope([[3, 23, 9, 2.6], ...horn])), { k: 0.4, cell: 0.7 });
  f.on('torso', 'leaf', [[-3, 22, 2, 20], [3, 22.4, -1, -30], [-1, 22.4, -6, 60], [4.6, 20.6, -7, 100], [-5.4, 20.4, -4, -70], [0.4, 23, 5, 10]].map(([x = 0, y = 0, z = 0, t = 0]) => ell([x, y, z], [1.8, 0.7, 3.8], [24, t, 0])), { k: 0.2, cell: 0.5 });
  return f;
}

function balmToad(): Sculpt {
  const f = new Sculpt('balm-toad', 27, [['root', '', 0, 0, 0], ['hips', 'root', 0, 6, 0], ['torso', 'hips', 0, 6, 0], ['head', 'torso', 0, 11, 3], ['legA', 'hips', -8.4, 5, -1], ['legB', 'hips', 8.4, 5, -1], ['armA', 'hips', -6, 6, 5], ['armB', 'hips', 6, 6, 5], ['plant', 'torso', 0, 18, -3]], {
    hide: ['#bfe07a', '#7fae4d', '#46704a'], belly: ['#fff6cf', '#f1dda2', '#b9a07a'], wart: ['#8fbf5a', '#5d8b44', '#355a45'], eye: ['#fff2a0', '#ffcf45', '#e08a2f', 0.4], pupil: INK, petal: ['#ffd9f0', '#f78fc4', '#b4528f'], heart: ['#fff6b0', '#ffd34d', '#d98a35'], leaf: ['#8fe07a', '#3f9e58', '#1f5f4c'],
  });
  f.on('torso', 'hide', [ell([0, 9, -1], [11.6, 8, 9.8])], { ink: 'hide' }).on('torso', 'belly', [ell([0, 7, 4], [8.6, 5.6, 6])]);
  f.on('head', 'hide', [ell([0, 13.4, 3.4], [9.4, 5.4, 7.6]), ...both(ell([5.6, 18, 4.4], [3.4, 3.3, 3.2]))], { k: 2, ink: 'hide' });
  f.on('head', 'eye', both(ell([5.9, 18.6, 7], [2.3, 2.3, 1.3])), { k: 0, cell: 0.5 }).on('head', 'pupil', [...both(ell([6, 18.6, 8.2], [1.6, 0.7, 0.5])), ...both(cap([0, 11.9, 11], [6.6, 12.9, 8.4], 0.35))], { k: 0, cell: 0.34, ink: 'hide' });
  f.on('torso', 'wart', [[-6, 14.6, -5, 1.9], [5, 15.4, -5.6, 2.2], [9.6, 11, -3, 1.7], [-10, 10.4, -1, 1.7], [0, 14, -9, 1.8]].map(([x = 0, y = 0, z = 0, r = 1]) => ell([x, y, z], [r, r, r])), { k: 0, cell: 0.55 });
  for (const [s, m] of [['A', -1], ['B', 1]] as const) f.on(`leg${s}`, 'hide', [ell([9.4 * m, 5, -2], [4.2, 4.8, 5.6]), ell([10.6 * m, 1.2, 3.4], [3, 1.2, 4])], { k: 1 }).on(`arm${s}`, 'hide', [cap([6.4 * m, 6, 6.4], [7.4 * m, 1.6, 9], 1.9, 1.5), ell([7.6 * m, 1, 10.4], [2.5, 1, 2.4])], { k: 0.7, cell: 0.7 });
  // the healing flower on its back
  f.on('plant', 'leaf', [cap([0, 16, -4], [0.6, 21, -4], 0.8), ell([-3.4, 18.4, -4], [3.4, 0.8, 1.9], [0, 20, -24]), ell([4, 18.6, -4], [3.4, 0.8, 1.9], [0, -20, 24])], { k: 0.4, cell: 0.5 });
  return f.on('plant', 'petal', [0, 1, 2, 3, 4].map(i => { const a = i / 5 * Math.PI * 2; return ell([0.6 + Math.sin(a) * 2.9, 23.4 + Math.cos(a) * 2.9, -3.6], [2.2, 2.2, 1]); }), { k: 0.1, cell: 0.55 }).on('plant', 'heart', [ell([0.6, 23.4, -2.7], [1.6, 1.6, 1])], { cell: 0.45 });
}

function briarMother(): Sculpt {
  const f = new Sculpt('briar-mother', 88, [['root', '', 0, 0, 0], ['hips', 'root', 0, 22, 0], ['skirt', 'hips', 0, 24, 0], ['torso', 'hips', 0, 26, 0], ['head', 'torso', 0, 50, 3], ['jaw', 'head', 0, 52, 5], ['armA', 'torso', -15, 46, 0], ['foreA', 'armA', -26, 32, 3], ['armB', 'torso', 15, 46, 0], ['foreB', 'armB', 26, 32, 3], ['legA', 'hips', -8, 16, 0], ['legB', 'hips', 8, 16, 0]], {
    leaf: ['#6cba4e', '#377f44', '#174a42'], deep: ['#3f7f48', '#215a40', '#103638'], bark: ['#a9764b', '#74492f', '#40272c'], maw: ['#5c2440', '#34132c', '#1d0a1e'], eye: ['#fff6a8', '#ffd23b', '#f08a26', 1], thorn: ['#fff3d2', '#e6cd98', '#a17c66'], rose: ['#ff8fa8', '#dd3f68', '#8a1f56'], bone: ['#fff0d0', '#dcc090', '#937260'],
  }, 1.55);
  for (const [b, m] of [['legA', -1], ['legB', 1]] as const) f.on(b, 'bark', [...rope([[8 * m, 18, 0, 5.4], [9.4 * m, 8, 0, 4.4], [9.8 * m, 3, 2, 4.4]]), ...[-1, 0, 1].map(i => cap([(9.8 + i * 3) * m, 2.6, 4], [(9.8 + i * 5) * m, 1, 9], 2, 0.6))], { k: 1.6, cell: 1.2 });
  f.on('torso', 'deep', [ell([0, 36, 0], [17, 17.5, 13.6])], { cell: 1.7 });
  f.on('torso', 'leaf', tufts([0, 36, 0], [15.6, 16, 12.4], [[58, 9], [36, 13], [14, 16], [-8, 16], [-30, 14], [-52, 10]], 8.4, 3.9), { k: 0.8, cell: 1.25 });
  f.on('head', 'leaf', tufts([0, 57, 1], [10.6, 10, 9], [[60, 7], [34, 11], [6, 13]], 8, 3, (x, _y, z) => z > 4 && Math.abs(x) < 9), { k: 0.7, cell: 1.1 });
  f.on('head', 'bone', [ell([0, 57.6, 3], [10.4, 9.6, 8.8]), cap([0, 54, 8], [0, 50, 13], 6, 4), cut(ell([-4.6, 57.4, 11.4], [3, 3.4, 3.4]), 0.4), cut(ell([4.6, 57.4, 11.4], [3, 3.4, 3.4]), 0.4)], { k: 2.6, cell: 1.05, ink: 'skull' });
  f.on('head', 'maw', [...both(ell([4.6, 57.2, 9.2], [3.2, 3.6, 2]), ell([1.4, 50.6, 16.4], [0.8, 1.3, 0.6]))], { k: 0, cell: 0.6, ink: 'skull' }).on('head', 'eye', both(ell([4.6, 57.2, 11.2], [1.8, 2, 1.2])), { k: 0, cell: 0.5, ink: 'eye' });
  f.on('jaw', 'bone', [cap([0, 49, 6], [0, 45.6, 11.6], 4.6, 3.2)], { cell: 0.9 }).on('jaw', 'thorn', both(cap([2.6, 47.6, 12.6], [2.8, 50.4, 13.4], 0.9, 0.2), cap([0.9, 47.4, 13.6], [0.9, 49.6, 14.2], 0.7, 0.2)), { k: 0, cell: 0.4 });
  f.on('head', 'bark', both(...rope([[6, 64, 0, 2.6], [12.6, 72, -2, 2.2], [13.6, 82, -1, 1.5], [10, 89, 0, 0.6]]), ...rope([[12.6, 72, -2, 2], [21, 77, -1, 1.5], [24, 85, 0, 0.6]]), cap([13.6, 80, -1], [18.6, 87, -0.6], 1.3, 0.5), cap([9.6, 68, -1], [5, 75, 1], 1.5, 0.5)), { k: 0.8, cell: 0.9 });
  f.on('head', 'rose', [[-7, 66, 4, 3.2], [0.6, 68, 3, 3.8], [7.6, 65.6, 4, 3]].map(([x = 0, y = 0, z = 0, r = 1]) => rough(ell([x, y, z], [r, r * 0.85, r]), 0.5, (X, Y, Z) => 0.45 * Math.sin(Math.hypot(X - x, Z - z) * 2.4 + Math.atan2(Z - z, X - x) - Y * 0.4))), { k: 0, cell: 0.6 });
  for (const [s, m] of [['A', -1], ['B', 1]] as const) {
    f.on(`arm${s}`, 'bark', rope([[14 * m, 46, 0, 5], [21 * m, 41, 1, 4.2], [26 * m, 32, 3, 3.4]]), { k: 1.6, cell: 1.2 }).on(`arm${s}`, 'leaf', tufts([15 * m, 46, 0], [6.4, 6, 6], [[50, 6], [14, 9], [-18, 8]], 6.4, 2.8), { k: 0.6, cell: 1 });
    f.on(`fore${s}`, 'bark', [...rope([[26 * m, 32, 3, 3.4], [28 * m, 22, 6, 4]]), ...[-1.4, -0.4, 0.6, 1.6].map(i => cap([(28 + i * 2) * m, 20, 7.4], [(28.6 + i * 4) * m, 9, 12], 2, 0.4))], { k: 1.2, cell: 0.95 });
    f.on(`fore${s}`, 'thorn', [cap([29 * m, 29, 3], [34 * m, 31, 1], 1.2, 0.2), cap([30 * m, 24, 5], [35 * m, 25, 4], 1.1, 0.2)], { k: 0, cell: 0.5 });
  }
  return f.on('skirt', 'leaf', tufts([0, 23, 0], [14, 7, 11], [[10, 13], [-30, 12]], 9, 3.4), { k: 0.8, cell: 1.2 });
}

function slagGolem(): Sculpt {
  const f = new Sculpt('slag-golem', 80, [['root', '', 0, 0, 0], ['hips', 'root', 0, 24, 0], ['torso', 'hips', 0, 28, 0], ['head', 'torso', 0, 58, 5], ['armA', 'torso', -21, 52, 0], ['foreA', 'armA', -30, 37, 3], ['armB', 'torso', 21, 52, 0], ['foreB', 'armB', 30, 37, 3], ['legA', 'hips', -10, 22, 0], ['legB', 'hips', 10, 22, 0]], {
    rock: ['#8d8ca6', '#575571', '#2d2947'], slab: ['#6d6a88', '#42405c', '#221d3a'], lava: ['#fff2a0', '#ffa42e', '#f0522a', 1], ember: ['#ffd06a', '#ff7a2c', '#c23a30', 0.9],
  }, 1.6);
  const stone = (b: string, p: 'rock' | 'slab', x: number, y: number, z: number, a: number, h: number, c: number, t = 0, u = 0): void => { f.on(b, p, [box([x, y, z], [a, h, c], 1.8, [u, t * 1.4, t])], { cell: 1.35 }); };
  f.on('hips', 'lava', [ell([0, 25, 0], [9, 5, 7])], { ink: 'lava' }).on('torso', 'lava', [ell([0, 42, 0], [17, 13, 9.6])], { ink: 'lava', cell: 1.6 });
  stone('hips', 'slab', 0, 24, 1, 9.4, 4.6, 7.4);
  stone('torso', 'rock', -9.4, 47, 4, 8.6, 8.4, 8.4, 6, -8); stone('torso', 'rock', 9.4, 47, 4, 8.6, 8.4, 8.4, -6, -8);
  stone('torso', 'slab', 0, 35, 3.4, 9.8, 5, 7.6, 0, 4); stone('torso', 'slab', -13.4, 37, 0, 4.4, 5.4, 7, 10); stone('torso', 'slab', 13.4, 37, 0, 4.4, 5.4, 7, -10);
  stone('torso', 'rock', 0, 46, -7.6, 15.6, 11, 5.4); stone('torso', 'slab', 0, 55, -2, 11, 4.4, 8);
  f.on('head', 'lava', [ell([0, 61, 6], [6.6, 5, 5.4])], { ink: 'lava2' });
  stone('head', 'rock', 0, 65.6, 6, 7.8, 3.8, 6.8, 0, 6); stone('head', 'slab', 0, 56.4, 7.4, 6.6, 3.2, 5.8, 0, -4); stone('head', 'rock', -7.4, 61, 4.6, 1.8, 4, 4.4); stone('head', 'rock', 7.4, 61, 4.6, 1.8, 4, 4.4); stone('head', 'rock', 0, 60.4, 11.6, 1.8, 3.6, 1.6);
  for (const [s, m] of [['A', -1], ['B', 1]] as const) {
    f.on(`arm${s}`, 'lava', [cap([20 * m, 52, 0], [30 * m, 37, 3], 5.4)], { ink: `a${s}` });
    stone(`arm${s}`, 'rock', 22 * m, 54, 0, 8.6, 7.4, 8.6, -16 * m); stone(`arm${s}`, 'slab', 28 * m, 43, 1.6, 5.4, 5.2, 5.8, 14 * m);
    // shards of hot glass stand on his shoulders
    f.on(`arm${s}`, 'ember', [cap([22 * m, 60, -2], [27 * m, 76, -4], 3.4, 0.5), cap([17.4 * m, 60, -3], [18 * m, 70, -5], 2.6, 0.4)], { k: 0, cell: 0.9 });
    f.on(`fore${s}`, 'lava', [cap([30 * m, 37, 3], [31 * m, 26, 5], 5)], { ink: `f${s}` });
    stone(`fore${s}`, 'rock', 31 * m, 31.4, 4, 7, 4.8, 7, 5 * m); stone(`fore${s}`, 'rock', 31.4 * m, 20.6, 5.4, 8.4, 6.6, 8.2, -6 * m);
    f.on(`leg${s}`, 'lava', [cap([10 * m, 22, 0], [11 * m, 8, 1], 4.8)], { ink: `l${s}` });
    stone(`leg${s}`, 'slab', 10.4 * m, 16.4, 0.6, 6.4, 4.6, 6.6, 4 * m); stone(`leg${s}`, 'rock', 11.4 * m, 5.2, 2.4, 7.8, 5, 8.6, -3 * m);
  }
  return f;
}

/** Everyone, by the name of their folder under assets/. */
export const CAST: ReadonlyArray<() => Sculpt> = [mage, maren, tobin, isolde, wick, fen, brambleImp, capling, lanternShade, shellCrab, rubbleMite, dripSlime, duskMoth, barkRam, balmToad, briarMother, slagGolem];
