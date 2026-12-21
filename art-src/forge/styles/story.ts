// Storybook: everyone is one big simple shape, pushed as far as it goes. The mage is a hat with a boy under it, Maren a
// teapot, Tobin a beanpole, Isolde a wedge of shoulders, Wick a ball of curls and Fen a beard.
import { both, box, cap, cut, drum, ell, ring, rope, rough } from '../sdf';
import { Sculpt } from '../sculpt';
import { arms, bend, BLUSH, type Build, EYE, GEM, GLINT, GOLD, LEATHER, legs, pleats, skeleton, SKIN, STEEL, WHITE, WOOD } from './kit';

const NOSE = ['#ffc39b', '#ee9674', '#b9605c'] as const;
/** Small bright eyes set close, round cheeks, and a nose to be proud of. */
function face(f: Sculpt, y: number, z: number, o: { x: number; nose: readonly [number, number, number]; eye?: number; one?: boolean }): void {
  const e = o.eye ?? 1, xs = o.one ? [-o.x] : [-o.x, o.x];
  f.on('head', 'eye', xs.map(x => ell([x, y, z], [0.95 * e, 1.6 * e, 0.7])), { k: 0, cell: 0.38, ink: 'face' }).on('head', 'glint', xs.map(x => ell([x + 0.3, y + 0.6 * e, z + 0.55], [0.4 * e, 0.45 * e, 0.3])), { k: 0, cell: 0.25, ink: 'face' });
  f.on('head', 'blush', both(ell([o.x + 1.9, y - 2.2, z - 0.7], [1.5, 1.05, 0.7])), { k: 0, cell: 0.4, ink: 'face' }).on('head', 'nose', [ell([0, y - 1.7, z + o.nose[2] * 0.7], o.nose)], { cell: 0.5, ink: 'nose' });
}
const FACE = { eye: EYE, glint: GLINT, blush: BLUSH, nose: NOSE } as const;

