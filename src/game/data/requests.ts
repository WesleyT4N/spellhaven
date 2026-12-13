// The request table. Stream G owns it and fills the rows (the ten drafts are in the design doc's Villagers tab).
// Foundations only fixes the shape.
import type { Tag, Target } from '../effects';
import type { Reward } from '../progress';

/** A small condition. 'any' is what gives a request more than one solution. */
export type Goal =
  /** An effect with this tag reaches this target (heat on the inn's hearth). */
  | { kind: 'tag'; tag: Tag; target: Target }
  /** Items handed over. */
  | { kind: 'items'; item: string; count: number }
  /** Monsters of one kind defeated. */
  | { kind: 'defeat'; monster: string; count: number }
  | { kind: 'any'; of: Goal[] };

export interface RequestRow {
  id: string;
  /** Villager id. */
  from: string;
  /** Where it is offered: the request board or by talking to the villager. */
  source: 'board' | 'talk';
  /** The day it appears, and how many days it stays open. */
  day: number;
  openDays: number;
  text: string;
  /** A line that points at a way to solve it. */
  hint?: string;
  goal: Goal;
  reward: Reward;
  /** Hearts of friendship with `from` on finishing it. */
  hearts: number;
}

export const REQUESTS: RequestRow[] = [];
