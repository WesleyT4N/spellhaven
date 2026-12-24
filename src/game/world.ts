// The World: everything that changes during play, in one plain object. It holds only data (numbers, strings,
// arrays, plain objects), so it can be written out as JSON and read back, which is all a save is. The camera,
// the effects that are playing and which menu is open are not here: they belong to the scene.
//
// stepWorld(world, intent) advances every system one step, in a fixed order, and returns what happened. It is
// the only thing that changes a World during play, so a test and the game always agree.
import { arriveBy, beginFeatures, featuresAfter, type FeatureSlots, newSlots, stepFeatures, stepFoes } from '../features/rules';
import { alive, dirToward, type Actor } from './actors';
import { exitAt, roomNear } from './area';
import { AREAS } from './areas';
import { CROSS_STEPS, crossSteps } from './crossing';
import { newBag, stepBag, type BagState } from './bag';
import { stepGather } from './gather';
import { stepHotbar, tidyBar } from './hotbar';
import { newDefense, nightOn, stepDefense, type DefenseState, pickUpDefense } from './defense';
import type { GameEvent } from './events';
import { carryIntent } from './furniture';
import { actorsHere, areaHere, stateHere } from './here';
import { newGarden, stepGarden, type GardenState } from './garden';
import { dropFlights } from './flights';
import { newDrops, stepDrops, type DropsState } from './drops';
import { stepHitPause } from './hitFeel';
import type { Intent } from './intent';
import { newLand, stepLand, type LandState } from './land';
import { newMage, stepMage, type Mage } from './mage';
import { newMonsters, placeMonsters, stepMonsters, type MonstersState } from './monsters';
import { newProgress, type Progress } from './progress';
import { reachOf } from './reach';
import { newRequests, placeRequests, stepRequests, type RequestsState } from './requests';
import { newRng, type Rng } from './rng';
import { newSpells, readRunes, stepSpells, type SpellsState } from './spells';
import { beginStory, newStory, stepStory, storyAfter, storyIntent, type StoryState } from './story';
import { TWIN_RUNES } from './data/skills';
import { START_SHAPES } from './data/spells';
import { stepTimber } from './timber';
import { stepLessons } from './lessons';
import { newMemory, stepMemory, type MemoryState } from './memory';
import { exclaim, stepGossip } from './gossip';
import { stepMischief } from './mischief';
import { newStates, stepStates, type StatesState } from './states';
import { newTime, stepTime, type TimeState } from './time';
import { stepTide } from './tide';
import { newWeather, stepWeather, type WeatherState } from './weather';
import { windNow } from './sky';
import { newTower, stepTower, type TowerState } from './tower';
import { newVillagers, placeVillagers, stepVillagers, type VillagersState } from './villagers';
import { stepRemarks, stepTalk } from './talk';

/** Bump when the World's shape changes, so an older save can be upgraded by its version. */
export const WORLD_VERSION = 32;

/** What changes on one area during play. */
export interface AreaState {
  /** Villagers and monsters standing in the area. The mage is not in this list (see actorsHere). */
  actors: Actor[];
  /** Per-prop state by prop id (a lit hearth, watered crops). Gathering keeps the day a spot was picked here. */
  props: Record<string, Record<string, number>>;
}

/** The game's own slots, and one for each feature of src/features/ that keeps something (features/rules.ts). */
export interface World extends FeatureSlots {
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
  /** The lasting states spells left on actors (Wet, Burning, Muddy, Baked) and how long each has left. */
  states: StatesState;
  /** What has happened to the ground: fires in tall grass, ash, ditches and the water in them (land.ts). */
  land: LandState;
  /** Today's sky, tomorrow's, what the stormglass holds, and the lightning on its way (weather.ts). */
  weather: WeatherState;
  /** What the town remembers: what happened, and which villager knows of it (memory.ts). */
  memory: MemoryState;
  /**
   * Steps left of the mage's walk through an exit, 0 when he is not on his way out. He stepped onto an exit and
   * the world stands still for this long (he walks its stairs, if it has any, and the screen closes on him) before
   * he is in the other area. See crossing.ts.
   */
  crossing: number;
}

export function newWorld(seed = 1): World {
  const areas: Record<string, AreaState> = {};
  for (const id of Object.keys(AREAS)) areas[id] = { actors: [], props: {} };
  const world: World = {
    version: WORLD_VERSION, step: 0, rng: newRng(seed), mage: newMage('town'), areas,
    time: newTime(), spells: newSpells(), villagers: newVillagers(), monsters: newMonsters(), requests: newRequests(),
    bag: newBag(), tower: newTower(), garden: newGarden(), defense: newDefense(), progress: newProgress(), story: newStory(), drops: newDrops(), states: newStates(), ...newSlots(), land: newLand(), weather: newWeather(seed), memory: newMemory(), crossing: 0,
  };
  // a plain world has no story to lead the mage to the skill tree, so it starts with its first skill, the second rune slot
  world.progress.skills.push(TWIN_RUNES);
  placeVillagers(world);
  placeMonsters(world);
  placeRequests(world);
  return world;
}

/**
 * The World a new game starts with: a newWorld with the story switched on (story.ts). The mage walks in along the
 * south road at nine in the morning with one rune slot, and the first week's beats run from there. The town is four huts and the
 * tower a ruin on a wild hill (features/growing/). `name` is what the player called the mage on the title's naming
 * screen; left out, he has the script's name for him (DEFAULT_MAGE).
 */
