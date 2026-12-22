// What raising the tower adds to the game's tables: the heart a raid's leader drops, and what stands round the tower and in
// its ruined room. (The deepstone is the mine's: features/mine/rules/tables.ts.)
import type { FeatureContent } from '../kinds';
import { raisingStands } from './rules/stands';
import { RAISING_ITEMS } from './rules/tables';

export const raisingContent: FeatureContent = { items: RAISING_ITEMS, stands: raisingStands };
