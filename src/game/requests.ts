// Stream G (requests and rewards) owns this file. Foundations only gives it a slot in the World and a place in the step
// order, so the stream can fill both without touching world.ts.
import type { GameEvent } from './events';
import type { World } from './world';

export interface RequestsState {}
export const newRequests = (): RequestsState => ({});

/** Called once per step by stepWorld. Nothing to do yet. */
export function stepRequests(_world: World, _events: GameEvent[]): void {}
