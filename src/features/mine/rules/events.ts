// What the mine's step reports. Positions are map pixels, like every event's (game/events.ts).
import type { GameEvent } from '../../../game/events';

export type MineEvent =
  /** An earth spell chipped a rock. */
  | { type: 'rock-chipped'; prop: string; rock: string; chips: number; of: number; x: number; y: number; /** Steps of hit pause it started. */ pause: number }
  /** A rock broke. `hole`: one of the floor's hidden holes was under it. */
  | { type: 'rock-broken'; prop: string; rock: string; item: string; count: number; hole: boolean; x: number; y: number; pause: number }
  /** The mage came onto a floor. */
  | { type: 'floor-entered'; floor: number; /** Deeper than ever before. */ reached: boolean; /** A new lift stop. */ lift: boolean; /** How he came: in at the mouth, down the lift, or through a hole. */ by: 'mouth' | 'lift' | 'hole' }
  /** Every monster on the floor is beaten, which opens the hole at (x, y). */
  | { type: 'floor-cleared'; floor: number; x: number; y: number };

/** Every one of them, by type. */
export const MINE_EVENTS: Readonly<Record<MineEvent['type'], true>> = { 'rock-chipped': true, 'rock-broken': true, 'floor-entered': true, 'floor-cleared': true };
export const isMineEvent = (e: GameEvent): e is MineEvent => e.type in MINE_EVENTS;
