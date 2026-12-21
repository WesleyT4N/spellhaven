// Three plainer takes on the anime style, each with less in it than the one before. `clean` keeps the big white eyes of an
// old sea adventure and drops the lashes, the trims and the buckles. `dots` has two tall dots for eyes on a round head, and
// robes to the ground. `tiny` is a head on a little cloak, with no hands and no mouth. In all of them a person is one
// body, one head of hair and one thing nobody else has.
import type { P3 } from '../../../src/engine/figureFile';
import { both, box, cap, cut, drum, ell, melt, ring, rope, type Shape } from '../sdf';
import { Sculpt } from '../sculpt';
import { arms, bend, type Build, GEM, type J, legs, skeleton, STEEL, WHITE, WOOD } from './kit';
import { drawn, lock, oval, type Pen, stroke, within } from './pen';

type Eyes = 'clean' | 'dots' | 'tiny';
interface Take { eyes: Eyes; /** How big heads are round. */ R: number; /** How high the shoulders of someone of middling height are, and how much of that is leg. */ neck: number; leg: number; /** How wide a body is at the foot and at the neck. */ hem: number; top: number; arm: number; hand: number }
const CLEAN: Take = { eyes: 'clean', R: 8.2, neck: 18.4, leg: 6, hem: 6, top: 3, arm: 1.6, hand: 2 };
const DOTS: Take = { eyes: 'dots', R: 9.4, neck: 14.6, leg: 2.6, hem: 6.8, top: 3.8, arm: 1.9, hand: 2 };
const TINY: Take = { eyes: 'tiny', R: 8.8, neck: 10, leg: 1.6, hem: 6.6, top: 3, arm: 2.1, hand: 0 };

type Colour = readonly [string, string, string];
const PALE: Colour = ['#ffe4c6', '#f8c8a2', '#cc8a80'], TAN: Colour = ['#ffd3a6', '#eeb080', '#b36c60'], BOOT: Colour = ['#8a5a44', '#633e34', '#3c2630'];
const FACE = { white: ['#ffffff', '#ffffff', '#d6d6f0'], line: ['#2c1c2c', '#20141f', '#150d18'], glint: ['#ffffff', '#ffffff', '#f2f0ff', 0.35], blush: ['#ffb9a0', '#ff9f8a', '#d27c80'] } as const;
interface Who { name: string; /** Against someone of middling size. */ tall?: number; wide?: number; /** Legs that show, in trousers, whatever the take. */ trousers?: Colour; skin?: Colour; coat: Colour; hair: Colour; more?: Record<string, Colour | readonly [string, string, string, number]>; bone?: (Y: number, k: number) => J; sleeve?: string; hands?: string }
interface Made { f: Sculpt; /** The middle of the head, and how big it is against one 8 round. */ Y: number; k: number; /** A place on the head, given as if it were 8 round and its middle at nought. */ at: (x: number, y: number, z: number) => P3; /** Where the shoulders are, and the foot of the coat. */ neck: number; hem: number; /** How wide the coat is at height `y`. */ girth: (y: number) => number; hand: readonly [number, number] }

function person(t: Take, o: Who): Made {
  const tall = o.tall ?? 1, wide = o.wide ?? 1, neck = t.neck * tall, leg = o.trousers ? Math.max(t.leg, neck * 0.3) : t.leg * tall, k = t.R / 8, Y = neck + t.R * 0.86;
  const hem = t.hem * wide * (o.trousers ? 0.82 : 1), top = t.top * wide, girth = (y: number): number => hem + (top - hem) * Math.max(0, Math.min(1, (y - leg) / (neck - leg)));
  const mid = leg + (neck - leg) * 0.42, sh = neck - 1.6 - t.arm * 0.5, elbow = leg + (neck - leg) * 0.5, low = leg + (neck - leg) * (t.hand ? 0.16 : 0.3);
  const out = girth(low) + (t.hand ? 2.3 : 1.2), b: Build = { hip: mid - 0.6, leg: hem * 0.42, chest: mid, neck, arm: [top * 0.8, sh], fore: [(top + out) * 0.56, elbow], hand: [out, low], reach: 1.6 };
  const f = new Sculpt(o.name, Math.round(Y + t.R + 4), skeleton(b, o.bone ? [o.bone(Y, k)] : []), { ...FACE, skin: o.skin ?? PALE, coat: o.coat, hair: o.hair, trouser: o.trousers ?? o.coat, boot: BOOT, ...o.more });
  const robed = !o.trousers && t.eyes !== 'clean'; // small feet, or they kick through the robe
  legs(f, b, robed ? 1.5 : 1.9, Math.min(leg * (o.trousers ? 0.4 : 0.62), 3.8) + 0.6, robed ? 2 : t.eyes === 'clean' ? 3.8 : 3.2);
  // the coat is one bell in two halves, so that its foot can swing
  f.on('skirt', 'coat', [drum([0, (leg + mid + 1) / 2, 0], (mid + 1 - leg) / 2, hem, girth(mid + 1), 0.7)], { ink: 'coat', cell: 0.8 }).on('torso', 'coat', [cap([0, mid + 1, 0], [0, neck - 0.4, 0], girth(mid + 1) - 0.5, top)], { ink: 'coat', cell: 0.8 });
  arms(f, b, [t.arm, t.arm, t.arm * 1.25, t.hand], o.sleeve ?? 'coat', o.sleeve ?? 'coat', o.hands ?? 'skin');
  return { f, Y, k, at: (x, y, z) => [x * k, Y + y * k, z * k], neck, hem: leg, girth, hand: b.hand };
}

