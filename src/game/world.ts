// The World: everything that changes during play, in one plain object. It holds only data (numbers, strings,
// arrays, plain objects), so it can be written out as JSON and read back, which is all a save is. The camera,
// the effects that are playing and which menu is open are not here: they belong to the scene.
//
// stepWorld(world, intent) advances every system one step, in a fixed order, and returns what happened. It is
// the only thing that changes a World during play, so a test and the game always agree.
import { alive, vecOf, type Actor } from './actors';
import { exitAt, roomNear, type Area } from './area';
import { AREAS } from './areas';
import { newBag, stepBag, type BagState } from './bag';
import { stepHotbar, tidyBar } from './hotbar';
import { newDefense, nightOn, stepDefense, type DefenseState, pickUpDefense } from './defense';
import type { Target } from './effects';
import type { GameEvent } from './events';
import { areaIn, carryIntent } from './furniture';
import { newGarden, PLOT_USE, plotCentre, plotsIn, stepGarden, type GardenState } from './garden';
import { dropFlights } from './flights';
import { newDrops, stepDrops, type DropsState } from './drops';
import { stepHitPause } from './hitFeel';
import type { Intent } from './intent';
import { newMage, stepMage, type Mage } from './mage';
import { newMonsters, placeMonsters, stepMonsters, type MonstersState } from './monsters';
import { newProgress, type Progress } from './progress';
import { newRequests, placeRequests, stepRequests, type RequestsState } from './requests';
import { newRng, type Rng } from './rng';
import { newSpells, readRunes, stepSpells, type SpellsState } from './spells';
import { beginStory, newStory, stepStory, storyAfter, storyIntent, type StoryState } from './story';
import { SECOND_SLOT } from './data/runes';
import { stepTimber } from './timber';
import { newTime, stepTime, type TimeState } from './time';
import { newTower, stepTower, type TowerState } from './tower';
import { newVillagers, placeVillagers, stepTalk, stepVillagers, type VillagersState } from './villagers';
import { must } from '../must';

/** Bump when the World's shape changes, so an older save can be upgraded by its version. */
export const WORLD_VERSION = 15;

/** What changes on one area during play. */
export interface AreaState {
  /** Villagers and monsters standing in the area. The mage is not in this list (see actorsHere). */
  actors: Actor[];
  /** Per-prop state by prop id (a lit hearth, watered crops). Gathering keeps the day a spot was picked here. */
  props: Record<string, Record<string, number>>;
}

export interface World {
  version: number;
  /** Steps played since the game began. */
  step: number;
  rng: Rng;
  mage: Mage;
  /** One entry per area in AREAS. */
  areas: Record<string, AreaState>;
  // One slot per system. Each type lives in its own file, owned by the stream named there.
  time: TimeState;
  spells: SpellsState;
  villagers: VillagersState;
  monsters: MonstersState;
  requests: RequestsState;
  bag: BagState;
  tower: TowerState;
  garden: GardenState;
  defense: DefenseState;
  progress: Progress;
  story: StoryState;
  /** What lies on the ground (or flies to the mage) waiting to go into the bag. */
  drops: DropsState;
  /**
   * Steps left of the mage's walk through an exit, 0 when he is not on his way out. He stepped onto an exit and
   * the world stands still for this long (the screen closes on him) before he is in the other area.
   */
  crossing: number;
}

/** How many steps the world stands still between the mage stepping onto an exit and his arriving in the other area. */
export const CROSS_STEPS = 34;

export function newWorld(seed = 1): World {
  const areas: Record<string, AreaState> = {};
  for (const id of Object.keys(AREAS)) areas[id] = { actors: [], props: {} };
  const world: World = {
    version: WORLD_VERSION, step: 0, rng: newRng(seed), mage: newMage('town'), areas,
    time: newTime(), spells: newSpells(), villagers: newVillagers(), monsters: newMonsters(), requests: newRequests(),
    bag: newBag(), tower: newTower(), garden: newGarden(), defense: newDefense(), progress: newProgress(), story: newStory(), drops: newDrops(), crossing: 0,
  };
  world.progress.unlocks.push(SECOND_SLOT); // a plain world has no story to hand the second rune slot over, so it starts with it
  placeVillagers(world);
  placeMonsters(world);
  placeRequests(world);
  return world;
}

