// The town's own levels: how much town XP each takes, how far the town has come, and what of its buildings that has
// paid for. Each level after the first brings one building (the four homes, then the two the travellers build), something new
// in the store, and better streets. How the XP
// is earned is town.ts, and the numbers are tables.ts. Plain readers over `world.town`.
import type { ShelfRow } from '../../kinds';
import { GOODS, HOMES, LEVEL_XP, NEWCOMERS, TOP_LEVEL } from './tables';
import type { Site, TownState } from './town';

/** The picture that stands for the town's level wherever one is shown. */
export const HOME_ICON = 'icon_home';

/** The town XP, all told, that a level takes: none for the first. */
export const xpFor = (level: number): number => (level <= 1 ? 0 : LEVEL_XP.first + LEVEL_XP.next * (level - 2));

/** The level an amount of town XP makes: 1 at none, up to TOP_LEVEL. */
export function townLevel(xp: number): number {
  let level = 1;
  while (level < TOP_LEVEL && xp >= xpFor(level + 1)) level++;
  return level;
}
/** How far the town is into its level: the XP it has of what the next one takes. At the top it is full. */
export function townProgress(xp: number): { done: number; of: number } {
  const level = townLevel(xp), from = xpFor(level), of = xpFor(level + 1) - from;
  return level >= TOP_LEVEL ? { done: LEVEL_XP.next, of: LEVEL_XP.next } : { done: xp - from, of };
}

/** Has this building had its stones: laid, or standing? */
export const begun = (site: Site | undefined): boolean => site?.look === 'laid' || site?.look === 'stone';
/** Buildings the town's levels have brought and that are not begun yet. */
export function buildingsDue(t: TownState): number {
  let have = 0; // (counted without a list: the town's area hangs on it, and is asked for many times a step)
  for (const h of HOMES) if (begun(t.homes[h.id])) have++;
  for (const n of NEWCOMERS) if (begun(t.newcomers[n.id])) have++;
  return Math.max(0, townLevel(t.xp) - 1 - have);
}
/** Is every building of the town begun? */
export const allBegun = (t: TownState): boolean => HOMES.every(h => begun(t.homes[h.id])) && NEWCOMERS.every(n => begun(t.newcomers[n.id]));

/** The level the town's streets are kept at: the one it woke up with, since they are worked on overnight. */
export const streetLevel = (t: TownState): number => townLevel(t.xp - t.gained);

/**
 * What the store sells because of the town's level, the newest first, then what the next level brings, still to come. A town
 * that does not grow is a finished one, and its store has it all.
 */
export function shelf(t: TownState): ShelfRow[] {
  const level = t.growing ? townLevel(t.xp) : TOP_LEVEL;
  return [
    ...GOODS.filter(g => g.level <= level).sort((a, b) => b.level - a.level).map(({ item, price }) => ({ item, price })),
    ...GOODS.filter(g => g.level === level + 1).map(g => ({ item: g.item, price: g.price, from: { icon: HOME_ICON, level: g.level } })),
  ];
}
