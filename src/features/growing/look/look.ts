// How the growing town looks and sounds: courses of stone grinding up, a roof lifted by the wind, a wild patch going the way
// its element takes it, buildings waking and staying awake, and what each puts at the top of the screen. The effects are
// toon particles, written as the world's are (scenes/worldRecipes.ts). What plays from frame to frame is view.ts.
import { fill, line } from '../../../game/script';
import { HELD, type Emitter } from '../../../scenes/particles';
import type { SoundName } from '../../../scenes/sound';
import type { Bursts, FeatureLook } from '../../kinds';
import { isGrowingEvent, type GrowingEvent } from '../rules/events';
import type { Element } from '../rules/tables';
import { dayGrowth } from './level';

/** A building's magic waking: a ring of its element running out from the door and stars thrown up its front. */
const wake = (ramp: Emitter['ramp']): Emitter[] => [
  { at: 'hit', n: 1, kind: 'ring', ground: true, r: [8, 90], thick: [4, 1], life: [0.7, 0.7], ramp, rampFrom: 1, rampTo: 1, glow: 1.6 },
  { at: 'hit', n: 26, kind: 'star', shape: { box: [60, 3, 4] }, hJ: [4, 50], up: [24, 50], drag: 0.8, size: [4, 1.2], life: [0.7, 1.2], ramp, glow: 2 },
  { at: 'hit', n: 6, kind: 'rune', shape: { box: [50, 2, 4] }, hJ: [10, 30], up: [20, 34], drag: 0.6, size: [7, 3], sj: 0, life: [0.9, 1.3], ramp, rampTo: 1, glow: 1.8, fade: 'inout' },
];
/** A building awake: motes and now and then a rune of its element drifting up its front. */
const awake = (ramp: Emitter['ramp']): Emitter[] => [
  { at: 'hit', rate: 7, dur: HELD, kind: 'star', shape: { box: [70, 2, 2] }, hJ: [4, 40], up: [10, 20], size: [3, 1], life: [0.8, 1.4], ramp, glow: 1.7 },
  { at: 'hit', rate: 1.1, dur: HELD, kind: 'rune', shape: { box: [56, 2, 2] }, hJ: [16, 44], up: [7, 12], size: [6, 3], sj: 0, life: [1.4, 1.9], ramp, rampTo: 1, glow: 1.6, fade: 'inout' },
];
/** The way gate lit: light swimming inside its ring (radius 33), and glints coming off it toward whoever stands before it. */
const portal = (ramp: Emitter['ramp']): Emitter[] => [
  { at: 'hit', rate: 46, dur: HELD, kind: 'puff', shape: { box: [21, 1, 2] }, off: [0, -2, 0], hJ: [-22, 22], spread: 3, up: [-4, 8], size: [13, 6], life: [0.7, 1.1], ramp, rampFrom: 1, rampTo: 1, a: 0.6, glow: 1.4, fade: 'inout' },
  { at: 'hit', rate: 16, dur: HELD, kind: 'star', shape: { box: [22, 1, 2] }, hJ: [-24, 24], up: [6, 16], size: [3.4, 1], life: [0.6, 1], ramp, glow: 2 },
  { at: 'hit', rate: 1.4, dur: HELD, kind: 'rune', shape: { box: [16, 1, 2] }, off: [0, 2, 0], hJ: [-18, 14], up: [6, 10], size: [8, 4], sj: 0, life: [1.2, 1.6], ramp, rampTo: 1, glow: 1.9, fade: 'inout' },
];

export const GROWING_BURSTS = {
  /** Cut stone grinding up out of the ground as a course of wall rises. */
  'stone-rise': [
    { at: 'hit', n: 10, kind: 'puff', shape: { box: [26, 4, 2] }, radial: [6, 16], up: [6, 16], drag: 1.6, size: [5, 10], life: [0.6, 1], ramp: 'sand', a: 0.85 },
    { at: 'hit', n: 9, kind: 'rock', shape: { box: [26, 4, 4] }, off: [0, 2, 4], spread: 50, up: [30, 70], grav: 300, size: [3, 2], life: [0.6, 0.9], ramp: 'cloud', rampFrom: 1, floor: 'bounce', spin: [4, 10] },
    { at: 'hit', n: 5, kind: 'star', shape: { box: [24, 3, 4] }, hJ: [4, 30], up: [16, 30], size: [3.5, 1], life: [0.5, 0.8], ramp: 'green', glow: 1.6 },
  ],
  /** The wind that carries a roof onto its walls. */
  'roof-lift': [
    { at: 'hit', n: 14, kind: 'puff', shape: { box: [30, 8, 6] }, spread: 30, up: [20, 46], drag: 1.2, size: [4, 8], life: [0.5, 0.8], ramp: 'wind', a: 0.8 },
    { at: 'hit', n: 10, kind: 'leaf', shape: { box: [34, 8, 10] }, spread: 50, up: [10, 40], grav: 40, drag: 1.2, swirl: [2, 4], size: [3, 2], life: [0.8, 1.2], ramp: 'sand', spin: [5, 10] },
  ],
  /** The hill's spring breaking out of the ground: a spout of water and rings running out over the pond. */
  'spring-burst': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [6, 74], thick: [4, 1], life: [0.9, 0.9], ramp: 'water', rampFrom: 1, rampTo: 1, glow: 0.8 },
    { at: 'hit', t: 0.18, n: 1, kind: 'ring', ground: true, r: [4, 56], thick: [3, 1], life: [0.8, 0.8], ramp: 'water', rampFrom: 1, rampTo: 1, glow: 0.8 },
    { at: 'hit', rate: 80, dur: 0.5, kind: 'drop', shape: { disc: 5 }, spread: 46, up: [70, 130], grav: 240, size: [4.5, 3], life: [1, 1.4], ramp: 'water', rampTo: 1, glow: 0.8, stretch: 1.4, floor: 'splash' },
    { at: 'hit', n: 12, kind: 'puff', shape: { disc: 10 }, radial: [10, 26], up: [6, 18], drag: 1.4, size: [5, 10], life: [0.6, 1], ramp: 'steam', a: 0.7 },
  ],
  /** A building of the town waking, by the element that woke it. */
  'wake-fire': wake('fire'), 'wake-water': wake('water'), 'wake-earth': wake('green'), 'wake-wind': wake('wind'),
} satisfies Bursts;

