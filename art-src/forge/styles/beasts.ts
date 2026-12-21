// Animal folk: the same six people, as the animal each of them already half was. The mage is a snowy owl, Maren a
// hedgehog, Tobin an ox, Isolde a fox, Wick a mouse and Fen an old goat.
import { both, box, cap, cut, drum, ell, ring, rope, rough } from '../sdf';
import { Sculpt } from '../sculpt';
import { arms, bend, BLUSH, type Build, GEM, GLINT, GOLD, INK, LEATHER, legs, pleats, skeleton, STEEL, WHITE, WOOD } from './kit';

const EYE = ['#4a3a5c', INK, '#1a1226'] as const;
const FACE = { eye: EYE, glint: GLINT, blush: BLUSH } as const;
/** Dark bright eyes, `r` big. */
function eyes(f: Sculpt, x: number, y: number, z: number, r = 1.4, one = false): Sculpt {
  const xs = one ? [-x] : [-x, x];
  return f.on('head', 'eye', xs.map(X => ell([X, y, z], [r, r * 1.35, 0.9])), { k: 0, cell: 0.4, ink: 'face' }).on('head', 'glint', xs.map(X => ell([X + r * 0.35, y + r * 0.5, z + 0.7], [r * 0.42, r * 0.48, 0.35])), { k: 0, cell: 0.26, ink: 'face' });
}

