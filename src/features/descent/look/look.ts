// How the way down looks and sounds: the spire's light on the old seal and the stair under it, what each trial does as it is struck
// and as it gives way, the slabs going up, and the monsters of the gallery coming up out of its floor; and the music, which is the
// mine's until they come. The effects are toon particles, written as the world's are (scenes/worldRecipes.ts). What moves as
// a whole (the slabs, the bridge, the roots, the dam) is view.ts.
import { line } from '../../../game/script';
import type { World } from '../../../game/world';
import { HELD, type Emitter } from '../../../scenes/particles';
import type { SoundName } from '../../../scenes/sound';
import type { Bursts, FeatureLook } from '../../kinds';
import { isDescentEvent, type DescentEvent } from '../rules/events';
import { CAMP, CROWD_MIDDLE, GALLERY, GALLERY_STONES, SMALL_STONES, STONES_ROOM } from '../rules/rooms';
import type { Element } from '../rules/tables';

/** A stone of the old rooms waking: light runs up it and out over the floor. */
const wakes = (r: number): Emitter[] => [
  { at: 'hit', n: 1, kind: 'light', ground: true, r: [r * 0.4, r * 1.3], life: [0.6, 0.6], ramp: 'magic', rampFrom: 1, rampTo: 2, a: 0.9 },
  { at: 'hit', n: 1, kind: 'ring', ground: true, r: [4, r], thick: [3, 0.6], life: [0.5, 0.5], ramp: 'magic', rampTo: 1, glow: 1.6 },
  { at: 'hit', n: Math.round(r * 0.4), kind: 'star', shape: { box: [9, 3, 4] }, hJ: [4, 34], up: [24, 60], size: [4, 1], life: [0.6, 1.1], ramp: 'magic', glow: 1.9 },
];

