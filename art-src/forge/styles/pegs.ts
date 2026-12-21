// Peg dolls: the town as a box of turned and painted wooden toys. One rounded peg each, a ball for a head, hands that
// float beside it, two dots for eyes. Hair and hats are turned pieces too. They hop and rock as they go ('peg' in
// src/scenes/figurePose.ts).
import { both, box, cap, cut, drum, ell, ring, rope, rough, type Shape } from '../sdf';
import { Sculpt } from '../sculpt';
import { type Build, GEM, INK, type J, skeleton, STEEL, WHITE } from './kit';

const PINE = ['#ffe0ae', '#ecba7c', '#b0764f'] as const, BEECH = ['#e6ab6e', '#bd7d47', '#7a4a34'] as const;
const DOT = { eye: ['#4a3a5c', INK, '#1a1226'], cheek: ['#ff9a86', '#ee6f62', '#b84a56'], shine: ['#ffffff', '#fffaf0', '#f0e2e0', 0.35] } as const;
interface Peg { tall: number; r: number; top?: number; head?: number; hand?: number; skin?: string; extra?: ConstructorParameters<typeof Sculpt>[2] }

/** A peg in a coat of paint, its foot left bare wood, with a ball on it and two hands beside it. */
function peg(name: string, over: number, o: Peg, paints: Record<string, ConstructorParameters<typeof Sculpt>[3][string]>): { f: Sculpt; y: number; R: number } {
  const R = o.head ?? 8, x = o.r + 3.8, mid = o.tall * 0.52, y = o.tall + R * 0.74;
  const b: Build = { hip: 1, leg: 1, chest: 1, neck: o.tall, arm: [o.r * 0.8, o.tall * 0.8], fore: [x, mid + 1], hand: [x + 0.4, mid - 0.6], reach: 2.4 };
  const joints = skeleton(b, o.extra).filter(([n]) => !n.startsWith('leg')).flatMap((j): J[] => j[0] === 'hips' ? [['peg', 'root', 0, 0, 0], ['hips', 'peg', 0, 1, 0]] : [j]);
  const f = new Sculpt(name, over, joints, { wood: PINE, ...DOT, ...paints });
  f.on('hips', 'wood', [drum([0, 1.5, 0], 1.5, o.r + 0.7, o.r + 0.7, 0.7)], { cell: 0.8 });
  f.on('hips', 'coat', [drum([0, 1.6 + (o.tall - 1.6) / 2, 0], (o.tall - 1.6) / 2, o.r, o.top ?? o.r * 0.78, 2.6)], { ink: 'coat', cell: 0.9 });
  for (const [e, m] of [['foreA', -1], ['foreB', 1]] as const) f.on(e, o.skin ?? 'wood', [ell([(x + 0.4) * m, mid - 0.6, 2.4], [o.hand ?? 2.5, o.hand ?? 2.5, o.hand ?? 2.5])], { cell: 0.65 }).on(e, 'coat', [drum([x * m, mid + 1.9, 2.1], 1.25, (o.hand ?? 2.5) * 0.98, (o.hand ?? 2.5) * 0.8, 0.8)], { cell: 0.5 });
  f.on('head', 'wood', [ell([0, y, 0], [R, R * 0.96, R])], { ink: 'face', cell: 0.95 });
  return { f, y, R };
}
/** Two dots and two round cheeks, painted on. */
function dots(f: Sculpt, y: number, R: number, one = false): Sculpt {
  const on = (x: number, up: number, r: number): Shape => { const z = Math.sqrt(Math.max(0, R * R - x * x - up * up)); return ell([x, y + up, z - 0.1], [r, r, 0.7], [-Math.asin(up / R) * 57, Math.asin(x / R) * 57, 0]); };
  const xs = one ? [-2.7] : [-2.7, 2.7];
  f.on('head', 'eye', xs.map(x => on(x, -0.9, 1.15)), { k: 0, cell: 0.36, ink: 'face' }).on('head', 'shine', xs.map(x => ell([x + 0.35, y - 0.4, R * 0.98], [0.38, 0.38, 0.3])), { k: 0, cell: 0.24, ink: 'face' });
  return f.on('head', 'cheek', [on(-4.7, -3.2, 1.45), on(4.7, -3.2, 1.45)], { k: 0, cell: 0.4, ink: 'face' });
}

