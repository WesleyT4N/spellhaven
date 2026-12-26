// What wood cutting's step reports. Positions are map pixels, like every event's (game/events.ts); `away` is the side the
// tree leans and will fall to: 1 east, -1 west.
import type { GameEvent } from '../../../game/events';

export type TimberEvent =
  /** A wind spell bit into a tree. */
  | { type: 'tree-cut'; prop: string; tree: string; cuts: number; of: number; away: 1 | -1; x: number; y: number; /** Steps of hit pause it started. */ pause: number }
  /** A tree came down. */
  | { type: 'tree-felled'; prop: string; tree: string; item: string; count: number; away: 1 | -1; x: number; y: number; pause: number };

/** Every one of them, by type. */
export const TIMBER_EVENTS: Readonly<Record<TimberEvent['type'], true>> = { 'tree-cut': true, 'tree-felled': true };
export const isTimberEvent = (e: GameEvent): e is TimberEvent => e.type in TIMBER_EVENTS;
