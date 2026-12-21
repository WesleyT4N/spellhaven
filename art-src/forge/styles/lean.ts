// Long and lean: grown figures with long legs, small heads and sharp clothes. Few details, and each one in the outline:
// a tall hat, a swinging coat, a high collar, a plait to the waist.
import type { P3 } from '../../../src/engine/figureFile';
import { both, box, cap, cut, drum, ell, ring, rope, rough } from '../sdf';
import { Sculpt } from '../sculpt';
import { arms, bend, type Build, EYE, GEM, GLINT, GOLD, LEATHER, legs, pleats, skeleton, SKIN, STEEL, WHITE, WOOD } from './kit';

const TALL: Build = { hip: 18.5, leg: 2.2, chest: 19.5, neck: 32, arm: [4.9, 30.4], fore: [7, 24], hand: [8, 17.8] };
/** A small head with a chin, a ridge of a nose, and eyes that are two dark strokes. */
function head(f: Sculpt, y: number, o: { one?: boolean; brow?: string; wide?: number; /** How far the brows slant: up is stern, below 0 kind. */ stern?: number } = {}): void {
  const w = o.wide ?? 1, t = o.stern ?? 0, xs = o.one ? [-2.1] : [-2.1, 2.1];
  f.on('head', 'skin', [cap([0, y - 6, 0], [0, y - 3, 0], 1.7), ell([0, y, 0], [4.9 * w, 5, 4.8]), ell([0, y - 3, 1.5], [3.1 * w, 2.9, 3.1]), ...both(ell([4.8 * w, y - 0.8, -0.2], [0.9, 1.5, 1]))], { k: 2, cell: 0.7, ink: 'face' });
  // slanted eyes under a heavy lid, and a mouth that is only a line
  f.on('head', 'eye', xs.map(x => ell([x, y - 0.7, 4.3], [1.15, 1.5, 0.7], [0, 0, (x > 0 ? 14 : -14) * t])), { k: 0, cell: 0.32, ink: 'face' }).on('head', 'glint', xs.map(x => ell([x + 0.35, y - 0.2, 5], [0.4, 0.4, 0.25])), { k: 0, cell: 0.22, ink: 'face' });
  f.on('head', 'eye', [...xs.map(x => cap([x * 0.5, y + 0.75 - t * 0.5, 4.7], [x * 1.7, y + 0.6 + t * 0.3, 3.7], 0.3, 0.42)), cap([-0.9, y - 3.4, 4.45], [0, y - 3.65, 4.55], 0.24), cap([0, y - 3.65, 4.55], [1, y - 3.3, 4.45], 0.24)], { k: 0, cell: 0.28, ink: 'face' }).on('head', 'nose', [cap([0, y - 0.2, 4.7], [0, y - 1.8, 5.3], 0.35, 0.65)], { cell: 0.35, ink: 'face' });
  if (o.brow) f.on('head', o.brow, both(cap([1.1, y + 2.3 - t * 0.6, 4.5], [3.9, y + 2.1 + t * 0.8, 3.4], 0.5, 0.3)), { k: 0, cell: 0.32, ink: 'face' });
}
const FACE = { eye: EYE, glint: GLINT, nose: ['#ffc9a0', '#e0997a', '#b06a60'] } as const;
/** A long coat, open down the front from the belt. */
const coat = (f: Sculpt, paint: string, foot: number, r0: number, r1: number, n = 6, open = 2.6): Sculpt =>
  f.on('skirt', paint, [rough(drum([0, (foot + 21.4) / 2, -0.6], (21.4 - foot) / 2, r0, r1, 0.6), 1, pleats(n, 0.6, 19)), cut(cap([0, 20, 9], [0, foot - 3, 11], 5, 5 + open), 0.3), cut(drum([0, foot + 4, -0.6], 7.4, r0 - 1.3, r1 - 1.6, 0.4), 0.2)], { ink: 'coat', cell: 0.8 });