const skull = (Y: number, k: number): Shape => melt([ell([0, Y + 0.4 * k, 0], [8 * k, 7.6 * k, 7.6 * k]), ell([0, Y - 2.8 * k, 0.8 * k], [7 * k, 5 * k, 6.2 * k])], 3);
interface Look { eyes?: 'open' | 'shut' | 'keen'; mouth?: 'smile' | 'none'; /** Only the eye on the left. */ one?: boolean; nose?: number }
/** The head and its face. */
function head(t: Take, m: Made, o: Look = {}): Sculpt {
  const { f, Y, k } = m, s = skull(Y, k), eyes = o.eyes ?? 'open';
  f.on('head', 'skin', t.eyes === 'tiny' ? [s] : [s, ...both(ell(m.at(7.9, -1.6, -0.4), [1.5 * k, 1.9 * k, 1.2 * k]))], { k: 0.6, cell: 0.8, ink: 'face' });
  if (o.nose) f.on('head', 'skin', [ell(m.at(0, -3, 7.2), [o.nose, o.nose * 0.9, o.nose])], { cell: 0.4, ink: 'nose' });
  const lay = (paint: string, up: number, pen: Pen, cell = 0.25): void => { f.on('head', paint, [drawn(s, up, (x, y) => pen(x / k, (y - Y) / k) * k, [-7.9 * k, Y - 7 * k], [7.9 * k, Y + 6.5 * k], 1)], { k: 0, cell, ink: 'face' }); };
  for (const side of o.one ? [-1] : [-1, 1]) {
    const put = (at: number, p: Pen): Pen => (x, y) => p(x * side - at, y + 1.6);
    if (eyes === 'shut') lay('line', 0.4, put(3.3, stroke([-1.7, -0.4, 0.3], [-0.8, 0.5, 0.42], [0.2, 0.7, 0.44], [1.2, 0.3, 0.4], [1.9, -0.6, 0.28])));
    else if (t.eyes === 'clean') {
      // tall whites with a line round them, heavier above, and one big dark pupil looking a little inward; a keen eye has its lid cut on a slant
      const lid: Pen = (x, y) => eyes === 'keen' ? y - 1.7 - x * 0.3 : -9, ball = within(oval(0, 0, 1.95, 2.7), lid);
      lay('line', 0.3, put(3.2, (x, y) => ball(x, y) - 0.2 - 0.3 * Math.max(0, Math.min(1, (y + 0.6) / 2)))); lay('white', 0.42, put(3.2, ball)); lay('line', 0.54, put(3.2, within(oval(-0.3, -0.1, 1.2, 1.95), ball)));
      lay('glint', 0.68, (x, y) => oval(3.2 * side - 0.3 * side - 0.4, -1.6 + 0.65, 0.5, 0.62)(x, y));
    } else {
      const [x0, rx, ry] = t.eyes === 'dots' ? [3, 1.15, 2] as const : [2.9, 1.05, 1.35] as const;
      lay('line', 0.4, put(x0, within(oval(0, 0, rx, ry), (x, y) => eyes === 'keen' ? y - ry * 0.55 - x * 0.35 : -9)));
      if (t.eyes === 'dots') lay('glint', 0.56, (x, y) => oval(x0 * side - 0.3, -0.75, 0.42, 0.55)(x, y));
    }
  }
  if (t.eyes !== 'clean') lay('blush', 0.2, (x, y) => oval(5.5, -4, 1.3, 0.8)(Math.abs(x), y), 0.32);
  const mouth = t.eyes === 'tiny' ? 'none' : o.mouth ?? 'smile';
  if (mouth === 'smile') lay('line', 0.4, stroke([-1.1, -5, 0.22], [0, -5.4, 0.3], [1.1, -5, 0.22]));
  return f;
}
/** Hair as a cap over the skull, open over the face up to `brow`, and higher to one side if it has a `part`. */
const mop = (m: Made, brow = 2.6, part = 0): Shape[] => {
  const { k, at } = m;
  return [ell(at(0, 0.7, -0.7), [9 * k, 8.5 * k, 8.5 * k]), cut(ell(at(part, brow - 8, 8.4), [7 * k, 8 * k, 7.6 * k], [0, 0, part * 9]), 0.6), cut(box(at(0, -13.4, 0), [14 * k, 7 * k, 14 * k], 0.3), 0.8)];
};
const tuft = (m: Made, a: P3, by: P3, b: P3, r: number): Shape[] => lock(m.at(...a), m.at(...by), m.at(...b), r * m.k);
/** A stick held in side B's hand, from the ground to `top`. */
const stick = (m: Made, top: number, r = 1): Shape => cap([m.hand[0] + 0.6, 0.4, 2.6], [m.hand[0] + 0.6, top, 2.6], r);
/** Something flat worn on the front of the coat, from `lo` up to `hi`, `w` wide at its foot. */
const front = (m: Made, lo: number, hi: number, w: number): Shape => {
  const bell: Shape = { d: (x, y, z) => Math.hypot(x, z) - m.girth(y), lo: [-12, lo, 0], hi: [12, hi, 12] };
  return drawn(bell, 1.1, (x, y) => Math.max(Math.abs(x) - w * (1 - 0.35 * (y - lo) / (hi - lo)), Math.abs(y - (lo + hi) / 2) - (hi - lo) / 2), [-w, lo], [w, hi], 0);
};

