// The props and stages the request tables share: the week's requests and daily jobs (requests.ts) and what villagers
// ask because of something that happened (asks.ts). The props themselves are placed in ../areas/town.ts and forest.ts.
import type { Target } from '../effects';

export const prop = (id: string): Target => ({ kind: 'prop', id });
export const actor = (id: string): Target => ({ kind: 'actor', id });

/** Tobin's six plots. Stage 1 is watered. */
export const PLOTS = [1, 2, 3, 4, 5, 6].map(n => `plot-${n}`);
/** The hay bales at Tobin's farm (areas/town.ts) and the brambles on the forest path (areas/forest.ts), which catch fire. */
export const HAY = [1, 2, 3].map(n => `hay-${n}`);
export const BRAMBLES = [1, 2, 3, 4].map(n => `brambles-${n}`);
/** A bramble patch's stage once it has burned away. */
export const BURNED = 1;
/** The washing line's stages: damp, and once fire has scorched Maren's washing (areas/town.ts). */
export const DAMP = 1, SCORCHED = 2;
/** The boulder on Isolde's doorstep, and how many earth spells break it. It stands there only while her request is open (features/primer). */
export const BOULDER = 'boulder', BOULDER_BREAKS = 2;
/** Old Fen's targets, and the deeds of hitting them as he asks: the far one, and the middle one of the three close together. */
export const TARGET_BOLT = 'target-bolt', TARGET_SPRAY = 'target-spray';
/** The cabbages' stage once fire has burnt them. */
export const BURNT = 2;
