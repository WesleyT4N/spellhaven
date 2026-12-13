// Everything that can be in the bag. Every row carries a buy and a sell price because the store sells basics and
// buys what was gathered. Rows and prices are placeholders; the icons are the ones the UI kit has.
import type { Effect } from '../effects';

export interface ItemRow {
  id: string;
  name: string;
  /** UI kit sprite name. */
  icon: string;
  /** What the store charges, or null if it does not sell it. */
  buy: number | null;
  /** What the store pays for it. */
  sell: number;
  /** What using it lands on the mage or on a villager it is given to. Mana effects are not in the pipeline yet. */
  use?: Effect[];
}

export const ITEMS: ItemRow[] = [
  { id: 'herb', name: 'Herb', icon: 'icon_herb', buy: null, sell: 4 },
  { id: 'shroom', name: 'Mushroom', icon: 'icon_shroom', buy: null, sell: 5 },
  { id: 'ore', name: 'Ore', icon: 'icon_ore', buy: null, sell: 8 },
  { id: 'bread', name: 'Bread', icon: 'icon_bread', buy: 10, sell: 5, use: [{ tag: 'heal', heal: 10 }] },
  { id: 'potion-red', name: 'Healing potion', icon: 'icon_potion_red', buy: null, sell: 20, use: [{ tag: 'heal', heal: 40 }] },
  { id: 'potion-blue', name: 'Mana potion', icon: 'icon_potion_blue', buy: null, sell: 20 },
];
