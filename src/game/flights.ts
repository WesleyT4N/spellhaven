// Everything in the air: the mage's shots (spells.ts) and the monsters' globs (monsters.ts). When the mage is
// taken somewhere else (an exit, the morning, the night's call to the square) none of it follows him.
import type { World } from './world';

/** Drop every shot and glob in flight. */
export function dropFlights(world: World): void {
  world.spells.shots = [];
  world.monsters.spits = [];
}