export const DESCENT_BURSTS = {
  /** The seal letting go: its ring flies apart, and dust rolls out from the stair. */
  'way-opened': [
    { at: 'hit', n: 1, kind: 'light', ground: true, r: [30, 110], life: [1, 1], ramp: 'gold', rampFrom: 1, rampTo: 2, a: 0.9 },
    { at: 'hit', n: 2, kind: 'ring', ground: true, r: [18, 96], thick: [5, 0.6], life: [0.7, 1], ramp: 'gold', rampTo: 1, glow: 1.6 },
    { at: 'hit', n: 22, kind: 'drop', shape: { ring: 24 }, hJ: [2, 14], radial: [30, 80], up: [50, 110], grav: 260, size: [4, 3], life: [2, 2], ramp: 'water', floor: 'splash', glow: 0.8 },
    { at: 'hit', t: 0.15, n: 20, kind: 'puff', shape: { ring: 22 }, radial: [18, 46], up: [6, 20], drag: 1.6, size: [6, 14], life: [0.8, 1.5], ramp: 'sand', a: 0.85 },
    { at: 'hit', t: 0.3, n: 14, kind: 'rune', shape: { ring: 24 }, hJ: [0, 6], up: [26, 52], drag: 0.8, size: [8, 3], life: [1, 1.6], ramp: 'magic', rampTo: 2, glow: 1.8, fade: 'inout' },
  ],
  /** A spell of the wrong shape: the thing it hit drinks it, and a few glints fall off. */
  'trial-struck': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [6, 22], thick: [2, 0.5], life: [0.35, 0.35], ramp: 'magic', rampFrom: 1, rampTo: 1, glow: 0.9 },
    { at: 'hit', n: 8, kind: 'spark', shape: { disc: 8 }, off: [0, 2, 14], spread: 50, up: [10, 30], grav: 120, size: [2, 1], life: [0.25, 0.45], ramp: 'magic', rampFrom: 1, glow: 1.4 },
  ],
  /** One small stone rung, and silent again. */
  'stone-rang': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [4, 18], thick: [2, 0.5], life: [0.4, 0.4], ramp: 'magic', rampTo: 1, glow: 1.3 },
    { at: 'hit', n: 5, kind: 'star', shape: { box: [7, 2, 3] }, hJ: [6, 26], up: [10, 26], size: [3, 1], life: [0.4, 0.7], ramp: 'magic', glow: 1.7 },
  ],
  'stone-woken': wakes(26), 'orb-woken': wakes(60),
  /** A block of the bridge landing in its place. */
  'block-lands': [
    { at: 'hit', n: 8, kind: 'puff', shape: { box: [30, 4, 1] }, radial: [10, 24], up: [4, 12], drag: 1.8, size: [4, 9], life: [0.5, 0.9], ramp: 'cloud', a: 0.8 },
    { at: 'hit', n: 5, kind: 'rock', shape: { box: [28, 4, 1] }, spread: 40, up: [30, 70], grav: 300, size: [2.6, 1.6], life: [0.6, 1], ramp: 'smoke', rampFrom: 1, floor: 'die', spin: [4, 9] },
  ],
  /** One stretch of the roots drying out and falling in. */
  'roots-die': [
    { at: 'hit', n: 16, kind: 'leaf', shape: { box: [26, 3, 26] }, off: [0, 3, 32], spread: 40, up: [6, 34], grav: 80, drag: 1, swirl: [1, 3], size: [3.4, 2], life: [0.9, 1.5], ramp: 'leaf', spin: [4, 9] },
    { at: 'hit', n: 10, kind: 'grain', shape: { box: [26, 3, 22] }, off: [0, 3, 26], spread: 50, up: [20, 60], grav: 280, size: [4, 2.5], life: [0.7, 1.2], ramp: 'earth', floor: 'bounce', spin: [4, 10] },
    { at: 'hit', t: 0.2, n: 8, kind: 'puff', shape: { box: [26, 5, 6] }, radial: [6, 18], up: [6, 16], drag: 1.4, size: [6, 13], life: [0.7, 1.2], ramp: 'sand', a: 0.8 },
  ],
  /** Stones coming down across the stream. */
  'dam-lands': [
    { at: 'hit', n: 18, kind: 'drop', shape: { box: [26, 6, 2] }, radial: [20, 60], up: [70, 140], grav: 300, size: [4, 3], life: [2, 2], ramp: 'water', floor: 'splash', glow: 0.8, stretch: 1.4 },
    { at: 'hit', n: 8, kind: 'puff', shape: { box: [26, 6, 2] }, radial: [10, 26], up: [4, 14], drag: 1.6, size: [5, 11], life: [0.6, 1], ramp: 'steam', a: 0.8 },
  ],
  /** A slab gone up into its lintel: grit sifts down from it. */
  'slab-up': [
    { at: 'hit', n: 12, kind: 'grain', shape: { box: [24, 2, 4] }, off: [0, 2, 62], spread: 10, up: [-20, 6], grav: 240, size: [2.4, 1.6], life: [0.8, 1.2], ramp: 'smoke', rampFrom: 1, floor: 'bounce' },
    { at: 'hit', n: 12, kind: 'puff', shape: { box: [28, 4, 2] }, radial: [10, 26], up: [4, 14], drag: 1.5, size: [5, 12], life: [0.7, 1.2], ramp: 'cloud', a: 0.8 },
  ],
  /** A monster of the gallery coming up out of the floor. */
  'foe-rises': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [6, 30], thick: [4, 0.6], life: [0.4, 0.4], ramp: 'crust', rampFrom: 1, rampTo: 1, glow: 0.6 },
    { at: 'hit', n: 9, kind: 'rock', shape: { disc: 10 }, spread: 50, up: [60, 120], grav: 320, size: [3.4, 2], life: [0.7, 1.1], ramp: 'smoke', rampFrom: 1, floor: 'bounce', spin: [4, 10] },
    { at: 'hit', n: 9, kind: 'puff', shape: { ring: [6, 14] }, radial: [16, 36], up: [6, 18], drag: 1.8, size: [5, 11], life: [0.5, 0.9], ramp: 'sand', a: 0.85 },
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
  /** Mist lying in the gap. */
  'gap-mist': [
    { at: 'hit', rate: 2.2, dur: HELD, kind: 'puff', shape: { box: [44, 22, 0] }, off: [0, 0, 1], up: [1, 4], spread: 6, size: [8, 15], life: [2, 3], ramp: 'cloud', a: 0.28, fade: 'inout' },
  ],
  /** A thing that waits for its spell: glints going up off it. */
  'stone-waits': [
    { at: 'hit', rate: 1.6, dur: HELD, kind: 'star', shape: { box: [9, 3, 4] }, hJ: [4, 26], up: [6, 14], size: [2.8, 0.8], life: [0.9, 1.4], ramp: 'magic', glow: 1.6 },
  ],
  /** A stretch of the stream racing east. */
  'stream-runs': [
    { at: 'hit', rate: 11, dur: HELD, kind: 'streak', shape: { box: [36, 24, 0] }, off: [-20, 0, 1], dir: [1, 0, 0], speed: [90, 150], size: [0, 0], life: [0.5, 0.8], ramp: 'cloud', trail: 14, width: [1.2, 2.2], a: 0.75, glow: 0.7, fade: 'inout' },
    { at: 'hit', rate: 5, dur: HELD, kind: 'drop', shape: { box: [36, 24, 0] }, dir: [1, 0, 0], speed: [50, 90], up: [18, 42], grav: 220, size: [2.4, 1.8], life: [2, 2], ramp: 'water', floor: 'die', glow: 0.8 },
  ],
} satisfies Bursts;

