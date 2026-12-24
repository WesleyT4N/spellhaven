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
import type { TopicId } from './topics';

export interface Recipe {
  /** Its name in a link and a build: lower case words joined by dashes. */
  id: string;
  /** The part of the game it is for: the Jump to menu lists it there (topics.ts). */
  topic: TopicId;
  /** What the menu calls it, under its topic. */
  label: string;
  /** The jump point it starts from (jumps.ts): `arrived`, `day-3`, `day-7-evening` ... */
  from: string;
  /** Dev script run on that point's World (script.ts): edits, and presses and waits played through the rules. */
  script: string;
}

/** The recipes, in the menu's order within each topic. */
export const RECIPES: Recipe[] = [
  { id: 'tower-guide', topic: 'week', label: 'Maren sends Wick to lead you', from: 'first-jobs', script: 'clear; tp 21.3 13.4; face n; wait 2' },
  { id: 'town-morning', topic: 'villagers', label: 'A free morning in town', from: 'day-2', script: 'area town' },
  { id: 'walk-home', topic: 'villagers', label: 'Everyone walks home', from: 'day-2', script: 'area town; clock 17:58; tp 24 17; face s; wait 2' },
  { id: 'forest', topic: 'forest', label: 'Gathering', from: 'day-3', script: 'area forest' },
  { id: 'beach', topic: 'beach', label: 'Low tide', from: 'day-3', script: 'area beach' },
  ...FEATURE_RECIPES, // the features' own (src/features/): the mine's two, the trail's and the growing town's
  { id: 'meadow', topic: 'spells', label: 'Tall grass at the farm', from: 'day-2', script: 'area town; teach; regrow; job tobin-plots; clock 10:00; tp 15 16.8; face w; mana 100' },
  { id: 'wildfire', topic: 'spells', label: 'Wildfire in the forest', from: 'day-3', script: 'area forest; teach; regrow; clock 13:00; tp 27.6 11.8; face e; mana 100' },
  { id: 'mage-moves', topic: 'mage', label: 'Every move', from: 'day-3', script: 'area forest; teach; regrow; clock 10:00; tp 25.5 11.8; face s; mana 100; give bread 9; bar bread 2; hold staff; monster bramble-imp 30.5 11.8' },
  { id: 'raid-ways', topic: 'raids', label: 'Where the monsters will walk', from: 'day-4', script: 'area town; teach; clock 9:00; mana 100; give trap 3; give ward 3; give barrier 4; tp 31 16; face n; wait 2; hold barrier' },
  { id: 'raid-meadow', topic: 'raids', label: 'Through the tall grass', from: 'day-7-evening', script: 'area town; teach; regrow; clock 20:56; tp 38.4 14.6; face e; mana 100' },
  { id: 'raid-day', topic: 'raids', label: 'The morning of a raid day', from: 'day-4', script: 'area town; teach; clock 6:20; tp 20 17; face s; mana 99; wait 2; rune 1; rune 2; wait 2' },
  { id: 'raid-eve', topic: 'raids', label: 'The evening before', from: 'day-7-evening', script: 'area town' },
  { id: 'raid-night', topic: 'raids', label: 'The bell rings', from: 'day-7-evening', script: 'area town; clock 20:58' },
  { id: 'raid-domes', topic: 'raids', label: 'Barrier domes', from: 'day-7-evening', script: 'area town; give barrier 2; tp 33 16; clock 20:50' },
  { id: 'stormglass', topic: 'weather', label: 'The stormglass', from: 'day-6', script: 'floors 3; upgrade pot; wait 2; upgrade crystal; wait 2; upgrade rack; wait 2; upgrade still; wait 2; upgrade door; wait 2; upgrade stormglass; wait 2; area tower-top; tp 4.7 5.6; face n; mana 999; give potion-blue 6; weather clear; forecast clear' },
  { id: 'weather-rain', topic: 'weather', label: 'A rainy morning', from: 'day-6', script: 'area forest; weather rain; forecast fog; clock 9:00' },
  { id: 'raid-storm', topic: 'weather', label: 'A raid in a storm', from: 'day-7-evening', script: 'area town; weather storm; clock 20:50' },
  { id: 'raid-fog', topic: 'weather', label: 'A raid in fog', from: 'day-7-evening', script: 'area town; weather fog; clock 20:50' },
  { id: 'tower-rich', topic: 'tower', label: "Upgrades at the smith's book", from: 'day-8', script: 'gold 900; give wood 20; give stone 20; give ore 20; give firewood 10; give thorn 10; give shroom 6; give crystal 6; area town; tp 33.7 11; face n; clock 9:00' },
  { id: 'furniture', topic: 'tower', label: 'Moving the furniture', from: 'day-3', script: 'area tower; tp 6.2 5; face n' },
  { id: 'request-board', topic: 'villagers', label: 'Notes on the request board', from: 'day-2', script: 'area town; clock 9:00; tp 26.7 12.7; face n' },
  { id: 'jobs', topic: 'villagers', label: 'Jobs from everyone', from: 'day-5', script: 'area town; teach; gold 50; job wick-cat; job tobin-beetles; job maren-hearth; job daily-washing; job daily-trough; job isolde-forge; tp 26.5 12.8; face n; clock 9:00; mana 999' },
  { id: 'reactions', topic: 'spells', label: 'Every shape, on calm monsters', from: 'day-3', script: 'area forest; teach; regrow; clock 11:00; calm; tp 31 11.6; face e; mana 999; give potion-blue 9; monster bramble-imp 33.4 11.6' },
  { id: 'spell-crowd', topic: 'spells', label: 'Spray and ring, in a crowd', from: 'day-3', script: 'unwild; area hill; teach; xp 1000; wait 2; clock 11:00; calm; tp 25 13.4; face e; mana 999; give potion-blue 9; monster capling 26.6 13.4; monster bramble-imp 27.6 12.8; monster capling 27.8 14.1; monster bramble-imp 25.6 11.7; monster capling 23.2 12.6; monster bramble-imp 23.3 14.2; monster capling 25.2 15.2' },
  { id: 'skills', topic: 'mage', label: 'Skill points to spend', from: 'day-5', script: 'area town; xp 150; wait 2; learn thick-cloak; learn deep-well; clock 9:00; wait 2' },
  { id: 'twin-runes', topic: 'mage', label: 'About to learn Twin runes', from: 'day-8', script: 'area town; xp 130; wait 2; learn thrift; learn walking-words; learn free-magic; clock 9:00; mana 999; wait 2' },
  { id: 'skills-late', topic: 'mage', label: 'Nearly every skill learned', from: 'day-5', script: 'area town; xp 1000; wait 2; learn green-thumb; learn thrift; learn deep-well; learn walking-words; learn fresh-spring; learn free-magic; learn nimble; learn thick-cloak; learn power; learn woodcraft; learn good-neighbour; learn rock-reader; clock 9:00; wait 2' },
  { id: 'skills-fight', topic: 'mage', label: 'Second breath in a fight', from: 'day-5', script: 'unwild; area hill; teach; xp 1000; wait 2; learn thrift; learn walking-words; learn free-magic; learn nimble; learn power; learn second-breath; clock 11:00; mana 999; give potion-blue 9; tp 23 12.9; face ne; hp 12; monster bramble-imp 29 11.4; monster bramble-imp 29.5 12.8; monster lantern-shade 30 12' },
  { id: 'monster-row', topic: 'monsters', label: 'One of every kind, calm', from: 'day-3', script: 'unwild; area hill; teach; clock 11:00; calm; tp 25 13.4; face n; mana 999; give potion-blue 9; give potion-red 9; monster bramble-imp 22.0 10; monster capling 23.4 10; monster lantern-shade 24.8 10; monster shell-crab 26.2 10; monster dusk-moth 27.6 10; monster bark-ram 22.4 11.6; monster balm-toad 24.0 11.6; monster rubble-mite 25.6 11.6; monster drip-slime 27.2 11.6' },
  { id: 'briar-mother', topic: 'monsters', label: 'Boss: the Briar Mother', from: 'day-5', script: 'unwild; area hill; teach; clock 11:00; mana 999; give potion-blue 9; give potion-red 9; tp 23 12.9; face ne; monster briar-mother 27.2 10.6' },
  { id: 'slag-golem', topic: 'monsters', label: 'Boss: the Slag Golem', from: 'day-5', script: 'unwild; area hill; teach; clock 11:00; mana 999; give potion-blue 9; give potion-red 9; tp 23 12.9; face ne; monster slag-golem 27.2 10.6' },
  { id: 'nets', topic: 'beach', label: 'Wall off the rising tide', from: 'day-5', script: 'area beach; teach; job daily-nets; clock 13:00; tp 36 15.6; face s; mana 999; give potion-blue 9' },
  { id: 'high-tide', topic: 'beach', label: 'High tide', from: 'day-3', script: 'area beach; clock 18:30; tp 22 15.4; face s' },
  { id: 'garden', topic: 'garden', label: 'Dry, growing and ripe plots', from: 'day-5', script: 'unwild; area hill; clock 8:00; plot 12 15; plot 13 15 herb; plot 14 15 shroom 1; plot 12 16 herb 1; plot 13 16 herb 2; plot 14 16 shroom 3; tp 13.5 17.6; face n; mana 999; give herb-seed 6; give shroom-spore 6; give potion-blue 6' },
  { id: 'store', topic: 'brewing', label: 'Trading at the store', from: 'day-5', script: 'gold 200; give herb 8; give shroom 8; give shell 5; give potion-red 2; area town; tp 28.8 12.4; face n; clock 9:00' },
  { id: 'bench', topic: 'brewing', label: 'Mend the old bench', from: 'day-2', script: 'floors 1; gold 100; give herb 8; give shroom 6; give honey 3; give salt 3; area tower; tp 1.9 5.6; face n' },
  { id: 'wood', topic: 'forest', label: 'Fell trees with wind', from: 'day-3', script: 'area forest; teach; clock 9:00; tp 8 10; face n; mana 999; give potion-blue 6' },
  { id: 'raid-first', topic: 'raids', label: 'The first raid, day 4', from: 'day-4', script: 'area town; teach; mana 999; clock 20:55' },
  { id: 'raid-boss', topic: 'raids', label: 'The last wave and its boss', from: 'day-7-evening', script: 'area town; teach; give potion-blue 9; give potion-red 9; clock 20:59; wait 90; wave 5; mana 999' },
  { id: 'looks', topic: 'looks', label: 'Town in the late sun', from: 'day-2', script: 'area town; tp 25 19; clock 17:10' },
  { id: 'gossip', topic: 'villagers', label: 'News going round', from: 'day-2', script: 'area forest; wait 2; recall beat bramble-imp 2; recall felled; area town; tp 22.5 15.5; face n; clock 8:00; wait 2' },
  { id: 'cutscenes', topic: 'looks', label: 'Cutscenes: day of a raid', from: 'day-3', script: 'day 1; area tower' },
  { id: 'town-dark', topic: 'looks', label: 'Town after dark', from: 'day-2', script: 'area town; tp 8 16; face e; clock 21:00; wait 2' },
  { id: 'hill-path', topic: 'hills', label: 'The path up to the tower', from: 'day-3', script: 'unwild; area hill; clock 16:30; tp 21.4 16.2; face n; mana 100' },
  { id: 'hill-ledge', topic: 'hills', label: 'The ledge over the garden', from: 'day-3', script: 'unwild; area hill; teach; clock 9:00; plot 13 15 herb 2; plot 14 15 shroom 3; plot 13 16 herb 1; tp 16.5 15.6; face n; mana 100' },
  { id: 'hill-dark', topic: 'hills', label: 'On the high ground after dark', from: 'day-3', script: 'unwild; area hill; clock 21:00; tp 21.5 13; face s; wait 2' },
  { id: 'forest-ledge', topic: 'hills', label: 'Under the forest\'s ledge', from: 'day-3', script: 'area forest; teach; clock 15:30; calm; tp 12.6 18.4; face n; mana 100' },
  { id: 'forest-climb', topic: 'hills', label: 'The climb in the forest', from: 'day-3', script: 'area forest; teach; clock 16:30; tp 25.6 11.6; face e; mana 100' },
  { id: 'beach-bluff', topic: 'hills', label: 'The road down to the beach', from: 'day-3', script: 'area beach; clock 9:00; tp 22 5; face s; mana 100' },
  { id: 'town-ledges', topic: 'hills', label: 'Up the road to the square', from: 'day-3', script: 'area town; teach; clock 10:00; tp 24 22.4; face n; mana 100' },
  { id: 'town-shelf', topic: 'hills', label: 'Behind the town\'s houses', from: 'day-3', script: 'area town; teach; clock 16:00; tp 9.4 7; face n; mana 100' },
  { id: 'town-slope', topic: 'hills', label: 'The slope down to the pond', from: 'day-3', script: 'area town; teach; clock 9:00; tp 31.5 16.6; face s; mana 100' },
];

export interface Snapshot {
  id: string;
  topic: TopicId;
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
  return { id: recipe.id, topic: recipe.topic, label: recipe.label, save: saveText(world) };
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