function mage(): Sculpt {
  const b: Build = { hip: 5, leg: 3, chest: 6.5, neck: 16.5, arm: [4.6, 14.6], fore: [8.4, 11], hand: [11.4, 5.9] };
  const f = new Sculpt('mage', 50, skeleton(b, [['tip', 'head', 1.6, 35.5, -1.5], ['tail', 'torso', 2, 17, -4]]), {
    skin: SKIN, ...FACE, hair: WHITE, robe: ['#5b93ea', '#2f5cc0', '#1d2f7c'], deep: ['#3a62be', '#223f94', '#161f5c'], scarf: ['#ffc65a', '#f0932f', '#a8512f'], trim: GOLD, boot: LEATHER, wood: WOOD, gem: GEM, star: ['#fff6c4', '#ffd95e', '#e09a2f', 0.45],
  });
  for (const [l, x] of [['legA', -3], ['legB', 3]] as const) f.on(l, 'boot', [cap([x, 5, 0], [x, 2, 0.6], 2), ell([x, 1.5, 2.6], [2.3, 1.5, 3.7])], { k: 1 });
  f.on('skirt', 'robe', [rough(drum([0, 9.4, 0], 7, 9.8, 4.4, 1), 1.2, pleats(7, 0.55, 15))], { ink: 'robe' }).on('skirt', 'trim', [ring([0, 3.4, 0], 9.6, 0.75)], { cell: 0.7 });
  f.on('torso', 'robe', [cap([0, 11, 0], [0, 15.2, 0], 5.4, 4.6)], { ink: 'robe' });
  // a scarf as thick as his arm, its end flying behind
  f.on('torso', 'scarf', [ring([0, 16.8, 0.3], 4.5, 2)], { cell: 0.7, ink: 'scarf' }).on('tail', 'scarf', rope([[2.4, 16.6, -4.6, 1.7], [4, 13.4, -7.4, 1.9], [5, 9, -9, 2.2]]), { cell: 0.7, ink: 'scarf' });
  arms(f, b, [2.3, 2.2, 3.1, 2], 'robe');
  for (const [e, m] of [['foreA', -1], ['foreB', 1]] as const) f.on(e, 'trim', [ring([10 * m, 8.6, 1.2], 2.9, 0.6, [12, 0, 28 * m])], { cell: 0.5 });
  f.on('head', 'skin', [ell([0, 22, 0], [6.9, 6.3, 6.4])], { ink: 'face' });
  f.on('head', 'hair', [...both(cap([5.4, 23.4, 1.4], [10.6, 18.6, 1.6], 2.7, 0.4), cap([5.2, 21.4, -1.4], [9, 15.8, -2.4], 2.7, 0.4)), ell([0, 21, -3.6], [6.6, 6, 4.4]), ...both(cap([2, 26.4, 5.4], [4.4, 23.6, 6.2], 1.6, 0.4))], { k: 1, cell: 0.75 });
  face(f, 21.7, 6, { x: 2.7, nose: [1.75, 1.5, 1.7] });
  // the hat: a brim wide enough to shelter under and a crown that curls right over
  f.on('head', 'robe', [bend(drum([0, 28.4, -1], 1.15, 16.4, 15.4, 0.9), 6, (x, z) => { const r = Math.hypot(x, z + 1); return -r * r * 0.013 + r * 0.1 * Math.sin(Math.atan2(z, x) * 3 + 0.8) + Math.max(0, z) * 0.3; }), drum([0, 32, -1], 4.6, 9.2, 5.8, 1)], { k: 2.6, ink: 'hat', cell: 0.95 });
  f.on('tip', 'robe', rope([[0.3, 35.4, -1.2, 5.8], [2, 41, -2, 4.3], [6.2, 46, -3, 3.1], [11.6, 46.6, -3.4, 2.2], [15, 42.8, -3.2, 1.4], [14.6, 40, -3, 1]]), { k: 1.6, ink: 'hat' });
  f.on('tip', 'star', [ell([14.6, 38.4, -2.9], [2, 2, 2])], { cell: 0.55 });
  f.on('head', 'trim', [ring([0, 32, -1], 8.6, 1.15, [-7, 0, 0])], { cell: 0.7 }).on('head', 'scarf', [box([-4.6, 36, 4], [2.1, 1.9, 0.9], 0.4, [-24, -48, 12])], { cell: 0.5 });
  // a staff grown, not carved: it winds up and curls round its crystal
  f.on('tool', 'wood', rope([[11, -0.4, 2.4, 1], [10.4, 9, 2.4, 1.15], [11.6, 17, 2.4, 1.1], [10.4, 24, 2.4, 1.3], [8.4, 29, 2.4, 1.4], [10.4, 34, 2.4, 1.3], [15.2, 34, 2.4, 1.1], [16.4, 29.6, 2.4, 0.8]]), { k: 0.8, cell: 0.65 });
  return f.on('tool', 'gem', [ell([12.6, 29.4, 2.5], [2.3, 3, 2.3])], { cell: 0.55 });
}

