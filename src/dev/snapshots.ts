// Snapshots: prepared moments of the game a preview page can open in, so that looking at a change does not
// begin with a new game. A snapshot is not a stored file. It is a recipe: a jump point of the first week
// (jumps.ts, the week as the test player plays it) and a few lines of the dev script (script.ts) run on it.
// Every build plays the recipes through the rules being built, so a snapshot is always a state those rules
// accept, whatever has changed since it was written. tests/snapshots.ts checks every one of them.
// A change that wants its own moment adds a recipe here and names it when its preview is built.
// Pure: it runs in Node.
import { FEATURE_RECIPES } from '../features/tools';
import { loadSave, saveText } from '../game/save';
import type { World } from '../game/world';
import { must } from '../must';
import { jumpWorld, type Jump } from './jumps';
import { play } from './script';

export interface Recipe {
  /** Its name in a link and a build: lower case words joined by dashes. */
  id: string;
  /** What the menu calls it. */
  label: string;
  /** The jump point it starts from (jumps.ts): `arrived`, `day-3`, `day-7-evening` ... */
  from: string;
  /** Dev script run on that point's World (script.ts): edits, and presses and waits played through the rules. */
  script: string;
}

/** The recipes, in the menu's order. */
export const RECIPES: Recipe[] = [
  { id: 'town-morning', label: 'Town: a free morning', from: 'day-2', script: 'area town' },
  { id: 'forest', label: 'Forest: gathering', from: 'day-3', script: 'area forest' },
  { id: 'beach', label: 'Beach: low tide', from: 'day-3', script: 'area beach' },
  ...FEATURE_RECIPES, // the features' own (src/features/): the mine's two and the trail's
  { id: 'meadow', label: 'Fire and water: the farm', from: 'day-2', script: 'area town; teach; regrow; job tobin-plots; clock 10:00; tp 15 16.8; face w; mana 100' },
  { id: 'wildfire', label: 'Fire and water: the forest', from: 'day-3', script: 'area forest; teach; regrow; clock 13:00; tp 27.6 11.8; face e; mana 100' },
  { id: 'raid-meadow', label: 'Fire and water: a raid', from: 'day-7-evening', script: 'area town; teach; regrow; clock 20:56; tp 38.4 14.6; face e; mana 100' },
  { id: 'raid-eve', label: 'Raid: the evening before', from: 'day-7-evening', script: 'area town' },
  { id: 'raid-night', label: 'Raid: the bell rings', from: 'day-7-evening', script: 'area town; clock 20:58' },
  { id: 'raid-domes', label: 'Raid: barrier domes', from: 'day-7-evening', script: 'area town; give barrier 2; tp 33 16; clock 20:50' },
  // the growing town: a load of stone to give to a home at once, and gold for the tower's first repairs; then the same
  // town a good deal later, with the first newcomer's building up, and with both
  { id: 'growing-town', label: 'Growing town: the first stones', from: 'day-2', script: 'grow; build farmhouse stone; jobs 2; gold 400; give firewood 12; give ore 12; give thorn 8; give shroom 6; area town; tp 26.6 18.3; face n' },
  { id: 'growing-bath', label: 'Growing town: with a bathhouse', from: 'day-5', script: 'grow; build inn stone; build farmhouse stone; build smithy stone; jobs 2; build bathhouse stone; build waygate 0; upgrade pot; unwild fallen; unwild door-weeds; unwild briars; gold 300; give ore 12; area town; tp 36.2 19.4; face e' },
  { id: 'growing-gate', label: 'Growing town: bath and gate', from: 'day-5', script: 'grow; build inn stone; build farmhouse stone; build smithy stone; build cottage stone; build bathhouse stone; build waygate stone; unwild; gold 300; give ore 12; area town; tp 43 18.6; face n' },
  { id: 'tower-rich', label: 'Tower: stocked up', from: 'day-8', script: 'gold 500; give wood 20; give stone 20' },
  { id: 'looks', label: 'Town: late sun', from: 'day-2', script: 'area town; tp 25 19; clock 17:10' },
  { id: 'gossip', label: 'Town: news going round', from: 'day-2', script: 'area forest; wait 2; recall beat bramble-imp 2; recall felled; area town; tp 22.5 15.5; face n; clock 8:00; wait 2' },
];

export interface Snapshot {
  id: string;
  label: string;
  /** The World at that moment, as save text (game/save.ts). */
  save: string;
}

/** Play one recipe on its jump point. Throws, naming the recipe, if its point is missing or its script fails. */
export function makeSnapshot(recipe: Recipe, jumps: Jump[]): Snapshot {
  const from = jumps.find(j => j.id === recipe.from);
  if (!from) throw new Error(`the snapshot ${recipe.id} starts from "${recipe.from}", which is not a jump point`);
  const world = jumpWorld(from);
  try { play(world, recipe.script); } catch (e) { throw new Error(`the snapshot ${recipe.id}: ${e instanceof Error ? e.message : String(e)}`); }
  return { id: recipe.id, label: recipe.label, save: saveText(world) };
}

/** Every recipe played, in order. */
export const makeSnapshots = (jumps: Jump[], recipes: Recipe[] = RECIPES): Snapshot[] => recipes.map(r => makeSnapshot(r, jumps));

/** A snapshot's World, ready to play. Each call gives a World of its own. */
export function snapshotWorld(snapshot: Snapshot): World {
  return must(loadSave(snapshot.save), `the snapshot ${snapshot.id}, loaded`);
}

/**
 * The snapshot a page's link asks for: `#snapshot-raid-eve`. Null if the link names none. A claude.ai page is
 * handed only a plain name after the #, of letters, digits and dashes, so that is the form; `#snapshot=raid-eve`
 * reads the same for a page opened anywhere else.
 */
export function snapshotInLink(hash: string): string | null {
  const m = /(?:^#|&)snapshot[-=]([a-z0-9-]+)/.exec(hash);
  return m?.[1] ?? null;
}