const mage = (t: Take) => (): Sculpt => {
  const m = person(t, { name: 'mage', coat: ['#4f86ec', '#2c57b8', '#1a2f74'], hair: ['#f6f9ff', '#ccd8f6', '#8f9bd4'], more: { wood: WOOD, gem: GEM, band: ['#ffe58a', '#f0b83c', '#ae722c'] }, bone: (Y, k) => ['tip', 'head', 0, Y + 12 * k, -1.4 * k] }), { at, k } = m, f = head(t, m);
  f.on('head', 'hair', [...mop(m, 2.4), ...both(...tuft(m, [7.4, 2, 2], [9, -3, 3.4], [7.2, -7, 3.6], 1.9))], { k: 0.8, cell: 0.6, ink: 'hair' });
  // the hat is all there is to them: one brim, one bent cone, one band
  const brim = t.eyes === 'tiny' ? 13.6 : 12.6;
  f.on('head', 'coat', [bend(drum(at(0, 5, -0.6), 0.9 * k, brim * k, (brim - 0.8) * k, 0.8), 4, (x, z) => x * x * 0.01 + z * 0.12), drum(at(0, 8.4, -1), 3.8 * k, 7.6 * k, 5.4 * k, 1)], { k: 1.4, cell: 0.85, ink: 'hat' });
  f.on('tip', 'coat', rope([[0, Y0(m, 11.6), -1.2 * k, 5.2 * k], [0.6 * k, Y0(m, 16), -2 * k, 3.7 * k], [3 * k, Y0(m, 19.6), -2.6 * k, 2.5 * k], [7 * k, Y0(m, 20), -2.6 * k, 1.5 * k], [9.4 * k, Y0(m, 18.2), -2.4 * k, 0.8 * k]]), { k: 1, cell: 0.75, ink: 'hat' }).on('head', 'band', [ring(at(0, 6.7, -0.8), 7.4 * k, 1 * k)], { cell: 0.6 });
  // the staff leans out, or the brim would hide the crystal from above
  const x = m.hand[0] + 0.4, tip: P3 = [x + 4.6, m.Y - 0.6, 7]; return f.on('tool', 'wood', [cap([x - 1, 0.6, 1.6], tip, 1)], { cell: 0.6 }).on('tool', 'gem', [ell([tip[0] + 0.5, tip[1] + 2.4, tip[2] + 0.2], [2.8, 2.8, 2.8])], { cell: 0.65 });
};
/** The height of a place on the head. */
const Y0 = (m: Made, y: number): number => m.at(0, y, 0)[1];
const maren = (t: Take) => (): Sculpt => {
  const m = person(t, { name: 'maren', tall: 0.9, wide: 1.28, coat: ['#62bd78', '#338f58', '#1c5348'], hair: ['#f4f2fa', '#cbc7dc', '#8a86ac'], more: { apron: ['#fffaf0', '#f8edd6', '#bfa99e'], wood: WOOD } }), { at, k } = m, f = head(t, m, { eyes: 'shut' });
  f.on('head', 'hair', mop(m, 2.2), { k: 0.8, cell: 0.6, ink: 'hair' }).on('head', 'hair', [ell(at(0, 10.8, -1.4), [4.8 * k, 4.2 * k, 4.8 * k])], { cell: 0.8, ink: 'bun' });
  f.on('skirt', 'apron', [front(m, m.hem + 1.2, m.neck * 0.86, 4.8)], { k: 0, cell: 0.6, ink: 'apron' });
  const top = m.neck - 1; return f.on('tool', 'wood', [stick(m, top), ell([m.hand[0] + 0.6, top + 2, 2.6], [2.4, 3, 1.5])], { k: 0.8, cell: 0.6 });
};
const tobin = (t: Take) => (): Sculpt => {
  const m = person(t, { name: 'tobin', tall: 1.24, wide: 1.02, skin: TAN, trousers: ['#6f9fe0', '#4270b8', '#29467e'], coat: ['#ffa35a', '#ee7836', '#a0403a'], hair: ['#b87844', '#8a5230', '#50302a'], more: { straw: ['#fff0a4', '#f2cb62', '#b4823e'], band: ['#ea5a48', '#c03838', '#742438'], wood: WOOD, steel: STEEL } }), { at, k } = m, f = head(t, m, { mouth: 'none', nose: t.eyes === 'tiny' ? 0 : 1.5 * k });
  // a short beard, ear to ear, and a straw hat
  f.on('head', 'hair', [ell(at(0, -2.4, -0.4), [8.7 * k, 6.6 * k, 8.4 * k]), ell(at(0, 1, -1), [8.9 * k, 7.6 * k, 8.2 * k]), cut(ell(at(0, 1.2, 9), [6.9 * k, 5.9 * k, 8 * k]), 0.6)], { k: 0.8, cell: 0.6, ink: 'hair' });
  f.on('head', 'straw', [bend(drum(at(0, 5, -0.6), 0.9 * k, 13 * k, 12.2 * k, 0.8), 3, (x, z) => x * x * 0.008 + z * 0.12), drum(at(0, 8, -0.8), 3.4 * k, 7.4 * k, 6 * k, 2)], { k: 1.2, cell: 0.85, ink: 'straw' }).on('head', 'band', [ring(at(0, 6.7, -0.8), 7.2 * k, 1 * k)], { cell: 0.6 });
  f.on('skirt', 'trouser', [drum([0, m.hem + 1.6, 0], 2.2, m.girth(m.hem) + 0.5, m.girth(m.hem + 3.8) + 0.5, 0.7)], { cell: 0.7, ink: 'bib' }).on('torso', 'trouser', [front(m, m.hem + 3, m.neck * 0.8, 3.4)], { k: 0, cell: 0.55, ink: 'bib' });
  return f.on('tool', 'wood', [stick(m, m.neck + 3)], { cell: 0.6 }).on('tool', 'steel', [box([m.hand[0] + 0.6, 2.6, 2.8], [2.6, 3, 0.8], 0.8)], { cell: 0.55 });
};
const isolde = (t: Take) => (): Sculpt => {
  const m = person(t, { name: 'isolde', tall: 1.1, wide: 1.16, skin: TAN, trousers: ['#7c6c94', '#54476e', '#352c4c'], coat: ['#94684f', '#68443a', '#3c2830'], hair: ['#ff7a50', '#e04038', '#86243e'], sleeve: 'shirt', more: { shirt: ['#fff8ea', '#f2e2c2', '#b89a92'], wood: WOOD, steel: STEEL }, bone: (Y, k) => ['tail', 'head', 0, Y + 7 * k, -5 * k] }), { at, k } = m, f = head(t, m, { eyes: 'keen' });
  f.on('head', 'hair', mop(m, 3.6, -1.7), { k: 0.8, cell: 0.6, ink: 'hair' });
  // one big tail of hair, up and over to the side
  f.on('tail', 'hair', rope([[...at(0.6, 8, -3.6), 2 * k], [...at(3.4, 12, -4.4), 3.2 * k], [...at(8.6, 12.4, -6), 3.7 * k], [...at(12.4, 8, -7.4), 3 * k], [...at(13, 3.4, -7.4), 1.9 * k], [...at(11.4, 0.4, -7), 0.5 * k]]), { k: 1, cell: 0.8, ink: 'tail' });
  f.on('torso', 'shirt', [ring([0, m.neck - 1.4, 0], m.girth(m.neck) - 0.2, 1.5)], { cell: 0.65 });
  const top = m.neck + 1; return f.on('tool', 'wood', [stick(m, top)], { cell: 0.6 }).on('tool', 'steel', [box([m.hand[0] + 0.6, top + 1, 2.6], [5, 3.3, 3.3], 0.9)], { cell: 0.7 });
};
const wick = (t: Take) => (): Sculpt => {
  const m = person(t, { name: 'wick', tall: 0.72, wide: 0.86, trousers: ['#7a9ad8', '#4a68ac', '#2e4076'], coat: ['#ffe268', '#f8c43a', '#b87a30'], hair: ['#d08a48', '#a06030', '#5e352c'], more: { scarf: ['#ff7058', '#dc4642', '#842a3e'] } }), f = head(t, m);
  // five points of hair, like a leaf
  f.on('head', 'hair', [...mop(m, 3), ...tuft(m, [-2, 5.4, 5], [-1.6, 5, 8.2], [0.4, 1.2, 8], 2.6), ...both(...tuft(m, [4, 4, -1], [9, 5.4, -1], [13, 2.4, -1.6], 3.4)), ...both(...tuft(m, [2, 6, -1], [6, 11.4, -1], [10.6, 11.4, -2], 3.4)), ...tuft(m, [0, 6, 0], [-1, 13, 0], [1.6, 15.6, 0], 3.4), ...tuft(m, [0, 3, -5], [0, 4, -11], [0, 0.6, -14], 3.6)], { k: 1, cell: 0.8, ink: 'hair' });
  return f.on('torso', 'scarf', [ring([0, m.neck - 0.6, 0], m.girth(m.neck) + 0.3, 1.7)], { cell: 0.65, ink: 'scarf' });
};
const fen = (t: Take) => (): Sculpt => {
  const m = person(t, { name: 'fen', tall: 0.84, wide: 1.08, coat: ['#a48ae0', '#7058b4', '#402f74'], hair: WHITE, more: { patch: FACE.line, wood: WOOD } }), { at, k } = m, f = head(t, m, { mouth: 'none', one: true, eyes: t.eyes === 'clean' ? 'keen' : 'open', nose: t.eyes === 'tiny' ? 0 : 1.5 * k });
  const s = skull(m.Y, k);
  f.on('head', 'patch', [drawn(s, 0.6, (x, y) => { const X = x / k, V = (y - m.Y) / k; return Math.min(oval(3.1, -1.4, 2.5, 2.4)(X, V), stroke([-8, 5, 0.45], [0, 2.2, 0.45], [8.4, -1, 0.45])(X, V)) * k; }, [-8.4 * k, m.Y - 6 * k], [8.4 * k, m.Y + 7 * k])], { k: 0, cell: 0.35, ink: 'patch' });
  // hair at the back only, two brows, and a beard down to the belt
  f.on('head', 'hair', [ell(at(0, -1.6, -2.6), [9 * k, 4.6 * k, 6.4 * k]), cut(ell(at(0, 1, 6), [9 * k, 9 * k, 7.4 * k]), 0.5)], { k: 0.8, cell: 0.75, ink: 'back' }).on('head', 'hair', both(cap(at(1.6, 2.8, 7.4), at(5.4, 3.6, 5.8), 1 * k, 0.8 * k)), { k: 0, cell: 0.5, ink: 'brow' });
  f.on('head', 'hair', [ell(at(0, -6, 4.4), [5.8 * k, 2.6 * k, 3.6 * k]), cap(at(0, -7, 5), [0, m.neck * 0.42, m.girth(m.neck * 0.42) + 0.8], 4.2 * k, 0.8)], { k: 1.4, cell: 0.7, ink: 'beard' });
  const top = m.neck - 1, x = m.hand[0] + 0.6; return f.on('tool', 'wood', [stick(m, top), ...rope([[x, top, 2.6, 1], [x - 0.6, top + 2.8, 2.6, 1.1], [x - 3.4, top + 3, 2.6, 1]])], { k: 0.4, cell: 0.55 });
};
const cast = (t: Take): ReadonlyArray<() => Sculpt> => [mage(t), maren(t), tobin(t), isolde(t), wick(t), fen(t)];
export const SIMPLE = cast(CLEAN), DOT = cast(DOTS), WEE = cast(TINY);