/**
 * The World a new game starts with: a newWorld with the story switched on (story.ts). The mage walks in along the
 * south road at noon with one rune slot, and the first week's beats run from there.
 */
export function newGame(seed = 1): World {
  const world = newWorld(seed);
  world.requests.dailyJobs = true;
  beginStory(world);
  return world;
}

/** The area the mage is in. Only this area is stepped. */
export const areaHere = (world: World): Area => areaIn(world, world.mage.area);
/** An area's state: its actors and props. Every area of AREAS has one. */
export const stateIn = (world: World, id: string): AreaState => must(world.areas[id], `the state of area ${id}`);
export const stateHere = (world: World): AreaState => stateIn(world, world.mage.area);
/** Every actor in the mage's area, the mage included. */
export const actorsHere = (world: World): Actor[] => [world.mage, ...stateHere(world).actors];
/** An actor in the mage's area by id. */
export const findActor = (world: World, id: string): Actor | undefined =>
  id === world.mage.id ? world.mage : stateHere(world).actors.find(a => a.id === id);

/** Advance the world one step (1 / STEP_HZ seconds). The order below is fixed; each stream fills its own line. */
export function stepWorld(world: World, intent: Intent): GameEvent[] {
  const events: GameEvent[] = [];
  world.step++;
  if (stepCrossing(world, events)) return events; // on his way through an exit: nothing else moves
  const live = stepHitPause(world, intent, events); // E: null while a hit pause holds the world, else the intent to play
  if (!live) return events;
  const asked = storyIntent(world, live); // K: he walks into town by himself as a new game opens
  intent = carryIntent(world, asked);   //    with a piece of furniture in the air he only walks: its keys are stepTower's
  stepTime(world, intent, events);      // B: the clock, sleeping and the change of day
  stepStory(world, intent, events);     // K: the day's beat, the town's name, a villager leading the way
  readRunes(world, intent, events);     // A: rune presses
  stepMage(world, intent, events);      //    walking and casting
  stepSpells(world, events);            // A: spells going off, shots in flight
  stepHotbar(world, intent, events);    //    the hotbar: which item is in hand, eating what is held
  stepDefense(world, intent, events);   // I: placing defenses, traps and wards firing, the night's waves (before the monsters, so their hits are read this step)
  stepVillagers(world, events);         // C
  stepMonsters(world, events);          // E
  stepInteract(world, intent, events);  //    what the interact key reached
  pickUpDefense(world, intent, events); // I: or, with nothing else in reach, a defense beside him is picked up
  stepTalk(world, events);              // C: a villager it reached says a line
  stepBag(world, intent, events);       // D: gathering
  stepGarden(world, intent, events);    //    the garden: the morning's growth, earth and water spells on the ground, sowing and harvesting
  stepTimber(world, events);            //    wood cutting: wind spells biting into the forest's trees, and trees coming down
  stepDrops(world, events);             //    what all of those spilled: falling, settling, flying to the mage and into the bag
  stepRequests(world, intent, events);  // G: reads this step's events
  stepTower(world, intent, events, asked); // H: brewing, repairs, the store, the furniture
  storyAfter(world, events);            // K: reads this step's events to end the current beat
  stepExits(world, events);             //    walking into another area
  tidyBar(world, events);               //    the hotbar follows what the bag now holds
  const here = stateHere(world);
  if (here.actors.some(a => !alive(a))) here.actors = here.actors.filter(alive);
  return events;
}

/**
 * How far in front of the mage the interact key reaches, and how close to that point something must be: a wide
 * circle a little ahead of him, so a thing beside him is in reach too (a touch stick's facing is rough).
 */
