// The alchemy bench: the tower's one repair, and brewing. Stream H owns this file.
//
// Decided: repairing the bench is the MVP's one tower repair, paid for with gold and materials, and it unlocks
// brewing. A potion is ready a few game hours after its brew starts. Placeholder: one brew at a time.
//
// A brew is kept as the game minute it will be ready, so nothing has to tick: the clock moving on (time.ts) is
// what finishes it, and a night's sleep finishes any brew left on the bench.
import { countItem, removeItem } from './bag';
import { recipeRow, type RecipeRow } from './data/recipes';
import { repairRow, type RepairRow } from './data/repairs';
import type { GameEvent } from './events';
import { grant, unlocked } from './progress';
import { gameMinutes } from './clock';
import { nearUse } from './reach';
import { brewTime } from './upgrades';
import type { World } from './world';

export interface Brew {
  /** A row id in data/recipes.ts. */
  recipe: string;
  /** The game minute (see gameMinutes) it was started, and the one it is ready. */
  startedAt: number;
  readyAt: number;
  /** It is done and waiting on the bench. Set once, on the step the clock reaches readyAt. */
  ready: boolean;
}
export const newBrewState = (): Brew | null => null;

/** The prop `use` of the alchemy bench. */
export const BENCH_USE = 'bench';
/** The flag the bench's repair sets: brewing is possible once the World has it. */
export const BREWING = 'brewing';

export const canBrew = (world: World): boolean => unlocked(world, BREWING);

/** Does the bag hold everything in a list of costs? */
export const hasAll = (world: World, items: ReadonlyArray<{ item: string; count: number }>): boolean =>
  items.every(i => countItem(world.bag, i.item) >= i.count);

/** Can this repair be paid for right now? */
export const canAfford = (world: World, row: RepairRow): boolean => world.progress.gold >= row.gold && hasAll(world, row.items);

/** Game minutes until the brew on the bench is ready: 0 once it is, null when the bench is empty. */
export function brewLeft(world: World): number | null {
  const b = world.tower.brew;
  return b ? Math.max(0, b.readyAt - gameMinutes(world)) : null;
}

/** How far along the brew is, 0 to 1. */
export function brewProgress(world: World): number {
  const b = world.tower.brew;
  if (!b) return 0;
  return b.ready ? 1 : Math.max(0, Math.min(1, (gameMinutes(world) - b.startedAt) / Math.max(1, b.readyAt - b.startedAt)));
}

const refuse = (events: GameEvent[], act: 'repair' | 'brew' | 'collect', reason: Extract<GameEvent, { type: 'act-refused' }>['reason']): false => {
  events.push({ type: 'act-refused', act, reason });
  return false;
};

/** Mend something in the tower: takes its cost and sets its unlock. Only at the thing itself, once, and only if it can be paid for. */
export function repair(world: World, events: GameEvent[], id: string): boolean {
  const row = repairRow(id);
  if (!row) return refuse(events, 'repair', 'unknown');
  const prop = nearUse(world, row.at);
  if (!prop) return refuse(events, 'repair', 'far');
  if (unlocked(world, row.unlock)) return refuse(events, 'repair', 'done');
  if (world.progress.gold < row.gold) return refuse(events, 'repair', 'gold');
  if (!hasAll(world, row.items)) return refuse(events, 'repair', 'items');
  world.progress.gold -= row.gold;
  for (const i of row.items) removeItem(world.bag, i.item, i.count);
  events.push({ type: 'repaired', repair: row.id, prop: prop.id, x: prop.x, y: prop.y });
  grant(world, events, { unlock: row.unlock });
  return true;
}

/** Start a brew: takes the ingredients and notes when it will be ready. Only at a repaired bench with nothing on it. */
export function startBrew(world: World, events: GameEvent[], id: string): boolean {
  const row: RecipeRow | undefined = recipeRow(id);
  if (!row) return refuse(events, 'brew', 'unknown');
  const prop = nearUse(world, BENCH_USE);
  if (!prop) return refuse(events, 'brew', 'far');
  if (!canBrew(world)) return refuse(events, 'brew', 'locked');
  if (world.tower.brew) return refuse(events, 'brew', 'brewing');
  if (!hasAll(world, row.ingredients)) return refuse(events, 'brew', 'items');
  for (const i of row.ingredients) removeItem(world.bag, i.item, i.count);
  const now = gameMinutes(world);
  const minutes = brewTime(world, row.brewMinutes);
  world.tower.brew = { recipe: row.id, startedAt: now, readyAt: now + minutes, ready: false };
  events.push({ type: 'brew-started', recipe: row.id, readyAt: now + minutes, x: prop.x, y: prop.y });
  return true;
}

/** The clock reached the brew's time: it is ready, and says so once. */
export function stepBrew(world: World, events: GameEvent[]): void {
  const b = world.tower.brew;
  if (!b || b.ready || gameMinutes(world) < b.readyAt) return;
  b.ready = true;
  events.push({ type: 'brew-ready', recipe: b.recipe });
}

/** Take the finished potion off the bench. Only at the bench, and only once it is ready. */
export function collectBrew(world: World, events: GameEvent[]): boolean {
  const b = world.tower.brew;
  const prop = nearUse(world, BENCH_USE);
  if (!prop) return refuse(events, 'collect', 'far');
  if (!b || !b.ready) return refuse(events, 'collect', 'not-ready');
  const row = recipeRow(b.recipe);
  world.tower.brew = null;
  if (!row) return refuse(events, 'collect', 'unknown');
  events.push({ type: 'brew-collected', recipe: row.id, item: row.makes, x: prop.x, y: prop.y });
  grant(world, events, { items: [{ item: row.makes, count: 1 }] });
  return true;
}
