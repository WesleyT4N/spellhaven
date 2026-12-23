// How the queen's attack looks and sounds, apart from the looks in on the town (visions.ts): the dust that a blow on the shield
// shakes from the rock over him, the shield going down in the morning, and the quiet of that walk home.
import { line } from '../../../game/script';
import type { World } from '../../../game/world';
import type { Bursts, FeatureLook } from '../../kinds';
import { isSiegeEvent, type SiegeEvent } from '../rules/events';

export const SIEGE_BURSTS = {
  /** Grit and dust sifting down from the rock overhead. */
  'siege-dust': [
    { at: 'hit', n: 9, kind: 'grain', shape: { disc: 12 }, hJ: [96, 150], spread: 6, up: [-10, 0], grav: 220, size: [2.4, 1.6], life: [1.2, 1.6], ramp: 'sand', glow: 0.9, floor: 'bounce' },
    { at: 'hit', n: 7, kind: 'puff', shape: { disc: 14 }, hJ: [70, 130], up: [-46, -26], spread: 5, drag: 0.5, size: [3, 8], life: [1.2, 1.9], ramp: 'sand', glow: 0.5, a: 0.5, fade: 'inout' },
  ],
} satisfies Bursts;

export const siegeLook: FeatureLook<SiegeEvent> = {
  owns: isSiegeEvent,
  sounds(e) {
    switch (e.type) {
      case 'siege-ended': return ['siege-ends'];
      case 'villager-out': return ['inn-opens'];
      // (a look in on the town has its own)
      case 'siege-began': return e.first ? [] : ['siege-gathers'];
      case 'siege-paused': case 'siege-broke': return [];
    }
  },
  effects(e, parts) { if (e.type === 'siege-ended') parts.burst('inn-dome-fall-0', e.x, e.y); },
  blow: () => null,
  toast(e) {
    switch (e.type) {
      case 'siege-began': return e.first ? null : line('siege.again');
      case 'siege-paused': return line('siege.paused');
      case 'siege-ended': return line('siege.over');
      case 'siege-broke': case 'villager-out': return null;
    }
  },
  track: (world: World) => (world.siege.phase === 'dawn' ? 'quiet' : null),
};
