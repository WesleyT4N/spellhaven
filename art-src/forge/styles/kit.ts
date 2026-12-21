// What the character styles share: colours, a skeleton that each person sets to their own measure, and the arms and legs
// that hang on it. The bones keep the names of cast.ts, so every clip in src/scenes/figurePose.ts plays on them.
import type { P3 } from '../../../src/engine/figureFile';
import { cap, ell, type Dist, type Shape } from '../sdf';
import type { Sculpt } from '../sculpt';

export const INK = '#2a2036';
export const SKIN = ['#ffdcb4', '#f3bd8f', '#c67f68'] as const, WHITE = ['#ffffff', '#f4f1ea', '#b9b4d0'] as const, WOOD = ['#c98f4e', '#9a6233', '#5c3626'] as const;
export const LEATHER = ['#a8703f', '#7c4c2c', '#4b2b26'] as const, GOLD = ['#ffe58a', '#e9b23f', '#a86c2c'] as const, STEEL = ['#d5dbe4', '#8f99ad', '#525a78'] as const;
export const EYE = ['#4a3a5c', INK, '#1a1226'] as const, GLINT = ['#ffffff', '#ffffff', '#e8e4ff', 0.3] as const, BLUSH = ['#ffb39a', '#f0957f', '#c06a68'] as const;
export const GEM = ['#d6fbff', '#5fd0f5', '#2d7fd0', 0.75] as const;

type XY = readonly [number, number];
export type J = readonly [string, string, number, number, number];
/** Where a person bends: the height of the hips, chest and neck, how far apart the legs are, and side B's shoulder, elbow and hand. */
export interface Build { hip: number; leg: number; chest: number; neck: number; arm: XY; fore: XY; hand: XY; reach?: number }
export const skeleton = (b: Build, extra: J[] = []): J[] => [
  ['root', '', 0, 0, 0], ['hips', 'root', 0, b.hip, 0], ['skirt', 'hips', 0, b.chest + 1, 0], ['torso', 'hips', 0, b.chest, 0], ['head', 'torso', 0, b.neck, 0],
  ['armA', 'torso', -b.arm[0], b.arm[1], 0], ['foreA', 'armA', -b.fore[0], b.fore[1], 0.5], ['armB', 'torso', b.arm[0], b.arm[1], 0], ['foreB', 'armB', b.fore[0], b.fore[1], 0.5],
  ['legA', 'hips', -b.leg, b.hip, 0], ['legB', 'hips', b.leg, b.hip, 0], ['tool', 'foreB', b.hand[0], b.hand[1], b.reach ?? 1.5], ...extra,
];
/** Both arms: `r` is how thick each is at the shoulder, elbow, wrist and hand. */
export function arms(f: Sculpt, b: Build, r: readonly [number, number, number, number], sleeve: string, cuff = sleeve, hand = 'skin'): Sculpt {
  const z = b.reach ?? 1.5;
  for (const [a, e, m] of [['armA', 'foreA', -1], ['armB', 'foreB', 1]] as const) {
    const at = (p: XY, d: number): P3 => [p[0] * m, p[1], d], wrist: XY = [b.fore[0] + (b.hand[0] - b.fore[0]) * 0.72, b.fore[1] + (b.hand[1] - b.fore[1]) * 0.72];
    f.on(a, sleeve, [cap(at(b.arm, 0), at(b.fore, 0.5), r[0], r[1])], { ink: a });
    f.on(e, cuff, [cap(at(b.fore, 0.5), at(wrist, z * 0.8), r[1], r[2])], { ink: cuff === sleeve ? a : e });
    if (r[3] > 0) f.on(e, hand, [ell(at(b.hand, z), [r[3], r[3], r[3]])], { cell: 0.6 });
  }
  return f;
}
/** Both legs, `r` thick, in boots `boot` high with a toe `toe` long. */
export function legs(f: Sculpt, b: Build, r: number, boot: number, toe: number, trouser = 'trouser', shoe = 'boot'): Sculpt {
  for (const [l, x] of [['legA', -b.leg], ['legB', b.leg]] as const) {
    f.on(l, trouser, [cap([x, b.hip + 0.5, 0], [x, boot, 0], r)]);
    f.on(l, shoe, [cap([x, boot, 0], [x, r, 0], r * 1.15), ell([x, r * 0.72, toe * 0.4], [r * 1.15, r * 0.72, toe])], { k: 1 });
  }
  return f;
}
/** A flat thing bent up and down: `f` pixels up at each place, `by` at most. */
export const bend = (s: Shape, by: number, f: (x: number, z: number) => number): Shape => ({ ...s, d: ((x, y, z) => s.d(x, y - f(x, z), z) * 0.86) satisfies Dist, lo: [s.lo[0], s.lo[1] - by, s.lo[2]], hi: [s.hi[0], s.hi[1] + by, s.hi[2]] });
/** Pleats round the upright: `n` of them, `by` deep, deeper the lower down from `top`. */
export const pleats = (n: number, by: number, top: number): Dist => (x, y, z) => by * Math.min(1, Math.max(0, (top - y) / 8)) * Math.sin(Math.atan2(z, x) * n);
