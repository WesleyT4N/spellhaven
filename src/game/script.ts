// The script: every line a villager says, every story card, goal, request note and spell hint, and the labels of
// the naming screen and the end-of-week page. None of that is written in the code (names of things and the menus'
// labels still are). It lives in script/script.json, one entry per id, each a list of lines, and is edited there
// by hand or in the script editor page (scripts/scriptsync.ts carries it to the editor and back; docs/SCRIPT.md
// says how). The tables in data/ say what exists and how it behaves; this file hands them their words.
//
// What each entry is for, who says it and how long a line may be is worked out from the tables in
// ../dev/scriptCatalogue.ts, which the tests check the file against.
import raw from '../../script/script.json';

const SCRIPT: Record<string, readonly string[]> = raw;

/** Every line of an entry: the pages of a card or a speech, or the lines a villager goes round. Throws if the script has no such entry. */
export function lines(id: string): string[] {
  const entry = SCRIPT[id];
  if (!entry) throw new Error(`the script has no entry "${id}" (script/script.json)`);
  return [...entry];
}

/** An entry that is one line. Throws if it is missing or empty. */
export function line(id: string): string {
  const entry = lines(id);
  const first = entry[0];
  if (first === undefined) throw new Error(`the script's entry "${id}" is empty (script/script.json)`);
  return first;
}

/** An entry that may be left empty or left out (a hint that is not always needed): its line, or undefined. */
export const maybe = (id: string): string | undefined => SCRIPT[id]?.[0];

/** The ids of every entry in the script file. */
export const scriptIds = (): string[] => Object.keys(SCRIPT);

/** Fill in a line's words in braces: `fill('{n} of {of}', { n: 2, of: 5 })`. A word with no value is left as it is. */
export const fill = (text: string, values: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));

/** Put the town's name wherever a line says `{town}`. */
export const withTown = (text: string, town: string): string => fill(text, { town });