function maren(): Sculpt {
  const b: Build = { hip: 4, leg: 4, chest: 5, neck: 19.5, arm: [8.6, 16.4], fore: [12, 12.4], hand: [13.6, 9] };
  const f = new Sculpt('maren', 38, skeleton(b), {
    skin: SKIN, ...FACE, hair: ['#e8e6ee', '#b9b6c8', '#7a7694'], dress: ['#69bd72', '#37874f', '#1c5146'], apron: ['#fffaf0', '#f6e8cc', '#c4a99a'], boot: LEATHER, wood: WOOD, glass: GOLD, heart: ['#ff8f7a', '#e0504a', '#96304a'],
  });
  for (const [l, x] of [['legA', -4], ['legB', 4]] as const) f.on(l, 'boot', [ell([x, 1.7, 2.6], [2.8, 1.7, 3.6])]);
  // a teapot of a woman: one round belly, an apron across it
  f.on('hips', 'dress', [ell([0, 11.4, 0], [12, 10.4, 11])], { ink: 'dress' }).on('hips', 'apron', [ell([0, 11.2, 0], [12.7, 10.9, 11.7]), cut(box([0, 10, -10], [20, 20, 13.4], 0.1), 0.2), cut(box([0, 27, 0], [20, 10.6, 20], 0.1), 0.2), ...both(cut(box([18, 10, 0], [11, 20, 20], 0.1, [0, 0, -14]), 0.2))], { cell: 0.8, ink: 'apron' });
  f.on('hips', 'apron', [ring([0, 16.4, 0.2], 9.9, 0.8)], { cell: 0.7, ink: 'apron' }).on('hips', 'apron', [...both(ell([3.4, 15.8, -10], [3.4, 2, 1.2], [0, 0, 22])), ell([0, 15.6, -10.6], [1.2, 1.2, 1])], { k: 0.3, cell: 0.6, ink: 'bow' });
  f.on('hips', 'heart', [...both(ell([0.95, 11.4, 11.9], [1.35, 1.3, 0.8], [0, 0, 40])), ell([0, 10.2, 11.9], [1.1, 1.3, 0.8])], { k: 0.4, cell: 0.4 });
  f.on('torso', 'apron', [ring([0, 19.6, 0.4], 5, 1.3)], { cell: 0.6 });
  arms(f, b, [2.9, 2.5, 2.1, 2], 'dress', 'skin');
  f.on('head', 'skin', [ell([0, 24.6, 0.8], [6.9, 6, 6.2])], { ink: 'face' });
  f.on('head', 'hair', [ell([0, 26, -0.8], [7.7, 6.6, 6.9]), cut(ell([0, 22.6, 8], [6.3, 6.2, 6]), 0.6)], { cell: 0.75, ink: 'hair' });
  f.on('head', 'hair', [rough(ell([0, 34.4, -1.8], [6.6, 5.6, 6.4]), 0.5, (x, y, z) => 0.45 * Math.sin(Math.atan2(z + 1.8, x) * 3 + y * 1.1))], { cell: 0.7, ink: 'bun' }).on('head', 'heart', [ring([0, 30.4, -1.4], 4.6, 0.9)], { cell: 0.6 });
  face(f, 24.4, 6.5, { x: 2.8, nose: [1.35, 1.2, 1.3], eye: 0.85 });
  f.on('head', 'glass', [ring([-3, 24.4, 7.4], 2.5, 0.4, [90, 0, 0]), ring([3, 24.4, 7.4], 2.5, 0.4, [90, 0, 0])], { k: 0.1, cell: 0.36, ink: 'glass' });
  return f.on('tool', 'wood', [cap([14, 2, 2.4], [14, 17, 2.4], 0.95, 0.85), ell([14, 20, 2.6], [3.2, 4.1, 1.6]), cut(ell([14, 20.2, 4.4], [2.2, 3, 1.5]), 0.3)], { k: 1, cell: 0.55 });
}

