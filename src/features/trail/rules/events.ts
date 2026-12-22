// What the last mage's trail reports. Positions are map pixels, like every event's (game/events.ts).
import type { GameEvent } from '../../../game/events';

export type TrailEvent =
  /** A spell of the mage's (`cast`) landed on one of her old ones without being the same one. */
  | { type: 'echo-struck'; echo: string; cast: string; x: number; y: number }
  /** The same spell cast back at one: a lesson undone, or her seal mended. */
  | { type: 'echo-answered'; echo: string; seal: boolean; x: number; y: number };

/** Every one of them, by type. */
export const TRAIL_EVENTS: Readonly<Record<TrailEvent['type'], true>> = { 'echo-struck': true, 'echo-answered': true };
export const isTrailEvent = (e: GameEvent): e is TrailEvent => e.type in TRAIL_EVENTS;
