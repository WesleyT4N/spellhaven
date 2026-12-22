// How the duel looks and sounds: a stone gathering its element and letting it go, each of her four spells on its way and where it
// ends, a spell of hers broken, her guard open, a new stage, and her end; and the music, which plays only while they fight. The
// effects are toon particles, written as the world's are (scenes/worldRecipes.ts). What is drawn out of more than particles (her
// stones, the body of the wave, the spikes) is view.ts.
import type { World } from '../../../game/world';
import { HELD, type Emitter } from '../../../scenes/particles';
import type { SoundName } from '../../../scenes/sound';
import type { Bursts, FeatureLook } from '../../kinds';
import { isQueenEvent, type QueenEvent } from '../rules/events';
import { HALL } from '../rules/hall';
import type { Element } from '../rules/tables';

type Ramp = Emitter['ramp'];

/** The element drawn out of the air into a lit stone, from all round it. */
const gather = (ramp: Ramp): Emitter[] => [
  { at: 'hit', rate: 34, dur: HELD, carry: true, kind: 'star', shape: { sphere: 30 }, radial: [-52, -34], size: [2, 5], sj: 0.2, life: [0.45, 0.6], ramp, rampTo: 1, glow: 1.9 },
  { at: 'hit', n: 1, follow: true, kind: 'light', r: [22, 22], life: [1e6, 1e6], ramp, rampTo: 1, a: 0.7, fade: 'none' },
];
/** A spell leaving her: a flash of its element at her hands and a ring running out over the floor. */
const loose = (ramp: Ramp): Emitter[] => [
  { at: 'hit', n: 1, kind: 'light', off: [0, 1, 46], r: [20, 54], life: [0.35, 0.35], ramp, rampTo: 1, a: 1 },
  { at: 'hit', n: 1, kind: 'ring', ground: true, r: [10, 62], thick: [4, 0.8], life: [0.45, 0.45], ramp, rampFrom: 1, rampTo: 1, glow: 1.4 },
  { at: 'hit', n: 18, kind: 'star', shape: { sphere: 8 }, off: [0, 1, 46], spread: 90, drag: 1.8, size: [5, 1], life: [0.4, 0.8], ramp, glow: 1.9 },
];
/** One of her spells broken before it left her: what the stone had gathered bursts out of it and falls. */
const broken = (ramp: Ramp): Emitter[] => [
  { at: 'hit', n: 1, kind: 'light', r: [26, 70], life: [0.4, 0.4], ramp, rampTo: 1, a: 1 },
  { at: 'hit', n: 2, kind: 'ring', r: [6, 58], thick: [5, 0.6], life: [0.4, 0.6], ramp, rampTo: 1, glow: 1.7 },
  { at: 'hit', n: 34, kind: 'star', shape: { sphere: 6 }, spread: 130, up: [10, 50], grav: 170, drag: 0.8, size: [6, 1.5], life: [0.6, 1.1], ramp, glow: 1.9, floor: 'bounce' },
  { at: 'hit', n: 12, kind: 'puff', shape: { sphere: 8 }, radial: [20, 46], up: [4, 16], drag: 2, size: [5, 11], life: [0.5, 0.9], ramp: 'cloud', a: 0.85 },
];

