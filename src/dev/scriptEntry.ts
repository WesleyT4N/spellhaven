// What an entry of the script is (scriptCatalogue.ts lists them; a feature's own are in its dev tools). Pure: it runs in Node.

export interface ScriptEntry {
  /** The entry's key in script/script.json. */
  id: string;
  /** Where the editor files it: a section (Story, Villagers ...) and a group inside it (a villager, a request). */
  section: string;
  group: string;
  /** What this entry is, in a few words. */
  label: string;
  /** Who says it, if somebody does. */
  who?: string;
  /** When the player reads it, and anything to know when writing it. */
  note: string;
  /** The most characters one line may have, so it fits where it is drawn. */
  max: number;
  /** The fewest and the most lines it may have: pages of a speech, or lines a villager goes round. */
  min: number; most: number;
  /** Words in braces or square brackets the game fills in, which this entry may use. */
  tokens: string[];
}

/** An entry as written down: one line and nothing to fill in, unless it says otherwise. */
export type EntryRow = Omit<ScriptEntry, 'min' | 'most' | 'tokens'> & Partial<Pick<ScriptEntry, 'min' | 'most' | 'tokens'>>;
export const entryOf = (e: EntryRow): ScriptEntry => ({ min: 1, most: 1, tokens: [], ...e });

/** The most letters of a remark over somebody's head: short, so it fits on two lines there. */
export const REMARK = 48;
