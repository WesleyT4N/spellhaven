// What the queen adds to the game's tables: her row, her hall, and how much of a hit gets past her guard.
import type { FeatureContent } from '../kinds';
import { doorShut, guardShare } from './rules/reading';
import { HALL, hallOpen, hallShut } from './rules/hall';
import { QUEEN_ROW } from './rules/tables';

export const queenContent: FeatureContent = {
  monsters: [QUEEN_ROW],
  under: [HALL],
  areas: { [HALL]: hallOpen },
  areaIn: { [HALL]: world => (doorShut(world) ? hallShut : hallOpen) },
  takes: guardShare,
  // nobody passes out in the middle of the duel
  holdsClock: doorShut,
};