function mage(): Sculpt {
  const b = TALL, f = new Sculpt('mage', 60, skeleton(b, [['tip', 'head', 0, 48, -1.6], ['tail', 'head', 0, 35, -4]]), {
    skin: SKIN, ...FACE, hair: WHITE, coat: ['#4a78d8', '#264a9f', '#172660'], lining: ['#8ad4ef', '#4aa0d0', '#2a5c98'], vest: ['#f6ecd6', '#d9c6a6', '#94817f'], trouser: ['#5a5272', '#3a3350', '#241e38'], trim: GOLD, boot: ['#8a5a3c', '#5c3a2c', '#37231f'], wood: ['#8d6a56', '#5f4440', '#38282f'], gem: GEM,
  });
  legs(f, b, 1.6, 9, 3.4);
  f.on('hips', 'trouser', [ell([0, 19, 0], [3.8, 2.4, 3])]).on('torso', 'vest', [cap([0, 21, 0.4], [0, 28, 0.6], 3, 3.6)], { ink: 'vest' });
  coat(f, 'coat', 4.4, 10.6, 3.8, 5, 3.4);
  f.on('torso', 'coat', [cap([0, 21, -0.4], [0, 29.4, -0.4], 3.7, 4.7), cut(cap([0, 19, 6], [0, 31, 6.4], 2.6, 3), 0.3)], { ink: 'coat' }).on('torso', 'trim', [ring([0, 20.8, -0.2], 3.8, 0.7), box([0, 20.8, 3.7], [1.2, 1, 0.5], 0.3)], { cell: 0.45 });
  // a collar that stands up round his neck, and a short cape off one shoulder
  f.on('torso', 'lining', [drum([0, 33, -1], 3.6, 4.2, 7.4, 0.4), cut(drum([0, 33.8, -1], 4.2, 3.2, 6.8, 0.3), 0.1), cut(box([0, 34, 6.6], [9, 6, 5.4], 0.4), 0.2)], { cell: 0.5 });
  f.on('torso', 'lining', [cap([-2, 30, -2.6], [-6.4, 29, -1.8], 2.4, 2.6), cap([-5, 29, -3.4], [-7, 17, -6.4], 2.6, 3.4)], { k: 2, cell: 0.8, ink: 'cape' });
  arms(f, b, [2, 1.75, 2.1, 1.35], 'coat');
  for (const [e, m] of [['foreA', -1], ['foreB', 1]] as const) f.on(e, 'trim', [ring([7.7 * m, 19.7, 1.2], 1.95, 0.5, [8, 0, 10 * m])], { cell: 0.45 });
  head(f, 38.4, { brow: 'hair', stern: 0.35 });
  f.on('head', 'hair', [ell([0, 39.4, -1], [5.6, 5.2, 5.2]), cut(ell([0, 37, 5.4], [4.6, 5.6, 4.6]), 0.4), cap([-4.6, 40, 3], [-5.4, 34, 2.6], 1.3, 0.3), cap([4.6, 40, 3], [5.4, 35, 2.6], 1.3, 0.3), cap([1.6, 42, 4], [-2.4, 39.6, 5], 1.2, 0.3)], { k: 0.8, cell: 0.6 });
  f.on('tail', 'hair', rope([[0, 36, -4.8, 1.7], [0.5, 31, -6.4, 2.1], [0, 25, -7.2, 1.6], [-0.8, 20.6, -7, 0.4]]), { k: 0.8, cell: 0.6 }).on('tail', 'trim', [ring([0.3, 33.4, -5.8], 1.9, 0.5, [24, 0, 0])], { cell: 0.4 });
  // a brim as flat as a plate and a crown like a spire, cocked back
  f.on('head', 'coat', [bend(drum([0, 43.2, -0.8], 0.7, 12.6, 12, 0.5), 3, (x, z) => x * x * 0.012 + z * 0.12), drum([0, 46, -1.2], 3.2, 5.6, 4.4, 0.6, [-6, 0, 0])], { k: 1, ink: 'hat', cell: 0.8 });
  f.on('tip', 'coat', rope([[0, 48, -1.6, 4.3], [0, 55, -3.4, 2.6], [1.2, 61, -7, 1.2], [2, 63, -10.6, 0.4]]), { k: 0.6, ink: 'hat', cell: 0.8 });
  f.on('head', 'trim', [ring([0, 45, -1], 5.5, 0.75, [-6, 0, 0]), box([0, 45.6, 4.6], [1.5, 1.4, 0.5], 0.3, [-6, 0, 0])], { cell: 0.5 });
  // a straight staff with a ring at its head, the crystal hung in it
  f.on('tool', 'wood', [cap([8.6, -0.4, 2.2], [8.6, 42, 2.2], 0.8, 0.75)], { cell: 0.5 }).on('tool', 'trim', [ring([8.6, 47.6, 2.2], 4.8, 0.7, [90, 0, 0]), ring([8.6, 41.6, 2.2], 0.9, 0.7), cap([8.6, 52, 2.2], [8.6, 55.4, 2.2], 0.9, 0.2)], { k: 0.3, cell: 0.5 });
  return f.on('tool', 'gem', [cap([8.6, 47.6, 2.2], [8.6, 50.8, 2.2], 1.9, 0.2), cap([8.6, 47.6, 2.2], [8.6, 44.4, 2.2], 1.9, 0.2)], { k: 0, cell: 0.5 });
}

