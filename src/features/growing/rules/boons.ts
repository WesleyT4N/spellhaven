// What the finished buildings of a growing town do while their magic is awake (town.ts wakes them), read by the rules it
// changes through ../content.ts: the damage of his spells, the blows he takes and how fast his mana comes back.
import { BOON, type BoonId } from './tables';
import type { World } from '../../../game/world';

/** Is a building's magic awake today? */
export const boonOn = (world: World, id: BoonId): boolean => world.town.boons[id]?.day === world.time.day;
/** How many times its damage a spell of the mage's does for the smithy's tempering. */
export const temperTimes = (world: World, tag: string): number => boonOn(world, 'temper') && world.town.boons.temper?.tag === tag ? BOON.temper : 1;
/** The share of a blow the mage takes. */
export const wardShare = (world: World): number => boonOn(world, 'wardstone') ? BOON.wardstone : 1;
/** Steps between points of his mana coming back. */
export const bathedRegen = (world: World, steps: number): number => boonOn(world, 'bath') ? Math.ceil(steps * BOON.bath) : steps;
