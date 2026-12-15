// What grows at a gathering spot. Stream D owns this table. A spot on a map is a Prop whose `plant` names a row
// here (see ../bag.ts for the rule). What grows in the forest and on the beach is still open in the design: the rows, how many
// each gives and how long they take to grow back are placeholders.
export interface PlantRow {
  id: string;
  name: string;
  /** The item id (items.ts) picking it gives, and how many: a whole number from min to max. */
  item: string;
  min: number; max: number;
  /** Days until it can be picked again: picked on day 3 with 2 here, it is back on the morning of day 5. */
  regrowDays: number;
  /** Paths under assets/: how it looks when it can be picked, and while it grows back. Both 32 by 32. */
  sprite: string;
  picked: string;
}

export const PLANTS: PlantRow[] = [
  { id: 'herb-patch', name: 'Herb patch', item: 'herb', min: 1, max: 2, regrowDays: 2, sprite: 'plants/herb.png', picked: 'plants/herb-picked.png' },
  { id: 'shroom-ring', name: 'Redcap cluster', item: 'shroom', min: 1, max: 1, regrowDays: 3, sprite: 'plants/shroom.png', picked: 'plants/shroom-picked.png' },
  { id: 'deadwood', name: 'Fallen branches', item: 'firewood', min: 1, max: 2, regrowDays: 2, sprite: 'plants/deadwood.png', picked: 'plants/deadwood-picked.png' },
  // the beach (areas/beach.ts). Placeholders too: shells are only for selling, the salt is the store's Moon salt
  { id: 'shell-bed', name: 'Seashells', item: 'shell', min: 1, max: 2, regrowDays: 2, sprite: 'plants/shell.png', picked: 'plants/shell-picked.png' },
  { id: 'salt-rock', name: 'Salt crust', item: 'salt', min: 1, max: 1, regrowDays: 3, sprite: 'plants/salt.png', picked: 'plants/salt-picked.png' },
  { id: 'driftwood', name: 'Driftwood', item: 'firewood', min: 1, max: 2, regrowDays: 2, sprite: 'plants/driftwood.png', picked: 'plants/driftwood-picked.png' },
];

export function plantRow(id: string): PlantRow {
  const row = PLANTS.find(p => p.id === id);
  if (!row) throw new Error(`no plant "${id}"`);
  return row;
}
