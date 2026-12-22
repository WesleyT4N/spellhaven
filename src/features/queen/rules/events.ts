// What the duel with the mage queen reports. Positions are map pixels, like every event's (game/events.ts).
import type { GameEvent } from '../../../game/events';
import type { Element } from './tables';

export type QueenEvent =
  /** The mage has come up to her: the door shuts behind him and she speaks. `first`: they have never met. */
  | { type: 'queen-asks'; first: boolean; x: number; y: number }
  | { type: 'duel-began'; x: number; y: number }
  /** One of her stones lights up: the warning before a spell of its element, `steps` long. */
  | { type: 'queen-warns'; element: Element; steps: number; x: number; y: number }
  /** Her spell leaves her. */
  | { type: 'queen-cast'; element: Element; x: number; y: number }
  /** The mage's opposite element broke the spell of a lit stone. */
  | { type: 'queen-broken'; element: Element; x: number; y: number }
  /** She sinks down with her guard open, for `steps`; and gets up again. */
  | { type: 'queen-open'; steps: number; x: number; y: number }
  | { type: 'queen-rose'; x: number; y: number }
  /** She crosses the hall to another spot. */
  | { type: 'queen-glides'; x: number; y: number }
  /** A new stage of the duel, 1 to 3 (it starts in 0): all her stones wake at once. */
  | { type: 'queen-stage'; stage: number; x: number; y: number }
  /** One of her fireballs went out against something. */
  | { type: 'queen-ball-burst'; x: number; y: number }
  /** Spikes come up where a mark was. */
  | { type: 'queen-spikes'; x: number; y: number }
  /** A whirlwind is gone: it caught somebody, or blew itself out. */
  | { type: 'queen-whirl-gone'; x: number; y: number }
  /** Her health ran out. Then her stones crack one by one, she falls to dust, and the hall is quiet and open. */
  | { type: 'duel-won'; x: number; y: number }
  | { type: 'stone-cracked'; element: Element; x: number; y: number }
  | { type: 'queen-gone'; x: number; y: number };

/** Every one of them, by type. */
export const QUEEN_EVENTS: Readonly<Record<QueenEvent['type'], true>> = {
  'queen-asks': true, 'duel-began': true, 'queen-warns': true, 'queen-cast': true, 'queen-broken': true, 'queen-open': true, 'queen-rose': true, 'queen-glides': true,
  'queen-stage': true, 'queen-ball-burst': true, 'queen-spikes': true, 'queen-whirl-gone': true, 'duel-won': true, 'stone-cracked': true, 'queen-gone': true,
};
export const isQueenEvent = (e: GameEvent): e is QueenEvent => e.type in QUEEN_EVENTS;
