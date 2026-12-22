// The tower's floors as tables: what each takes to raise, the four rune stones round the tower and which element each
// asks for. Decided by Wes (2026-12-21): three floors, each earned by some of everything (mining, a raid won, jobs for
// the villagers) and raised with the mage's own spells. The stones, every number and which element goes where are
// placeholders of Claude's.
import { HOME_FLOOR } from '../../../game/areas/floors';
import { WORKSHOP } from '../../../game/areas/workshop';
import { TOWER_TOP } from '../../../game/areas/towerTop';
import type { ItemRow } from '../../../game/data/items';
import type { Tag } from '../../../game/effects';
import { STEP_HZ } from '../../../game/clock';

/** The four elements a stone can ask for. */
export type Element = Extract<Tag, 'fire' | 'water' | 'earth' | 'wind'>;

export interface FloorRow {
  /** The floor (game/areas/floors.ts), and its key in the script. */
  id: string;
  key: 'home' | 'workshop' | 'top';
  /** Materials he brings to the plans by the door. The home takes none: the stones wake once the fallen rubble is cleared. */
  items: ReadonlyArray<{ item: string; count: number }>;
  /** Requests finished since the game began, whoever asked. They are not spent. */
  jobs: number;
  /** Layers it goes up in: each takes all four stones lit at once. */
  layers: number;
}
/** What the leader of a raid drops, and the hard rock of the mine's deep floors. */
export const HEART = 'boss-heart', DEEPSTONE = 'deepstone';

/** The floors, from the ground up. */
export const FLOOR_ROWS: readonly FloorRow[] = [
  { id: HOME_FLOOR, key: 'home', items: [], jobs: 0, layers: 1 },
  { id: WORKSHOP, key: 'workshop', items: [{ item: 'stone', count: 60 }, { item: 'ore', count: 15 }, { item: HEART, count: 1 }], jobs: 6, layers: 2 },
  { id: TOWER_TOP, key: 'top', items: [{ item: DEEPSTONE, count: 12 }, { item: HEART, count: 2 }], jobs: 14, layers: 3 },
];

/** The patch of the hill (features/growing/) that lies where the stones draw their strength: fallen rubble, cleared by an earth spell. */
export const RUBBLE = 'fallen';

/** The mended seal below the mine, as the story's list of things done has it (features/trail/): with the tower finished, it is the last thing the spire's light waits for. */
export const SEAL_MENDED = 'echo:old-seal';

/** Where the four stones stand round the tower (tiles). */
export const STONES: ReadonlyArray<{ tx: number; ty: number }> = [
  { tx: 11.25, ty: 13.25 }, { tx: 11.5, ty: 9 }, { tx: 20.5, ty: 8.5 }, { tx: 21, ty: 12.5 },
];
/** How long a stone stays lit, in steps. */
export const LIT_STEPS = 20 * STEP_HZ;
/** What each stone asks for, layer by layer from the first of the home to the last of the top floor. No stone asks for the same twice running. */
export const ASKS: ReadonlyArray<readonly [Element, Element, Element, Element]> = [
  ['earth', 'water', 'wind', 'fire'],
  ['water', 'fire', 'earth', 'wind'],
  ['wind', 'earth', 'fire', 'water'],
  ['fire', 'wind', 'water', 'earth'],
  ['water', 'earth', 'fire', 'wind'],
  ['earth', 'fire', 'wind', 'water'],
];

/** The plans by the door: where they stand (tiles), what the interact key does at them, and the word for it on the touch screen's button. */
export const PLANS = { tx: 12.25, ty: 11.75 }, PLANS_USE = 'plans';
export const RAISING_USES = { [PLANS_USE]: 'Plans' } as const;

export const RAISING_ITEMS: readonly ItemRow[] = [
  { id: HEART, name: 'Boss heart', icon: 'icon_boss_heart', buy: null, sell: 0, keep: true,
    about: 'The glowing core of a monster that led a raid. Strong enough to hold up a floor of the tower.' },
];
