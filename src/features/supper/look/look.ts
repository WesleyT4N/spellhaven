// How supper in the square looks and sounds, apart from the scene of it (view.ts): the table and the lanterns being set down, a
// lantern catching, the bell, what is put at the top of the screen, and the music of the evening.
import { line } from '../../../game/script';
import type { World } from '../../../game/world';
import type { SoundName } from '../../../scenes/sound';
import type { Bursts, FeatureLook } from '../../kinds';
import { isSupperEvent, type SupperEvent } from '../rules/events';
import { daysToSupper, SQUARE, supperOn } from '../rules/reading';

export const SUPPER_BURSTS = {
  /** Something heavy put down on the cobbles: a little dust out from under it. */
  'supper-set': [
    { at: 'hit', n: 8, kind: 'puff', shape: { box: [14, 3, 2] }, radial: [14, 30], up: [4, 12], drag: 1.6, size: [4, 9], life: [0.5, 0.9], ramp: 'sand', a: 0.7 },
  ],
} satisfies Bursts;

const LIT = { fire: 'stone-lit-fire', water: 'stone-lit-water', earth: 'stone-lit-earth', wind: 'stone-lit-wind' } as const;
/** Each lantern that catches rings a step higher, as the stones did on the hill. */
const CHIMES: readonly SoundName[] = ['tower-stone-1', 'tower-stone-2', 'tower-stone-3', 'tower-stone-4'];

export const supperLook: FeatureLook<SupperEvent> = {
  owns: isSupperEvent,
  sounds(e) {
    switch (e.type) {
      case 'supper-piece': return ['supper-set'];
      case 'supper-bell': return ['bell'];
      case 'supper-lamp': return [CHIMES[Math.max(1, e.lit) - 1] ?? 'tower-stone-4'];
      case 'supper-began': return ['supper-toast'];
      case 'supper-asked': case 'supper-laid': case 'supper-ended': return [];
    }
  },
  effects(e, parts) {
    if (e.type === 'supper-piece') for (let dx = -e.halfW + 12; dx <= e.halfW - 11; dx += 36) parts.burst('supper-set', e.x + dx, e.y);
    else if (e.type === 'supper-lamp') parts.burst(LIT[e.element], e.x, e.y + 1);
  },
  blow: () => null,
  toast(e) {
    switch (e.type) {
      case 'supper-laid': return line('supper.laid');
      case 'supper-bell': return line('supper.ready');
      case 'supper-asked': case 'supper-piece': case 'supper-lamp': case 'supper-began': case 'supper-ended': return null;
    }
  },
  // the evening of a supper has the music of home, and the last scene of the story the one the game opens on
  track: (world: World) => (world.mage.area !== SQUARE || !supperOn(world) ? null : world.supper.phase === 'eats' && world.supper.been === 1 ? 'title' : 'home'),
  morning(world) {
    const n = daysToSupper(world);
    return n === null ? null : n === 0 ? line('supper.page.today') : n === 1 ? line('supper.page.tomorrow') : line('supper.page.days').replace('{n}', String(n));
  },
};
