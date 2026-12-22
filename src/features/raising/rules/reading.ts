// Reading how far the tower is raised (raise.ts): the floor that is next, whether its stones are awake, what each asks
// for and how long it still burns. Nothing here changes a World. (stands.ts reads it, which the game's item table reads
// in turn: so what asks the bag is needs.ts, apart from this.)
import type { World } from '../../../game/world';
import { must } from '../../../must';
import { ASKS, FLOOR_ROWS, LIT_STEPS, RUBBLE, type Element, type FloorRow } from './tables';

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
}

/** The floor being raised, or null once the tower is whole (or never was a ruin). */
export const nextFloor = (world: World): FloorRow | null => (world.floors.ruined ? FLOOR_ROWS[world.floors.up] ?? null : null);

/** Are the stones awake: the next floor has all it takes, and waits for his spells? */
export function awake(world: World): boolean {
  const next = nextFloor(world);
  if (!next) return false;
  return next.items.length ? world.floors.stocked : !world.town.growing || world.town.cleared.includes(RUBBLE);
}

/** What a stone asks for on the layer being raised. */
export function asks(world: World, stone: number): Element {
  const before = FLOOR_ROWS.slice(0, world.floors.up).reduce((n, f) => n + f.layers, 0) + world.floors.layers;
  return must(ASKS[before % ASKS.length]?.[stone], 'what a stone asks for');
}
export const isLit = (world: World, stone: number): boolean => (world.floors.lit[stone] ?? 0) > world.step;
/** How much of its light a stone has left, 1 (just lit) to 0 (out). */
export const lightLeft = (world: World, stone: number): number => Math.min(1, Math.max(0, ((world.floors.lit[stone] ?? 0) - world.step) / LIT_STEPS));
