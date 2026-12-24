// Saves. A save is the World as JSON inside a small envelope that says which game and which version wrote it.
// Pure: where the text is kept (the browser's storage) is src/engine/storage.ts and src/scenes/saving.ts.
//
// Reading a save never throws. Text that is not a save, or a save this build cannot bring up to date, comes back
// as null and the game offers no Continue.
import { roomNear, terrainAtPx, TILE } from './area';
import { AREAS } from './areas';
import { BAR_SLOTS } from './bag';
import { STAFF } from './data/items';
import { clearStairs } from './furniture';
import { canPlot, plotKey } from './garden';
import { steepAt, steepIn } from './height';
import { areaIn } from './here';
import { newWorld, WORLD_VERSION, type World } from './world';

const GAME = 'spellhaven';
type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
// Array.isArray alone would let the list's items be anything (`any`), which the lint bans
const isList = (v: unknown): v is unknown[] => Array.isArray(v);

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
  // 7 to 8: the story. A game saved before it has none (the missing slot is filled in as a plain world's: not
  // guided, the town already named), and the earth rune, which became an unlock, is one it already had.
  7: world => {
    const progress = isObject(world.progress) ? world.progress : (world.progress = { gold: 0, xp: 0, unlocks: [] });
    const unlocks = isList(progress.unlocks) ? progress.unlocks : (progress.unlocks = []);
    if (!unlocks.includes('rune-earth')) unlocks.push('rune-earth');
  },
  // 8 to 9: no monster lives in the town. The three that stood at its forest edge (`town:edge-...`) are taken
  // off the map with their brains; a night's monsters (`night:...`) are the defense night's and stay.
  8: world => {
    const areas = isObject(world.areas) ? world.areas : {}, town = isObject(areas.town) ? areas.town : {};
    const brains = isObject(world.monsters) && isObject(world.monsters.brains) ? world.monsters.brains : {};
    const lived = (a: unknown): boolean => isObject(a) && typeof a.id === 'string' && a.id.startsWith('town:');
    if (isList(town.actors)) town.actors = town.actors.filter(a => !lived(a));
    for (const id of Object.keys(brains)) if (id.startsWith('town:')) delete brains[id];
  },
  // 9 to 10: the garden. A game saved before it has no plots yet; the missing slot is filled in as a new world's.
  9: () => {},
  // 10 to 11: every rune is known from the start and the second rune slot became an unlock. A game saved before
  // it could always press two runes, so it keeps both slots; the two rune flags mean nothing now and go.
  10: world => {
    const progress = isObject(world.progress) ? world.progress : (world.progress = { gold: 0, xp: 0, unlocks: [] });
    const old = isList(progress.unlocks) ? progress.unlocks : [];
    progress.unlocks = [...old.filter(u => u !== 'rune-earth' && u !== 'rune-wind' && u !== 'rune-slot-2'), 'rune-slot-2'];
  },
  // 11 to 12: daily jobs. A game that was started as a new game (the story runs in it) gets them from its next
  // morning; a plain world stays without.
  11: world => {
    const requests = isObject(world.requests) ? world.requests : (world.requests = {});
    requests.dailyJobs = isObject(world.story) && world.story.guided === true;
  },
  // 12 to 13: walking through an exit takes a moment (`crossing`). A game saved before it was never on its way
  // through one; the missing count is filled in as a new world's.
  12: () => {},
  // 13 to 14: drops land on the ground before they reach the bag. A game saved before it has none lying about; the
  // missing slot is filled in as a new world's.
  13: () => {},
  // 14 to 15: the quest tracker can follow a chosen request. A game saved before it follows the story's goal; the
  // missing slot is filled in as a new world's.
  14: () => {},
  // 15 to 16: the skill tree. The second rune slot became one of its skills (Twin runes): a game that had the slot's
  // flag has the skill, given free. His level comes from the XP he has, so a game saved before it has a point for
  // every level he has passed to spend.
  15: world => {
    const progress = isObject(world.progress) ? world.progress : (world.progress = { gold: 0, xp: 0, unlocks: [] });
    const old = isList(progress.unlocks) ? progress.unlocks : [];
    progress.skills = old.includes('rune-slot-2') ? ['twin-runes'] : [];
    progress.spent = 0;
    progress.unlocks = old.filter(u => u !== 'rune-slot-2');
  },
  // 16 to 17: shapes are learned (lessons.ts). A game saved before it knows all four; the missing list is filled in
  // as a new world's.
  16: () => {},
  // 17 to 18: lasting states (states.ts). A game saved before them holds none; the empty table is filled in as a
  // new world's.
  17: () => {},
  // 18 to 19: props hold states too (hay and brambles, states.ts). The empty table is filled in as a new world's.
  18: () => {},
  // 19 to 20: the mine (src/features/mine/) and the mountain above it. A game saved before them has been to neither; the mine's
  // state and the two areas' slots are filled in as a new world's.
  19: () => {},
  // 20 to 21: the living ground (land.ts). A game saved before it has nothing burned or dug; the empty tables are filled
  // in as a new world's.
  20: () => {},
  // 21 to 22: the town's memory (memory.ts). A game saved before it has nothing to remember yet; one that was started
  // as a new game (the story runs in it) has villagers who gossip from now on.
  21: world => { world.memory = { gossips: isObject(world.story) && world.story.guided === true }; },
  // 22 to 23: the growing town (features/growing/). A game saved before it keeps the town, the tower and the hill it knows, all
  // finished: the missing slot is filled in as a plain new world's.
  22: () => {},
  // 23 to 24: the weather (weather.ts). A game saved before it wakes to clear skies, and a game that was started as a
  // new game (the story runs in it) has weather of its own from its next morning; the rest is filled in as a new world's.
  23: world => {
    world.weather = { natural: isObject(world.story) && world.story.guided === true, day: isObject(world.time) ? world.time.day : 1 };
    // the plant moved to beside the door, where he may have put something else: in a room he has changed it stays in its old corner
    const layout = isObject(world.tower) ? world.tower.layout : undefined;
    if (isObject(layout) && Object.keys(layout).length && !layout.plant) layout.plant = { x: 48, y: 78 };
  },
  // 24 to 25: raising the tower (features/raising/). A tower that started as a ruin showed how many upgrades it had: it
  // keeps the floors that stood for, and the requests that built the town count toward the next. Any other game's
  // tower stays whole: the missing slot is filled in as a plain new world's.
  24: world => {
    const town = world.town;
    if (!isObject(town) || town.growing !== true) return;
    const up = isObject(world.tower) && isObject(world.tower.upgrades) && isList(world.tower.upgrades.built) ? world.tower.upgrades.built.length : 0;
    const homes = isObject(town.homes) ? Object.values(town.homes).filter(h => isObject(h) && h.look !== 'hut').length : 0;
    world.floors = { ruined: true, up: up >= 5 ? 3 : up >= 3 ? 2 : up >= 1 ? 1 : 0, layers: 0, stocked: false, lit: [0, 0, 0, 0], jobs: (isNumber(town.jobs) ? town.jobs : 0) + 2 * homes };
  },
  // 25 to 26: the light on the spire and the shield over the inn (features/raising/). No tower was lit before it: what is
  // missing is filled in as a new world's.
  25: () => {},
  // 26 to 27: the mage queen's hall (features/queen/). A game saved before it has not met her: the area and the duel's state
  // are filled in as a new world's.
  26: () => {},
  // 27 to 28: the way down to her (features/descent/). A game saved before it has not opened the seal: the state is filled in as a
  // new world's.
  27: () => {},
  // 28 to 29: the night she attacks (features/siege/). Where she was beaten before it was built, it is long over. The
  // three rooms that lay between the old stair and her hall are gone: whoever was saved in one stands on the mountain, in front of the
  // stair.
  28: world => {
    const m = world.mage;
    for (const room of ['camp', 'four-stones', 'gallery']) {
      if (isObject(m) && m.area === room) { m.area = 'mountain'; m.x = 387; m.y = 194; m.state = 'idle'; m.casting = null; m.lock = null; }
      if (isObject(world.areas)) delete world.areas[room];
    }
    if (isObject(world.descent)) world.descent = { told: world.descent.told === true, open: world.descent.open === true };
    if (isObject(world.duel) && world.duel.phase === 'over') world.siege = { phase: 'over', shown: true, wait: 0 };
  },
  // 29 to 30: the end of the attacks and supper in the square (features/supper/). Once she is gone no night comes any more. The
  // suppers' state is filled in as a new world's, and a town that is at peace already begins them by itself.
  29: world => {
    if (isObject(world.siege) && isObject(world.defense) && (world.siege.phase === 'dawn' || world.siege.phase === 'opens' || world.siege.phase === 'over')) world.defense.over = true;
  },
  // 30 to 31: the town's levels (features/growing/). Every request finished and every night won so far counts as town XP, and
  // a town keeps what it has built, and its travellers if they had come: it is at least at the level those take. A load of stone the old count had
  // brought is gone unless the XP pays for it. (30 XP for the second level and 15 for each after it, up to the seventh.)
  30: world => {
    const town = world.town;
    if (!isObject(town) || town.growing !== true) return;
    const looks = (of: unknown): unknown[] => (isObject(of) ? Object.values(of).map(s => (isObject(s) ? s.look : null)) : []);
    const built = [...looks(town.homes), ...looks(town.newcomers)].filter(l => l === 'laid' || l === 'stone').length;
    const waiting = looks(town.newcomers).some(l => l === 'waiting') ? 1 : 0, paid = Math.min(6, built + waiting);
    const jobs = isObject(world.floors) && isNumber(world.floors.jobs) ? world.floors.jobs : 0;
    const nights = isObject(world.memory) && isObject(world.memory.tally) && isNumber(world.memory.tally['held-night']) ? world.memory.tally['held-night'] : 0;
    town.xp = Math.max(jobs + 10 * nights, paid ? 30 + 15 * (paid - 1) : 0);
    delete town.jobs;
  },
  // 31 to 32: the casting lessons (features/primer/). What their targets hold is filled in as a new world's. The jobs of days that
  // have already begun were never asked, so they count as let go: the story goes past them, and what waits for them can come.
  31: world => {
    const rs = world.requests, day = isObject(world.time) && isNumber(world.time.day) ? world.time.day : 1;
    if (!isObject(rs) || !isObject(rs.byId)) return;
    for (const id of ['tobin-plots', 'isolde-boulder', 'maren-washing', ...(day > 1 ? ['fen-targets'] : [])]) {
      if (!isObject(rs.byId[id])) rs.byId[id] = { status: 'expired', taken: false, counts: [], opened: 1, ended: 1, thanked: true };
    }
  },
};

