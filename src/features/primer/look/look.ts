// How the casting lessons look and sound, apart from the pointing (view.ts): the boulder cracking and breaking, a target of Old
// Fen's going down, springing up again or only shaking.
import type { Bursts, FeatureLook } from '../../kinds';
import { isPrimerEvent, type PrimerEvent } from '../rules/events';

export const PRIMER_BURSTS = {
  /** The straw target shot through: straw and splinters out of its middle. */
  'target-break': [
    { at: 'hit', n: 16, kind: 'grain', shape: { sphere: 6 }, spread: 80, up: [20, 60], grav: 260, size: [2.5, 2], life: [0.5, 0.9], ramp: 'sand', floor: 'bounce', spin: [6, 12] },
    { at: 'hit', n: 7, kind: 'puff', shape: { sphere: 7 }, up: [6, 16], drag: 1.6, size: [4, 8], life: [0.4, 0.7], ramp: 'sand', a: 0.7 },
  ],
  /** One that only shook: a few straws. */
  'target-shake': [
    { at: 'hit', n: 5, kind: 'grain', shape: { sphere: 5 }, spread: 30, up: [10, 25], grav: 240, size: [2, 1.5], life: [0.4, 0.6], ramp: 'sand', floor: 'bounce', spin: [4, 8] },
  ],
  /** A dummy flopping over, or springing up: a little dust at its foot. */
  'dummy-dust': [
    { at: 'hit', n: 6, kind: 'puff', shape: { box: [7, 3, 1] }, radial: [10, 24], up: [4, 10], drag: 1.6, size: [3, 6], life: [0.4, 0.6], ramp: 'sand', a: 0.7 },
  ],
} satisfies Bursts;

/** How far above its foot the middle of the straw target is, and where a hit on the boulder shows and is counted. */
const MIDDLE = 34, CRACK_H = 16, POP_H = 48;

export const primerLook: FeatureLook<PrimerEvent> = {
  owns: isPrimerEvent,
  sounds(e) {
    switch (e.type) {
      // stone under an earth spell sounds as it does in the mine
      case 'boulder-cracked': return ['rock-chip'];
      case 'boulder-broken': return ['rock-break'];
      case 'target-down': return [e.shape === 'bolt' ? 'target-break' : 'dummy-knock'];
      case 'target-up': return ['dummy-up'];
      case 'target-shaken': return ['target-thud'];
    }
  },
  effects(e, parts) {
    switch (e.type) {
      case 'boulder-cracked': parts.burst('rock-chip', e.x, e.y, CRACK_H); break;
      case 'boulder-broken': parts.burst('rock-break', e.x, e.y); break;
      case 'target-down': if (e.shape === 'bolt') parts.burst('target-break', e.x, e.y, MIDDLE); else parts.burst('dummy-dust', e.x, e.y); break;
      case 'target-up': parts.burst('dummy-dust', e.x, e.y); break;
      case 'target-shaken': parts.burst('target-shake', e.x, e.y, MIDDLE); break;
    }
  },
  // the boulder takes a spell as a rock in the mine does: the hits so far pop up, and breaking it kicks the screen
  blow(e) {
    if (e.type === 'boulder-cracked') return { tier: 1, kicks: false, dx: 0, dy: 1, x: e.x, y: e.y - POP_H, pop: `${e.hits}/${e.of}` };
    if (e.type === 'boulder-broken') return { tier: 2, kicks: true, dx: 0, dy: 1, x: e.x, y: e.y };
    return null;
  },
};