function mage(): Sculpt {
  const b: Build = { hip: 5, leg: 3, chest: 6, neck: 16.5, arm: [6.4, 15], fore: [9.4, 11], hand: [10.6, 7.6] };
  const f = new Sculpt('mage', 48, skeleton(b, [['tip', 'head', 0.4, 38, -2.4], ['tail', 'hips', 0, 6, -6]]), {
    ...FACE, plume: ['#ffffff', '#f3eee6', '#b8b0ce'], fleck: ['#c9bfd8', '#9a8fb4', '#645a84'], disc: ['#fffdf8', '#fbf3e6', '#d6c8d0'], iris: ['#ffe67a', '#ffb52e', '#d9762a', 0.35], beak: ['#ffcf70', '#ee9836', '#a85a30'], robe: ['#4f86e0', '#2f59b4', '#1f2f78'], deep: ['#3a66c0', '#24459a', '#192562'], trim: GOLD, wood: WOOD, gem: GEM,
  });
  for (const [l, x] of [['legA', -3], ['legB', 3]] as const) f.on(l, 'beak', [cap([x, 4.6, 0], [x, 1.6, 0.6], 1.2), ...[-1, 0, 1].map(i => cap([x, 1.2, 0.8], [x + i * 1.9, 0.8, 4.6 - Math.abs(i)], 1, 0.6))], { k: 0.5, cell: 0.55 });
  f.on('skirt', 'robe', [rough(drum([0, 9, 0], 5.6, 8.8, 6.6, 1.2), 0.8, pleats(7, 0.4, 13))], { ink: 'robe' }).on('skirt', 'trim', [ring([0, 4.2, 0], 8.7, 0.75)], { cell: 0.65 }).on('torso', 'robe', [cap([0, 11, 0], [0, 14, 0], 7, 6.4)], { ink: 'robe' });
  f.on('torso', 'plume', [ell([0, 13, 3], [5, 5.4, 4.6])], { ink: 'bib' }).on('torso', 'fleck', [[-2, 13.8], [2, 13.8], [0, 11.8], [-3, 10.8], [3, 10.8]].map(([x = 0, y = 0]) => ell([x, y, 7.7 - x * x * 0.08 - Math.abs(y - 13) * 0.16], [0.85, 0.5, 0.6])), { k: 0, cell: 0.32, ink: 'bib' });
  f.on('tail', 'plume', [cap([-1.8, 7, -7.4], [-3, 2.6, -11], 1.9, 1.3), cap([1.8, 7, -7.4], [3, 2.6, -11], 1.9, 1.3), cap([0, 7, -7.6], [0, 2, -12], 2, 1.4)], { k: 0.4, cell: 0.6 });
  // wings for arms: a sleeve, then three long feathers
  arms(f, b, [2.7, 2.6, 2.9, 0], 'robe');
  for (const [e, m] of [['foreA', -1], ['foreB', 1]] as const) f.on(e, 'trim', [ring([10.2 * m, 9, 1.2], 2.6, 0.55, [10, 0, 14 * m])], { cell: 0.45 }).on(e, 'plume', [-1, 0, 1].map(i => cap([10.4 * m, 8.6, 1.3 + i * 1.1], [(11.4 + Math.abs(i) * -0.3) * m, 4.4 + Math.abs(i), 1.7 + i * 2], 1.6, 0.8)), { k: 0.3, cell: 0.5 });
  f.on('head', 'plume', [ell([0, 23.4, -0.4], [10.2, 8.4, 8.6]), ...both(cap([7, 28, 1], [12.4, 32.4, -0.6], 2.6, 0.4))], { k: 2, ink: 'head' });
  f.on('head', 'disc', [...both(ell([3.9, 23.2, 5.7], [4.7, 5, 3], [0, 16, 0]))], { k: 0.4, cell: 0.65, ink: 'disc' });
  f.on('head', 'iris', both(ell([3.8, 23.6, 8.1], [2.7, 2.8, 1], [0, 14, 0])), { k: 0, cell: 0.45, ink: 'eyes' }).on('head', 'eye', both(ell([3.7, 23.6, 9], [1.6, 1.8, 0.6])), { k: 0, cell: 0.36, ink: 'eyes' }).on('head', 'glint', both(ell([4.3, 24.4, 9.5], [0.6, 0.65, 0.3])), { k: 0, cell: 0.26, ink: 'eyes' });
  f.on('head', 'beak', [cap([0, 22.6, 8.6], [0, 19.8, 9.2], 1.3, 0.3)], { cell: 0.42 }).on('head', 'fleck', both(cap([1.2, 28.2, 7.2], [6.6, 29.8, 5], 1, 0.4)), { k: 0, cell: 0.45, ink: 'brow' });
  f.on('head', 'robe', [bend(drum([0, 30.8, -1.6], 0.9, 12.8, 12, 0.8), 3, (x, z) => (x * x - z * z) * 0.008 + z * 0.12), drum([0, 34.4, -2], 4, 7.8, 4.8, 1)], { k: 2.2, ink: 'hat', cell: 0.9 }).on('head', 'trim', [ring([0, 32.4, -1.8], 7.6, 0.95)], { cell: 0.65 });
  f.on('tip', 'robe', rope([[0.2, 37.8, -2.2, 4.6], [-1.2, 42.4, -3.6, 3], [-4.4, 45.6, -5, 1.8], [-8, 45.2, -5.6, 0.7]]), { k: 1.2, ink: 'hat' });
  f.on('tool', 'wood', [cap([11.4, -0.4, 2.6], [11.4, 25, 2.6], 0.95, 1.05), ...rope([[11.4, 25, 2.6, 1.1], [9.2, 28.4, 2.6, 1.05], [11, 32.6, 2.6, 0.95], [14.4, 31, 2.6, 0.7]]), cap([11.4, 25, 2.6], [14, 27.4, 2.6], 0.9, 0.5)], { k: 0.8, cell: 0.6 });
  return f.on('tool', 'gem', [ell([11.9, 29.2, 2.7], [1.8, 2.4, 1.8])], { cell: 0.5 });
}

