// How the way down looks and sounds: the spire's light on the old seal, the seal letting go, and the air that comes up out of the stair
// under it. The effects are toon particles, written as the world's are (scenes/worldRecipes.ts).
import { line } from '../../../game/script';
import { HELD } from '../../../scenes/particles';
import type { Bursts, FeatureLook } from '../../kinds';
import { isDescentEvent, type DescentEvent } from '../rules/events';

export const DESCENT_BURSTS = {
  /** The seal letting go: its ring flies apart, and dust rolls out from the stair. */
  'way-opened': [
    { at: 'hit', n: 1, kind: 'light', ground: true, r: [30, 110], life: [1, 1], ramp: 'gold', rampFrom: 1, rampTo: 2, a: 0.9 },
    { at: 'hit', n: 2, kind: 'ring', ground: true, r: [18, 96], thick: [5, 0.6], life: [0.7, 1], ramp: 'gold', rampTo: 1, glow: 1.6 },
    { at: 'hit', n: 22, kind: 'drop', shape: { ring: 24 }, hJ: [2, 14], radial: [30, 80], up: [50, 110], grav: 260, size: [4, 3], life: [2, 2], ramp: 'water', floor: 'splash', glow: 0.8 },
    { at: 'hit', t: 0.15, n: 20, kind: 'puff', shape: { ring: 22 }, radial: [18, 46], up: [6, 20], drag: 1.6, size: [6, 14], life: [0.8, 1.5], ramp: 'sand', a: 0.85, glow: 0.8 },
    { at: 'hit', t: 0.3, n: 14, kind: 'rune', shape: { ring: 24 }, hJ: [0, 6], up: [26, 52], drag: 0.8, size: [8, 3], life: [1, 1.6], ramp: 'magic', rampTo: 2, glow: 1.8, fade: 'inout' },
  ],
} satisfies Bursts;

export const DESCENT_STEADY = {
  /** The spire's light come down through the mountain onto the seal: a shaft of it, and gold motes sinking. */
  'way-light': [
    { at: 'hit', n: 1, follow: true, kind: 'light', ground: true, r: [46, 46], life: [1e6, 1e6], ramp: 'gold', rampFrom: 1, rampTo: 1, a: 0.9, fade: 'none' },
    { at: 'hit', n: 1, follow: true, kind: 'ring', ground: true, r: [38, 38], thick: [2, 2], life: [1e6, 1e6], ramp: 'gold', rampFrom: 1, rampTo: 1, glow: 1.5, fade: 'none', dashed: true, spin: [-0.3, -0.3] },
    { at: 'hit', rate: 12, dur: HELD, kind: 'streak', shape: { disc: 24 }, hJ: [120, 170], up: [-130, -90], size: [0, 0], life: [1.1, 1.5], ramp: 'gold', trail: 18, width: [1.4, 2.4], a: 0.8, glow: 1.5 },
    { at: 'hit', rate: 9, dur: HELD, kind: 'star', shape: { disc: 26 }, hJ: [30, 90], up: [-22, -8], size: [3.6, 1], life: [1.2, 2], ramp: 'gold', rampTo: 1, glow: 1.8 },
  ],
  /** The air coming up out of the old stair. */
  'stair-breath': [
    { at: 'hit', rate: 3, dur: HELD, kind: 'puff', shape: { disc: 14 }, up: [10, 20], spread: 4, size: [4, 10], life: [1, 1.6], ramp: 'cloud', a: 0.35 },
    { at: 'hit', rate: 4, dur: HELD, kind: 'star', shape: { disc: 18 }, hJ: [0, 6], up: [12, 26], size: [3, 1], life: [0.8, 1.4], ramp: 'magic', glow: 1.7 },
  ],
} satisfies Bursts;

export const descentLook: FeatureLook<DescentEvent> = {
  owns: isDescentEvent,
  sounds: e => [e.type === 'way-shines' ? 'way-call' : 'stair-open'],
  effects(e, parts) { if (e.type === 'way-opened') parts.burst('way-opened', e.x, e.y); },
  // the seal going lands as a blow
  blow: e => (e.type === 'way-opened' ? { tier: 2, kicks: true, dx: 0, dy: 1, x: e.x, y: e.y } : null),
  toast: e => line(e.type === 'way-shines' ? 'way.shines' : 'way.open'),
};
