// How far the way down is, for the maps, the game's tables and the scenes: plain readers that import no system, so the
// tables they are read by can load first.
import type { World } from '../../../game/world';
import { SEAL_MENDED } from './tables';

export interface DescentState {
  /** He has been told that the light reaches the seal. */
  told: boolean;
  /** The seal is open, for good. */
  open: boolean;
  /** Steps until the dust of its opening has settled and the stair under it can be taken. */
  settles: number;
}

export const newDescent = (): DescentState => ({ told: false, open: false, settles: 0 });

/** The light on the spire reaches her mended seal, which waits to be opened. */
export const wayShines = (world: World): boolean => world.floors.light && !world.descent.open && world.story.done.includes(SEAL_MENDED);
