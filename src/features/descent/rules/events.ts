// What the way down reports. Positions are map pixels, like every event's (game/events.ts).
import type { GameEvent } from '../../../game/events';
import type { Element, Trial } from './tables';

interface At { x: number; y: number }

export type DescentEvent =
  /** The light on the spire has reached the old seal: said once, as he leaves the tower's hill. */
  | { type: 'way-shines' }
  /** He opened the seal: the old stair lies open under it, and another on the mountain. */
  | { type: 'way-opened'; x: number; y: number }
  /** A spell (`cast`) landed on a trial in another shape than the one it gives way to. */
  | { type: 'trial-struck'; trial: Trial; cast: string; x: number; y: number }
  /** A Ring among the small stones that did not reach them all: the ones it did ring, and fall silent again. */
  | { type: 'stones-rang'; at: At[]; x: number; y: number }
  /** A trial gave way, for good. */
  | { type: 'trial-solved'; trial: Trial; x: number; y: number }
  /** A stone slab went up out of a doorway. */
  | { type: 'slab-opened'; x: number; y: number }
  /** The stones beside the gallery's door light with what the next wave is weak to, a moment before it comes. */
  | { type: 'wave-near'; wave: number; element: Element }
  /** A wave of the gallery's fight, 1 to 3: where each of its monsters came. */
  | { type: 'wave-came'; wave: number; element: Element; at: At[] };

/** Every one of them, by type. */
export const DESCENT_EVENTS: Readonly<Record<DescentEvent['type'], true>> = {
  'way-shines': true, 'way-opened': true, 'trial-struck': true, 'stones-rang': true, 'trial-solved': true, 'slab-opened': true, 'wave-near': true, 'wave-came': true,
};
export const isDescentEvent = (e: GameEvent): e is DescentEvent => e.type in DESCENT_EVENTS;