function maren(): Sculpt {
  const b: Build = { hip: 5.4, leg: 3.2, chest: 6.4, neck: 15.4, arm: [6.4, 14], fore: [9, 10.4], hand: [10, 7] };
  const f = new Sculpt('maren', 33, skeleton(b), {
    ...FACE, fur: ['#ffe9c8', '#f0cd9f', '#b98a70'], quill: ['#c69a76', '#8a6248', '#4d342f'], tip: ['#fff4dc', '#ecd8b4', '#a88a78'], nose: ['#6a4a52', '#3a2630', '#22151f'], dress: ['#5fae68', '#37804f', '#1f5146'], apron: ['#fffaf0', '#f3e6cb', '#c4a99a'], boot: LEATHER, wood: WOOD, glass: GOLD, trouser: ['#5fae68', '#37804f', '#1f5146'],
  });
  legs(f, b, 2, 2.6, 3.2);
  f.on('hips', 'dress', [ell([0, 9.6, 0], [9, 7, 8])], { ink: 'dress' }).on('hips', 'apron', [ell([0, 9.5, 0], [9.6, 7.4, 8.6]), cut(box([0, 9, -8], [16, 16, 10.4], 0.1), 0.2), cut(box([0, 22, 0], [20, 9.4, 20], 0.1), 0.2), ...both(cut(box([13.6, 9, 0], [8.4, 16, 16], 0.1, [0, 0, -12]), 0.2))], { cell: 0.65 });
  arms(f, b, [2.3, 2.1, 2.1, 1.8], 'dress', 'dress', 'fur');
  // the prickles: rows of quills swept back from her face
  const q = [[80, 5], [56, 9], [32, 12], [8, 13], [-16, 13], [-38, 10]] as const;
  const quills = q.flatMap(([lat, n], row) => Array.from({ length: n }, (_, i) => { const a = (i + (row % 2) / 2) / n * Math.PI * 2, u = lat * Math.PI / 180; return [Math.sin(a) * Math.cos(u), Math.sin(u), Math.cos(a) * Math.cos(u)] as const; })).filter(([, y, z]) => z < 0.42 + Math.max(0, y) * 0.42);
  f.on('head', 'quill', [ell([0, 22.4, -1.6], [10, 8.6, 8.6]), ...quills.map(([x, y, z]) => cap([x * 9, 22.4 + y * 7.8, -1.6 + z * 7.8], [x * 13.2, 23.4 + y * 11.8, -4.4 + z * 11], 2.1, 0.35))], { k: 0.5, cell: 0.8 });
  f.on('head', 'fur', [ell([0, 21, 2.8], [7.6, 6.6, 6]), cap([0, 19.6, 7], [0, 19.4, 10.8], 3.2, 1.5), ...both(ell([7, 26, 2.6], [2.2, 2.4, 1.2]))], { k: 2, ink: 'face' }).on('head', 'nose', [ell([0, 20.4, 12.2], [1.6, 1.3, 1.2])], { cell: 0.42 });
  eyes(f, 3.6, 22.4, 7.7, 1.25).on('head', 'blush', both(ell([5.6, 19.4, 6.7], [1.5, 1, 0.8])), { k: 0, cell: 0.4, ink: 'face' }).on('head', 'glass', both(ring([3.7, 22.3, 9], 2.4, 0.42, [90, 24, 0])), { k: 0, cell: 0.34, ink: 'glass' });
  return f.on('tool', 'wood', [cap([10.4, 3, 2.2], [10.7, 14, 2.4], 0.8, 0.75), ell([10.8, 16.6, 2.5], [2.3, 3, 1.2])], { k: 0.8, cell: 0.5 });
}

