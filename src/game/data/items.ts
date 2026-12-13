// Everything that can be in the bag. Every row carries a buy and a sell price because the store sells basics and
// buys what was gathered. Rows, prices and descriptions are placeholders; the icons are the ones the UI kit has.
import type { Effect } from '../effects';

export interface ItemRow {
  id: string;
  name: string;
  /** UI kit sprite name. */
  icon: string;
  /** A line or two for the bag screen. */
  about: string;
  /** What the store charges, or null if it does not sell it. */
  buy: number | null;
  /** What the store pays for it. */
  sell: number;
  /** What using it lands on the mage or on a villager it is given to. Mana effects are not in the pipeline yet. */
  use?: Effect[];
}

export const ITEMS: ItemRow[] = [
  { id: 'herb', about: 'A leafy green herb from the forest clearings. Grows back in a couple of days.', name: 'Herb', icon: 'icon_herb', buy: null, sell: 4 },
  { id: 'shroom', about: 'A red-capped forest mushroom. They like the shade under the trees.', name: 'Redcap', icon: 'icon_shroom', buy: null, sell: 5 },
  { id: 'ore', about: 'A lump of rock with metal in it.', name: 'Ore', icon: 'icon_ore', buy: null, sell: 8 },
  { id: 'firewood', about: 'A bundle of dry sticks from the forest floor. It will burn where damp logs will not.', name: 'Firewood', icon: 'icon_firewood', buy: null, sell: 3 },
  { id: 'thorn', about: 'A long, hard thorn shed by a beaten Bramble Imp. Tougher than a nail.', name: 'Imp thorn', icon: 'icon_thorn', buy: 12, sell: 6 },
  { id: 'turnip', about: 'A fat turnip from Tobin\'s field. Eating it restores a little health.', name: 'Turnip', icon: 'icon_turnip', buy: null, sell: 4, use: [{ tag: 'heal', heal: 5 }] },
  { id: 'fish', about: 'A small fresh fish. A cat would follow it anywhere.', name: 'Fish', icon: 'icon_fish', buy: 6, sell: 3, use: [{ tag: 'heal', heal: 5 }] },
  { id: 'stew', about: 'A bowl of Maren\'s stew, still hot. Eating it restores a good deal of health.', name: 'Hot stew', icon: 'icon_stew', buy: null, sell: 8, use: [{ tag: 'heal', heal: 25 }] },
  { id: 'bread', about: 'A fresh loaf. Eating it restores a little health.', name: 'Bread', icon: 'icon_bread', buy: 10, sell: 5, use: [{ tag: 'heal', heal: 10 }] },
  { id: 'potion-red', about: 'A brewed potion that restores a lot of health.', name: 'Healing potion', icon: 'icon_potion_red', buy: null, sell: 20, use: [{ tag: 'heal', heal: 40 }] },
  { id: 'potion-blue', about: 'A brewed potion that restores mana.', name: 'Mana potion', icon: 'icon_potion_blue', buy: null, sell: 20 },
];
