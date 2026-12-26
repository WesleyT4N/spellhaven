// How wood cutting looks and sounds: a cut lands like a blow in a fight, with chips from the trunk, leaves from the crown
// and the cuts so far popping up. The tree itself is view.ts's. The effects are toon particles (scenes/worldRecipes.ts).
import type { Bursts, FeatureLook } from '../../kinds';
import { isTimberEvent, type TimberEvent } from '../rules/events';
import { CUT_TIER, FELL_TIER } from '../rules/timber';

export const TIMBER_BURSTS = {
  /** Chips where a wind spell cuts into a tree, flying out the far side of the cut. */
  'wood-chips': [
    { at: 'hit', n: 10, kind: 'leaf', shape: { sphere: 2 }, dir: [1, 0, 0], speed: [40, 80], spread: 40, up: [10, 40], grav: 260, size: [2.5, 1.5], life: [0.4, 0.7], ramp: 'sand', spin: [10, 16], floor: 'bounce' },
    { at: 'hit', n: 5, kind: 'grain', dir: [1, 0, 0], speed: [30, 60], spread: 30, up: [10, 30], grav: 260, size: [1.5, 1.5], life: [0.3, 0.5], ramp: 'earth', rampFrom: 1 },
  ],
} satisfies Bursts;

/** How high above a tree's foot a cut lands, the middle of its crown is, and the count of its cuts pops up. */
const CUT_H = 12, CROWN_H = 50, POP_H = 44;

export const timberLook: FeatureLook<TimberEvent> = {
  owns: isTimberEvent,
  // the cut, and the trunk giving way (the crash comes when the crown lands: the view's `takeThud`)
  sounds: e => (e.type === 'tree-cut' ? ['tree-chop'] : ['tree-chop', 'tree-crack']),
  effects(e, parts) {
    parts.burst('hit-spark-wind', e.x - e.away * 4, e.y, CUT_H);
    parts.burst('wood-chips', e.x, e.y, CUT_H, e.away < 0);
    if (e.type === 'tree-cut') parts.burst('leaf-burst', e.x, e.y, CROWN_H);
  },
  // the mage's own cut kicks the screen the way the tree leans; a tree coming down always does
  blow: e => (e.type === 'tree-cut'
    ? { tier: CUT_TIER, kicks: e.pause > 0, dx: e.away, dy: 0, x: e.x, y: e.y - POP_H, pop: `${e.cuts}/${e.of}` }
    : { tier: FELL_TIER, kicks: true, dx: e.away, dy: 0, x: e.x, y: e.y }),
};