export function newGame(seed = 1, name?: string): World {
  const world = newWorld(seed);
  world.requests.dailyJobs = true;
  world.weather.natural = true;
  world.memory.gossips = true;
  world.spells.shapes = [...START_SHAPES];
  beginStory(world, name);
  beginFeatures(world);
  return world;
}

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
  stepStates(world, events);            //    lasting states counting down, Burning hurting (before the monsters, so its hurts are read this step)
  stepWeather(world, events);           //    the weather: a new day's sky, spells into the stormglass, rain on whoever is out in it, lightning
  stepLand(world, events, windNow(world)); //  the ground: tall grass burning, ditches dug and water running along them
  stepTide(world, events);              //    the beach's tide: Earth walls setting as banks, the water moving anyone it reaches, the turn at high water
  stepHotbar(world, intent, events);    //    the hotbar: which item is in hand, eating what is held
  stepDefense(world, intent, events);   // I: placing defenses, traps and wards firing, the night's waves (before the monsters, so their hits are read this step)
  stepRemarks(world, events);           // C: a villager a spell soaked says so
  stepGossip(world, events);            //    villagers walking over to each other with news, and telling it
  stepVillagers(world, events);         //    their walks through the day
  stepFoes(world, events);              //    the foes a feature steps itself: the queen in her hall
  stepMonsters(world, events);          // E
  stepInteract(world, intent, events);  //    what the interact key reached
  pickUpDefense(world, intent, events); // I: or, with nothing else in reach, a defense beside him is picked up
  stepTalk(world, events);              // C: a villager it reached says a line
  stepBag(world);                       // D: the trip's haul
  stepGather(world, events);            // D: gathering
  stepGarden(world, intent, events);    //    the garden: the morning's growth, earth and water spells on the ground, sowing and harvesting
  stepTimber(world, events);            //    wood cutting: wind spells biting into the forest's trees, and trees coming down
  stepLessons(world, events);           //    the forest's rune stone: fire burning off its brambles, and using it to learn Wall
  stepFeatures(world, events);          //    the features in src/features/: the mine's rocks breaking and its floors cleared, the last mage's old spells answered
  stepDrops(world, events);             //    what all of those spilled: falling, settling, flying to the mage and into the bag
  stepMischief(world, events);          //    magic on the town's own things that nobody asked for: a hearth doused, washing scorched
  stepRequests(world, intent, events);  // G: reads this step's events
  featuresAfter(world, intent, events); //    the features again, those that read the requests: the growing town's stones, walls and woken buildings
  stepMemory(world, events);            //    what of this step the town will remember, and who saw it
  exclaim(world, events);               //    and what the nearest of them says about it
  stepTower(world, intent, events, asked); // H: brewing, repairs, the store, the furniture
  storyAfter(world, events);            // K: reads this step's events to end the current beat
  stepExits(world, events);             //    walking into another area
  tidyBar(world, events);               //    the hotbar follows what the bag now holds
  const here = stateHere(world);
  if (here.actors.some(a => !alive(a))) here.actors = here.actors.filter(alive);
  return events;
}

/** Interact was pressed: report what it reached, if anything. Something reached beside or behind him turns him to it, unless he is locked onto a foe. */
function stepInteract(world: World, intent: Intent, events: GameEvent[]): void {
  if (!intent.interact) return;
  const reached = reachOf(world);
  if (!reached) return;
  const m = world.mage;
  if (!reached.front && m.lock === null) m.dir = dirToward(reached.at.x - m.x, reached.at.y - m.y, m.dir);
  events.push({ type: 'interact', target: reached.target, use: reached.use });
}

/**
 * The mage stepped onto an exit: he is on his way out. Nothing moves him yet: `stepCrossing` holds the world for
 * as long as the exit's stairs and the closing screen take (`crossSteps`), then puts him in the other area.
 */
function stepExits(world: World, events: GameEvent[]): void {
  const m = world.mage;
  const exit = exitAt(areaHere(world), m.x, m.y);
  if (!exit || !AREAS[exit.to] || nightOn(world)) return; // I: nobody leaves the town on the defense night
  world.crossing = crossSteps(exit);
  leaving(world, events);
}

/** The screen begins to close on him: at once, or when he has walked the exit's stairs. */
function leaving(world: World, events: GameEvent[]): void {
  const m = world.mage, exit = exitAt(areaHere(world), m.x, m.y);
  if (exit && world.crossing === CROSS_STEPS) events.push({ type: 'area-leaving', from: m.area, to: exit.to, x: m.x, y: m.y });
}

/**
 * The first thing stepWorld does. While the mage is on his way through an exit the world stands still (these
 * steps count as frozen, like a hit pause's, and presses made meanwhile are dropped), and it returns true. On the
 * last of them he is moved to the other area. Shots and globs in flight are dropped.
 */
function stepCrossing(world: World, events: GameEvent[]): boolean {
  if (world.crossing <= 0) return false;
  world.monsters.feel.frozen++;
  if (--world.crossing > 0) { leaving(world, events); return true; }
  const m = world.mage;
  const exit = exitAt(areaHere(world), m.x, m.y);
  if (!exit || !AREAS[exit.to]) return true; // a save edited by hand: he stays where he is
  const from = m.area;
  m.area = exit.to;
  const to = arriveBy(world, exit, events); // a feature's area may put him elsewhere: the mine, at a fresh floor's ladder
  // somebody may be standing where the road comes in: arrive beside them, not inside them
  const at = roomNear(areaHere(world), to.x, to.y, m.feet, actorsHere(world), m);
  m.x = at.x; m.y = at.y;
  if (exit.dir) m.dir = exit.dir;
  dropFlights(world);
  events.push({ type: 'area-changed', from, to: exit.to });
  return true;
}
