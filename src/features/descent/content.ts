// What the way down adds to the game's maps: its three rooms, as they stand in this World, and the old stair on the mine's fifth floor
// and the mountain.
import type { FeatureContent } from '../kinds';
import { CAMP, campIn, descentStands, GALLERY, galleryIn, ROOMS, STONES_ROOM, stonesIn } from './rules/rooms';

export const descentContent: FeatureContent = {
  areas: ROOMS,
  under: [CAMP, STONES_ROOM, GALLERY],
  areaIn: { [CAMP]: campIn, [STONES_ROOM]: stonesIn, [GALLERY]: galleryIn },
  stands: descentStands,
  // nobody passes out in the middle of the gallery's fight
  holdsClock: world => world.descent.wave > 0,
};
