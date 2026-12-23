// What supper in the square reports. Positions are map pixels, like every event's (game/events.ts).
import type { GameEvent } from '../../../game/events';
import type { Element } from './tables';

/** One line at the table: a villager's, or the story's own. */
export interface TableLine { by: string | null; text: string }

export type SupperEvent =
  /** Somebody asks him to the first one: `lines` is what they say. */
  | { type: 'supper-asked'; villager: string; lines: readonly string[]; x: number; y: number }
  /** They begin to carry the table out. */
  | { type: 'supper-laid' }
  /** One piece of it is set down (its foot, and half its width). */
  | { type: 'supper-piece'; x: number; y: number; halfW: number }
  /** The bell: everybody comes to the table. */
  | { type: 'supper-bell' }
  /** A lantern catches: which, and how many burn now. */
  | { type: 'supper-lamp'; lamp: number; element: Element; lit: number; x: number; y: number }
  /** He has sat down with them. `first`: for the first time, which is the end of the story. */
  | { type: 'supper-began'; first: boolean; lines: readonly TableLine[]; x: number; y: number }
  /** They get up and go home. `sat`: he was there. */
  | { type: 'supper-ended'; sat: boolean };

/** Every one of them, by type. */
export const SUPPER_EVENTS: Readonly<Record<SupperEvent['type'], true>> = { 'supper-asked': true, 'supper-laid': true, 'supper-piece': true, 'supper-bell': true, 'supper-lamp': true, 'supper-began': true, 'supper-ended': true };
export const isSupperEvent = (e: GameEvent): e is SupperEvent => e.type in SUPPER_EVENTS;
