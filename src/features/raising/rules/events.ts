// What raising the tower reports (raise.ts), and what the mage may ask of it. Positions are map pixels, like every
// event's (game/events.ts).
import type { GameEvent } from '../../../game/events';
import type { Element } from './tables';

export type RaisingEvent =
  /** The four stones woke: they wait for their elements. */
  | { type: 'stones-woke'; floor: string }
  /** A spell lit a stone. `lit` is how many burn now. */
  | { type: 'stone-lit'; stone: number; element: Element; lit: number; x: number; y: number }
  /** A stone burned down before the rest were lit. */
  | { type: 'stone-out'; stone: number; element: Element; x: number; y: number }
  /** All four burned at once, and a layer of the tower came up. */
  | { type: 'layer-raised'; floor: string; layer: number; of: number; x: number; y: number }
  /** The tower is finished and the seal mended: the stones wait to light the spire. */
  | { type: 'light-ready' }
  /** All four burned at once, and the light on the spire caught. The stones stay lit: the shield is charged for the next raid. */
  | { type: 'spire-lit'; x: number; y: number }
  /** A spell charged a stone for the shield over the inn. `lit` is how many are now. */
  | { type: 'stone-charged'; stone: number; element: Element; lit: number; x: number; y: number }
  /** The morning of a raid, and not every stone is charged. */
  | { type: 'shield-low' }
  /** That was its last: the floor stands. */
  | { type: 'floor-raised'; floor: string }
  /** He gave what the next floor takes. */
  | { type: 'floor-stocked'; floor: string; x: number; y: number };

/** Every one of them, by type. */
export const RAISING_EVENTS: Readonly<Record<RaisingEvent['type'], true>> = {
  'stones-woke': true, 'stone-lit': true, 'stone-out': true, 'layer-raised': true, 'floor-raised': true, 'floor-stocked': true, 'light-ready': true, 'spire-lit': true, 'stone-charged': true, 'shield-low': true,
};
export const isRaisingEvent = (e: GameEvent): e is RaisingEvent => e.type in RAISING_EVENTS;

/** Give what the next floor takes. */
export type RaisingAct = { kind: 'stock' };