function maren(): Sculpt {
  const b = TALL, f = new Sculpt('maren', 50, skeleton(b), {
    skin: SKIN, ...FACE, hair: ['#eceaf2', '#bab7ca', '#7b7896'], dress: ['#4f9c68', '#2b6d4a', '#173f3c'], shawl: ['#f0a35c', '#cf6c3c', '#83353a'], apron: ['#fffaf0', '#f1e3c8', '#c0a598'], trouser: ['#5a5272', '#3a3350', '#241e38'], boot: ['#6d5148', '#46323a', '#2a1c2c'], wood: WOOD, glass: GOLD,
  });
  legs(f, b, 1.4, 4, 3);
  f.on('skirt', 'dress', [rough(drum([0, 11.4, -0.4], 9.6, 9, 3, 0.7), 1, pleats(9, 0.6, 19))], { ink: 'dress', cell: 0.85 }).on('skirt', 'apron', [cap([0, 18.6, 1.6], [0, 7, 5.4], 2.4, 3.9)], { ink: 'apron', cell: 0.8 });
  f.on('torso', 'dress', [cap([0, 21, 0], [0, 29, 0], 3.1, 4)], { ink: 'dress' }).on('torso', 'apron', [ring([0, 20.8, 0], 3.3, 0.7)], { cell: 0.45 });
  f.on('torso', 'shawl', [cap([-4.4, 30, -0.4], [4.4, 30, -0.4], 2.7), cap([-4.6, 30, 1], [0, 24.4, 4], 2, 0.9), cap([4.6, 30, 1], [0, 24.4, 4], 2, 0.9), cap([0, 30, -2.4], [0, 20.6, -4.4], 3.6, 0.7)], { k: 1, cell: 0.7 }).on('torso', 'glass', [ell([0, 24.8, 4.9], [1.2, 1.2, 0.7])], { cell: 0.4 });
  arms(f, b, [1.9, 1.6, 1.7, 1.35], 'dress');
  head(f, 38.4, { brow: 'hair', stern: -0.4 });
  f.on('head', 'hair', [ell([0, 39.6, -1], [5.7, 5.2, 5.3]), cut(ell([0, 37, 5.6], [4.6, 5.8, 4.6]), 0.4)], { cell: 0.65, ink: 'hair' }).on('head', 'hair', [rough(ell([0, 46.6, -2.6], [3.6, 4.4, 3.6]), 0.4, (x, y, z) => 0.35 * Math.sin(Math.atan2(z + 2.6, x) * 3 + y * 1.4))], { cell: 0.55, ink: 'bun' }).on('head', 'shawl', [cap([-5.6, 45, -2.6], [5.6, 47.4, -2.6], 0.4), ell([5.9, 47.6, -2.6], [1, 1, 1])], { cell: 0.36 });
  f.on('head', 'glass', [ring([-2.1, 37.8, 4.9], 1.75, 0.3, [90, 0, 0]), ring([2.1, 37.8, 4.9], 1.75, 0.3, [90, 0, 0])], { k: 0, cell: 0.3, ink: 'face' });
  return f.on('tool', 'wood', [cap([8.4, 12, 2], [8.4, 25, 2], 0.65), ell([8.4, 27, 2.2], [1.7, 2.4, 0.9])], { k: 0.8, cell: 0.42 });
}

