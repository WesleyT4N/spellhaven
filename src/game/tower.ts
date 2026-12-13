// Stream H (alchemy, repair and store) owns this file. Foundations only gives it a slot in the World and a place in the step
// order, so the stream can fill both without touching world.ts.
import type { GameEvent } from './events';
import type { Intent } from './intent';
import type { World } from './world';

export interface TowerState {}
export const newTower = (): TowerState => ({});

/** Called once per step by stepWorld. Nothing to do yet. */
export function stepTower(_world: World, _intent: Intent, _events: GameEvent[]): void {}