function tobin(): Sculpt {
  const b: Build = { hip: 18, leg: 2.1, chest: 19, neck: 31, arm: [4.2, 28.6], fore: [7, 21.4], hand: [8.2, 14.6] };
  const f = new Sculpt('tobin', 52, skeleton(b), {
    skin: ['#ffcb9c', '#e6a272', '#a96551'], ...FACE, hair: ['#a3683c', '#744325', '#452522'], shirt: ['#ff9f52', '#e56c2b', '#96382f'], trouser: ['#7199d2', '#4569ac', '#2b3f76'], straw: ['#ffeaa4', '#ecc261', '#aa7a3c'], band: ['#e0584a', '#b83435', '#6f2338'], boot: LEATHER, wood: WOOD, steel: STEEL,
  });
  // a beanpole: all leg and neck, under a hat like a cartwheel
  legs(f, b, 1.75, 6, 3.8);
  f.on('hips', 'trouser', [cap([0, 18.4, 0], [0, 20.6, 0], 3.7)], { ink: 'denim' }).on('torso', 'shirt', [cap([0, 21, 0], [0, 28, 0], 3.7, 4.2)]);
  f.on('torso', 'trouser', [box([0, 23.4, 3.4], [2.6, 3, 1.1], 0.6), ...both(cap([2.2, 26, 3.6], [2.8, 31, 0.4], 0.75), cap([2.8, 31, 0.4], [1.6, 21, -3.7], 0.75))], { k: 0.5, cell: 0.6 });
  arms(f, b, [1.9, 1.7, 1.5, 2], 'shirt', 'skin');
  f.on('head', 'skin', [cap([0, 30, 0], [0, 34, 0.6], 1.8), ell([0, 38, 0.8], [5, 6.2, 5])], { k: 1.4, ink: 'face' });
  f.on('head', 'hair', [ell([0, 39.6, -1], [5.6, 5.4, 5.2]), cut(ell([0, 38, 6], [4.4, 7, 5.2]), 0.4), ...both(cap([5, 39, 0.4], [6.4, 35, 0.6], 1.5, 0.5)), ell([0, 33.8, 5.2], [1.9, 1.6, 1.2])], { k: 0.8, cell: 0.65 });
  face(f, 38.6, 5.2, { x: 2, nose: [1.3, 1.3, 2.6], eye: 0.9 });
  f.on('head', 'straw', [bend(rough(drum([0, 43.6, 0], 0.9, 16, 15.6, 0.7), 0.6, (x, _y, z) => 0.3 * Math.sin(Math.atan2(z, x) * 13)), 5, (x, z) => x * x * 0.009 + (z > 0 ? z * z * 0.012 : z * 0.1)), drum([0, 46.6, -0.2], 3.3, 6.4, 5, 1.5)], { k: 1.6, cell: 0.85 });
  f.on('head', 'band', [ring([0, 45.2, -0.2], 6.1, 0.95)], { cell: 0.65 }).on('torso', 'band', [ring([0, 30.6, 0.2], 2.8, 1.2), ell([0, 29, 3.4], [2.2, 2, 0.9])], { k: 0.6, cell: 0.5 });
  f.on('head', 'straw', [cap([1.2, 35, 5.4], [7.2, 34, 9.4], 0.35), ell([7.9, 34.1, 9.8], [1.5, 0.7, 0.7], [0, -40, 0])], { k: 0.3, cell: 0.35, ink: 'stalk' });
  f.on('tool', 'wood', [cap([8.8, 1, 2.4], [8.8, 31, 2.4], 0.85), cap([6.8, 31.4, 2.4], [10.8, 31.4, 2.4], 0.85)], { k: 0.4, cell: 0.55 });
  return f.on('tool', 'steel', [box([8.8, -0.2, 2.4], [2.9, 3.6, 0.7], 0.6)], { cell: 0.55 });
}

function isolde(): Sculpt {
  const b: Build = { hip: 8, leg: 3.4, chest: 9.5, neck: 23, arm: [10.4, 20], fore: [14, 13.6], hand: [14.6, 7.6] };
  const f = new Sculpt('isolde', 46, skeleton(b), {
    skin: ['#f4bd90', '#d48f66', '#984f4a'], ...FACE, nose: ['#f2a67e', '#cf7657', '#904348'], hair: ['#ff7b45', '#dd3f33', '#8a1c3c'], shirt: ['#fff4df', '#e8d3b0', '#ab8a83'], apron: ['#8d6452', '#5f4038', '#38242e'], trouser: ['#7a6b88', '#51445e', '#332a40'], boot: ['#6d5148', '#46323a', '#2a1c2c'], wood: WOOD, steel: STEEL, trim: GOLD,
  });
  // a wedge: shoulders like an ox's over small quick feet, and hair that goes up like a forge fire
  legs(f, b, 2.4, 4.4, 3.8);
  f.on('hips', 'trouser', [ell([0, 9.4, 0], [5.2, 3.4, 4.4])]).on('torso', 'shirt', [cap([0, 11, 0], [0, 13, 0], 4.8), cap([-6.4, 18.6, 0], [6.4, 18.6, 0], 5.4)], { k: 5 });
  f.on('torso', 'apron', [box([0, 14.4, 4.6], [5.2, 5.4, 1.4], 1, [6, 0, 0]), ...both(cap([4.2, 19.4, 5], [5, 23.4, 0], 0.95))], { k: 0.8, ink: 'apron' }).on('skirt', 'apron', [box([0, 7.4, 4.3], [4.8, 3.8, 0.9], 0.7)], { ink: 'apron' });
  f.on('torso', 'trim', [ring([0, 10.6, 0], 5, 0.95), box([0, 10.6, 6], [1.6, 1.5, 0.6], 0.4)], { cell: 0.5 });
  arms(f, b, [4.1, 3.2, 3.4, 0], 'shirt', 'skin');
  for (const [e, m] of [['foreA', -1], ['foreB', 1]] as const) f.on(e, 'apron', [cap([14.4 * m, 10.4, 1], [14.7 * m, 8.6, 1.4], 4, 3.6), ell([14.8 * m, 6.6, 1.8], [3.7, 3.6, 3.7])], { k: 0.6, cell: 0.75 });
  f.on('head', 'skin', [ell([0, 27.4, 1.4], [5.8, 5.4, 5.6])], { ink: 'face' });
  f.on('head', 'hair', [ell([0, 29, -0.6], [6.4, 5.6, 6]), cut(ell([0, 25.6, 7.4], [5.4, 5.6, 5.4]), 0.5), ...rope([[0, 31.4, -0.6, 5], [-1.6, 36.4, -2, 4], [1.6, 41, -3.6, 2.4], [0, 46, -4.4, 0.5]]), cap([3.4, 32, 0], [7.6, 39, -2.4], 2.8, 0.4), cap([-4, 32, 0], [-8.8, 37, -2.4], 2.6, 0.4)], { k: 1.6, cell: 0.8 });
  f.on('head', 'steel', [ring([0, 30, 0.6], 6.2, 0.95, [10, 0, 0], 0.97), ...both(ell([2.5, 31.4, 6], [2, 1.8, 1], [-24, 14, 0]))], { k: 0.3, cell: 0.5 });
  face(f, 27.2, 6.7, { x: 2.3, nose: [1.2, 1.1, 1.3], eye: 0.9 });
  f.on('head', 'hair', both(cap([1.1, 29, 6.9], [3.9, 29.9, 6], 0.6, 0.45)), { cell: 0.4, ink: 'brow' });
  f.on('tool', 'wood', [cap([14.8, 1, 2.6], [14.8, 22, 2.6], 1.15)], { cell: 0.6 });
  return f.on('tool', 'steel', [box([14.8, 24, 2.6], [6.6, 3.5, 3.5], 0.9)], { cell: 0.8 }).on('tool', 'trim', [box([14.8, 24, 2.6], [1.4, 3.9, 3.9], 0.5)], { cell: 0.7 });
}