/** Effects that go on for as long as they are held. */
export const GROWING_STEADY = {
  /** A building of the town while its magic is awake, and the way gate while it is lit, by element. */
  'awake-fire': awake('fire'), 'awake-water': awake('water'), 'awake-earth': awake('green'), 'awake-wind': awake('wind'),
  'way-fire': portal('fire'), 'way-water': portal('water'), 'way-earth': portal('green'), 'way-wind': portal('wind'),
  /** Steam off the bathhouse's hot pool. */
  'bath-steam': [
    { at: 'hit', rate: 7, dur: HELD, kind: 'puff', shape: { box: [36, 14, 1] }, up: [9, 16], spread: 3, drag: 0.3, size: [4, 11], life: [1.1, 1.7], ramp: 'steam', a: 0.6 },
  ],
} satisfies Bursts;

/** How a wild patch of the hill goes, by the element that clears it. */
const PATCH_SOUND: Readonly<Record<Element, SoundName>> = { fire: 'brambles-burn', earth: 'rock-break', wind: 'weeds-go', water: 'spring-wake' };
const PATCH_BURST = { fire: ['brambles-burn', 0], earth: ['rock-break', 0], wind: ['leaf-burst', 10], water: ['spring-burst', 0] } as const;
const WAKE = { fire: 'wake-fire', water: 'wake-water', earth: 'wake-earth', wind: 'wake-wind' } as const;

export const growingLook: FeatureLook<GrowingEvent> = {
  owns: isGrowingEvent,
  sounds(e) {
    switch (e.type) {
      case 'town-level': return ['level-up'];
      case 'stones-came': case 'course-raised': return ['stone-rise'];
      case 'site-opened': return ['note-pin'];
      // the wind lifting the roof: its landing is the view's (`takeThud`)
      case 'building-raised': return ['roof-lift'];
      case 'travellers-came': return ['discover'];
      case 'newcomer-settled': return ['heart'];
      case 'patch-cleared': return [PATCH_SOUND[e.element]];
      case 'building-woke': return [e.boon === 'way' ? 'way-open' : 'building-wake'];
      case 'bathed': return ['bath'];
    }
  },
  effects(e, parts) {
    switch (e.type) {
      case 'stones-came': parts.burst('stone-rise', e.x, e.y + 3); break;
      case 'course-raised': for (const dx of [-56, 0, 56]) parts.burst('stone-rise', e.x + dx, e.y + 5); break;
      case 'building-raised': for (const dx of [-40, 40]) parts.burst('roof-lift', e.x + dx, e.y + 4, 40); break;
      case 'patch-cleared': { const [name, up] = PATCH_BURST[e.element]; for (const p of e.pieces) parts.burst(name, p.x, p.y, up); break; }
      case 'building-woke': parts.burst(WAKE[e.element], e.x, e.y + 6); break;
      case 'bathed': parts.burst('drink-heal', e.x, e.y, 34); parts.burst('drink-mana', e.x, e.y, 34); break;
      case 'town-level': case 'site-opened': case 'travellers-came': case 'newcomer-settled': break; // (a site's stones are the view's: it shows them only to a mage who is there)
    }
  },
  blow: () => null,
  toast(e) {
    switch (e.type) {
      case 'town-level': return fill(line('growth.level'), { n: String(e.level) });
      case 'stones-came': return line('growth.stones');
      case 'site-opened': return line(`growth.laid.${e.building}`);
      case 'travellers-came': return line('growth.travellers');
      // (water only fills the pool: it is woken once fire has heated it)
      case 'building-woke': return e.boon === 'way' ? line(`growth.way.${e.element}`) : e.boon === 'bath' && e.element === 'water' ? null : line(`growth.woke.${e.boon}`);
      case 'bathed': return line('growth.bathed');
      case 'patch-cleared': return e.left === 0 ? line('growth.hill') : null;
      case 'course-raised': case 'building-raised': case 'newcomer-settled': return null;
    }
  },
  grew: dayGrowth,
  props: { 'props/pool-hot.png': [{ name: 'bath-steam', at: () => [0, 2, 9] }] },
};
