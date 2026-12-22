// The monsters, items and areas every feature brings (see kinds.ts). The game's own tables take them in: data/monsters.ts,
// data/items.ts, areas/index.ts and here.ts. A new feature with any of these adds itself to CONTENT.
import type { Area } from '../game/area';
import type { ItemRow } from '../game/data/items';
import type { MonsterRow } from '../game/data/monsters';
import type { World } from '../game/world';
import type { FeatureContent } from './kinds';
import { mineContent } from './mine/content';
import { trailContent } from './trail/content';

const CONTENT: readonly FeatureContent[] = [mineContent, trailContent];

export const FEATURE_MONSTERS: readonly MonsterRow[] = CONTENT.flatMap(c => c.monsters ?? []);
export const FEATURE_ITEMS: readonly ItemRow[] = CONTENT.flatMap(c => c.items ?? []);
export const FEATURE_AREAS: Readonly<Record<string, Area>> = Object.fromEntries(CONTENT.flatMap(c => Object.entries(c.areas ?? {})));
/** Areas of a feature that stand differently from one World to another (here.ts, `areaIn`). */
export const FEATURE_AREA_IN: Readonly<Record<string, ((world: World) => Area) | undefined>> = Object.fromEntries(CONTENT.flatMap(c => Object.entries(c.areaIn ?? {})));

const STANDS = CONTENT.flatMap(c => c.stands ?? []);
/** An area with what the features stand on it in this World (here.ts, `areaIn`). The area itself if that is nothing. */
export const withStanding = (world: World, area: Area): Area => STANDS.reduce((a, stand) => stand(world, a), area);
