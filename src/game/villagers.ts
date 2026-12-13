// Villagers. Stream C (villagers and talk) owns this file. Foundations only stands the starting five at their
// daytime spots as actors and gives the stream a slot in the World and a place in the step order.
import { newActor } from './actors';
import { VILLAGERS } from './data/villagers';
import type { GameEvent } from './events';
import type { World } from './world';

export interface VillagersState {}
export const newVillagers = (): VillagersState => ({});

/** Put every villager at their daytime spot. Called by newWorld. */
export function placeVillagers(world: World): void {
  for (const v of VILLAGERS) {
    world.areas[v.area].actors.push(newActor({
      id: v.id, kind: 'villager', team: 'town', row: v.id, x: v.day.x, y: v.day.y, maxHp: v.hp, feet: { halfW: 9, halfD: 4 },
    }));
  }
}

/** Called once per step by stepWorld. Nothing to do yet. */
export function stepVillagers(_world: World, _events: GameEvent[]): void {}
