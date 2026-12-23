// The numbers of the queen's attack. Decided by Wes (2026-12-22): the town is never in danger while the player fights her, so the
// attack is only for show. Every number here is a placeholder of Claude's.
import { STEP_HZ } from '../../../game/clock';

/** The morning after, the shield goes down as he comes this near to the middle of it, in pixels: right at its edge, from where he can see the inn's door. */
export const NEAR = 180;
/** Or by itself at this hour, if he has not come by. */
export const WAITS_UNTIL = 10 * 60;
/** Steps before the first of them comes out, and from one to the next. */
export const FIRST_OUT = STEP_HZ, APART = Math.round(0.7 * STEP_HZ);
/** The queen's hall (features/queen/), and where he comes out of the mountain: before the old stair on it (features/descent/). */
export const HALL = 'hall', OUTSIDE = 'mountain', STAIR = 'old-hatch';
