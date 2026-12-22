// How raising the tower looks and sounds: a rune stone waking, catching, burning and going out, the dust and stone of a layer
// coming up, and what is put at the top of the screen. The effects are toon particles, written as the world's are
// (scenes/worldRecipes.ts). What the tower itself does as it rises is view.ts.
import { line } from '../../../game/script';
import { HELD, type Emitter } from '../../../scenes/particles';
import type { SoundName } from '../../../scenes/sound';
import type { Bursts, FeatureLook } from '../../kinds';
import { isRaisingEvent, type RaisingEvent } from '../rules/events';
import { stoneAt } from '../rules/stands';
import { FLOOR_ROWS, STONES, type Element } from '../rules/tables';

/** A stone catching: a ring of its element over the ground and a shaft of light thrown up out of its top. */
const lit = (ramp: Emitter['ramp']): Emitter[] => [
  { at: 'hit', n: 1, kind: 'ring', ground: true, r: [6, 46], thick: [4, 1], life: [0.5, 0.5], ramp, rampFrom: 1, rampTo: 1, glow: 1.6 },
  { at: 'hit', n: 22, kind: 'star', shape: { box: [7, 3, 6] }, hJ: [20, 50], up: [60, 130], drag: 1.4, size: [4, 1], life: [0.5, 0.9], ramp, glow: 2 },
  { at: 'hit', n: 3, kind: 'rune', shape: { box: [8, 2, 4] }, hJ: [44, 58], up: [16, 26], size: [8, 3], sj: 0, life: [0.8, 1.1], ramp, rampTo: 1, glow: 1.9, fade: 'inout' },
];
/** A stone burning: a flame of its element standing on its top, and motes climbing its sides. */
const burning = (ramp: Emitter['ramp']): Emitter[] => [
  { at: 'hit', rate: 20, dur: HELD, kind: 'flame', shape: { disc: 4 }, hJ: [50, 53], up: [22, 36], size: [7, 2], life: [0.35, 0.6], ramp, rampTo: 1, glow: 1.6 },
  { at: 'hit', rate: 9, dur: HELD, kind: 'star', shape: { box: [12, 3, 2] }, hJ: [6, 40], up: [18, 30], size: [3, 1], life: [0.6, 1], ramp, glow: 1.8 },
];

export const RAISING_BURSTS = {
  'stone-lit-fire': lit('fire'), 'stone-lit-water': lit('water'), 'stone-lit-earth': lit('green'), 'stone-lit-wind': lit('wind'),
  /** The moss and dirt of years shaken off a stone as it wakes. */
  'stone-woke': [
    { at: 'hit', n: 14, kind: 'leaf', shape: { box: [10, 4, 14] }, off: [0, 2, 26], spread: 50, up: [10, 40], grav: 90, drag: 1, swirl: [1, 3], size: [3, 2], life: [0.8, 1.3], ramp: 'leaf', spin: [4, 9] },
    { at: 'hit', n: 8, kind: 'puff', shape: { disc: 12 }, radial: [8, 20], up: [4, 12], drag: 1.6, size: [4, 9], life: [0.6, 1], ramp: 'sand', a: 0.7 },
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [4, 34], thick: [3, 1], life: [0.7, 0.7], ramp: 'magic', rampFrom: 1, rampTo: 1, glow: 1.4 },
  ],
  /** A stone burned down: a last curl of smoke off its top. */
  'stone-out': [
    { at: 'hit', n: 7, kind: 'puff', shape: { disc: 4 }, hJ: [48, 56], up: [12, 26], spread: 6, drag: 0.8, size: [4, 9], life: [0.7, 1.2], ramp: 'smoke', a: 0.7 },
  ],
  /** One stretch of the ground round the tower as a layer grinds up: dust rolling out, chips of stone jumping, light between the blocks. */
  'tower-rise': [
    { at: 'hit', n: 12, kind: 'puff', shape: { box: [22, 5, 3] }, radial: [10, 26], up: [6, 20], drag: 1.3, size: [6, 13], life: [0.8, 1.4], ramp: 'sand', a: 0.85 },
    { at: 'hit', n: 8, kind: 'rock', shape: { box: [22, 4, 6] }, off: [0, 2, 8], spread: 60, up: [50, 110], grav: 300, size: [3.4, 2], life: [0.8, 1.2], ramp: 'cloud', rampFrom: 1, floor: 'bounce', spin: [4, 10] },
    { at: 'hit', n: 7, kind: 'star', shape: { box: [22, 3, 4] }, hJ: [4, 90], up: [30, 60], size: [4, 1], life: [0.7, 1.2], ramp: 'magic', glow: 2 },
  ],
  /** The light catching on the spire's tip: a flash, rays of stars thrown out all round, and rings opening in the air. */
  'spire-catch': [
    { at: 'hit', n: 1, kind: 'ember', size: [46, 6], sj: 0, life: [0.5, 0.5], ramp: 'gold', rampTo: 1, glow: 2.6 },
    { at: 'hit', n: 2, kind: 'ring', r: [6, 110], thick: [6, 0.6], life: [0.9, 1.3], ramp: 'gold', rampTo: 1, glow: 1.9 },
    { at: 'hit', n: 60, kind: 'star', shape: { sphere: 6 }, spread: 170, spreadH: 1, drag: 1.3, size: [6, 1], life: [0.8, 1.7], ramp: 'gold', rampTo: 2, glow: 2.1 },
    { at: 'hit', n: 16, kind: 'rune', shape: { sphere: 10 }, spread: 70, up: [6, 30], drag: 1, size: [12, 4], sj: 0, life: [1, 1.7], ramp: 'gold', rampTo: 1, glow: 1.9, fade: 'inout' },
  ],
  /** A stone's light reaching the spire. */
  'spire-feed': [
    { at: 'hit', n: 1, kind: 'star', size: [44, 8], sj: 0, life: [0.3, 0.3], ramp: 'magic', rampTo: 1, glow: 2.4 },
    { at: 'hit', n: 16, kind: 'star', shape: { sphere: 5 }, spread: 90, spreadH: 1, drag: 1.6, size: [5, 1], life: [0.5, 1], ramp: 'magic', glow: 2 },
  ],
} satisfies Bursts;

