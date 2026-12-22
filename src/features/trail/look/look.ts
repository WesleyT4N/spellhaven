// How the last mage's trail looks and sounds: the effects her old spells are drawn with and answered by, and their
// sounds. The effects are toon particles, written as the world's are (scenes/worldRecipes.ts). What stands there every
// frame, the answer over the mage's head and her scenes are view.ts.
import { HELD, type Emitter } from '../../../scenes/particles';
import type { Bursts, FeatureLook } from '../../kinds';
import { isTrailEvent, type TrailEvent } from '../rules/events';

/**
 * The last mage's old spells (view.ts). Whatever one is made of, the same old magic hangs about it: a faint ring
 * turning on the ground, and runes and glints drifting up off it.
 */
const OLD_MAGIC: Emitter[] = [
  { at: 'hit', n: 1, follow: true, kind: 'ring', ground: true, r: [2, 13], grow: 0.4, thick: [1.4, 1.4], life: [1e6, 1e6], ramp: 'magic', rampFrom: 1, rampTo: 1, glow: 1, dashed: true, spin: [0.3, 0.3], fade: 'none' },
  { at: 'hit', rate: 0.8, dur: HELD, kind: 'rune', shape: { ring: 11 }, hJ: [2, 6], up: [7, 11], size: [5, 2.5], sj: 0, life: [1.4, 2], ramp: 'magic', rampFrom: 0, rampTo: 2, glow: 1.5, fade: 'inout' },
  { at: 'hit', rate: 2, dur: HELD, kind: 'star', shape: { disc: 11 }, hJ: [1, 12], up: [5, 9], size: [2.2, 0.6], life: [0.8, 1.3], ramp: 'magic', glow: 1.6 },
];

export const TRAIL_BURSTS = {
  /** The wrong spell on one of her old ones: a ring runs out and falls short, and a few glints jump off it. */
  'echo-struck': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [6, 20], thick: [2, 0.5], life: [0.35, 0.35], ramp: 'magic', rampFrom: 1, rampTo: 1, glow: 0.9 },
    { at: 'hit', n: 8, kind: 'spark', shape: { disc: 8 }, off: [0, 0, 8], spread: 50, up: [10, 30], grav: 90, size: [2, 1], life: [0.25, 0.45], ramp: 'magic', rampFrom: 1, glow: 1.4 },
  ],
  /** A lesson undone: the old magic lets go, two rings running out and its runes streaming up. */
  'echo-free': [
    { at: 'hit', n: 1, kind: 'light', ground: true, r: [20, 60], life: [1, 1], ramp: 'magic', rampFrom: 1, rampTo: 2, a: 0.7, glow: 0.8, fade: 'out' },
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [4, 52], thick: [3, 0.5], life: [0.6, 0.6], ramp: 'magic', rampFrom: 0, rampTo: 2, glow: 1.6 },
    { at: 'hit', t: 0.12, n: 1, kind: 'ring', ground: true, r: [4, 36], thick: [2, 0.5], life: [0.6, 0.6], ramp: 'magic', rampFrom: 1, rampTo: 2, glow: 1.4, dashed: true },
    { at: 'hit', n: 14, kind: 'rune', shape: { disc: 18 }, hJ: [2, 14], up: [26, 48], drag: 0.8, size: [7, 3], life: [1, 1.6], ramp: 'magic', rampFrom: 0, rampTo: 2, glow: 1.8, fade: 'inout' },
    { at: 'hit', n: 26, kind: 'star', shape: { disc: 22 }, hJ: [2, 20], up: [16, 46], radial: [6, 22], size: [3.2, 0.6], life: [0.8, 1.4], ramp: 'magic', glow: 1.8 },
  ],
  /** Her seal taking hold again: the rings close in on it instead, and a pillar of light goes up. */
  'seal-mend': [
    { at: 'hit', n: 1, kind: 'light', ground: true, r: [70, 30], life: [1.6, 1.6], ramp: 'magic', rampFrom: 1, rampTo: 2, a: 0.8, glow: 0.9, fade: 'out' },
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [70, 26], thick: [1, 3.5], life: [0.7, 0.7], ramp: 'magic', rampFrom: 0, rampTo: 2, glow: 1.6 },
    { at: 'hit', t: 0.25, n: 1, kind: 'ring', ground: true, r: [56, 12], thick: [1, 3], life: [0.6, 0.6], ramp: 'magic', rampFrom: 0, rampTo: 2, glow: 1.6, dashed: true },
    { at: 'hit', t: 0.7, n: 18, kind: 'rune', shape: { ring: 24 }, hJ: [0, 6], up: [30, 60], drag: 0.8, size: [7, 3], life: [1, 1.6], ramp: 'magic', rampFrom: 0, rampTo: 2, glow: 1.8, fade: 'inout' },
    { at: 'hit', t: 0.7, n: 24, kind: 'star', shape: { disc: 22 }, hJ: [2, 10], up: [40, 90], size: [3.2, 0.6], life: [0.7, 1.2], ramp: 'magic', glow: 1.8 },
  ],
} satisfies Bursts;

