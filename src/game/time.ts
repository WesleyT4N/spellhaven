// The clock and calendar. Stream B (day loop and save) owns this file. Foundations only gives it a slot in the
// World and a place in the step order: the clock does not run yet.
import type { GameEvent } from './events';
import type { World } from './world';

export interface TimeState {
  /** Day 1 is the first day. */
  day: number;
  /** Minutes since midnight. Placeholder: a day starts at 6 AM. */
  minutes: number;
}
export const newTime = (): TimeState => ({ day: 1, minutes: 6 * 60 });

/** Called once per step by stepWorld. Nothing to do yet. */
export function stepTime(_world: World, _events: GameEvent[]): void {}