/** A stone's light on its way up to the spire: a bright mote in its element's colours that sheds stars. */
const climbing = (ramp: Emitter['ramp']): Emitter[] => [
  { at: 'hit', n: 1, follow: true, kind: 'ember', size: [9, 9], sj: 0, life: [1e6, 1e6], ramp, rampTo: 0, glow: 2.2, fade: 'none' },
  { at: 'hit', rate: 70, dur: HELD, kind: 'star', shape: { sphere: 3 }, spread: 8, size: [6, 1], life: [0.4, 0.8], ramp, glow: 2 },
];

export const RAISING_STEADY = {
  'stone-climb-fire': climbing('fire'), 'stone-climb-water': climbing('water'), 'stone-climb-earth': climbing('green'), 'stone-climb-wind': climbing('wind'),
  /** The light on the spire's tip: a steady white-gold ball with rays turning slowly round it and motes drifting off. */
  'spire-light': [
    { at: 'hit', n: 1, follow: true, kind: 'ember', size: [20, 20], sj: 0, life: [1e6, 1e6], ramp: 'gold', rampFrom: 0, rampTo: 0, glow: 2.4, fade: 'none' },
    { at: 'hit', n: 1, follow: true, kind: 'star', size: [30, 30], sj: 0, life: [1e6, 1e6], ramp: 'gold', rampFrom: 1, rampTo: 1, glow: 2, spin: [0.25, 0.25], fade: 'none' },
    { at: 'hit', rate: 8, dur: HELD, kind: 'star', shape: { sphere: 10 }, spread: 10, up: [2, 12], size: [5, 1], life: [1, 1.8], ramp: 'gold', rampTo: 2, glow: 1.9 },
  ],
  'stone-burn-fire': burning('fire'), 'stone-burn-water': burning('water'), 'stone-burn-earth': burning('green'), 'stone-burn-wind': burning('wind'),
} satisfies Bursts;

const LIT = { fire: 'stone-lit-fire', water: 'stone-lit-water', earth: 'stone-lit-earth', wind: 'stone-lit-wind' } as const satisfies Record<Element, keyof typeof RAISING_BURSTS>;
/** Each stone that catches rings a step higher, so four in a row climb. */
const CHIMES: readonly SoundName[] = ['tower-stone-1', 'tower-stone-2', 'tower-stone-3', 'tower-stone-4'];

const lineOf = (floor: string): string | null => { const row = FLOOR_ROWS.find(f => f.id === floor); return row ? line(`raise.${row.key}`) : null; };

export const raisingLook: FeatureLook<RaisingEvent> = {
  owns: isRaisingEvent,
  sounds(e) {
    switch (e.type) {
      case 'stones-woke': return ['tower-woke'];
      case 'stone-lit': return [CHIMES[Math.max(1, e.lit) - 1] ?? 'tower-stone-4'];
      case 'stone-out': return ['tower-stone-out'];
      case 'layer-raised': return ['tower-rise'];
      case 'floor-raised': return ['tower-done'];
      case 'floor-stocked': return ['tower-stock'];
      case 'light-ready': return ['tower-woke'];
      // (the stones' light climbs, and the view plays what it does at the top: view.ts, `takeThud`)
      case 'spire-lit': return ['light-climb'];
      case 'stone-charged': return [CHIMES[Math.max(1, e.lit) - 1] ?? 'tower-stone-4', 'light-climb'];
      case 'shield-low': return ['refuse'];
    }
  },
  effects(e, parts) {
    switch (e.type) {
      case 'stones-woke': STONES.forEach((_, i) => { const p = stoneAt(i); parts.burst('stone-woke', p.x, p.y); }); break;
      case 'stone-lit': case 'stone-charged': parts.burst(LIT[e.element], e.x, e.y + 1); break;
      case 'stone-out': parts.burst('stone-out', e.x, e.y + 1); break;
      case 'layer-raised': for (const dx of [-68, -34, 0, 34, 68]) parts.burst('tower-rise', e.x + dx, e.y - 6 - Math.abs(dx) * 0.35); break;
      case 'floor-stocked': parts.burst('stone-rise', e.x, e.y + 3); break;
      case 'floor-raised': break; // (the last layer's own dust is enough)
      case 'light-ready': case 'spire-lit': case 'shield-low': break; // (the spire's light is view.ts's)
    }
  },
  blow: () => null,
  toast(e) {
    switch (e.type) {
      case 'stones-woke': return line('raise.woke');
      case 'floor-raised': return lineOf(e.floor);
      case 'light-ready': return line('raise.light');
      case 'spire-lit': return line('raise.lit');
      case 'shield-low': return line('raise.low');
      case 'stone-lit': case 'stone-out': case 'layer-raised': case 'floor-stocked': case 'stone-charged': return null;
    }
  },
};