function wick(): Sculpt {
  const b: Build = { hip: 4.4, leg: 2.2, chest: 5, neck: 12, arm: [3.4, 10.6], fore: [6.6, 7.8], hand: [8.4, 4.6] };
  const f = new Sculpt('wick', 38, skeleton(b), {
    skin: SKIN, ...FACE, hair: ['#cb8647', '#94582d', '#54302b'], leaf: ['#b8e066', '#6fae45', '#3a6b40'], tunic: ['#ffe06a', '#f0b52f', '#ae6c2c'], trouser: ['#86ae62', '#567f44', '#2f4a3b'], boot: LEATHER, tooth: WHITE,
  });
  // a dandelion: a scrap of a boy in his brother's tunic, under a great ball of curls
  legs(f, b, 1.6, 2.6, 3.2);
  f.on('skirt', 'tunic', [rough(drum([0, 6.8, 0], 4, 6.6, 3.4, 0.9), 1, pleats(6, 0.4, 10))], { ink: 'tunic' }).on('torso', 'tunic', [cap([0, 9, 0], [0, 11.4, 0], 3.8, 3.2)], { ink: 'tunic' }).on('torso', 'trouser', [ring([0, 12.2, 0.2], 3.2, 1.2)], { cell: 0.5 });
  arms(f, b, [1.9, 1.9, 2.5, 0], 'tunic');
  f.on('head', 'skin', [ell([0, 18, 1], [7.2, 6.4, 6.4])], { ink: 'face' });
  const curls = Array.from({ length: 30 }, (_, i) => { const u = 1 - (i + 0.5) / 30 * 1.52, a = i * 2.39996, s = Math.sqrt(Math.max(0, 1 - u * u)); return [Math.cos(a) * s, u, Math.sin(a) * s] as const; });
  f.on('head', 'hair', [ell([0, 25.4, -2.4], [11.4, 10.6, 10.6]), cut(ell([0, 16.4, 9], [6.8, 7.4, 7.6]), 0.6), ...curls.filter(([x, y, z]) => !(z > 0.45 && y < 0.12 && Math.abs(x) < 0.7)).map(([x, y, z], i) => ell([x * 10.4, 25.4 + y * 9.6, -2.4 + z * 9.8], i % 2 ? [3.6, 3.4, 3.6] : [4.4, 4.2, 4.4]))], { k: 0.8, cell: 0.95 });
  face(f, 18, 7.1, { x: 3, nose: [1.2, 1.05, 1.2], eye: 1.25 });
  f.on('head', 'eye', [ell([0, 14.1, 6.6], [1.7, 1, 0.7])], { cell: 0.35, ink: 'mouth' }).on('head', 'tooth', [box([0, 14.6, 7.2], [0.7, 0.55, 0.3], 0.15)], { cell: 0.22, ink: 'mouth' });
  return f.on('head', 'leaf', [ell([7.4, 34.4, 1.4], [3.4, 0.8, 1.7], [10, -30, 34])], { cell: 0.5 });
}

