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
  /**
   * What holding it on the hotbar lets the action key do: the staff casts, a defense (a row of data/wards.ts with
   * the same id) is set down. A seed ('sow') can be held to choose which crop the interact key sows (garden.ts);
   * the action key does nothing with it. Food and potions need no mark: holding one eats or drinks it.
   */
  hold?: 'staff' | 'place' | 'sow';
  /** The store will not take it. */
  keep?: boolean;
}

/** The mage's staff: the item he holds to press runes and cast. He starts with it. */
export const STAFF = 'staff';

export const ITEMS: ItemRow[] = [
  { id: STAFF, about: 'Your staff. Hold it to press runes and cast spells.', name: 'Staff', icon: 'icon_staff', buy: null, sell: 0, hold: 'staff', keep: true },
  { id: 'herb', about: 'A leafy green herb from the forest clearings. Grows back in a couple of days.', name: 'Herb', icon: 'icon_herb', buy: null, sell: 4 },
  { id: 'shroom', about: 'A red-capped forest mushroom. They like the shade under the trees.', name: 'Redcap', icon: 'icon_shroom', buy: null, sell: 5 },
  { id: 'ore', about: 'A lump of rock with metal in it, from an ore vein in the mine or a beaten Lantern Shade. Frost wards are grown from it.', name: 'Ore', icon: 'icon_ore', buy: null, sell: 8 },
  { id: 'stone', about: 'A chunk of grey rock broken off a boulder in the mine with an earth spell.', name: 'Stone', icon: 'icon_stone', buy: null, sell: 2 },
  { id: 'crystal', about: 'A pale blue crystal from deep in the mine. It hums faintly when held.', name: 'Cave crystal', icon: 'icon_crystal', buy: null, sell: 15 },
  { id: 'honey', about: 'A jar of meadow honey. Healing potions are brewed with it.', name: 'Honey', icon: 'icon_honey', buy: 6, sell: 3 },
  { id: 'salt', about: 'Pale salt that glitters a little in the dark. Mana potions are brewed with it.', name: 'Moon salt', icon: 'icon_salt', buy: 6, sell: 3 },
  { id: 'bread', about: 'A fresh loaf. Eating it restores a little health and mana.', name: 'Bread', icon: 'icon_bread', buy: 8, sell: 4,
    consume: 'eat', use: [{ tag: 'heal', heal: 12, mana: 12 }] },
  { id: 'pie', about: 'A berry pie, still warm. Eating it restores a good deal of health and mana.', name: 'Berry pie', icon: 'icon_pie', buy: 18, sell: 9,
    consume: 'eat', use: [{ tag: 'heal', heal: 25, mana: 30 }] },
  { id: 'wood', about: 'A length of timber from a tree felled with a wind spell. Good for building.', name: 'Wood', icon: 'icon_wood', buy: null, sell: 4 },
  { id: 'firewood', about: 'A bundle of dry sticks from the forest floor. It will burn where damp logs will not.', name: 'Firewood', icon: 'icon_firewood', buy: 6, sell: 3 },
  { id: 'shell', about: 'A pretty seashell from the beach south of town. The store pays well for them.', name: 'Seashell', icon: 'icon_shell', buy: null, sell: 7 },
  { id: 'thorn', about: 'A long, hard thorn shed by a beaten Bramble Imp. Tougher than a nail.', name: 'Imp thorn', icon: 'icon_thorn', buy: 12, sell: 6 },
  { id: 'turnip', about: 'A fat turnip from Tobin\'s field. Eating it restores a little health.', name: 'Turnip', icon: 'icon_turnip', buy: null, sell: 4, consume: 'eat', use: [{ tag: 'heal', heal: 5 }] },
  { id: 'fish', about: 'A small fresh fish. A cat would follow it anywhere.', name: 'Fish', icon: 'icon_fish', buy: 6, sell: 3, consume: 'eat', use: [{ tag: 'heal', heal: 5 }] },
  { id: 'stew', about: 'A bowl of Maren\'s stew, still hot. Eating it restores a good deal of health.', name: 'Hot stew', icon: 'icon_stew', buy: 16, sell: 8, consume: 'eat', use: [{ tag: 'heal', heal: 25 }] },
  { id: 'potion-red', about: 'A brewed potion that restores a lot of health.', name: 'Healing potion', icon: 'icon_potion_red', buy: null, sell: 20,
    consume: 'drink', use: [{ tag: 'heal', heal: 50 }] },
  { id: 'potion-blue', about: 'A brewed potion that restores a lot of mana.', name: 'Mana potion', icon: 'icon_potion_blue', buy: null, sell: 20,
    consume: 'drink', use: [{ tag: 'heal', mana: 60 }] },
  // seeds for the garden (data/crops.ts): sown in a plot made with an earth spell
  { id: 'herb-seed', about: 'Herb seeds. Sow them in a plot made with an earth spell by your tower. Water daily.', name: 'Herb seeds', icon: 'icon_seed_herb', buy: 3, sell: 1, hold: 'sow' },
  { id: 'shroom-spore', about: 'Redcap spores. Sow them in a plot made with an earth spell by your tower. Water daily.', name: 'Redcap spores', icon: 'icon_seed_shroom', buy: 4, sell: 2, hold: 'sow' },
  // the three defenses (data/wards.ts, same ids): made on the bag's Craft tab, held on the hotbar and set down in the town
  { id: 'trap', about: 'A rune that bursts into flame under the first monster to step on it. Hold it and set it down in the town.', name: 'Ember trap', icon: 'icon_ward_trap', buy: null, sell: 6, hold: 'place' },
  { id: 'ward', about: 'A crystal that slows every monster near it. Hold it and set it down in the town.', name: 'Frost ward', icon: 'icon_ward_frost', buy: null, sell: 6, hold: 'place' },
  { id: 'barrier', about: 'A rune ring that rises into a dome of magic on the defense night. Hold it and set it down in the town.', name: 'Barrier dome', icon: 'icon_ward_barrier', buy: null, sell: 6, hold: 'place' },
];

export const itemRow = (id: string): ItemRow | undefined => ITEMS.find(i => i.id === id);
