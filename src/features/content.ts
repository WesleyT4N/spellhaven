// The monsters, items and areas every feature brings, and what it changes about the mage's numbers (see kinds.ts). The game's
// own tables take them in: data/monsters.ts, data/items.ts, areas/index.ts and here.ts. A new feature with any of these
// adds itself to CONTENT, and props the interact key answers at to FEATURE_USES.
import type { Actor } from '../game/actors';
import type { Area } from '../game/area';
import type { ItemRow } from '../game/data/items';
import type { MonsterRow } from '../game/data/monsters';
import type { Tag } from '../game/effects';
import type { World } from '../game/world';
import { descentContent } from './descent/content';
import { DESCENT_USES } from './descent/rules/tables';
import { growingContent } from './growing/content';
import { GROWING_USES } from './growing/rules/tables';
import type { FeatureContent, ShelfRow } from './kinds';
import { mineContent } from './mine/content';
import { primerContent } from './primer/content';
import { queenContent } from './queen/content';
import { raisingContent } from './raising/content';
import { RAISING_USES } from './raising/rules/tables';
import { siegeContent } from './siege/content';
import { supperContent } from './supper/content';
import { SUPPER_USES } from './supper/rules/tables';
import { trailContent } from './trail/content';

const CONTENT: readonly FeatureContent[] = [mineContent, trailContent, growingContent, raisingContent, queenContent, descentContent, siegeContent, supperContent, primerContent];

export const FEATURE_MONSTERS: readonly MonsterRow[] = CONTENT.flatMap(c => c.monsters ?? []);
export const FEATURE_ITEMS: readonly ItemRow[] = CONTENT.flatMap(c => c.items ?? []);
/** What the store sells because of the features (store.ts). */
export const featureShelf = (world: World): ShelfRow[] => CONTENT.flatMap(c => [...(c.shelf?.(world) ?? [])]);
export const FEATURE_UNDER: readonly string[] = CONTENT.flatMap(c => c.under ?? []);
export const FEATURE_AREAS: Readonly<Record<string, Area>> = Object.fromEntries(CONTENT.flatMap(c => Object.entries(c.areas ?? {})));
/** Areas that stand differently from one World to another (here.ts, `builtArea`): a feature's own, or one of the game's that it changes. */
export const FEATURE_AREA_IN: Readonly<Record<string, ((world: World) => Area) | undefined>> = Object.fromEntries(CONTENT.flatMap(c => Object.entries(c.areaIn ?? {})));

const STANDS = CONTENT.flatMap(c => c.stands ?? []);
/** An area with what the features stand on it in this World (here.ts, `areaIn`). The area itself if that is nothing. */
export const withStanding = (world: World, area: Area): Area => STANDS.reduce((a, stand) => stand(world, a), area);

const NAMES: Readonly<Record<string, string>> = Object.fromEntries(CONTENT.flatMap(c => Object.entries(c.names ?? {})));
/** What somebody a feature brings is called, by their id. */
export const featureName = (id: string): string | undefined => NAMES[id];

/** What the interact key does at the features' props, by the prop's `use`: the word for it on the touch screen's button (useHint.ts, touch.ts). */
export const FEATURE_USES = { ...GROWING_USES, ...RAISING_USES, ...DESCENT_USES, ...SUPPER_USES } as const;
export type FeatureUse = keyof typeof FEATURE_USES;

/** How many times its damage a spell of the mage's does, by its element (effects.ts). */
export const dealtTimes = (world: World, tag: Tag): number => CONTENT.reduce((n, c) => n * (c.dealt?.(world, tag) ?? 1), 1);
/** The share of a blow the mage takes (effects.ts). */
export const takenShare = (world: World): number => CONTENT.reduce((n, c) => n * (c.taken?.(world) ?? 1), 1);
/** The share of a hit an actor takes (effects.ts): under 1 it is shown as a resisted one. */
export const hitShare = (world: World, a: Actor): number => CONTENT.reduce((n, c) => n * (c.takes?.(world, a) ?? 1), 1);
/** Has a feature taken this villager over for now (villagers.ts, gossip.ts)? */
export const takenUp = (world: World, villager: string): boolean => CONTENT.some(c => c.keeps?.(world, villager) ?? false);
/** Does a feature hold the clock still now (time.ts)? */
export const holdsClock = (world: World): boolean => CONTENT.some(c => c.holdsClock?.(world) ?? false);
/** Steps between points of the mage's mana coming back, from what they were before the features (mage.ts). */
export const manaSteps = (world: World, steps: number): number => CONTENT.reduce((n, c) => c.manaSteps?.(world, n) ?? n, steps);
