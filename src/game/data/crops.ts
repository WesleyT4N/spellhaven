// What can be grown in the garden. A crop is sown from a seed item into a plot the mage has made (see ../garden.ts
// for the rules). Which crops there are, what a seed costs (items.ts), how many days each takes and how much it
// gives are placeholders.
export interface CropRow {
  id: string;
  name: string;
  /** The item id (items.ts) that is sown, one per plot. */
  seed: string;
  /** The item id harvesting it gives, and how many: a whole number from min to max. */
  item: string;
  min: number; max: number;
  /** Watered days from sowing until it can be harvested. A day without water is a day it does not grow. */
  growDays: number;
  /** Paths under assets/, one for each day grown: growDays + 1 of them, the first just sown and the last ripe. */
  sprites: string[];
}

export const CROPS: CropRow[] = [
  { id: 'herb', name: 'Herb', seed: 'herb-seed', item: 'herb', min: 2, max: 3, growDays: 2,
    sprites: ['plants/herb-sown.png', 'plants/herb-picked.png', 'plants/herb.png'] },
  { id: 'shroom', name: 'Redcap', seed: 'shroom-spore', item: 'shroom', min: 2, max: 2, growDays: 3,
    sprites: ['plants/shroom-sown.png', 'plants/shroom-picked.png', 'plants/shroom-young.png', 'plants/shroom.png'] },
];

export const cropRow = (id: string): CropRow | undefined => CROPS.find(c => c.id === id);
export const cropOfSeed = (seed: string): CropRow | undefined => CROPS.find(c => c.seed === seed);
