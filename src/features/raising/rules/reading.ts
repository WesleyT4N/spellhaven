// Reading how far the tower is raised (raise.ts): the floor that is next, whether its stones are awake, what each asks
// for and how long it still burns, and whether the spire is lit. Nothing here changes a World. (stands.ts reads it, which the game's item table reads
// in turn: so what asks the bag is needs.ts, apart from this.)
import type { World } from '../../../game/world';
import { must } from '../../../must';
import { floorsUp, FLOORS } from '../../../game/areas/floors';
import { nightNumber } from '../../../game/calendar';
import { UPGRADES } from '../../../game/data/upgrades';
import { ASKS, FLOOR_ROWS, LIT_STEPS, RUBBLE, SEAL_MENDED, type Element, type FloorRow } from './tables';

export interface FloorsState {
  /** Did the tower start as a ruin in this game? False in a plain World and an older save, where it stands finished. */
  ruined: boolean;
  /** Floors that stand: 0 is the ruin, 3 the whole tower. */
  up: number;
  /** Layers done of the next floor. */
  layers: number;
  /** Has he brought what the next floor takes? */
  stocked: boolean;
  /** The step each stone burns until, 0 for one that is out. */
  lit: number[];
  /** Requests finished since the game began, whoever asked. */
  jobs: number;
  /** Does the light burn on the spire? */
  light: boolean;
  /** Once it does: which stones are charged for the shield over the inn, until the next raid takes it. */
  charge: boolean[];
}

/** The floor being raised, or null once the tower is whole (or never was a ruin). */
export const nextFloor = (world: World): FloorRow | null => (world.floors.ruined ? FLOOR_ROWS[world.floors.up] ?? null : null);

/** The tower is finished, with every upgrade built and the seal below the mine mended: the spire waits for its light. */
export const lightReady = (world: World): boolean =>
  !world.floors.light && floorsUp(world) === FLOORS.length && UPGRADES.every(u => world.tower.upgrades.built.includes(u.id)) && world.story.done.includes(SEAL_MENDED);

/** Are the stones awake: the next floor has all it takes and waits for his spells, or the spire does, or the light on it burns and they feed the shield? */
export function awake(world: World): boolean {
  if (world.floors.light || lightReady(world)) return true;
  const next = nextFloor(world);
  if (!next) return false;
  return next.items.length ? world.floors.stocked : !world.town.growing || world.town.cleared.includes(RUBBLE);
}

/** What a stone asks for on the layer being raised; on a finished tower, for the spire's light, and then for the shield, new after every raid. */
export function asks(world: World, stone: number): Element {
  const raids = world.floors.light && world.defense.doneDay ? nightNumber(world.defense.doneDay) : 0;
  const before = raids + FLOOR_ROWS.slice(0, world.floors.up).reduce((n, f) => n + f.layers, 0) + world.floors.layers;
  return must(ASKS[before % ASKS.length]?.[stone], 'what a stone asks for');
}
/** Does a stone burn: for its while, or charged for the shield until the raid? */
export const isLit = (world: World, stone: number): boolean => (world.floors.light ? world.floors.charge[stone] === true : (world.floors.lit[stone] ?? 0) > world.step);
/** How much of its light a stone has left, 1 (just lit, or charged) to 0 (out). */
export const lightLeft = (world: World, stone: number): number => (world.floors.light ? (isLit(world, stone) ? 1 : 0) : Math.min(1, Math.max(0, ((world.floors.lit[stone] ?? 0) - world.step) / LIT_STEPS)));
