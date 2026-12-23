// What the way down adds to the game's maps: the old stair on the mine's fifth floor and on the mountain.
import type { FeatureContent } from '../kinds';
import { descentStands } from './rules/stair';

export const descentContent: FeatureContent = { stands: descentStands };
