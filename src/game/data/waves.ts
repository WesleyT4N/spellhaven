// The defense night as a table: where monsters come in (the gates) and who comes when (the waves). Stream I owns
// it. Decided: a night comes every third day (time.ts) and it is lost when the inn falls. Decided (Wes, 2026-12-19):
// the beach's and the mine's monsters raid too, with monsters made for the raids, and a boss leads every raid, the
// first included. So each night is a raid: one of the tables below, a different one from the night before, whose
// last wave brings its boss. The gates, the raids, who is in them and every time are placeholders. ../defense.ts runs it.
import { TILE } from '../area';
import { nightNumber } from '../calendar';
import { isBoss } from './monsters';

/**
 * Where monsters walk into the town, in map pixels: one gate at each of its four ways out. The east road from the
 * forest, the road south to the beach, the path north up to the mountain and its mine, and the west road to the hill.
 * Decided (Wes, 2026-12-19): the groups of a wave come in at several gates, not all from one side.
 */
export const GATES: Record<string, { name: string; x: number; y: number }> = {
  east: { name: 'east gate', x: 46.4 * TILE, y: 12 * TILE },
  south: { name: 'south gate', x: 24 * TILE, y: 27.2 * TILE },
  north: { name: 'north gate', x: 9.25 * TILE, y: 1.8 * TILE },
  west: { name: 'west gate', x: 1.6 * TILE, y: 9 * TILE },
};

export interface WaveRow {
  /** Which wave of the night this group belongs to, from 1. Groups of one wave arrive together. */
  wave: number;
  /** Game minutes after the night begins. */
  at: number;
  gate: keyof typeof GATES;
  /** A row id in monsters.ts. */
  monster: string;
  count: number;
  /** Its health as a share of its row's (a boss on a small night, or grown on a later one). 1 when absent. */
  hp?: number;
}

/** A raid: who comes on one night. Its last wave brings its boss, the one row whose monster is a boss. */
export interface Raid {
  /** Names the raid: its signs in the script (`card.scout-<id>`, `card.dusk-<id>`) hang on it. */
  id: string;
  rows: WaveRow[];
}

const row = (wave: number, at: number, gate: keyof typeof GATES, monster: string, count = 1, hp?: number): WaveRow =>
  ({ wave, at, gate, monster, count, ...(hp === undefined ? {} : { hp }) });

/**
 * The first night (day 4): a small one, three days after he arrived, so that the town's mage learns what a night
 * is before the big ones. Its boss is the Briar Mother at half her health.
 */
export const FIRST_RAID: Raid = { id: 'first', rows: [
  row(1, 6, 'east', 'bramble-imp', 2),
  row(1, 8, 'south', 'bramble-imp', 1),
  row(2, 45, 'south', 'bramble-imp', 1),
  row(2, 45, 'north', 'dusk-moth', 1),
  row(2, 48, 'east', 'capling', 1),
  row(3, 90, 'east', 'briar-mother', 1, 0.5),
  row(3, 94, 'south', 'bramble-imp', 2),
  row(3, 94, 'west', 'bramble-imp', 1),
] };

/**
 * The raids of every night after the first, taken in turn. The deep host comes down from the mine and up off the
 * beach behind the Slag Golem; the briar host is the forest's, behind the Briar Mother; the dusk host is a mix.
 * Every wave comes in at two gates or more, and each raid leans on different gates.
 */
