// What the mine adds to the game's tables: its monsters and items (rules/tables.ts), the mountain it is under, and its
// floors.
import type { FeatureContent } from '../kinds';
import { MINE, mineFloor, mineHere } from './rules/floor';
import { MOUNTAIN, mountain, mountainWithLift } from './rules/mountain';
import { MINE_ITEMS, MINE_MONSTERS } from './rules/tables';

export const mineContent: FeatureContent = {
  monsters: MINE_MONSTERS,
  items: MINE_ITEMS,
  under: ['mine'],
  areas: {
    [MOUNTAIN]: mountain,
    // the floors are made from a seed as the mage goes down (`mineHere`): this is the first floor as the seed 1 lays it
    // out, for anything that reads the mine without a World
    [MINE]: mineFloor(1, 1).area,
  },
  areaIn: {
    [MINE]: mineHere,
    // the lift has a way in once he has reached a lift stop
    [MOUNTAIN]: world => (world.mine.lift > 0 ? mountainWithLift : mountain),
  },
};
