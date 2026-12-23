// What the queen's attack reports. Positions are map pixels, like every event's (game/events.ts).
import type { GameEvent } from '../../../game/events';

export type SiegeEvent =
  /** He has gone down the old stair, and her monsters are at every gate. `first`: for the first time. */
  | { type: 'siege-began'; first: boolean }
  /** He came back up without beating her, and they draw back. */
  | { type: 'siege-paused' }
  /** She is gone and he has left her hall: they go home, and it is the next morning. */
  | { type: 'siege-broke' }
  /** The shield over the inn (its middle) has done its work and goes down. */
  | { type: 'siege-ended'; x: number; y: number }
  /** Somebody comes out of the inn. */
  | { type: 'villager-out'; villager: string; x: number; y: number };

/** Every one of them, by type. */
export const SIEGE_EVENTS: Readonly<Record<SiegeEvent['type'], true>> = { 'siege-began': true, 'siege-paused': true, 'siege-broke': true, 'siege-ended': true, 'villager-out': true };
export const isSiegeEvent = (e: GameEvent): e is SiegeEvent => e.type in SIEGE_EVENTS;
