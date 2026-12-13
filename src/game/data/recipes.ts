// What can be brewed at the alchemy bench. Stream H owns this table.
// Decided: a brew is ready a few game hours after it starts. Which potions, what goes into them and how many
// hours are placeholders.
export interface RecipeRow {
  id: string;
  /** The item it makes (items.ts). */
  makes: string;
  ingredients: Array<{ item: string; count: number }>;
  /** Game minutes from starting the brew to it being ready. */
  brewMinutes: number;
}

export const RECIPES: RecipeRow[] = [
  { id: 'healing', makes: 'potion-red', ingredients: [{ item: 'herb', count: 2 }, { item: 'honey', count: 1 }], brewMinutes: 180 },
  { id: 'mana', makes: 'potion-blue', ingredients: [{ item: 'shroom', count: 2 }, { item: 'salt', count: 1 }], brewMinutes: 180 },
];

export const recipeRow = (id: string): RecipeRow | undefined => RECIPES.find(r => r.id === id);