export const QUEEN_BURSTS = {
  'queen-loose-fire': loose('fire'), 'queen-loose-water': loose('water'), 'queen-loose-earth': loose('green'), 'queen-loose-wind': loose('wind'),
  'queen-broken-fire': broken('fire'), 'queen-broken-water': broken('water'), 'queen-broken-earth': broken('green'), 'queen-broken-wind': broken('wind'),
  /** One of her fireballs going out against something. */
  'queen-ball-burst': [
    { at: 'hit', n: 1, kind: 'ember', size: [22, 3], sj: 0, life: [0.16, 0.16], ramp: 'fire', rampTo: 2, glow: 2.2 },
    { at: 'hit', n: 14, kind: 'ember', shape: { sphere: 3 }, spread: 80, up: [10, 40], grav: 120, size: [6, 1], life: [0.3, 0.6], ramp: 'fire', glow: 1.8 },
    { at: 'hit', n: 5, kind: 'puff', shape: { sphere: 4 }, spread: 14, up: [12, 24], size: [4, 9], life: [0.5, 0.8], ramp: 'smoke', a: 0.85 },
  ],
  /** The floor breaking where her spikes come up (the spikes are view.ts's). */
  'queen-spikes': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [8, 34], thick: [4, 0.6], life: [0.35, 0.35], ramp: 'earth', rampFrom: 1, rampTo: 1, glow: 0.4 },
    { at: 'hit', n: 10, kind: 'grain', shape: { disc: 14 }, spread: 50, up: [60, 130], grav: 330, size: [4, 2.5], life: [0.7, 1.1], ramp: 'sand', glow: 0.3, floor: 'bounce', spin: [4, 10] },
    { at: 'hit', n: 7, kind: 'puff', shape: { ring: [8, 18] }, ground: true, off: [0, 0, 2], radial: [18, 40], up: [6, 16], drag: 2, size: [4, 9], life: [0.4, 0.7], ramp: 'sand', rampTo: 1, a: 0.85, glow: 0.6 },
  ],
  /** A whirlwind blowing itself out. */
  'queen-whirl-gone': [
    { at: 'hit', n: 9, kind: 'puff', shape: { ring: 8 }, off: [0, 0, 10], radial: [40, 70], drag: 3, size: [4, 10], life: [0.4, 0.7], ramp: 'cloud', a: 0.8, glow: 0.7 },
    { at: 'hit', n: 7, kind: 'streak', shape: { ring: 9 }, off: [0, 0, 16], swirl: [6, 8], radial: [24, 44], drag: 0.8, size: [0, 0], life: [0.4, 0.6], ramp: 'wind', trail: 12, width: [1.4, 2.2], a: 0.9, glow: 1 },
  ],
  /** Her guard falling as she sinks down: its light runs out over the floor and is gone. */
  'queen-guard-down': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [16, 74], thick: [5, 0.6], life: [0.6, 0.6], ramp: 'gold', rampTo: 1, glow: 1.5 },
    { at: 'hit', n: 20, kind: 'star', shape: { ring: 20 }, hJ: [10, 60], up: [-30, -10], spread: 20, size: [5, 1], life: [0.5, 0.9], ramp: 'gold', rampTo: 1, glow: 1.9 },
  ],
  /** Her guard back up as she stands. */
  'queen-guard-up': [
    { at: 'hit', n: 2, kind: 'ring', ground: true, r: [60, 18], thick: [1, 4], life: [0.4, 0.55], ramp: 'magic', rampTo: 1, glow: 1.5 },
    { at: 'hit', n: 14, kind: 'star', shape: { ring: 24 }, up: [60, 100], drag: 1.2, size: [5, 1], life: [0.5, 0.8], ramp: 'magic', rampTo: 1, glow: 1.9 },
  ],
  /** A new stage: every stone wakes at once, a ring of each element's colour after another. */
  'queen-stage': [
    { at: 'hit', n: 1, kind: 'light', off: [0, 1, 50], r: [40, 110], life: [0.6, 0.6], ramp: 'magic', rampTo: 1, a: 1 },
    { at: 'hit', n: 26, kind: 'star', shape: { sphere: 10 }, off: [0, 1, 50], spread: 170, drag: 1.4, size: [7, 1], life: [0.5, 1], ramp: 'magic', rampTo: 1, glow: 2 },
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [12, 150], thick: [6, 1], life: [0.8, 0.8], ramp: 'fire', rampFrom: 1, rampTo: 2, glow: 1.5 },
    { at: 'hit', t: 0.14, n: 1, kind: 'ring', ground: true, r: [12, 150], thick: [6, 1], life: [0.8, 0.8], ramp: 'water', rampFrom: 1, rampTo: 1, glow: 1.5 },
    { at: 'hit', t: 0.28, n: 1, kind: 'ring', ground: true, r: [12, 150], thick: [6, 1], life: [0.8, 0.8], ramp: 'green', rampFrom: 1, rampTo: 2, glow: 1.5 },
    { at: 'hit', t: 0.42, n: 1, kind: 'ring', ground: true, r: [12, 150], thick: [6, 1], life: [0.8, 0.8], ramp: 'wind', glow: 1.5 },
    { at: 'hit', n: 14, kind: 'rune', shape: { ring: [18, 34] }, hJ: [16, 70], up: [14, 34], size: [11, 4], sj: 0, life: [0.9, 1.4], ramp: 'magic', rampTo: 1, glow: 1.9, fade: 'inout' },
  ],
  /** Her health running out. */
  'queen-falls': [
    { at: 'hit', n: 1, kind: 'light', off: [0, 1, 40], r: [50, 140], life: [0.8, 0.8], ramp: 'magic', rampTo: 1, a: 1 },
    { at: 'hit', n: 34, kind: 'star', shape: { sphere: 12 }, off: [0, 1, 40], spread: 190, drag: 1.2, size: [7, 1], life: [0.6, 1.3], ramp: 'magic', rampTo: 1, glow: 2 },
    { at: 'hit', n: 2, kind: 'ring', ground: true, r: [10, 170], thick: [6, 1], life: [0.8, 1.2], ramp: 'magic', rampTo: 1, glow: 1.5 },
  ],
  /** A stone of hers cracking: its light goes out of it and grit falls. */
  'queen-crack': [
    { at: 'hit', n: 1, kind: 'light', r: [16, 44], life: [0.4, 0.4], ramp: 'magic', rampTo: 1, a: 1 },
    { at: 'hit', n: 14, kind: 'grain', shape: { sphere: 8 }, spread: 60, up: [10, 40], grav: 280, size: [3, 2], life: [0.6, 1], ramp: 'smoke', floor: 'bounce', spin: [4, 9] },
    { at: 'hit', n: 12, kind: 'star', shape: { sphere: 6 }, spread: 26, up: [14, 34], size: [4, 1], life: [0.7, 1.3], ramp: 'magic', glow: 1.8 },
  ],
  /** What is left of her: pale dust and a few last lights, going up. */
  'queen-dust': [
    { at: 'hit', n: 8, kind: 'puff', shape: { box: [16, 5, 10] }, off: [0, 0, 18], up: [6, 18], spread: 10, drag: 0.8, size: [5, 13], life: [0.8, 1.4], ramp: 'cloud', a: 0.8, glow: 0.8 },
    { at: 'hit', rate: 26, dur: 1.2, kind: 'puff', shape: { box: [18, 6, 12] }, off: [0, 0, 22], up: [10, 26], spread: 8, drag: 0.5, size: [4, 12], life: [0.9, 1.6], ramp: 'cloud', a: 0.8, glow: 0.8 },
    { at: 'hit', rate: 34, dur: 1.5, kind: 'star', shape: { box: [22, 6, 20] }, off: [0, 1, 26], up: [26, 60], spread: 8, drag: 0.3, size: [5, 1], life: [1.1, 2.1], ramp: 'magic', rampTo: 1, glow: 2 },
  ],
} satisfies Bursts;