/** Read save text back into a World, brought up to this build's version. Null if it cannot be. */
export function loadSave(text: string): World | null {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return null; }
  if (!isObject(data) || data.game !== GAME || !isObject(data.world)) return null;
  const world = data.world;
  if (!isNumber(world.version) || !Number.isInteger(world.version) || world.version !== data.version) return null;
  let version: number = world.version;
  while (version < WORLD_VERSION) {
    const up = UPGRADES[version];
    if (!up) return null;
    up(world);
    world.version = version = version + 1;
  }
  if (version !== WORLD_VERSION) return null; // written by a newer build
  fill(world, newWorld(1));
  unbrained(world);
  if (!sound(world)) return null;
  // furniture laid out for a room that has since changed (a piece now stands where something new is) goes back where the room first had it
  clearStairs(world);
  outOfRock(world);
  offLedges(world);
  return world;
}

/** A mage saved on ground the mountain has since come to stand on (it once left room behind the mine's mouth and the lift) is set down on the nearest free spot. */
function outOfRock(world: World): void {
  const m = world.mage, area = AREAS[m.area];
  if (area?.rockStands && terrainAtPx(area, m.x, m.y) === 'rock') Object.assign(m, roomNear(area, m.x, m.y, m.feet));
}

/** Ground that was flat when a game was saved may be a ledge now: whoever stood there steps beside it, and a garden plot there moves, with what grows in it, to the nearest open tile. */
function offLedges(world: World): void {
  const m = world.mage;
  for (const [id, state] of Object.entries(world.areas)) {
    // (a damaged save may name an area there is none of, or have lost who was in one)
    if (!AREAS[id]?.heights || !isObject(state) || !isList(state.actors)) continue;
    const area = areaIn(world, id), here = m.area === id ? [m, ...state.actors] : state.actors;
    for (const a of here) if (steepAt(area, a.x, a.y)) Object.assign(a, roomNear(area, a.x, a.y, a.feet, here, a));
  }
  const plots = world.garden.plots;
  for (const [key, p] of Object.entries(plots)) {
    if (!AREAS[p.area]?.heights) continue;
    const area = areaIn(world, p.area);
    if (!steepIn(area, p.tx * TILE, p.ty * TILE, (p.tx + 1) * TILE, (p.ty + 1) * TILE)) continue;
    let best: { tx: number; ty: number; far: number } | null = null;
    for (let ty = 0; ty < area.rows; ty++) for (let tx = 0; tx < area.cols; tx++) {
      const far = Math.hypot(tx - p.tx, ty - p.ty);
      if ((!best || far < best.far) && !plots[plotKey(p.area, tx, ty)] && canPlot(area, tx, ty)) best = { tx, ty, far };
    }
    if (!best) continue;
    delete plots[key];
    plots[plotKey(p.area, best.tx, best.ty)] = { ...p, tx: best.tx, ty: best.ty };
  }
}