export const REACH = 16, REACH_RADIUS = 26;

/** What the interact key would reach now: the nearest actor, usable prop or garden plot in front of the mage, or null. */
export function reachTarget(world: World): { target: Target; use: string } | null {
  const m = world.mage;
  if (m.state === 'cast') return null;
  const v = vecOf(m.dir);
  const px = m.x + v.x * REACH, py = m.y + v.y * REACH;
  let best: { target: Target; use: string } | null = null, bestD = REACH_RADIUS;
  for (const a of stateHere(world).actors) {
    // distance to their feet (as to a prop's blocked ground below), so the one he stands at wins over what is behind them
    const d = Math.hypot(Math.max(Math.abs(a.x - px) - a.feet.halfW, 0), Math.max(Math.abs(a.y - py) - a.feet.halfD, 0));
    if (alive(a) && d < bestD) { bestD = d; best = { target: { kind: 'actor', id: a.id }, use: a.kind }; }
  }
  for (const p of areaHere(world).props) {
    if (!p.use) continue;
    // distance to the ground the prop blocks (or to its base point if it blocks none)
    const s = p.solid ?? { halfW: 0, up: 0, down: 0 };
    const dx = Math.max(p.x - s.halfW - px, 0, px - (p.x + s.halfW)), dy = Math.max(p.y - s.up - py, 0, py - (p.y + s.down));
    const d = Math.hypot(dx, dy);
    if (d < bestD) { bestD = d; best = { target: { kind: 'prop', id: p.id }, use: p.use }; }
  }
  // a garden plot is ground, not a prop: it is reached by its middle
  for (const plot of plotsIn(world, m.area)) {
    const c = plotCentre(plot), d = Math.hypot(c.x - px, c.y - py);
    if (d < bestD) { bestD = d; best = { target: { kind: 'tile', tx: plot.tx, ty: plot.ty }, use: PLOT_USE }; }
  }
  return best;
}

/** Interact was pressed: report what it reached, if anything. */
function stepInteract(world: World, intent: Intent, events: GameEvent[]): void {
  if (!intent.interact) return;
  const reached = reachTarget(world);
  if (reached) events.push({ type: 'interact', ...reached });
}

/**
 * The mage stepped onto an exit: he is on his way out. Nothing moves him yet: `stepCrossing` holds the world for
 * CROSS_STEPS steps first, then puts him in the other area.
 */
function stepExits(world: World, events: GameEvent[]): void {
  const m = world.mage;
  const exit = exitAt(areaHere(world), m.x, m.y);
  if (!exit || !AREAS[exit.to] || nightOn(world)) return; // I: nobody leaves the town on the defense night
  world.crossing = CROSS_STEPS;
  events.push({ type: 'area-leaving', from: m.area, to: exit.to, x: m.x, y: m.y });
}

/**
 * The first thing stepWorld does. While the mage is on his way through an exit the world stands still (these
 * steps count as frozen, like a hit pause's, and presses made meanwhile are dropped), and it returns true. On the
 * last of them he is moved to the other area. Shots and globs in flight are dropped.
 */
function stepCrossing(world: World, events: GameEvent[]): boolean {
  if (world.crossing <= 0) return false;
  world.monsters.feel.frozen++;
  if (--world.crossing > 0) return true;
  const m = world.mage;
  const exit = exitAt(areaHere(world), m.x, m.y);
  if (!exit || !AREAS[exit.to]) return true; // a save edited by hand: he stays where he is
  const from = m.area;
  m.area = exit.to;
  // somebody may be standing where the road comes in: arrive beside them, not inside them
  const at = roomNear(areaHere(world), exit.at.x, exit.at.y, m.feet, actorsHere(world), m);
  m.x = at.x; m.y = at.y;
  if (exit.dir) m.dir = exit.dir;
  dropFlights(world);
  events.push({ type: 'area-changed', from, to: exit.to });
  return true;
}