function tobin(): Sculpt {
  const b: Build = { hip: 8, leg: 3.6, chest: 9, neck: 19.4, arm: [7.4, 17.4], fore: [10.8, 12.4], hand: [11.8, 8] };
  const f = new Sculpt('tobin', 42, skeleton(b), {
    ...FACE, hide: ['#b97a4c', '#85502f', '#4e2c29'], muzzle: ['#ffe2c2', '#f0bd98', '#b9806f'], nose: ['#8a5a58', '#5c363c', '#38202a'], horn: ['#fff8e4', '#ecd9b4', '#a88a74'], hair: ['#6d4330', '#472a24', '#2c1a1d'], shirt: ['#ff9a4d', '#e06a2c', '#96382f'], trouser: ['#6c93cc', '#4468a6', '#2b3f76'], straw: ['#ffe79c', '#e8bd5c', '#a9763b'], band: ['#d8523f', '#b13434', '#6f2338'], boot: ['#6a5048', '#42302f', '#271b20'], wood: WOOD, steel: STEEL,
  });
  legs(f, b, 2.8, 3.6, 3.2);
  f.on('hips', 'trouser', [cap([0, 9.6, 0], [0, 11, 0], 7.2)], { ink: 'denim' }).on('torso', 'shirt', [cap([0, 12, 0], [0, 16, 0], 7.2, 7)]).on('torso', 'trouser', [box([0, 13.4, 6], [4.2, 3.4, 1.7], 0.9, [-6, 0, 0]), ...both(cap([3.6, 16.4, 6.2], [4.4, 20.4, 1], 0.95), cap([4.4, 20.4, 1], [3, 13.6, -7], 0.95))], { k: 0.5, cell: 0.7 }).on('torso', 'straw', both(ell([3.2, 15.6, 7.6], [0.85, 0.85, 0.5])), { cell: 0.36 });
  arms(f, b, [3, 2.7, 2.6, 2.4], 'shirt', 'shirt', 'boot');
  f.on('head', 'hide', [ell([0, 25.6, 0], [8.6, 7.8, 7.6]), ...both(ell([11, 24.8, -0.6], [4, 1.9, 1.4], [0, 0, -20]))], { k: 1, ink: 'head' }).on('head', 'muzzle', [ell([0, 21.6, 6.2], [6.8, 4.6, 4.8])], { ink: 'muzzle' });
  f.on('head', 'nose', both(ell([2.6, 23, 10.3], [1.1, 0.85, 0.6], [0, 0, 20])), { k: 0, cell: 0.36, ink: 'muzzle' }).on('head', 'nose', [cap([-1.8, 19.6, 10.4], [0, 19, 10.7], 0.3), cap([0, 19, 10.7], [1.8, 19.6, 10.4], 0.3)], { k: 0.2, cell: 0.3, ink: 'muzzle' });
  eyes(f, 4, 27.2, 6.7, 1.3).on('head', 'hair', [cap([-2.4, 31, 5.4], [2, 28.6, 7.4], 2.4, 1), cap([3, 31.4, 4.8], [3.8, 29.4, 6.6], 1.8, 0.8)], { k: 0.7, cell: 0.6 });
  // horns out through the hat's brim
  f.on('head', 'horn', both(...rope([[7, 30.6, 0.4, 2], [12.6, 32, 0.8, 1.9], [16, 35.6, 1.2, 1.4], [16, 40.4, 1.6, 0.4]])), { k: 0.5, cell: 0.65 });
  f.on('head', 'straw', [rough(bend(drum([0, 32.4, -0.8], 0.95, 13, 12.4, 0.8), 3, (x, z) => -(x * x) * 0.006 + z * z * 0.008), 0.4, (x, _y, z) => 0.3 * Math.sin(Math.atan2(z, x) * 15)), drum([0, 35.6, -0.8], 3.2, 7.2, 5.8, 1.7)], { k: 1.6, cell: 0.9 }).on('head', 'band', [ring([0, 34, -0.8], 6.9, 0.95)], { cell: 0.65 });
  return f.on('tool', 'wood', [cap([12.4, 1, 2.4], [12.4, 24, 2.4], 0.95), cap([10.4, 24.4, 2.4], [14.4, 24.4, 2.4], 0.9)], { k: 0.4, cell: 0.55 }).on('tool', 'steel', [box([12.4, -0.4, 2.4], [2.8, 3.2, 0.7], 0.6)], { cell: 0.55 });
}