/**
 * Give a save whatever a new World has and it lacks, one level deep: a whole slot (a system added since), a field
 * of a slot, an area added since. It never changes a value the save already holds.
 */
function fill(saved: Json, fresh: object): void {
  for (const [key, value] of Object.entries(fresh)) {
    const a = saved[key], b: unknown = value;
    if (a === undefined) saved[key] = b;
    else if (isObject(a) && isObject(b)) for (const k of Object.keys(b)) if (a[k] === undefined) a[k] = b[k];
  }
}

/**
 * An area added since the save was written comes in with the monsters a new World stands there, but the save holds
 * no brain for them. Take those off the map: where their spawn point `returns`, they are back the next morning.
 */
function unbrained(w: Json): void {
  const brains = isObject(w.monsters) && isObject(w.monsters.brains) ? w.monsters.brains : {};
  if (!isObject(w.areas)) return;
  for (const slot of Object.values(w.areas)) {
    if (!isObject(slot) || !isList(slot.actors)) continue;
    slot.actors = slot.actors.filter(a => !isObject(a) || a.kind !== 'monster' || (typeof a.id === 'string' && a.id in brains));
  }
}

/**
 * The few things the game cannot run without. Not a full check of every field: past these, a save is taken to be
 * the World it says it is. This is the one place the game takes outside data at its word.
 */
function sound(w: unknown): w is World {
  if (!isObject(w)) return false;
  const m = w.mage, t = w.time, areas = w.areas, upgrades = isObject(w.tower) ? w.tower.upgrades : null;
  if (!isObject(m) || !isObject(areas) || typeof m.area !== 'string') return false;
  const here = areas[m.area];
  return isNumber(w.step) && isObject(w.rng)
    && isNumber(m.x) && isNumber(m.y) && isNumber(m.hp) && isNumber(m.mana) && m.area in AREAS
    && isObject(here) && isList(here.actors)
    && isObject(t) && isNumber(t.day) && t.day >= 1 && isNumber(t.minutes) && isNumber(t.tick)
    && isObject(w.spells) && isList(w.spells.shots) && isObject(w.progress) && isObject(w.bag)
    && isObject(upgrades) && isList(upgrades.built);
}
