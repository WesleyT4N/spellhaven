// What the growing town adds to the game's tables: the town and the tower's hill as far as they have grown, what its
// people are called, what the store has as it grows, what its finished buildings do for the mage, and what the interact key does at its props.
import type { FeatureContent } from '../kinds';
import { bathedRegen, temperTimes, wardShare } from './rules/boons';
import { hillHere, townHere } from './rules/grown';
import { shelf } from './rules/levels';
import { NEWCOMERS, TOWN_ITEMS } from './rules/tables';

export const growingContent: FeatureContent = {
  items: TOWN_ITEMS,
  shelf: world => shelf(world.town),
  areaIn: { town: townHere, hill: hillHere },
  names: Object.fromEntries(NEWCOMERS.map(n => [n.id, n.name])),
  dealt: temperTimes,
  taken: wardShare,
  manaSteps: bathedRegen,
};
