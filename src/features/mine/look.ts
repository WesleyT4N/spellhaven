// How the mine looks and sounds: a chip and a break of its rocks, a hole opening, the ladder and the lift, its monsters'
// attacks and its music. The effects are toon particles, written as the world's are (scenes/worldRecipes.ts).
import type { Bursts, FeatureLook } from '../kinds';
import { isMineEvent, type MineEvent } from './rules/events';
import { MINE } from './rules/floor';
import { BREAK_TIER, CHIP_TIER } from './rules/mine';

export const MINE_BURSTS = {
  /** Grit and a puff of dust where an earth spell chips a rock. */
  'rock-chip': [
    { at: 'hit', n: 9, kind: 'rock', shape: { sphere: 3 }, spread: 70, up: [25, 55], grav: 300, size: [2, 1.5], life: [0.4, 0.7], ramp: 'crust', floor: 'bounce', spin: [6, 12] },
    { at: 'hit', n: 5, kind: 'puff', shape: { sphere: 4 }, up: [6, 14], drag: 1.6, size: [3, 6], life: [0.4, 0.6], ramp: 'sand', a: 0.7 },
  ],
  /** A rock breaking apart: a ring of dust on the ground, stones thrown out and bouncing, and a cloud settling. */
  'rock-break': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [4, 20], thick: [4, 1], life: [0.35, 0.35], ramp: 'sand', rampFrom: 1, rampTo: 0 },
    { at: 'hit', n: 16, kind: 'rock', shape: { box: [10, 6, 8] }, off: [0, 0, 6], spread: 80, up: [30, 70], grav: 320, size: [3, 2], life: [0.6, 0.9], ramp: 'crust', floor: 'bounce', spin: [4, 10] },
    { at: 'hit', n: 10, kind: 'puff', shape: { box: [12, 8, 4] }, up: [8, 18], drag: 1.5, size: [4, 9], life: [0.6, 0.9], ramp: 'sand', a: 0.85 },
  ],
  /** The way down opening: dust sucked down into the hole and a dark ring where the floor gave way. */
  'hole-open': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [22, 6], thick: [3, 1], life: [0.5, 0.5], ramp: 'crust', rampFrom: 1, rampTo: 0 },
    { at: 'hit', n: 14, kind: 'puff', shape: { ring: [10, 18] }, ground: true, off: [0, 0, 2], radial: [-14, -6], up: [2, 6], drag: 1.2, size: [3, 7], life: [0.5, 0.8], ramp: 'sand', a: 0.8 },
    { at: 'hit', n: 8, kind: 'grain', shape: { disc: 10 }, off: [0, 0, 6], up: [10, 20], grav: 260, size: [1.5, 1.5], life: [0.3, 0.5], ramp: 'crust', floor: 'bounce' },
  ],
} satisfies Bursts;

/** How far above a rock's foot a chip lands, and its count pops up. */
const CHIP_H = 8, POP_H = 30;

export const mineLook: FeatureLook<MineEvent> = {
  owns: isMineEvent,
  sounds(e) {
    switch (e.type) {
      case 'rock-chipped': return ['rock-chip'];
      // the ground giving way over a hidden hole, or opening once a floor is cleared
      case 'rock-broken': return e.hole ? ['rock-break', 'hole-open'] : ['rock-break'];
      case 'floor-cleared': return ['hole-open'];
      // coming down the ladder at the mouth or riding the lift (a hole is the iris's own)
      case 'floor-entered': return e.by === 'mouth' ? ['mine-ladder'] : e.by === 'lift' ? ['mine-lift'] : [];
    }
  },
  effects(e, parts) {
    switch (e.type) {
      case 'rock-chipped': parts.burst('rock-chip', e.x, e.y, CHIP_H); break;
      case 'rock-broken': parts.burst('rock-break', e.x, e.y); if (e.hole) parts.burst('hole-open', e.x, e.y); break;
      case 'floor-cleared': parts.burst('hole-open', e.x, e.y); break;
      case 'floor-entered': break;
    }
  },
  // earth biting into a rock: the chips so far pop up, and the mage's own blow kicks the screen (a rock breaking always does)
  blow(e) {
    if (e.type === 'rock-chipped') return { tier: CHIP_TIER, kicks: e.pause > 0, dx: 0, dy: 1, x: e.x, y: e.y - POP_H, pop: `${e.chips}/${e.of}` };
    if (e.type === 'rock-broken') return { tier: BREAK_TIER, kicks: true, dx: 0, dy: 1, x: e.x, y: e.y };
    return null;
  },
  strikes: { 'rubble-mite': 'mite-lunge', 'drip-slime': 'slime-spit' },
  music: { [MINE]: 'mine' },
  dark: [MINE],
};