function mage(): Sculpt {
  const { f, y, R } = peg('mage', 50, { tall: 17, r: 7.2, extra: [['tip', 'head', 0, 34, 0]] }, { coat: ['#5c96ee', '#2e60c8', '#1e3486'], dark: ['#3c66c4', '#24459e', '#182466'], hair: WHITE, trim: ['#ffe58a', '#f0b83c', '#ae722c'], gem: GEM, beech: BEECH });
  f.on('hips', 'trim', [ring([0, 8.6, 0], 6.9, 0.85)], { cell: 0.65 }).on('hips', 'dark', [drum([0, 14.6, 0], 1.6, 6.9, 5.6, 1)], { cell: 0.8 }).on('hips', 'trim', [ell([0, 11.8, 6.4], [1.1, 1.1, 0.7]), ell([0, 5.4, 7], [1.1, 1.1, 0.7])], { k: 0, cell: 0.4 });
  dots(f, y, R).on('head', 'hair', [ell([0, y + 0.6, -0.8], [R + 0.8, R + 0.2, R + 0.4]), cut(ell([0, y - 3.4, R], [R * 0.92, R * 0.86, R * 0.8]), 0.4)], { cell: 0.85 });
  // a stacking toy of a hat: four rings, each smaller, and a ball
  const h = y + 5.6;
  f.on('head', 'coat', [drum([0, h, 0], 1.3, 13.6, 13.6, 1.2)], { cell: 0.95 }).on('head', 'dark', [drum([0, h + 3.7, 0], 2.6, 8.6, 7.8, 1.6)], { cell: 0.85 }).on('head', 'trim', [ring([0, h + 1.9, 0], 8.5, 0.9)], { cell: 0.65 });
  f.on('tip', 'coat', [drum([0, h + 8, 0], 2.2, 6.6, 5.8, 1.5)], { cell: 0.75 }).on('tip', 'dark', [drum([0.5, h + 11.8, 0], 1.9, 4.8, 4, 1.4)], { cell: 0.7 }).on('tip', 'coat', [drum([1.2, h + 15.1, 0], 1.7, 3.2, 2.4, 1.2)], { cell: 0.6 }).on('tip', 'trim', [ell([1.8, h + 18.6, 0], [2.3, 2.3, 2.3])], { cell: 0.6 });
  const x = 12;
  return f.on('tool', 'beech', [cap([x, 0, 3], [x, 24, 3], 1, 1), drum([x, 24.6, 3], 0.8, 2.3, 2.3, 0.6)], { k: 0.2, cell: 0.6 }).on('tool', 'gem', [ell([x, 28.4, 3], [3.3, 3.3, 3.3])], { cell: 0.7 });
}
function maren(): Sculpt {
  const { f, y, R } = peg('maren', 38, { tall: 14.6, r: 8.4, top: 6 }, { coat: ['#66b970', '#379052', '#1d5647'], apron: ['#fffdf6', '#fbeed4', '#c8ae9e'], hair: ['#eceaf2', '#bebbcd', '#807c98'], beech: BEECH, glass: ['#ffe58a', '#e9b23f', '#a86c2c'] });
  f.on('hips', 'apron', [drum([0, 7.6, 0.55], 4.7, 8.3, 6.9, 1.6), cut(box([0, 7, -4], [12, 12, 8.4], 0.1), 0.2), ring([0, 11.8, 0], 6.9, 0.7)], { k: 0.2, cell: 0.75 }).on('hips', 'cheek', [-3.4, 0, 3.4].map(x => ell([x, 4.8, 8.7 - Math.abs(x) * 0.24], [0.85, 0.85, 0.5])), { k: 0, cell: 0.35 });
  dots(f, y, R).on('head', 'hair', [ell([0, y + 0.7, -0.8], [R + 0.7, R + 0.1, R + 0.4]), cut(ell([0, y - 3.2, R], [R * 0.95, R * 0.9, R * 0.8]), 0.4)], { cell: 0.85, ink: 'hair' }).on('head', 'hair', [ell([0, y + R + 3.6, -1], [5.4, 4.8, 5.4])], { cell: 0.8, ink: 'bun' }).on('head', 'coat', [ring([0, y + R + 0.3, -0.9], 3.8, 1)], { cell: 0.6 });
  f.on('head', 'glass', both(ring([2.8, y - 0.9, R + 0.1], 2.3, 0.5, [90, 0, 0])), { k: 0, cell: 0.36, ink: 'face' });
  return f.on('tool', 'beech', [cap([12.6, 2, 3], [12.6, 14, 3], 0.95), ell([12.6, 16.4, 3], [2.5, 3.1, 1.6])], { k: 0.6, cell: 0.55 });
}
function tobin(): Sculpt {
  const { f, y, R } = peg('tobin', 44, { tall: 19.6, r: 7, top: 6 }, { coat: ['#ff9d50', '#e56d2c', '#9a3a30'], denim: ['#7ba4de', '#4a72b8', '#2d4480'], straw: ['#ffeba6', '#f0c766', '#ae7e3e'], hair: BEECH, band: ['#e85f4c', '#c23a38', '#76253a'], beech: BEECH, steel: STEEL });
  f.on('hips', 'denim', [drum([0, 6, 0], 4.2, 7.35, 7.1, 1.4), box([0, 12, 5], [3.5, 3.4, 1.9], 0.8, [-6, 0, 0])], { k: 0.4, cell: 0.8 }).on('hips', 'straw', both(ell([2.4, 13.4, 7], [0.9, 0.9, 0.6])), { k: 0, cell: 0.35 });
  dots(f, y, R).on('head', 'hair', [ell([0, y - 3.6, 1.4], [R * 0.98, R * 0.62, R * 0.92]), cut(ell([0, y + 0.4, R], [R * 0.96, R * 0.56, R * 0.9]), 0.3)], { cell: 0.8 });
  f.on('head', 'straw', [drum([0, y + 5, 0], 1.3, 14, 14, 1.2)], { cell: 0.95 }).on('head', 'straw', [drum([0, y + 8.6, 0], 3.2, 7.6, 6.4, 1.8)], { cell: 0.8 }).on('head', 'band', [ring([0, y + 7, 0], 7.4, 1)], { cell: 0.65 });
  return f.on('tool', 'beech', [cap([11.4, 3, 3], [11.4, 25, 3], 0.95), cap([9.4, 25.4, 3], [13.4, 25.4, 3], 1)], { k: 0.3, cell: 0.6 }).on('tool', 'steel', [drum([11.4, 0.8, 3], 3.2, 1.4, 2.9, 0.6)], { cell: 0.6 });
}
function isolde(): Sculpt {
  const { f, y, R } = peg('isolde', 40, { tall: 17, r: 7.4, top: 7.8, hand: 3.3, skin: 'glove', extra: [['tail', 'head', 0, 25, -8]] }, { wood: ['#f2bd88', '#d08f60', '#94563f'], coat: ['#fff4df', '#ead6b4', '#ae8e86'], glove: ['#8a6250', '#5f4038', '#38242e'], hair: ['#ff6f4a', '#d43a36', '#80203c'], beech: BEECH, steel: STEEL, trim: ['#ffe58a', '#f0b83c', '#ae722c'] });
  f.on('hips', 'glove', [drum([0, 6.6, 0], 5, 7.7, 7.9, 1.4), box([0, 12.4, 5.8], [4.6, 3.6, 2.2], 1)], { k: 0.4, cell: 0.8 }).on('hips', 'trim', [ring([0, 9.4, 0], 7.7, 0.9), box([0, 9.4, 8.4], [1.7, 1.6, 0.8], 0.4)], { k: 0, cell: 0.55 });
  dots(f, y, R).on('head', 'hair', [ell([0, y + 0.8, -0.8], [R + 0.9, R + 0.3, R + 0.4]), cut(ell([0, y - 3.2, R], [R * 0.94, R * 0.88, R * 0.8]), 0.4)], { cell: 0.85 });
  f.on('head', 'steel', [ring([0, y + 3.6, -0.4], R + 0.6, 1.1, [8, 0, 0])], { cell: 0.7 }).on('tail', 'hair', [ell([0, y + 2, -11.4], [3.7, 3.7, 3.7])], { cell: 0.75 }).on('tail', 'hair', [ell([0, y - 4, -12.4], [3.1, 3.1, 3.1])], { cell: 0.7 }).on('tail', 'hair', [ell([0, y - 9, -11.8], [2.3, 2.3, 2.3])], { cell: 0.6 });
  return f.on('tool', 'beech', [cap([11.8, 2, 3], [11.8, 19, 3], 1.1)], { cell: 0.6 }).on('tool', 'steel', [drum([11.8, 20.6, 3], 5.4, 3, 3, 0.8, [0, 0, 90])], { cell: 0.75 });
}
function wick(): Sculpt {
  const { f, y, R } = peg('wick', 34, { tall: 11.4, r: 6, top: 5, hand: 2.2 }, { coat: ['#ffe06a', '#f2b832', '#ae6c2c'], green: ['#8cc06a', '#58904a', '#2f543f'], hair: ['#d08f4e', '#9c6133', '#5a352d'] });
  f.on('hips', 'green', [ring([0, 10.4, 0], 4.9, 1.4)], { cell: 0.6 }).on('hips', 'green', [ring([0, 4.4, 0], 6, 0.8)], { cell: 0.6 });
  dots(f, y, R);
  // a handful of beads for curls
  const beads = [[-6.6, 3.4, 4, 3.4], [-2.4, 6.6, 5.4, 3.5], [2.6, 6.8, 5.2, 3.6], [6.8, 3.6, 3.6, 3.4], [-8, 0, -1.4, 3.6], [8, 0, -1.4, 3.6], [-5.4, 7.4, -0.6, 4], [0, 9.6, 0, 4.2], [5.4, 7.4, -0.6, 4], [-5.4, 2, -6.4, 4.2], [0, 6, -6.2, 4.4], [5.4, 2, -6.4, 4.2], [0, -1, -8, 3.8]] as const;
  beads.forEach(([x, up, z, r], i) => f.on('head', 'hair', [ell([x, y + up, z], [r, r, r])], { cell: 0.8, ink: `bead${i}` }));
  return f;
}
function fen(): Sculpt {
  const { f, y, R } = peg('fen', 34, { tall: 14.6, r: 7.6, top: 6.2 }, { coat: ['#a586d4', '#6f54a6', '#3e2e6c'], hair: WHITE, patch: ['#54465e', INK, '#1a1226'], beech: BEECH, trim: ['#ffe58a', '#f0b83c', '#ae722c'] });
  f.on('hips', 'trim', [ring([0, 4.4, 0], 7.6, 0.85)], { cell: 0.65 });
  dots(f, y, R, true);
  // the beard: three carved scoops, one under the other
  f.on('head', 'hair', [ell([0, y - 5, 5], [6.6, 3.6, 4.4])], { cell: 0.75, ink: 'b0' }).on('head', 'hair', [ell([0, y - 8.8, 6.6], [4.9, 3.5, 3.4])], { cell: 0.7, ink: 'b1' }).on('head', 'hair', [ell([0, y - 12, 7.4], [3.1, 3, 2.5])], { cell: 0.6, ink: 'b2' }).on('head', 'hair', both(ell([7.6, y - 0.6, -1.4], [2.5, 4, 4])), { k: 0, cell: 0.7, ink: 'side' });
  f.on('head', 'hair', both(cap([1.6, y + 1.8, 7.7], [4.8, y + 2.8, 6], 0.95, 0.75)), { k: 0, cell: 0.45, ink: 'brow' });
  f.on('head', 'patch', [ell([2.8, y - 0.9, 7.3], [2.4, 2.4, 0.9], [6, 20, 0]), ring([0, y + 0.6, 0], R, 0.5, [0, 0, 18])], { k: 0.2, cell: 0.45, ink: 'patch' });
  return f.on('tool', 'beech', [cap([11.8, 0, 3], [11.8, 14.4, 3], 0.95), ...rope([[11.8, 14.4, 3, 1], [11, 17.6, 3, 1.1], [8, 17.8, 3, 1]])], { k: 0.4, cell: 0.55 });
}
export const PEGS: ReadonlyArray<() => Sculpt> = [mage, maren, tobin, isolde, wick, fen];