function tobin(): Sculpt {
  const b: Build = { ...TALL, arm: [6, 30.6], fore: [8.6, 24], hand: [9.4, 17.4] }, f = new Sculpt('tobin', 51, skeleton(b), {
    skin: ['#f8c394', '#dd9a6c', '#a5614f'], ...FACE, nose: ['#f0b084', '#c97f5c', '#94524a'], hair: ['#a3683c', '#744325', '#452522'], shirt: ['#ff9a4d', '#dd642b', '#93352f'], vest: ['#7a5a3c', '#533a2c', '#33231f'], trouser: ['#6c93cc', '#4468a6', '#2b3f76'], straw: ['#ffe79c', '#e8bd5c', '#a9763b'], band: ['#d8523f', '#b13434', '#6f2338'], boot: LEATHER, wood: WOOD, steel: STEEL,
  });
  legs(f, b, 1.95, 7.6, 3.8);
  f.on('hips', 'trouser', [ell([0, 19.2, 0], [4.4, 2.8, 3.4])]).on('torso', 'shirt', [cap([0, 21.4, 0], [0, 24, 0], 3.5), cap([-3, 29, 0], [3, 29, 0], 3.7)], { k: 3 });
  f.on('torso', 'vest', both(...rope([[2, 21, 3.7, 0.7], [2.5, 26.6, 4.2, 0.7], [2.8, 30.6, 3.6, 0.7], [2.8, 32.8, 0, 0.7], [2.6, 30.4, -3.6, 0.7], [1.4, 21, -3.9, 0.7]])), { k: 0.2, cell: 0.42 }).on('hips', 'vest', [ring([0, 20.6, 0], 4, 0.7)], { cell: 0.45 }).on('torso', 'band', [ring([0, 32.4, 0], 2.9, 1.1), cap([1.4, 31.4, 3], [2.8, 27.4, 4], 1.1, 0.5)], { k: 0.4, cell: 0.5 });
  arms(f, b, [2.3, 1.9, 1.5, 1.6], 'shirt', 'skin');
  head(f, 38.6, { brow: 'hair', wide: 1.06 });
  f.on('head', 'hair', [ell([0, 39.4, -1.2], [5.6, 5, 4.9]), cut(ell([0, 38.4, 5], [5, 7, 4.6]), 0.4), ell([0, 34.8, 2.2], [3.9, 2.6, 3.1]), cut(ell([0, 38, 5.4], [3.4, 3, 3]), 0.3)], { k: 0.6, cell: 0.55 });
  f.on('head', 'straw', [bend(rough(drum([0, 43, -0.2], 0.75, 12.6, 12, 0.5), 0.3, (x, _y, z) => 0.22 * Math.sin(Math.atan2(z, x) * 15)), 4, (x, z) => x * x * 0.018 + Math.max(0, z) * 0.1), drum([0, 45.6, -0.4], 2.9, 5.6, 4.6, 1)], { k: 0.9, cell: 0.75 }).on('head', 'band', [ring([0, 44.3, -0.3], 5.4, 0.75)], { cell: 0.5 });
  f.on('tool', 'wood', [cap([10, 2, 2.2], [10, 33, 2.2], 0.75)], { cell: 0.5 });
  // a hay fork
  return f.on('tool', 'steel', [cap([7.4, 34, 2.2], [12.6, 34, 2.2], 0.6), ...[7.4, 10, 12.6].map(x => cap([x, 34, 2.2], [x, 42, 2.2], 0.6, 0.25))], { k: 0.3, cell: 0.4 });
}

