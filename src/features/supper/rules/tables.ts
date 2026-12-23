// Supper in the square as tables: the hours, where the table, the seats and the lanterns stand, and what is talked over.
// Decided by Wes (2026-12-22): the attacks stop for good once the mage queen is gone, and what every third night becomes is supper
// in the town square. Everything else here is a placeholder of Claude's: the hours, the places, the numbers and who says what.
import { STEP_HZ } from '../../../game/clock';
import { TILE } from '../../../game/area';

/** A supper comes every so many days: the nights her monsters used to come on. */
export const EVERY = 3;
/** The day's hours, in minutes: from when the table is carried out, when the bell rings and everybody comes, and when those who waited go home. */
export const SETS_AT = 17 * 60, BELL_AT = 18 * 60, ENDS_AT = 22 * 60;
/** The hour it is at least once he has sat down with them, and once supper is over. */
export const SITS_AT = 20 * 60, DONE_AT = 21 * 60;
/** Steps between two pieces being set down while he watches. */
export const APART = Math.round(0.8 * STEP_HZ);
/** Friendship with everybody at the table for a supper, and more when he has lit all four lanterns for it. Points: 100 are a heart. */
export const FRIENDS = 20, LANTERNS = 10;
/** How near he comes to whoever asks him before they do, in pixels. */
export const ASKS_NEAR = 110;

/** What the interact key does at the table, as a prop's `use`, and the word for it on the touch screen's button. */
export const SUPPER_USE = 'supper';
export const SUPPER_USES = { [SUPPER_USE]: 'Sit' } as const;

const spot = (tx: number, ty: number): { x: number; y: number } => ({ x: Math.round(tx * TILE), y: Math.round(ty * TILE) });
/** The middle of the table's front edge: on the square, south-east of the well. */
export const TABLE = spot(27, 16.3);
/** The table: its picture, its size and the ground it blocks. */
export const TABLE_SPRITE = 'props/supper-table.png';
export const TABLE_SIZE = { w: 172, h: 56, foot: { x: 86, y: 54 }, solid: { halfW: 84, up: 34, down: 1 } } as const;
/** Everybody sits behind it and looks south: how far behind its front edge. */
export const BEHIND = 41;
/** Each one's place along it, from its middle. The mage's is between them. */
export const SEATS: Readonly<Record<string, number>> = { tobin: -75, isolde: -45, maren: -15, wick: 45, fen: 75 };
export const MAGE_SEAT = 15;

/** The four stones off the tower's hill, which fed the shield, as lanterns: what lights each, and where it stands. */
export const LAMPS = [
  { element: 'fire', ...spot(23.1, 15.9) },
  { element: 'water', ...spot(23.1, 17.6) },
  { element: 'earth', ...spot(30.9, 15.7) },
  { element: 'wind', ...spot(30.9, 17.6) },
] as const;
export type Element = (typeof LAMPS)[number]['element'];
/** The pieces in the order they are carried out: the table, then the lanterns. */
export const PIECES = 1 + LAMPS.length;

/** What stands on the square on other days and would be in the way, or before their faces: where it goes meanwhile. */
export const ASIDE: Readonly<Record<string, { x: number; y: number }>> = { 'stone-load': spot(21.6, 18.7), sela: spot(21.4, 17.7), orrin: spot(32.6, 15.9), 'lamp-2': spot(31.9, 18.3) };

/** Who asks him to the first supper and has the word at the table: the first of them who lives. */
export const HOSTS = ['maren', 'tobin', 'isolde', 'fen', 'wick'] as const;

/** Who says each line of the first supper (entries `supper.first.<id>`), in order: a villager, the host whoever that is, or nobody (the story tells it). A line of somebody who is not there is left out, and `lost` is said only if somebody died. */
export const FIRST: ReadonlyArray<{ id: string; by: string | null }> = [
  { id: 'opens', by: null }, { id: 'sit', by: 'host' }, { id: 'wick', by: 'wick' }, { id: 'isolde', by: 'isolde' }, { id: 'tobin', by: 'tobin' },
  { id: 'lost', by: 'host' }, { id: 'fen', by: 'fen' }, { id: 'every', by: 'host' }, { id: 'closes', by: null },
];

/** What they talk over at every later supper, one a night and round again (entries `supper.chat.<id>`, a line for each name here). Only while everybody in it is at the table. */
export const CHATS: ReadonlyArray<{ id: string; by: readonly string[] }> = [
  { id: 'carrots', by: ['tobin', 'wick', 'tobin'] },
  { id: 'nails', by: ['isolde', 'fen', 'isolde'] },
  { id: 'soup', by: ['fen', 'maren', 'fen'] },
  { id: 'magic-name', by: ['wick', 'maren', 'wick'] },
  { id: 'bell', by: ['maren', 'isolde', 'maren'] },
  { id: 'quiet', by: ['tobin', 'fen', 'tobin'] },
  { id: 'last-mage', by: ['fen', 'isolde', 'fen'] },
  { id: 'owl', by: ['wick', 'tobin', 'wick'] },
  { id: 'chairs', by: ['maren', 'tobin', 'maren'] },
  { id: 'star', by: ['wick', 'fen', 'wick'] },
  { id: 'hinges', by: ['isolde', 'tobin', 'isolde'] },
  { id: 'recipe', by: ['maren', 'wick', 'fen'] },
];
/** How many tell him what they saw or heard him do, at the most. */
export const NEWS = 2;
