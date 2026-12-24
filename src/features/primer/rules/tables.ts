// The casting lessons as tables: the boulder on Isolde's doorstep and Old Fen's practice ground. Which villager teaches what is
// the story's (game/data/story.ts, LESSONS) and what each asks for the request table's (game/data/requests.ts).
// Decided by Wes (2026-12-23): all four elements on the first day, and the shapes at a target practice of Old Fen's, with a
// target for each. The places and the numbers are placeholders of Claude's.
import { TILE } from '../../../game/area';
import { STEP_HZ } from '../../../game/clock';
import { BOULDER, TARGET_BOLT, TARGET_SPRAY } from '../../../game/data/requestProps';
import type { ShapeId } from '../../../game/data/spells';

/** The game's town (game/areas/town.ts), where every lesson is. */
export const TOWN = 'town';
const spot = (tx: number, ty: number): { x: number; y: number } => ({ x: Math.round(tx * TILE), y: Math.round(ty * TILE) });

/** The boulder: before the smithy's door, a step to the side so that nobody is shut in or out by it. */
export const BOULDER_PROP = { id: BOULDER, ...spot(37.6, 12.3), w: 48, h: 47, foot: { x: 24, y: 41 }, solid: { halfW: 19, up: 15, down: 3 }, hit: { halfW: 22, up: 24, down: 6 } } as const;
export const BOULDER_LOOK = 'props/boulder.png', BOULDER_CRACKED = 'props/boulder-cracked.png';

export interface TargetRow {
  id: string;
  /** The shape it is there to teach. */
  shape: ShapeId;
  x: number; y: number;
}
/** The middle of the three dummies: they stand so close that one spray lands on them all, and one bolt on only one. */
const DUMMIES = spot(26.9, 21.1), DUMMY_GAP = 27;
/** Old Fen's targets on the lawn south-east of the square, clear of the tall grass that burns, one above its ledge and the others under it: a straw one far off across the grass, for a bolt, and three dummies in a row, for a spray. */
export const TARGETS: readonly TargetRow[] = [
  { id: TARGET_BOLT, shape: 'bolt', ...spot(31.4, 18.3) },
  { id: `${TARGET_SPRAY}-w`, shape: 'spray', x: DUMMIES.x - DUMMY_GAP, y: DUMMIES.y },
  { id: TARGET_SPRAY, shape: 'spray', ...DUMMIES },
  { id: `${TARGET_SPRAY}-e`, shape: 'spray', x: DUMMIES.x + DUMMY_GAP, y: DUMMIES.y },
];
/** How the two kinds look standing and knocked down. Down, a target blocks nothing and no spell lands on it. */
export const TARGET_LOOKS = {
  bolt: { up: 'props/target.png', down: 'props/target-hit.png', w: 48, h: 62, foot: { x: 24, y: 58 }, solid: { halfW: 16, up: 8, down: 2 }, hit: { halfW: 20, up: 16, down: 8 } },
  spray: { up: 'props/dummy.png', down: 'props/dummy-down.png', w: 32, h: 40, foot: { x: 16, y: 37 }, solid: { halfW: 7, up: 5, down: 2 }, hit: { halfW: 9, up: 10, down: 6 } },
} as const;
/** Steps a dummy hit alone lies before it springs up again. */
export const UP_AFTER = Math.round(1.4 * STEP_HZ);

/** How near he must be to what a lesson is about before the buttons are pointed out, in pixels. */
export const COACH_NEAR = 210;