function isolde(): Sculpt {
  const b: Build = { hip: 8, leg: 2.8, chest: 9, neck: 18.6, arm: [5.6, 16.8], fore: [8.4, 12], hand: [9.4, 8] };
  const f = new Sculpt('isolde', 42, skeleton(b, [['tail', 'hips', 0, 9, -5]]), {
    ...FACE, fur: ['#ff9550', '#e3602c', '#983430'], white: ['#fffaf0', '#fbecd6', '#cfae9f'], dark: ['#6a4a4a', '#40282f', '#271820'], shirt: ['#fff4df', '#e8d3b0', '#ab8a83'], apron: ['#8a6250', '#5f4038', '#38242e'], cloth: ['#7fb0c8', '#437a9a', '#294a6c'], trouser: ['#6a5d7a', '#443a55', '#2b2338'], boot: ['#6d5148', '#46323a', '#2a1c2c'], wood: WOOD, steel: STEEL, trim: GOLD,
  });
  legs(f, b, 2.2, 3.4, 3.2);
  f.on('torso', 'shirt', [cap([0, 10.4, 0], [0, 15.6, 0], 5.8, 5.4)]).on('skirt', 'apron', [drum([0, 7.6, 0], 3.4, 7.2, 6, 1)], { ink: 'apron' }).on('torso', 'apron', [box([0, 12.4, 4.8], [4, 4, 1.4], 0.9, [-4, 0, 0]), ring([0, 10.4, 0], 6, 0.8)], { k: 0.6, ink: 'apron' }).on('torso', 'trim', [box([0, 10.4, 6.6], [1.2, 1.1, 0.5], 0.3)], { cell: 0.4 });
  // the tail is half of her
  f.on('tail', 'fur', rope([[0, 9, -6, 1.8], [4.4, 7.6, -9.6, 3.4], [11, 9.6, -11.6, 4.6], [15.4, 15.4, -11.4, 4.2]]), { k: 2, cell: 0.85, ink: 'tail' }).on('tail', 'white', rope([[15.4, 16.4, -11.4, 4.3], [17, 21.6, -11, 2.7], [16.4, 26, -10.6, 0.4]]), { k: 1.6, cell: 0.75, ink: 'tip' });
  arms(f, b, [2.6, 2.2, 2, 0], 'shirt', 'fur');
  for (const [e, m] of [['foreA', -1], ['foreB', 1]] as const) f.on(e, 'apron', [cap([8.8 * m, 11, 0.9], [9.4 * m, 9, 1.4], 2.6, 2.4), ell([9.5 * m, 7.8, 1.7], [2.3, 2.3, 2.3])], { k: 0.6, cell: 0.6 });
  f.on('head', 'fur', [ell([0, 24.6, -0.2], [8.6, 7.2, 7.2]), cap([0, 22.8, 5], [0, 22, 11], 3.6, 1.2), ...both(cap([7, 23.4, 1], [10.6, 20.6, 0], 2.6, 0.4), cap([5.4, 29.6, -0.8], [8.8, 37, -1.6], 3.6, 0.6))], { k: 2, ink: 'head' });
  f.on('head', 'dark', both(cap([7.8, 34.6, -1.3], [9.2, 38, -1.7], 1.9, 0.5)), { cell: 0.45, ink: 'ear' }).on('head', 'white', both(cap([5.8, 30.6, 1.2], [7.6, 34.6, 0.4], 1.7, 0.5)), { cell: 0.45, ink: 'inner' });
  f.on('head', 'white', [...both(ell([5, 21.6, 4.4], [4, 3.2, 3.2], [0, 24, -18])), cap([0, 20.6, 5.6], [0, 20.8, 10], 2.9, 1)], { k: 1, cell: 0.65, ink: 'cheek' }).on('head', 'dark', [ell([0, 22.8, 12], [1.35, 1.1, 1])], { cell: 0.4 });
  eyes(f, 3.7, 25, 6.5, 1.25).on('head', 'dark', both(cap([2.2, 27, 6.9], [5.2, 27.5, 5.8], 0.5, 0.35)), { k: 0, cell: 0.36, ink: 'face' });
  f.on('head', 'cloth', [ring([0, 29.4, -0.4], 7.1, 1.25, [8, 0, 0], 0.92), ...both(cap([0.4, 27.6, -7.4], [2.6, 24.6, -9.6], 1.2, 0.7))], { k: 0.5, cell: 0.6 });
  return f.on('tool', 'wood', [cap([10, 2, 2.4], [10, 17.4, 2.4], 0.95)], { cell: 0.5 }).on('tool', 'steel', [box([10, 18.6, 2.4], [4.4, 2.2, 2.2], 0.5)], { cell: 0.65 });
}

