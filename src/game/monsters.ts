// Monsters. Stream E (monsters and hit feel) owns this file. Foundations only stands a monster on each spawn
// point that names one and gives the stream a slot in the World and a place in the step order. They do not move.
import { newActor } from './actors';
import { AREAS } from './areas';
import { MONSTERS } from './data/monsters';
import type { GameEvent } from './events';
import type { World } from './world';

export interface MonstersState {}
export const newMonsters = (): MonstersState => ({});

/** Stand a monster on every spawn point that names one. Called by newWorld. */
export function placeMonsters(world: World): void {
  for (const area of Object.values(AREAS)) for (const s of area.spawns) {
    const row = MONSTERS.find(m => m.id === s.monster);
    if (!row) continue;
    world.areas[area.id].actors.push(newActor({
      id: `${area.id}:${s.id}`, kind: 'monster', team: 'wild', row: row.id, x: s.x, y: s.y, maxHp: row.hp, feet: { halfW: 9, halfD: 4 },
    }));
  }
}

/** Called once per step by stepWorld. Nothing to do yet. */
export function stepMonsters(_world: World, _events: GameEvent[]): void {}
