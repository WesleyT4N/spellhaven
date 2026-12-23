// What the growing town's step reports (town.ts), and what the mage may ask of it. Positions are map pixels, like every
// event's (game/events.ts).
import type { GameEvent } from '../../../game/events';
import type { BoonId, Element } from './tables';

export type GrowingEvent =
  /** The town reached a level. */
  | { type: 'town-level'; level: number }
  /** A load of stone was set down on the square. */
  | { type: 'stones-came'; x: number; y: number }
  /** Stones were laid for a building; `villager` is whose it is. */
  | { type: 'site-opened'; building: string; villager: string }
  /** A course of its walls came up. */
  | { type: 'course-raised'; building: string; course: number; x: number; y: number }
  /** Its roof is on: it is finished. */
  | { type: 'building-raised'; building: string; villager: string; x: number; y: number }
  /** The two travellers are on the square. */
  | { type: 'travellers-came' }
  /** One of them started to build, at (x, y). */
  | { type: 'newcomer-settled'; who: string; x: number; y: number }
  /** A wild patch of the hill was cleared. */
  | { type: 'patch-cleared'; patch: string; element: Element; x: number; y: number; /** Where its things stood. */ pieces: Array<{ x: number; y: number }>; /** Patches still wild. */ left: number }
  /** A finished building's magic woke for the day. */
  | { type: 'building-woke'; boon: BoonId; element: Element; x: number; y: number }
  /** The mage came out of the hot bath. */
  | { type: 'bathed'; x: number; y: number };

/** Every one of them, by type. */
export const GROWING_EVENTS: Readonly<Record<GrowingEvent['type'], true>> = {
  'town-level': true, 'stones-came': true, 'site-opened': true, 'course-raised': true, 'building-raised': true, 'travellers-came': true, 'newcomer-settled': true,
  'patch-cleared': true, 'building-woke': true, bathed: true,
};
export const isGrowingEvent = (e: GameEvent): e is GrowingEvent => e.type in GROWING_EVENTS;

/** Give the load of stone on the square to a home, or say which traveller builds first. */
export type GrowingAct = { kind: 'lay'; home: string } | { kind: 'welcome'; who: string };
