// Stream I (defense night) owns this file. Foundations only gives it a slot in the World and a place in the step
// order, so the stream can fill both without touching world.ts.
import type { GameEvent } from './events';
import type { World } from './world';

export interface DefenseState {}
export const newDefense = (): DefenseState => ({});

/** Called once per step by stepWorld. Nothing to do yet. */
export function stepDefense(_world: World, _events: GameEvent[]): void {}
