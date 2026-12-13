// Everything that can be in the bag. Every row carries a buy and a sell price because the store sells basics and
// buys what was gathered (decided). Rows, prices, amounts and descriptions are placeholders.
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
  /** What eating or drinking it lands on the mage. An item with none cannot be used. */
  use?: Effect[];
  /** How it is used, for the sound it makes: food is eaten, a potion is drunk. */
  consume?: 'eat' | 'drink';
}

export const ITEMS: ItemRow[] = [
  { id: 'herb', about: 'A leafy green herb from the forest clearings. Grows back in a couple of days.', name: 'Herb', icon: 'icon_herb', buy: null, sell: 4 },
  { id: 'shroom', about: 'A red-capped forest mushroom. They like the shade under the trees.', name: 'Redcap', icon: 'icon_shroom', buy: null, sell: 5 },
  { id: 'ore', about: 'A lump of rock with metal in it.', name: 'Ore', icon: 'icon_ore', buy: null, sell: 8 },
  { id: 'honey', about: 'A jar of meadow honey. Healing potions are brewed with it.', name: 'Honey', icon: 'icon_honey', buy: 6, sell: 3 },
  { id: 'salt', about: 'Pale salt that glitters a little in the dark. Mana potions are brewed with it.', name: 'Moon salt', icon: 'icon_salt', buy: 6, sell: 3 },
  { id: 'bread', about: 'A fresh loaf. Eating it restores a little health and mana.', name: 'Bread', icon: 'icon_bread', buy: 8, sell: 4,
    consume: 'eat', use: [{ tag: 'heal', heal: 12, mana: 12 }] },
  { id: 'pie', about: 'A berry pie, still warm. Eating it restores a good deal of health and mana.', name: 'Berry pie', icon: 'icon_pie', buy: 18, sell: 9,
    consume: 'eat', use: [{ tag: 'heal', heal: 25, mana: 30 }] },
  { id: 'firewood', about: 'A bundle of dry sticks from the forest floor. It will burn where damp logs will not.', name: 'Firewood', icon: 'icon_firewood', buy: null, sell: 3 },
  { id: 'thorn', about: 'A long, hard thorn shed by a beaten Bramble Imp. Tougher than a nail.', name: 'Imp thorn', icon: 'icon_thorn', buy: 12, sell: 6 },
  { id: 'turnip', about: 'A fat turnip from Tobin\'s field. Eating it restores a little health.', name: 'Turnip', icon: 'icon_turnip', buy: null, sell: 4, consume: 'eat', use: [{ tag: 'heal', heal: 5 }] },
  { id: 'fish', about: 'A small fresh fish. A cat would follow it anywhere.', name: 'Fish', icon: 'icon_fish', buy: 6, sell: 3, consume: 'eat', use: [{ tag: 'heal', heal: 5 }] },
  { id: 'stew', about: 'A bowl of Maren\'s stew, still hot. Eating it restores a good deal of health.', name: 'Hot stew', icon: 'icon_stew', buy: null, sell: 8, consume: 'eat', use: [{ tag: 'heal', heal: 25 }] },
  { id: 'potion-red', about: 'A brewed potion that restores a lot of health.', name: 'Healing potion', icon: 'icon_potion_red', buy: null, sell: 20,
    consume: 'drink', use: [{ tag: 'heal', heal: 50 }] },
  { id: 'potion-blue', about: 'A brewed potion that restores a lot of mana.', name: 'Mana potion', icon: 'icon_potion_blue', buy: null, sell: 20,
    consume: 'drink', use: [{ tag: 'heal', mana: 60 }] },
];

export const itemRow = (id: string): ItemRow | undefined => ITEMS.find(i => i.id === id);