function fen(): Sculpt {
  const b: Build = { hip: 4, leg: 3.4, chest: 5, neck: 17, arm: [7.4, 15], fore: [10.8, 11], hand: [12, 7] };
  const f = new Sculpt('fen', 38, skeleton(b), {
    skin: ['#f8d2ad', '#dfa886', '#a66a64'], ...FACE, nose: ['#f7b394', '#dd8670', '#a0555c'], hair: WHITE, robe: ['#a07fd0', '#6b4f9f', '#3b2b68'], boot: LEATHER, wood: WOOD, patch: ['#54465e', '#2a2036', '#1a1226'], trim: GOLD, gem: ['#d8ffd0', '#7fe07a', '#3a9a5c', 0.6],
  });
  // a beard with an old man behind it
  for (const [l, x] of [['legA', -3.4], ['legB', 3.4]] as const) f.on(l, 'boot', [ell([x, 1.6, 2.4], [2.6, 1.6, 3.4])]);
  f.on('hips', 'robe', [cap([0, 8, -1.4], [0, 14.6, -3.4], 8.6, 7.4)], { ink: 'robe' }).on('hips', 'trim', [ring([0, 3.4, -1], 7.9, 0.75)], { cell: 0.65 });
  arms(f, b, [2.7, 2.6, 3.4, 1.8], 'robe');
  f.on('head', 'skin', [ell([0, 25, 0.6], [7.8, 7.6, 7.4]), ...both(ell([7.8, 23.4, 0.2], [1.8, 2.9, 1.6], [0, 0, -14]))], { ink: 'face' });
  f.on('head', 'hair', [ell([0, 19.4, 4.4], [8.8, 5.4, 6]), ...rope([[0, 17, 6, 7.2], [0, 11, 8, 6], [0.6, 5.8, 9, 3.6], [2.4, 2.4, 10.6, 1]]), cut(ell([0, 24.4, 10], [6, 4.4, 5]), 0.8), ...both(ell([8, 21, -0.4], [2.6, 3.8, 3.4]))], { k: 1.8, cell: 0.85, ink: 'beard' });
  f.on('head', 'hair', both(cap([1.6, 20.8, 9.4], [7.4, 18.6, 9.2], 1.9, 0.5)), { k: 0.4, cell: 0.6, ink: 'lip' });
  face(f, 24.4, 7.5, { x: 3, nose: [2.3, 2, 2.2], one: true, eye: 0.95 });
  f.on('head', 'hair', both(cap([1.8, 27.6, 7.8], [8.8, 30, 6.4], 1.7, 0.4)), { cell: 0.5, ink: 'brow' });
  f.on('head', 'patch', [ell([3.2, 24.4, 7.4], [2.5, 2.3, 0.9]), ring([0, 26, 0.6], 7.75, 0.45, [0, 0, 18], 0.96)], { k: 0.2, cell: 0.45, ink: 'patch' });
  f.on('tool', 'wood', rope([[12.2, -0.4, 2.4, 0.9], [11.6, 9, 2.4, 1.1], [13, 17, 2.4, 1.2], [11.4, 22, 2.4, 1.5], [8, 22.4, 2.4, 1.1]]), { k: 0.7, cell: 0.6 });
  return f.on('tool', 'gem', [ell([8, 19.4, 2.4], [1.4, 1.7, 1.4])], { cell: 0.45 });
}

export const STORY: ReadonlyArray<() => Sculpt> = [mage, maren, tobin, isolde, wick, fen];
