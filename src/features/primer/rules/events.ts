// What the casting lessons report. Positions are map pixels, like every event's (game/events.ts).
import type { GameEvent } from '../../../game/events';
import type { ShapeId } from '../../../game/data/spells';

export type PrimerEvent =
  /** An earth spell cracked the boulder and it still stands, with the hits so far and how many break it; and the one that broke it. */
  | { type: 'boulder-cracked'; hits: number; of: number; x: number; y: number }
  | { type: 'boulder-broken'; x: number; y: number }
  /** A target of Old Fen's went down, for good or (`back`) to spring up again; one sprang up; and one was hit with the wrong shape and only shook. */
  | { type: 'target-down'; shape: ShapeId; back: boolean; x: number; y: number }
  | { type: 'target-up'; x: number; y: number }
  | { type: 'target-shaken'; target: string; x: number; y: number };

/** Every one of them, by type. */
export const PRIMER_EVENTS: Readonly<Record<PrimerEvent['type'], true>> = { 'boulder-cracked': true, 'boulder-broken': true, 'target-down': true, 'target-up': true, 'target-shaken': true };
export const isPrimerEvent = (e: GameEvent): e is PrimerEvent => e.type in PRIMER_EVENTS;