function wick(): Sculpt {
  const b: Build = { hip: 5.4, leg: 2.3, chest: 6, neck: 13.4, arm: [4, 11.8], fore: [6.4, 8.6], hand: [7.4, 5.6] };
  const f = new Sculpt('wick', 36, skeleton(b, [['tail', 'hips', 0, 6, -4]]), {
    ...FACE, fur: ['#d8bfa2', '#ab8a72', '#6c5152'], pale: ['#fff6e6', '#f4e2ca', '#c4a99c'], pink: ['#ffc9bd', '#f29f98', '#b96a74'], tooth: WHITE, tunic: ['#ffd95a', '#eab02f', '#a9682c'], trouser: ['#7aa05a', '#4f743f', '#2f4a3b'], boot: LEATHER, cap: ['#8cc06a', '#58904a', '#2f543f'],
  });
  legs(f, b, 1.6, 2.4, 3);
  f.on('skirt', 'tunic', [drum([0, 6, 0], 2.6, 5.8, 4.4, 0.8)], { ink: 'tunic' }).on('torso', 'tunic', [cap([0, 8, 0], [0, 11.4, 0], 4.4, 3.8)], { ink: 'tunic' }).on('torso', 'boot', [ring([0, 7.4, 0], 4.5, 0.75)], { cell: 0.5 }).on('torso', 'cap', [ring([0, 13, 0.2], 3.6, 1.3)], { cell: 0.5 });
  f.on('tail', 'pink', rope([[0, 5, -4, 1], [2, 2.6, -9, 0.95], [7, 2, -11.4, 0.85], [12, 4.4, -9.6, 0.75], [14.6, 8.6, -9, 0.4]]), { k: 0.4, cell: 0.45 });
  arms(f, b, [1.9, 1.8, 1.9, 1.5], 'tunic', 'tunic', 'fur');
  f.on('head', 'fur', [ell([0, 19.6, 0], [7.4, 6.6, 6.8]), cap([0, 18.4, 4.6], [0, 17.8, 9], 3.4, 1.7)], { k: 2, ink: 'head' }).on('head', 'pale', [ell([0, 16.4, 5], [4.6, 3, 4])], { cell: 0.6, ink: 'chin' });
  // ears he has yet to grow into
  f.on('head', 'fur', both(ell([9.6, 27.6, -1.6], [7, 7, 1.7], [-6, 18, 0])), { k: 0, cell: 0.8, ink: 'ear' }).on('head', 'pink', both(ell([9.8, 27.4, -0.3], [5, 5, 1.2], [-6, 18, 0])), { k: 0, cell: 0.65, ink: 'inner' });
  f.on('head', 'pink', [ell([0, 18.6, 10.6], [1.4, 1.15, 1])], { cell: 0.4 }).on('head', 'tooth', [box([0, 15, 9], [0.95, 1.1, 0.4], 0.2)], { cell: 0.3 }).on('head', 'fur', [cap([0, 25.6, 1.6], [1.8, 29.4, 1.4], 1.4, 0.3), cap([-0.6, 25.4, 2], [-2.2, 28.4, 2.4], 1.2, 0.3)], { k: 0.4, cell: 0.45 });
  return eyes(f, 3.5, 20.8, 6, 1.45).on('head', 'blush', both(ell([5.4, 17.8, 5], [1.3, 0.9, 0.8])), { k: 0, cell: 0.4, ink: 'face' });
}

