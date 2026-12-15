// The trees a wind spell can cut. A tree on a map is a Prop whose `tree` names a row here (see ../timber.ts for the
// rule). Decided: any tree in the forest can be cut, the plain wind spell takes three casts and the same rune twice
// takes one, and a felled tree gives Wood. How much wood, and how long a tree takes to grow back, are placeholders.
export interface TreeRow {
  id: string;
  name: string;
  /** Cuts it takes before it falls. Each wind effect that lands on it takes off its `cut` (effects.ts). */
  toughness: number;
  /** The item id (items.ts) felling it gives, and how many: a whole number from min to max. */
  item: string;
  min: number; max: number;
  /** Days until it stands again: felled on day 3 with 3 here, it is back on the morning of day 6. */
  regrowDays: number;
  /** Its layout file under assets/: the clips it plays as it is cut and comes down, and its stump (see scripts/treeart.py). */
  art: string;
}

export const TREES: TreeRow[] = [
  { id: 'oak', name: 'Oak', toughness: 3, item: 'wood', min: 2, max: 3, regrowDays: 3, art: 'props/trees/oak.json' },
  { id: 'pine', name: 'Pine', toughness: 3, item: 'wood', min: 2, max: 3, regrowDays: 3, art: 'props/trees/pine.json' },
];

export function treeRow(id: string): TreeRow {
  const row = TREES.find(t => t.id === id);
  if (!row) throw new Error(`no tree "${id}"`);
  return row;
}
