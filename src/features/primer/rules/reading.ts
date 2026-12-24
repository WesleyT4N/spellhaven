// How the casting lessons stand, for the game's tables and the scenes: plain readers that import no system, so the tables they
// are read by can load first.
import { BOULDER_BREAKS } from '../../../game/data/requestProps';
import type { ShapeId } from '../../../game/data/spells';
import type { World } from '../../../game/world';
import { TARGETS } from './tables';

/** The requests the feature stands things for. */
export const BOULDER_JOB = 'isolde-boulder', PRACTICE_JOB = 'fen-targets';
/** A target that stays down: not a count of steps. */
export const FOR_GOOD = -1;

export interface PrimerState {
  /** Each of TARGETS: 0 while it stands, the steps until it springs up again, or FOR_GOOD. */
  down: number[];
  /** A shape he has just learned and not cast yet, and the day he learned it: its button is pointed out until he has, or that day ends. */
  fresh: { shape: ShapeId; day: number } | null;
}
export const newPrimer = (): PrimerState => ({ down: TARGETS.map(() => 0), fresh: null });

/** How many earth spells the boulder has taken, or null while there is no boulder: it stands from the morning Isolde wants it gone until it is, or she has seen to it herself. */
export function boulderHits(world: World): number | null {
  const st = world.requests.byId[BOULDER_JOB];
  return st?.status === 'open' ? Math.min(BOULDER_BREAKS - 1, st.counts[0] ?? 0) : null;
}

/** Are Old Fen's targets out? From when he has asked, and for the rest of the day once they are all down. */
export function practiceOut(world: World): boolean {
  const st = world.requests.byId[PRACTICE_JOB];
  return st !== undefined && st.taken && (st.status === 'open' || (st.status === 'done' && st.ended === world.time.day));
}
