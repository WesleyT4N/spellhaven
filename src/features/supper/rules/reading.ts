// How supper in the square stands, for the game's tables and the scenes: plain readers that import no system, so the tables they
// are read by can load first.
import type { Actor } from '../../../game/actors';
import type { World } from '../../../game/world';
import { BEHIND, EVERY, HOSTS, LAMPS, PIECES, SEATS, TABLE } from './tables';

/** The game's town (game/areas/town.ts). */
export const SQUARE = 'town';

export interface SupperState {
  /** The day of the first supper: 0 until the queen is gone and everybody is out of the inn. */
  first: number;
  /** He has been asked to it. */
  asked: boolean;
  /** How many he has sat down to, and the day of the last one. */
  been: number; sat: number;
  /** The day the table was last carried out, and how many of its pieces stand now (0 for none: it is put away). */
  out: number; pieces: number;
  /** Steps until the next piece is set down. */
  wait: number;
  /**
   * 'none': no supper today, or not yet. 'laid': the table is being carried out or stands ready. 'on': the bell has rung, and
   * they are coming or sitting there. 'eats': he sits with them (the step the scene of it opens on). 'done': it is over for tonight.
   */
  phase: 'none' | 'laid' | 'on' | 'eats' | 'done';
  /** Which lanterns he has lit, in the order of LAMPS. */
  lit: boolean[];
  /** The next thing to talk over (CHATS). */
  chat: number;
}

export const newSupper = (): SupperState => ({ first: 0, asked: false, been: 0, sat: 0, out: 0, pieces: 0, wait: 0, phase: 'none', lit: LAMPS.map(() => false), chat: 0 });

/** Is there supper in the square on this day? */
export const isSupperDay = (world: World, day: number = world.time.day): boolean => world.supper.first > 0 && day >= world.supper.first && (day - world.supper.first) % EVERY === 0;
/** Days until the next one: 0 on its day, and null while there are none. */
export function daysToSupper(world: World): number | null {
  const first = world.supper.first, day = world.time.day;
  if (!first) return null;
  return day <= first ? first - day : (EVERY - (day - first) % EVERY) % EVERY;
}
/** They are at the table, or on their way to it. */
export const supperOn = (world: World): boolean => world.supper.phase === 'on' || world.supper.phase === 'eats';
/** All of it stands on the square. */
export const allOut = (world: World): boolean => world.supper.pieces >= PIECES;

const lives = (world: World, id: string): boolean => world.villagers.byId[id]?.dead === false;
/** Whoever asks him, and has the word at the table. Nobody if nobody lives. */
export const hostOf = (world: World): string | undefined => HOSTS.find(id => lives(world, id));

/** A villager who comes to supper, on their feet and well. */
export function guest(world: World, id: string): Actor | undefined {
  if (SEATS[id] === undefined || !lives(world, id)) return undefined;
  const a = world.areas[SQUARE]?.actors.find(o => o.id === id);
  return a && a.hp >= a.maxHp ? a : undefined;
}
/** Is this villager at the table tonight, and not on their own way home? */
export const atTable = (world: World, id: string): boolean => supperOn(world) && guest(world, id) !== undefined;
/** Everybody at the table, from its left end. */
export const guests = (world: World): Actor[] => Object.keys(SEATS).flatMap(id => guest(world, id) ?? []);
/** Where somebody sits. */
export const seatOf = (dx: number): { x: number; y: number } => ({ x: TABLE.x + dx, y: TABLE.y - BEHIND });
