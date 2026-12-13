// What can be brewed. Stream H owns this table and fills the rows. Foundations only fixes the shape.
// Decided: a brew is ready a few game hours after it starts.
export interface RecipeRow {
  id: string;
  /** The item it makes (items.ts). */
  makes: string;
  ingredients: Array<{ item: string; count: number }>;
  /** Game minutes from starting the brew to it being ready. */
  brewMinutes: number;
}

export const RECIPES: RecipeRow[] = [];