export const QUEEN_STEADY = {
  'queen-gather-fire': gather('fire'), 'queen-gather-water': gather('water'), 'queen-gather-earth': gather('green'), 'queen-gather-wind': gather('wind'),
  /** One of her fireballs in flight. */
  'queen-ball': [
    { at: 'hit', n: 1, follow: true, kind: 'ember', size: [15, 15], sj: 0, life: [1e6, 1e6], ramp: 'fire', rampFrom: 1, rampTo: 3, glow: 2, fade: 'none' },
    { at: 'hit', n: 1, follow: true, kind: 'light', r: [20, 20], life: [1e6, 1e6], ramp: 'fire', rampFrom: 2, rampTo: 2, a: 0.7, fade: 'none' },
    { at: 'hit', rate: 46, dur: HELD, kind: 'ember', shape: { sphere: 4 }, spread: 10, up: [4, 14], size: [9, 1], life: [0.25, 0.42], ramp: 'fire', rampFrom: 2, glow: 1.5 },
  ],
  /** Spray off a stretch of her wave (its body is view.ts's). */
  'queen-wave': [
    { at: 'hit', rate: 20, dur: HELD, kind: 'drop', shape: { box: [5, 18, 3] }, off: [0, 0, 20], up: [30, 60], spread: 16, grav: 260, size: [3, 3], life: [2, 2], ramp: 'water', rampFrom: 0, rampTo: 1, glow: 0.8, stretch: 1.4, floor: 'splash' },
    { at: 'hit', rate: 7, dur: HELD, kind: 'puff', shape: { box: [8, 18, 0] }, off: [0, 0, 3], up: [2, 8], size: [4, 7], life: [0.3, 0.5], ramp: 'steam', a: 0.8, glow: 0.9 },
  ],
  /** Where spikes are about to come up: a ring round the place, another closing the gap to it, and the floor shaking loose. */
  'queen-mark': [
    { at: 'hit', n: 1, follow: true, kind: 'ring', r: [22, 22], thick: [2.5, 2.5], life: [1e6, 1e6], ramp: 'gold', rampFrom: 1, rampTo: 1, glow: 1.3, fade: 'none' },
    { at: 'hit', n: 1, follow: true, kind: 'ring', r: [2, 22], thick: [2, 4], life: [0.8, 0.8], ramp: 'gold', rampFrom: 1, rampTo: 1, glow: 1.6, fade: 'none' },
    { at: 'hit', rate: 26, dur: HELD, kind: 'grain', shape: { disc: 18 }, up: [30, 60], grav: 260, size: [2.5, 2], life: [0.3, 0.5], ramp: 'sand', spin: [4, 9] },
  ],
  /** What one of her whirlwinds drags round with it (the wind itself is view.ts's). */
  'queen-whirl': [
    { at: 'hit', rate: 10, dur: HELD, carry: true, kind: 'puff', shape: { ring: [5, 11] }, swirl: [6, 9], up: [3, 9], size: [3, 6], life: [0.4, 0.6], ramp: 'cloud', a: 0.85, glow: 0.7 },
    { at: 'hit', rate: 7, dur: HELD, carry: true, kind: 'grain', shape: { ring: [6, 12] }, hJ: [4, 26], swirl: [8, 11], up: [12, 24], size: [2.5, 2], life: [0.6, 0.8], ramp: 'earth', spin: [5, 11] },
  ],
  /** While her guard is down: a gold ring round her and motes coming off her. */
  'queen-open': [
    { at: 'hit', n: 1, follow: true, kind: 'ring', r: [34, 34], thick: [2.5, 2.5], life: [1e6, 1e6], ramp: 'gold', rampFrom: 1, rampTo: 2, glow: 1.4, fade: 'none', dashed: true },
    { at: 'hit', rate: 9, dur: HELD, kind: 'star', shape: { ring: [20, 32] }, up: [18, 34], size: [4, 1], life: [0.6, 1], ramp: 'gold', rampTo: 1, glow: 1.8 },
  ],
  /** The barrier across the way out while the duel is on: a stretch of a curtain of light. */
  'hall-curtain': [
    { at: 'hit', rate: 9, dur: HELD, kind: 'streak', shape: { box: [8, 1, 0] }, up: [46, 70], drag: 0.4, size: [0, 0], life: [0.9, 1.2], ramp: 'magic', trail: 16, width: [1.6, 2.6], a: 0.9, glow: 1.5 },
    { at: 'hit', rate: 3, dur: HELD, kind: 'rune', shape: { box: [8, 1, 0] }, hJ: [8, 30], up: [8, 16], size: [9, 4], sj: 0, life: [0.9, 1.4], ramp: 'magic', rampTo: 1, glow: 1.8, fade: 'inout' },
  ],
} satisfies Bursts;

