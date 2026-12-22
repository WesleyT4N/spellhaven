// How the duel stands, for the game's tables and the scenes (queen/content.ts): plain readers that import no system, so the tables
// they are read by can load first.
import type { Actor } from '../../../game/actors';
import type { World } from '../../../game/world';
import { must } from '../../../must';
import { GUARD, QUEEN, STAGES, type Stage } from './tables';

/** Is the door of the hall shut? */
export const doorShut = (world: World): boolean => world.duel.phase === 'asks' || world.duel.phase === 'fight';
/** Is she open: down, with no guard? */
export const isOpen = (world: World): boolean => world.duel.phase === 'fight' && world.duel.act === 'open';
export const stageOf = (world: World): Stage => must(STAGES[world.duel.stage], 'a stage of the duel');

/** The share of a hit she takes: half while her guard is up. */
export const guardShare = (world: World, a: Actor): number => (a.row === QUEEN && a.kind === 'monster' && !isOpen(world) ? GUARD : 1);
