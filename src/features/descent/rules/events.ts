// What the way down reports. Positions are map pixels, like every event's (game/events.ts).
import type { GameEvent } from '../../../game/events';

export type DescentEvent =
  /** The light on the spire has reached the old seal: said once, as he leaves the tower's hill. */
  | { type: 'way-shines' }
  /** He opened the seal: the old stair lies open under it, and another on the mountain. */
  | { type: 'way-opened'; x: number; y: number };

/** Every one of them, by type. */
export const DESCENT_EVENTS: Readonly<Record<DescentEvent['type'], true>> = { 'way-shines': true, 'way-opened': true };
export const isDescentEvent = (e: GameEvent): e is DescentEvent => e.type in DESCENT_EVENTS;