/** A stone of the gallery catching, as the tower's own do; and with the note the queen's stone of that element has, so it is known by the time he meets her. */
const LIT = { fire: 'stone-lit-fire', water: 'stone-lit-water', earth: 'stone-lit-earth', wind: 'stone-lit-wind' } as const satisfies Record<Element, string>;
const NOTE: Record<Element, SoundName> = { fire: 'queen-warn-fire', water: 'queen-warn-water', earth: 'queen-warn-earth', wind: 'queen-warn-wind' };

export const descentLook: FeatureLook<DescentEvent> = {
  owns: isDescentEvent,
  sounds(e) {
    switch (e.type) {
      case 'way-shines': return ['way-call'];
      case 'way-opened': return ['stair-open'];
      case 'trial-struck': return ['trial-no'];
      case 'stones-rang': return ['stones-dull'];
      case 'trial-solved': switch (e.trial) {
        case 'gap': return ['bridge-rise', 'stones-ring'];
        case 'crowd': return ['stones-ring'];
        case 'roots': return ['roots-wither'];
        case 'stream': return ['stream-dam'];
      }
      case 'slab-opened': return ['slab-rise'];
      case 'wave-near': return [NOTE[e.element]];
      case 'wave-came': return ['foes-rise'];
    }
  },
  effects(e, parts) {
    switch (e.type) {
      case 'way-opened': parts.burst('way-opened', e.x, e.y); break;
      case 'trial-struck': parts.burst('trial-struck', e.x, e.y + 2); break;
      case 'stones-rang': for (const p of e.at) parts.burst('stone-rang', p.x, p.y + 1); break;
      case 'trial-solved': switch (e.trial) {
        case 'gap': parts.burst('orb-woken', e.x, e.y + 1); break;
        case 'crowd': for (const s of SMALL_STONES) parts.burst('stone-woken', CROWD_MIDDLE.x + s.x, CROWD_MIDDLE.y + s.y + 1); break;
        case 'roots': for (const dx of [-54, 0, 54]) parts.burst('roots-die', e.x + dx, e.y + 2); break;
        case 'stream': break; // (the stones splash as they land: view.ts)
      } break;
      case 'slab-opened': parts.burst('slab-up', e.x, e.y + 2); break;
      case 'wave-near': for (const s of GALLERY_STONES) parts.burst(LIT[e.element], s.x, s.y + 1); break;
      case 'wave-came': for (const p of e.at) parts.burst('foe-rises', p.x, p.y + 1); break;
      case 'way-shines': break;
    }
  },
  // the seal going, and what comes down or gives way, land as blows
  blow(e) {
    switch (e.type) {
      case 'way-opened': return { tier: 2, kicks: true, dx: 0, dy: 1, x: e.x, y: e.y };
      case 'trial-solved': case 'slab-opened': return { tier: 1, kicks: true, dx: 0, dy: 1, x: e.x, y: e.y };
      case 'way-shines': case 'trial-struck': case 'stones-rang': case 'wave-near': case 'wave-came': return null;
    }
  },
  toast: e => (e.type === 'way-shines' ? line('way.shines') : e.type === 'way-opened' ? line('way.open') : null),
  music: { [CAMP]: 'mine', [STONES_ROOM]: 'mine', [GALLERY]: 'mine' },
  track: (world: World) => (world.mage.area === GALLERY && world.descent.wave > 0 ? 'defense-night' : null),
  dark: [CAMP, STONES_ROOM, GALLERY],
};