function fen(): Sculpt {
  const b: Build = { hip: 7, leg: 2.8, chest: 8, neck: 16, arm: [5.6, 14.4], fore: [8.4, 10.6], hand: [9.6, 7] };
  const f = new Sculpt('fen', 38, skeleton(b), {
    ...FACE, fur: ['#f7f3ee', '#dcd5d8', '#9a90ac'], hair: WHITE, muzzle: ['#fff0e2', '#f0d6c8', '#b89a9c'], nose: ['#9a7078', '#6a464e', '#422a36'], horn: ['#d2b48c', '#9c7a5c', '#5e443e'], robe: ['#8d78b8', '#62508e', '#3b2f63'], trouser: ['#6f5c9c', '#4b3c74', '#2d2350'], boot: ['#6a5048', '#42302f', '#271b20'], patch: ['#54465e', INK, '#1a1226'], wood: WOOD, trim: GOLD,
  });
  legs(f, b, 1.9, 2.6, 2.8);
  f.on('skirt', 'robe', [rough(drum([0, 7.4, 0], 4.8, 8, 6, 1), 0.7, pleats(6, 0.4, 11))], { ink: 'robe' }).on('torso', 'robe', [cap([0, 10, 0], [0, 13.6, -0.8], 6.2, 5.4)], { ink: 'robe' }).on('torso', 'trim', [ring([0, 10, 0], 6.2, 0.7)], { cell: 0.55 });
  arms(f, b, [2.5, 2.4, 3, 1.7], 'robe', 'robe', 'boot');
  f.on('head', 'fur', [ell([0, 24, -0.4], [6.8, 6.8, 6.6]), cap([0, 22.6, 4], [0, 19.4, 8.6], 4, 2.9), ...both(cap([6, 24, -0.6], [12.6, 20.6, 0], 1.9, 1))], { k: 1.8, ink: 'head' }).on('head', 'muzzle', [ell([0, 18.8, 9.4], [3.3, 2.5, 2.4])], { cell: 0.6, ink: 'muzzle' }).on('head', 'nose', [ell([0, 20.2, 11.4], [1.7, 0.95, 0.8])], { cell: 0.4, ink: 'muzzle' });
  // horns that have had time to go right round
  f.on('head', 'horn', both(...rope([[3, 29.4, -0.6, 2.4], [6, 33.6, -3.6, 2.4], [10.4, 33, -6, 2.1], [12.6, 28.4, -5, 1.8], [11.4, 24.6, -1.6, 1.4], [12.6, 23.6, 2.4, 0.5]])), { k: 0.4, cell: 0.7 });
  f.on('head', 'hair', rope([[0, 16.8, 8.6, 2.6], [0, 12.4, 9.8, 2.4], [0.5, 8, 9.8, 1.4], [1.2, 5.4, 9.2, 0.3]]), { k: 0.8, cell: 0.65 }).on('head', 'hair', [ell([0, 29.6, 3], [3.6, 2.4, 3.2]), cap([0, 29.6, 5], [-1.6, 26.8, 6.4], 1.5, 0.4)], { k: 0.8, cell: 0.55 }).on('head', 'hair', both(cap([1.8, 26.4, 6], [6.2, 27.4, 4.2], 1, 0.35)), { k: 0, cell: 0.42, ink: 'brow' });
  eyes(f, 3.6, 24, 5.5, 1.2, true).on('head', 'patch', [ell([3.7, 24, 5.6], [2.2, 2.1, 0.9], [0, 24, 0]), ring([0, 25.2, -0.4], 6.75, 0.42, [0, 0, 16], 0.98)], { k: 0.2, cell: 0.42, ink: 'patch' });
  return f.on('tool', 'wood', [cap([10, -0.4, 2.4], [10, 19, 2.4], 0.85, 0.95), ...rope([[10, 19, 2.4, 1], [9.2, 22, 2.4, 1.05], [6.4, 22, 2.4, 0.8]])], { k: 0.5, cell: 0.5 });
}
export const BEASTS: ReadonlyArray<() => Sculpt> = [mage, maren, tobin, isolde, wick, fen];