function isolde(): Sculpt {
  const b: Build = { ...TALL, leg: 2.5, arm: [5.6, 30.4], fore: [8.2, 24], hand: [9.2, 17.8] }, f = new Sculpt('isolde', 47, skeleton(b, [['tail', 'head', 0, 40, -5]]), {
    skin: ['#eeb287', '#cf8a62', '#944f4a'], ...FACE, nose: ['#e6a078', '#ba7050', '#844340'], hair: ['#f0603f', '#bf3035', '#701d3a'], shirt: ['#fff4df', '#e8d3b0', '#ab8a83'], apron: ['#7d5a4c', '#553a34', '#33222b'], trouser: ['#6a5d7a', '#443a55', '#2b2338'], boot: ['#6d5148', '#46323a', '#2a1c2c'], wood: WOOD, steel: STEEL, trim: GOLD,
  });
  legs(f, b, 2, 9, 3.6);
  f.on('hips', 'trouser', [ell([0, 19.2, 0], [4.6, 2.8, 3.4])]).on('torso', 'shirt', [cap([0, 21.6, 0], [0, 23, 0], 3.2), cap([-2.6, 29, 0], [2.6, 29, 0], 3.7)], { k: 3 });
  f.on('torso', 'apron', [cap([0, 21.6, 0.7], [0, 23, 0.7], 3.1), cap([-1.6, 27.4, 0.9], [1.6, 27.4, 0.9], 3.6), cut(box([0, 25, -5], [9, 12, 6], 0.1), 0.2)], { k: 2.4, cell: 0.65, ink: 'apron' });
  f.on('skirt', 'apron', [cap([-1.8, 20, 2], [-2.4, 8.6, 4.2], 1.6, 1.9), cap([1.8, 20, 2], [2.4, 8.6, 4.2], 1.6, 1.9)], { k: 3, cell: 0.7, ink: 'apron' }).on('torso', 'trim', [ring([0, 20.9, 0], 3.8, 0.75), box([0, 20.9, 4.2], [1.2, 1.1, 0.5], 0.3)], { cell: 0.45 });
  arms(f, b, [2.2, 1.9, 1.7, 0], 'shirt', 'skin');
  // one steel shoulder, two long gloves
  f.on('armA', 'steel', [ell([-6.2, 30.8, 0], [3.4, 3, 3.3]), cut(box([-6, 26.6, 0], [6, 3, 6], 0.1), 0.2), ring([-6.4, 29.4, 0], 3.1, 0.5, [0, 0, 16])], { k: 0.3, cell: 0.55 });
  for (const [e, m] of [['foreA', -1], ['foreB', 1]] as const) f.on(e, 'apron', [cap([8.4 * m, 23, 0.7], [9 * m, 19, 1.3], 2.4, 1.7), ell([9.2 * m, 17.5, 1.6], [1.8, 1.9, 1.8])], { k: 0.5, cell: 0.55 });
  head(f, 38.4, { brow: 'hair', stern: 0.8 });
  f.on('head', 'hair', [ell([0, 39.6, -0.9], [5.7, 5.4, 5.3]), cut(ell([0, 37, 5.6], [4.6, 5.6, 4.6]), 0.4), cap([-3, 43.4, 3.4], [3.6, 41, 5], 2, 1), cap([4.8, 40, 2.8], [5.4, 34.6, 2.4], 1.2, 0.3)], { k: 0.9, cell: 0.6 });
  // tied high, and long enough to reach her belt
  f.on('tail', 'hair', rope([[0, 43, -4.6, 2], [0.4, 43.4, -8, 2.7], [1, 37, -10.6, 2.9], [0.4, 29, -10.4, 2.3], [-1, 22.6, -8.8, 0.4]]), { k: 1, cell: 0.7 }).on('tail', 'trim', [ring([0, 43.2, -5.6], 1.9, 0.6, [80, 0, 0])], { cell: 0.42 });
  f.on('tool', 'wood', [cap([9.4, 7, 2.2], [9.4, 26, 2.2], 0.8)], { cell: 0.5 });
  return f.on('tool', 'steel', [box([9.4, 27.4, 2.2], [4.6, 2.1, 2.1], 0.4), cap([13.4, 27.4, 2.2], [16, 27.4, 2.2], 1.9, 0.5)], { k: 0.3, cell: 0.6 });
}

function wick(): Sculpt {
  const b: Build = { hip: 12, leg: 1.9, chest: 12.6, neck: 21.6, arm: [3.9, 20], fore: [5.9, 15.4], hand: [6.8, 11] };
  const f = new Sculpt('wick', 38, skeleton(b, [['tail', 'torso', 1.6, 21.6, -3]]), {
    skin: SKIN, ...FACE, hair: ['#b8773f', '#824d29', '#4a2a29'], tunic: ['#ffdc5e', '#ecb12e', '#a9682c'], scarf: ['#e8604c', '#b93a3a', '#70243a'], trouser: ['#7aa05a', '#4f743f', '#2f4a3b'], boot: LEATHER, strap: LEATHER,
  });
  legs(f, b, 1.5, 5, 3.2);
  f.on('skirt', 'tunic', [rough(drum([0, 10.6, 0], 3.4, 5.4, 3.2, 0.5), 0.6, pleats(5, 0.4, 13))], { ink: 'tunic', cell: 0.6 }).on('torso', 'tunic', [cap([0, 14, 0], [0, 18.6, 0], 2.9, 3.4)], { ink: 'tunic' }).on('torso', 'strap', [ring([0, 13.4, 0], 3.2, 0.6), ring([0, 16.6, 0], 3.9, 0.55, [0, 0, 42]), box([4.6, 12, 0.6], [1.2, 2, 2.2], 0.6)], { k: 0.2, cell: 0.45 });
  f.on('torso', 'scarf', [ring([0, 21, 0], 2.9, 1.4)], { cell: 0.5, ink: 'scarf' }).on('tail', 'scarf', rope([[1.6, 21, -3, 1.2], [3, 17, -6, 1.4], [3.6, 12, -7.4, 1.7]]), { cell: 0.55, ink: 'scarf' });
  arms(f, b, [1.7, 1.5, 1.5, 1.3], 'tunic');
  head(f, 27.4, { brow: 'hair' });
  f.on('head', 'hair', [ell([0, 28.6, -1], [5.7, 5.2, 5.2]), cut(ell([0, 26, 5.6], [4.6, 5.6, 4.6]), 0.4), ...([[-3, 32, 3.4, 2.4], [0.6, 33.4, 3.2, 2.7], [4, 31.6, 2.6, 2.4], [-5, 30, -0.4, 2.6], [5.4, 29.4, -0.6, 2.6], [0, 34, -1.4, 3], [-3.4, 30.6, -4.4, 2.8], [3.4, 30.6, -4.4, 2.8]] as const).map(([x, y, z, r]) => ell([x, y, z], [r, r, r])), cap([0.6, 34.6, 2], [5, 39.4, 1], 1.8, 0.3)], { k: 0.7, cell: 0.6 });
  return f;
}