export const RAIDS: Raid[] = [
  { id: 'deep', rows: [
    row(1, 6, 'north', 'rubble-mite', 3),
    row(1, 8, 'south', 'shell-crab', 1),
    row(2, 40, 'north', 'drip-slime', 1),
    row(2, 40, 'east', 'rubble-mite', 2),
    row(2, 43, 'south', 'drip-slime', 1),
    row(3, 80, 'north', 'bark-ram', 1),
    row(3, 80, 'west', 'rubble-mite', 2),
    row(3, 84, 'south', 'shell-crab', 1),
    row(3, 84, 'south', 'drip-slime', 1),
    row(4, 120, 'east', 'bark-ram', 1),
    row(4, 120, 'east', 'rubble-mite', 2),
    row(4, 124, 'north', 'drip-slime', 2),
    row(4, 124, 'north', 'balm-toad', 1),
    row(4, 124, 'south', 'shell-crab', 1),
    row(5, 150, 'north', 'slag-golem', 1),
    row(5, 154, 'east', 'rubble-mite', 3),
    row(5, 154, 'south', 'drip-slime', 1),
    row(5, 154, 'west', 'bark-ram', 1),
  ] },
  { id: 'briar', rows: [
    row(1, 6, 'east', 'bramble-imp', 3),
    row(1, 8, 'north', 'dusk-moth', 2),
    row(2, 40, 'south', 'bramble-imp', 2),
    row(2, 40, 'west', 'dusk-moth', 2),
    row(2, 43, 'east', 'capling', 1),
    row(2, 43, 'east', 'bramble-imp', 1),
    row(3, 80, 'east', 'lantern-shade', 1),
    row(3, 80, 'east', 'balm-toad', 1),
    row(3, 84, 'south', 'dusk-moth', 2),
    row(3, 84, 'north', 'bramble-imp', 2),
    row(4, 120, 'west', 'bark-ram', 1),
    row(4, 120, 'south', 'capling', 1),
    row(4, 124, 'east', 'bramble-imp', 2),
    row(4, 124, 'north', 'dusk-moth', 2),
    row(5, 150, 'east', 'briar-mother', 1),
    row(5, 154, 'south', 'bramble-imp', 3),
    row(5, 154, 'west', 'balm-toad', 1),
    row(5, 154, 'north', 'capling', 1),
  ] },
  { id: 'dusk', rows: [
    row(1, 6, 'west', 'dusk-moth', 3),
    row(1, 8, 'south', 'shell-crab', 1),
    row(2, 40, 'east', 'lantern-shade', 1),
    row(2, 40, 'north', 'rubble-mite', 2),
    row(2, 43, 'south', 'drip-slime', 1),
    row(2, 43, 'west', 'dusk-moth', 2),
    row(3, 80, 'north', 'bark-ram', 1),
    row(3, 80, 'north', 'balm-toad', 1),
    row(3, 84, 'east', 'capling', 2),
    row(3, 84, 'south', 'bramble-imp', 2),
    row(4, 120, 'east', 'lantern-shade', 1),
    row(4, 120, 'west', 'dusk-moth', 3),
    row(4, 124, 'south', 'bark-ram', 1),
    row(4, 124, 'north', 'rubble-mite', 2),
    row(5, 150, 'west', 'slag-golem', 1, 1.2),
    row(5, 154, 'east', 'bramble-imp', 2),
    row(5, 154, 'north', 'balm-toad', 1),
    row(5, 154, 'south', 'drip-slime', 1),
  ] },
];

/** Once every raid has come, they come round again harder: each time round, a group of two or more grows by one and the boss's health by this share. */
export const ROUND_BOSS_HP = 0.3;

const made = new Map<number, Raid>();
/** The raid of a defense day's night. The same day always gives the same raid (and the same object). */
export function raidOf(day: number): Raid {
  const night = nightNumber(day);
  if (night <= 1) return FIRST_RAID;
  const known = made.get(night);
  if (known) return known;
  const base = RAIDS[(night - 2) % RAIDS.length] ?? FIRST_RAID, round = Math.floor((night - 2) / RAIDS.length);
  const raid: Raid = round === 0 ? base : { id: base.id, rows: base.rows.map(r => isBoss(r.monster)
    ? { ...r, hp: (r.hp ?? 1) * (1 + ROUND_BOSS_HP * round) }
    : { ...r, count: r.count + (r.count >= 2 ? round : 0) }) };
  made.set(night, raid);
  return raid;
}

/** The groups of a defense day's night. */
export const wavesOf = (day: number): WaveRow[] => raidOf(day).rows;
/** How many waves that night has. */
export const waveCount = (day: number): number => Math.max(...wavesOf(day).map(w => w.wave));
/** The boss that leads that night's raid: its row in monsters.ts. */
export function bossOf(day: number): string {
  const boss = wavesOf(day).find(r => isBoss(r.monster));
  if (!boss) throw new Error(`the raid of day ${day} has no boss`);
  return boss.monster;
}
/** The monsters of that night's raid, each kind once, in the order they first come (the boss among them). */
export const castOf = (day: number): string[] => [...new Set(wavesOf(day).map(r => r.monster))];