const LOOSE = { fire: 'queen-loose-fire', water: 'queen-loose-water', earth: 'queen-loose-earth', wind: 'queen-loose-wind' } as const satisfies Record<Element, keyof typeof QUEEN_BURSTS>;
const BROKEN = { fire: 'queen-broken-fire', water: 'queen-broken-water', earth: 'queen-broken-earth', wind: 'queen-broken-wind' } as const satisfies Record<Element, keyof typeof QUEEN_BURSTS>;
/** Each stone has its own note as it lights, so a player hears which spell is coming. */
const WARN: Record<Element, SoundName> = { fire: 'queen-warn-fire', water: 'queen-warn-water', earth: 'queen-warn-earth', wind: 'queen-warn-wind' };
const CAST: Record<Element, SoundName> = { fire: 'queen-fire', water: 'queen-wave', earth: 'queen-quake', wind: 'queen-winds' };
/** How high the middle of her lit stone hangs over her, and a fireball flies. */
export const STONE_H = 106, BALL_H = 18;

export const queenLook: FeatureLook<QueenEvent> = {
  owns: isQueenEvent,
  sounds(e) {
    switch (e.type) {
      case 'queen-asks': return ['hall-shut'];
      case 'queen-warns': return [WARN[e.element]];
      case 'queen-cast': return [CAST[e.element]];
      case 'queen-broken': return ['queen-broken'];
      case 'queen-open': return ['queen-sink'];
      case 'queen-rose': return ['queen-rise'];
      case 'queen-glides': return ['queen-glide'];
      case 'queen-stage': return ['queen-stage'];
      case 'queen-ball-burst': return ['queen-ball'];
      case 'queen-spikes': return ['queen-spikes'];
      case 'queen-whirl-gone': return ['queen-whirl-gone'];
      case 'duel-won': return ['queen-falls'];
      case 'stone-cracked': return ['queen-crack'];
      case 'queen-gone': return ['queen-dust'];
      case 'duel-began': return []; // (the music starts)
    }
  },
  effects(e, parts) {
    switch (e.type) {
      case 'queen-cast': parts.burst(LOOSE[e.element], e.x, e.y); break;
      case 'queen-broken': parts.burst(BROKEN[e.element], e.x, e.y + 2, STONE_H); break;
      case 'queen-open': parts.burst('queen-guard-down', e.x, e.y); break;
      case 'queen-rose': parts.burst('queen-guard-up', e.x, e.y); break;
      case 'queen-stage': parts.burst('queen-stage', e.x, e.y); break;
      case 'queen-ball-burst': parts.burst('queen-ball-burst', e.x, e.y, BALL_H); break;
      case 'queen-spikes': parts.burst('queen-spikes', e.x, e.y); break;
      case 'queen-whirl-gone': parts.burst('queen-whirl-gone', e.x, e.y); break;
      case 'duel-won': parts.burst('queen-falls', e.x, e.y); break;
      case 'queen-gone': parts.burst('queen-dust', e.x, e.y); break;
      // (a stone cracks where it hangs, which only the view knows: view.ts)
      case 'stone-cracked': case 'queen-asks': case 'duel-began': case 'queen-warns': case 'queen-glides': break;
    }
  },
  // breaking a spell of hers, a new stage and her end land as blows
  blow(e) {
    switch (e.type) {
      case 'queen-broken': case 'queen-stage': return { tier: 2, kicks: true, dx: 0, dy: 1, x: e.x, y: e.y };
      case 'duel-won': return { tier: 3, kicks: true, dx: 0, dy: 1, x: e.x, y: e.y };
      case 'queen-spikes': return { tier: 1, kicks: true, dx: 0, dy: 1, x: e.x, y: e.y };
      case 'queen-asks': case 'duel-began': case 'queen-warns': case 'queen-cast': case 'queen-open': case 'queen-rose': case 'queen-glides':
      case 'queen-ball-burst': case 'queen-whirl-gone': case 'stone-cracked': case 'queen-gone': return null;
    }
  },
  props: { 'props/hall-brazier.png': [{ name: 'hearth-fire', at: () => [0, -9, 28] }] },
  // the hall is quiet but for its fires until they fight, and after she is gone
  track: (world: World) => (world.mage.area !== HALL ? null : world.duel.phase === 'fight' ? 'duel' : 'quiet'),
  ambience: { [HALL]: 'hearth' },
  dark: [HALL],
};