function fen(): Sculpt {
  const at = (p: P3): P3 => p, b: Build = { ...TALL, arm: [5, 29.8] };
  const f = new Sculpt('fen', 46, skeleton(b), {
    skin: ['#f6cda8', '#dca383', '#a66a64'], ...FACE, nose: ['#eeb795', '#c88873', '#965a5a'], hair: WHITE, robe: ['#8d78b8', '#5c4a8a', '#362a5e'], hood: ['#6f5c9c', '#463770', '#2a204c'], trouser: ['#5a5272', '#3a3350', '#241e38'], boot: ['#6d5148', '#46323a', '#2a1c2c'], wood: WOOD, patch: ['#54465e', '#2a2036', '#1a1226'], trim: GOLD, gem: ['#d8ffd0', '#7fe07a', '#3a9a5c', 0.6],
  });
  legs(f, b, 1.4, 4, 3);
  f.on('skirt', 'robe', [rough(drum([0, 11.4, -0.4], 9.8, 7.4, 3.8, 0.7), 1, pleats(6, 0.6, 19))], { ink: 'robe', cell: 0.85 }).on('torso', 'robe', [cap([0, 21, 0], [0, 29, -0.6], 3.8, 4.4)], { ink: 'robe' }).on('torso', 'trim', [ring([0, 20.6, 0], 4, 0.65), cap([1.4, 20.4, 4], [1.8, 13, 5.4], 0.6, 0.8)], { k: 0.2, cell: 0.45 });
  f.on('torso', 'hood', [cap([-3.6, 30.6, -1], [3.6, 30.6, -1], 2.9), cap([0, 31, -3.4], [0, 27, -6.6], 3.4, 1.4)], { k: 1.4, cell: 0.75 });
  arms(f, b, [2.1, 1.9, 3, 1.35], 'robe');
  head(f, 38, { one: true });
  f.on('head', 'hair', [...both(cap([4.8, 37.6, -1.4], [5.6, 32.6, -1.6], 1.9, 0.6)), ell([0, 36.6, -3.2], [4.4, 3.4, 2.6])], { k: 0.8, cell: 0.6, ink: 'back' });
  // a beard as long as he is old
  f.on('head', 'hair', [ell([0, 34.6, 3.6], [3.6, 2, 2.2]), ...rope([[0, 34, 4.2, 3], [0, 28, 6, 2.7], [0.3, 21, 6.8, 1.9], [0.8, 14.6, 7, 0.4]])], { k: 1, cell: 0.65, ink: 'beard' }).on('head', 'hair', both(cap([0.8, 35.4, 5.4], [5.4, 33.6, 5.2], 0.95, 0.25)), { cell: 0.4, ink: 'lip' }).on('head', 'hair', both(cap([0.9, 39.6, 4.8], [5.2, 41, 4], 0.8, 0.25)), { cell: 0.36, ink: 'brow' });
  f.on('head', 'patch', [ell(at([2.2, 37.4, 4.5]), [1.6, 1.6, 0.6]), ring([0, 38.6, 0], 4.95, 0.35, [0, 0, 20], 0.98)], { k: 0.2, cell: 0.36, ink: 'face' });
  f.on('tool', 'wood', [cap([8.6, -0.4, 2.2], [8.6, 34, 2.2], 0.75, 0.85), ...rope([[8.6, 34, 2.2, 0.9], [7.6, 38, 2.2, 0.95], [4.2, 38, 2.2, 0.7]])], { k: 0.4, cell: 0.5 });
  return f.on('tool', 'gem', [ell([4.6, 35, 2.2], [1.1, 1.6, 1.1])], { cell: 0.4 });
}

export const LEAN: ReadonlyArray<() => Sculpt> = [mage, maren, tobin, isolde, wick, fen];
