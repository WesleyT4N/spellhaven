// What can be repaired in the tower. Stream H owns this table. Decided: the MVP has one repair, the alchemy
// bench, and it unlocks brewing. Its cost is a placeholder.
export interface RepairRow {
  id: string;
  name: string;
  /** The prop `use` it is done at. */
  at: string;
  /** What it costs: gold and items from the bag. */
  gold: number;
  items: Array<{ item: string; count: number }>;
  /** The flag it sets in world.progress.unlocks. */
  unlock: string;
  /** A line for the repair screen. */
  about: string;
}

export const REPAIRS: RepairRow[] = [
  { id: 'bench', name: 'Alchemy bench', at: 'bench', gold: 40, items: [{ item: 'herb', count: 3 }, { item: 'shroom', count: 2 }], unlock: 'brewing',
    about: 'The last mage left it to the damp and the spiders. Mended, it could brew potions again.' },
];

export const repairRow = (id: string): RepairRow | undefined => REPAIRS.find(r => r.id === id);
