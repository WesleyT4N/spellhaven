// Learning shapes. A new game starts with two shapes, Bolt and Spray (data/spells.ts, START_SHAPES); runes.ts
// refuses a shape he has not learned and fizzles runes whose own spell is in one. The other two are taught in the
// world:
//
// - Ring: Old Fen, the first time the mage talks to him once they are friends (story.ts, storyTalk).
// - Wall: the rune stone in the forest's west glade. It is grown over with brambles until a fire spell burns them
//   off; then using it teaches the shape.
//
// The stone's state is its prop stage (requests.ts, propStage): 0 overgrown, 1 bare. It never grows back.
import { areaOf } from './areas';
import { eventsOf, type GameEvent } from './events';
import { propStage, setPropStage } from './requests';
import { learnShape, shapeKnown } from './runes';
import type { World } from './world';

/** Where the rune stone stands: its area and prop id (areas/forest.ts). */
export const STONE = { area: 'forest', prop: 'rune-stone' } as const;
/** What using the stone is called, as a prop's `use`. */
export const STONE_USE = 'stone';
/** The stone's stages: grown over with brambles, and bare once they are burned off. */
export const OVERGROWN = 0, BARE = 1;

/** The stone can teach him something now: its brambles are gone and he does not know Wall yet. */
export const stoneReady = (world: World): boolean =>
  propStage(world, STONE.area, STONE.prop) === BARE && !shapeKnown(world, 'wall');

export function stepLessons(world: World, events: GameEvent[]): void {
  if (world.mage.area !== STONE.area) return;
  const stone = areaOf(STONE.area).props.find(p => p.id === STONE.prop);
  if (!stone) return;
  // fire burns the brambles off, whoever's fire it is and whatever its shape
  for (const e of eventsOf(events, 'effect-landed')) {
    if (e.effect.tag !== 'fire' || e.target.kind !== 'prop' || e.target.id !== STONE.prop) continue;
    if (propStage(world, STONE.area, STONE.prop) !== OVERGROWN) continue;
    setPropStage(world, STONE.area, STONE.prop, BARE);
    events.push({ type: 'brambles-burned', area: STONE.area, prop: STONE.prop, x: stone.x, y: stone.y });
  }
  // using the bare stone teaches Wall
  for (const e of eventsOf(events, 'interact')) {
    if (e.target.kind !== 'prop' || e.target.id !== STONE.prop || !stoneReady(world)) continue;
    learnShape(world, events, 'wall', 'stone');
  }
}
