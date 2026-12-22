// The growing town as tables: the homes that start as huts and become stone houses, the two travellers and what each
// would build, what each finished building does when a spell lands on it, and what grows wild on the tower's hill.
// Decided (Wes, 2026-12-21): a stone house is raised with spells, the mage picks whose home is next from a list, and
// both travellers stay, one after the other. Everything else here is a placeholder of Claude's:
// who the travellers are, every number, and which spell wakes what. The rules are town.ts.
import type { Tag } from '../../../game/effects';

/** The four elements a building can be asked for. */
export type Element = Extract<Tag, 'fire' | 'water' | 'earth' | 'wind'>;

/** Finished requests, whoever asked, that bring a load of stone: enough for one home. */
export const JOBS_PER_LOAD = 2;
/** Earth spells that raise a building's walls; one wind spell then sets its roof. */
export const COURSES = 3;
/** Stone homes before the travellers come. */
export const HOMES_FOR_TRAVELLERS = 2;

export interface HomeRow {
  /** The prop it is in game/areas/town.ts, which keeps its id and its door whatever it looks like. */
  id: string;
  /** Whose it is. */
  owner: string;
  /** What the finished building does, and the spells that wake it. */
  boon: BoonRow;
}
export interface BoonRow { id: BoonId; wakes: readonly Element[] }
export type BoonId = 'feast' | 'temper' | 'channels' | 'wardstone' | 'bath' | 'way';

export const HOMES: readonly HomeRow[] = [
  { id: 'inn', owner: 'maren', boon: { id: 'feast', wakes: ['fire'] } },
  { id: 'smithy', owner: 'isolde', boon: { id: 'temper', wakes: ['fire', 'water', 'earth', 'wind'] } },
  { id: 'farmhouse', owner: 'tobin', boon: { id: 'channels', wakes: ['water'] } },
  { id: 'cottage', owner: 'fen', boon: { id: 'wardstone', wakes: ['earth'] } },
];

/** What each building's magic gives, until the next morning. */
export const BOON = {
  /** The inn's feast: friendship for everyone in town. */
  feast: 20,
  /** The smithy's tempered staff: damage of the element it was tempered in, times this. */
  temper: 1.5,
  /** Fen's ward stone: the share of a blow the mage still takes. */
  wardstone: 0.7,
  /** The bath: mana comes back in this share of the time. */
  bath: 0.5,
};

export interface NewcomerRow {
  id: string;
  name: string;
  /** What they build: its prop's id and sprite. Where it stands is grown.ts, SITES. */
  building: string;
  boon: BoonRow;
}
export const NEWCOMERS: readonly NewcomerRow[] = [
  { id: 'sela', name: 'Sela', building: 'bathhouse', boon: { id: 'bath', wakes: ['water', 'fire'] } },
  { id: 'orrin', name: 'Orrin', building: 'waygate', boon: { id: 'way', wakes: ['fire', 'water', 'earth', 'wind'] } },
];
export const newcomerRow = (id: string | null): NewcomerRow | undefined => NEWCOMERS.find(n => n.id === id);

/** Where the way gate leads, by the element that lit it, and where he comes out (in tiles). */
export const WAYS: Readonly<Record<Element, { to: string; x: number; y: number }>> = {
  fire: { to: 'hill', x: 19, y: 14 },
  water: { to: 'beach', x: 22, y: 3 },
  earth: { to: 'mountain', x: 15, y: 17 },
  wind: { to: 'forest', x: 3, y: 11.5 },
};

/** One patch of the hill that has gone wild: the spell that clears it, and what stands in it (tiles). Cleared once, for good. */
export interface WildRow { id: string; clears: Element; pieces: ReadonlyArray<readonly [kind: WildKind, tx: number, ty: number]> }
export type WildKind = 'brambles' | 'weeds' | 'rubble' | 'spring';

export const WILDS: readonly WildRow[] = [
  // by the door: what fell off the tower, and what has grown up round it. None of it is on the path
  { id: 'fallen', clears: 'earth', pieces: [['rubble', 11.9, 11.6], ['rubble', 10.4, 12.9], ['rubble', 12.5, 13.8]] },
  { id: 'door-weeds', clears: 'wind', pieces: [['weeds', 15.4, 14.3], ['weeds', 15.7, 15.4], ['weeds', 16.8, 14.6], ['weeds', 17.1, 15.8], ['weeds', 16.1, 16.3]] },
  { id: 'briars', clears: 'fire', pieces: [['brambles', 23, 13.4], ['brambles', 24.4, 13.3], ['brambles', 25.8, 13.5], ['brambles', 24.9, 12.5]] },
  { id: 'south-weeds', clears: 'wind', pieces: [['weeds', 18.4, 18], ['weeds', 19.6, 18.6], ['weeds', 20.8, 18.1], ['weeds', 19, 19.4], ['weeds', 21.9, 18.9]] },
  { id: 'garden-briars', clears: 'fire', pieces: [['brambles', 14.2, 17.3], ['brambles', 15.6, 17.8], ['brambles', 16.9, 17.2], ['brambles', 15, 18.7]] },
  { id: 'wall', clears: 'earth', pieces: [['rubble', 24.6, 18.2], ['rubble', 26.2, 18.9], ['rubble', 27.4, 18.1]] },
  { id: 'west-weeds', clears: 'wind', pieces: [['weeds', 8.6, 9.6], ['weeds', 9.9, 9.1], ['weeds', 10.9, 9.9], ['weeds', 9.4, 10.7], ['weeds', 7.6, 10.5]] },
  { id: 'pond', clears: 'water', pieces: [['spring', 8.6, 15.4]] },
];
/** The patch that is the pond: dry ground until its spring is woken. */
export const POND = 'pond';

/** The tower's looks from the outside, each from this many upgrades up. */
export const TOWER_LOOKS = [
  { from: 0, sprite: 'tower-ruin' }, { from: 1, sprite: 'tower-mended' }, { from: 3, sprite: 'tower-open' }, { from: 5, sprite: 'tower' },
] as const;

/** What the interact key does at a traveller, the load of stone and the hot bath, as a prop's `use`, and the word for it on the touch screen's button. */
export const TRAVELLER_USE = 'traveller', STONES_USE = 'stones', BATHE_USE = 'bathe';
export const GROWING_USES = { [TRAVELLER_USE]: 'Talk', [STONES_USE]: 'Build', [BATHE_USE]: 'Bathe' } as const;
