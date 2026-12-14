// Saves. A save is the World as JSON inside a small envelope that says which game and which version wrote it.
// Pure: where the text is kept (the browser's storage) is src/engine/storage.ts and src/scenes/saving.ts.
//
// Reading a save never throws. Text that is not a save, or a save this build cannot bring up to date, comes back
// as null and the game offers no Continue.
import { AREAS } from './areas';
import { BAR_SLOTS } from './bag';
import { STAFF } from './data/items';
import { newWorld, WORLD_VERSION, type World } from './world';

const GAME = 'spellhaven';
type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The World as save text. */
export const saveText = (world: World): string => JSON.stringify({ game: GAME, version: world.version, world });

/**
 * One step per version: UPGRADES[n] turns a version n World into version n + 1. Whoever bumps WORLD_VERSION adds
 * the step for the version they leave behind, or older saves are dropped. Saving began at version 6.
 */
const UPGRADES: Record<number, (world: Json) => void> = {
  // 6 to 7: the hotbar. The mage is handed his staff, which goes in the first slot and in his hand; defenses
  // became items, and barriers lost their direction (every one is a square now).
  6: world => {
    const bag = isObject(world.bag) ? world.bag : (world.bag = { items: {}, trip: {} });
    const items = isObject(bag.items) ? bag.items : (bag.items = {});
    items[STAFF] = 1;
    bag.bar = [STAFF, ...Array<null>(BAR_SLOTS - 1).fill(null)];
    bag.held = 0;
  },
};

/** Read save text back into a World, brought up to this build's version. Null if it cannot be. */
export function loadSave(text: string): World | null {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return null; }
  if (!isObject(data) || data.game !== GAME || !isObject(data.world)) return null;
  const world = data.world;
  let version = world.version;
  if (!Number.isInteger(version) || version !== data.version) return null;
  while ((version as number) < WORLD_VERSION) {
    const up = UPGRADES[version as number];
    if (!up) return null;
    up(world);
    world.version = version = (version as number) + 1;
  }
  if (version !== WORLD_VERSION) return null; // written by a newer build
  fill(world, newWorld(1) as unknown as Json);
  return sound(world) ? world as unknown as World : null;
}

/**
 * Give a save whatever a new World has and it lacks, one level deep: a whole slot (a system added since), a field
 * of a slot, an area added since. It never changes a value the save already holds.
 */
function fill(saved: Json, fresh: Json): void {
  for (const key of Object.keys(fresh)) {
    const a = saved[key], b = fresh[key];
    if (a === undefined) saved[key] = b;
    else if (isObject(a) && isObject(b)) for (const k of Object.keys(b)) if (a[k] === undefined) a[k] = b[k];
  }
}

/** The few things the game cannot run without. Not a full check of every field. */
function sound(w: Json): boolean {
  const m = w.mage, t = w.time;
  return isNumber(w.step) && isObject(w.rng) && isObject(w.areas)
    && isObject(m) && isNumber(m.x) && isNumber(m.y) && isNumber(m.hp) && isNumber(m.mana) && typeof m.area === 'string' && m.area in AREAS
    && isObject(w.areas[m.area]) && Array.isArray((w.areas[m.area] as Json).actors)
    && isObject(t) && isNumber(t.day) && t.day >= 1 && isNumber(t.minutes) && isNumber(t.tick)
    && isObject(w.spells) && Array.isArray(w.spells.shots) && isObject(w.progress) && isObject(w.bag);
}