/** Effects that go on for as long as they are held. */
export const TRAIL_STEADY = {
  'old-magic': OLD_MAGIC,
  /** The last mage's ball of fire, hanging in the air where she threw it. */
  'old-fire': [
    { at: 'hit', n: 1, follow: true, kind: 'core', size: [15, 15], sj: 0, life: [1e6, 1e6], ramp: 'fire', rampFrom: 1, rampTo: 1, glow: 2, fade: 'none' },
    { at: 'hit', rate: 44, dur: HELD, kind: 'flame', shape: { sphere: 6 }, up: [18, 34], spread: 6, size: [12, 2], sj: 0.25, life: [0.35, 0.55], ramp: 'fire', rampFrom: 1, rampTo: 1, glow: 1.7 },
    { at: 'hit', rate: 6, dur: HELD, kind: 'spark', shape: { sphere: 4 }, up: [20, 40], spread: 14, size: [2, 1], life: [0.4, 0.7], ramp: 'fire', glow: 2.2 },
    { at: 'hit', n: 1, follow: true, kind: 'light', r: [40, 40], life: [1e6, 1e6], ramp: 'fire', rampFrom: 2, rampTo: 2, a: 0.6, glow: 0.6, fade: 'none' },
  ],
  /** What her seal in the mine is fading over: a dark crack with a dull red heat in it, breathing out smoke and grit. */
  'seal-crack': [
    { at: 'hit', n: 1, follow: true, kind: 'disc', ground: true, r: [10, 11], life: [1e6, 1e6], ramp: 'crust', rampFrom: 2, rampTo: 0, a: 1, fade: 'none' },
    { at: 'hit', n: 1, follow: true, kind: 'light', r: [48, 48], life: [1e6, 1e6], ramp: 'magma', rampFrom: 2, rampTo: 2, a: 0.95, glow: 1.1, fade: 'none' },
    { at: 'hit', rate: 3, dur: HELD, kind: 'puff', shape: { disc: 6 }, up: [16, 28], spread: 4, size: [3, 8], life: [0.9, 1.4], ramp: 'smoke', a: 0.85 },
    { at: 'hit', rate: 14, dur: HELD, kind: 'spark', shape: { disc: 7 }, up: [20, 46], spread: 10, grav: 50, size: [2, 1], life: [0.5, 0.8], ramp: 'magma', rampFrom: 1, glow: 1.8 },
  ],
  /** Her seal mended: a dome of magic lying low over the crack, its ring of runes turning. */
  'seal-held': [
    { at: 'hit', n: 1, follow: true, kind: 'disc', ground: true, r: [10, 11], life: [1e6, 1e6], ramp: 'crust', rampFrom: 2, rampTo: 0, a: 1, fade: 'none' },
    { at: 'hit', n: 1, follow: true, kind: 'dome', ground: true, r: [4, 20], grow: 0.5, life: [1e6, 1e6], ramp: 'magic', rampFrom: 2, rampTo: 2, a: 0.24, glow: 1.2, fade: 'none' },
    { at: 'hit', n: 1, follow: true, kind: 'ring', ground: true, r: [4, 20], grow: 0.5, thick: [2.2, 2.2], life: [1e6, 1e6], ramp: 'magic', rampFrom: 1, rampTo: 1, glow: 1.6, dashed: true, spin: [0.4, 0.4], fade: 'none' },
    { at: 'hit', n: 1, follow: true, kind: 'light', r: [36, 36], life: [1e6, 1e6], ramp: 'magic', rampFrom: 2, rampTo: 2, a: 0.55, glow: 0.7, fade: 'none' },
    { at: 'hit', rate: 2, dur: HELD, kind: 'rune', shape: { ring: 18 }, hJ: [2, 6], up: [6, 10], size: [5, 2.5], sj: 0, life: [1.2, 1.8], ramp: 'magic', rampFrom: 0, rampTo: 2, glow: 1.6, fade: 'inout' },
  ],
} satisfies Bursts;

export const trailLook: FeatureLook<TrailEvent> = {
  owns: isTrailEvent,
  sounds(e) {
    switch (e.type) {
      case 'echo-struck': return ['echo-struck'];
      case 'echo-answered': return [e.seal ? 'seal-mend' : 'echo-free'];
    }
  },
  effects(e, parts) {
    switch (e.type) {
      case 'echo-struck': parts.burst('echo-struck', e.x, e.y); break;
      case 'echo-answered': parts.burst(e.seal ? 'seal-mend' : 'echo-free', e.x, e.y); break;
    }
  },
  blow: () => null,
};
