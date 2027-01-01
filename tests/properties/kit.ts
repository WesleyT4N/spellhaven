// What every file of properties here is written with: `check`, which plays one property, and the makers of random play
// (stretches and sessions of presses, spots to stand on, times of day).
import fc from 'fast-check';
import { DIRS, WALKER_FEET, type Dir } from '../../src/game/actors';
import { areaH, areaW, canStand } from '../../src/game/area';
import { areaIn, stateIn } from '../../src/game/here';
import { town } from '../../src/game/areas/town';
import { countItem } from '../../src/game/bag';
import { STEP_HZ } from '../../src/game/clock';
import type { GameEvent } from '../../src/game/events';
import { IDLE, type Intent } from '../../src/game/intent';
import { WALK_SPEED } from '../../src/game/mage';
import { DAY_END, DAY_START } from '../../src/game/calendar';
import { STEPS_PER_MINUTE } from '../../src/game/time';
import { newWorld, stepWorld, type World } from '../../src/game/world';
import { RUNS } from '../helpers/depth';

/** `PROPS_PART=2/4` checks only every fourth property, from the third on: tests/run.ts splits them over the cores that way. */
const partMatch = /^(\d+)\/(\d+)$/.exec(process.env.PROPS_PART ?? '');
const PART = Number(partMatch?.[1] ?? 0), PARTS = Number(partMatch?.[2] ?? 1);
let seen = 0, held = 0;
/** Check that `prop` holds for everything `arb` can make. */
export const check = <T>(name: string, arb: fc.Arbitrary<T>, prop: (v: T) => void, runs = RUNS): void => {
  if (seen++ % PARTS !== PART || (process.env.FC_ONLY && !name.includes(process.env.FC_ONLY))) return;
  const t0 = Date.now();
  try {
    fc.assert(fc.property(arb, prop), { numRuns: runs, ...(process.env.FC_SEED ? { seed: Number(process.env.FC_SEED), path: process.env.FC_PATH } : {}) });
    held++;
    if (process.env.FC_TIMES) console.log(`${Date.now() - t0} ms  ${name}`);
  } catch (e) {
    console.error(`property failed: ${name}`);
    throw e;
  }
};
process.on('exit', code => { if (!code) console.log(`${held} properties ok (${RUNS} runs each${PARTS > 1 ? `, part ${PART + 1} of ${PARTS}` : ''})`); });

export const axis = fc.constantFrom(-1, 0, 1);
/** A stretch of play: one intent held for a while, sometimes with a press on its first step. */
export const stretch = fc.record({
  hold: fc.integer({ min: 1, max: 45 }),
  x: axis, y: axis,
  press: fc.constantFrom('none', 'none', 'none', 'cast', 'cast', 'dodge', 'dodge', 'rune0', 'rune1', 'rune2', 'rune3', 'interact', 'quick', 'saved', 'lock', 'next', 'last', 'clear', 'wall', 'ring', 'bolt'),
});
/** A whole session as one intent per step. */
export const session: fc.Arbitrary<Intent[]> = fc.array(stretch, { minLength: 1, maxLength: 40 }).map(parts => parts.flatMap(p => {
  const held: Intent = { ...IDLE, x: p.x, y: p.y };
  const first: Intent = { ...held, cast: p.press === 'cast', dodge: p.press === 'dodge', interact: p.press === 'interact', saved: p.press === 'saved', lock: p.press === 'lock',
    rune: p.press.startsWith('rune') ? Number(p.press.slice(4)) : null, quick: p.press === 'quick' ? 0 : null,
    ...(p.press === 'clear' ? { clear: true } : {}),
    ...(p.press === 'wall' || p.press === 'ring' || p.press === 'bolt' ? { shape: p.press } : {}),
    ...(p.press === 'next' ? { cycle: 1 as const } : p.press === 'last' ? { cycle: -1 as const } : {}) };
  return [first, ...Array.from({ length: p.hold - 1 }, () => held)];
}));
export const seed = fc.integer({ min: 0, max: 0xffffffff });
export const dir = fc.constantFrom<Dir>(...DIRS);
/** The town as it stands in a World of day 1: with what a job has put there (the boulder at the smithy). */
const townNow = areaIn(newWorld(1), 'town');
/** A point somewhere in the town where a walker can stand. */
export const standableIn = (x0: number, y0: number, x1: number, y1: number): fc.Arbitrary<{ x: number; y: number }> =>
  fc.record({ x: fc.integer({ min: x0 * 8, max: x1 * 8 }).map(v => v / 8), y: fc.integer({ min: y0 * 8, max: y1 * 8 }).map(v => v / 8) })
    .filter(p => canStand(townNow, p.x, p.y, WALKER_FEET));
export const standable = standableIn(0, 0, areaW(town), areaH(town));

export const playAll = (w: World, steps: Intent[]): GameEvent[] => steps.flatMap(i => stepWorld(w, i));
export const STEP_DIST = WALK_SPEED / STEP_HZ;
/** A time of day and how far into its minute the clock is. */
export const clock = fc.record({ minutes: fc.integer({ min: DAY_START, max: DAY_END - 1 }), tick: fc.integer({ min: 0, max: STEPS_PER_MINUTE - 1 }) });
/** A stretch of play as one intent per step, with only the presses that do something in the town. */
export const intentsOf = (p: { hold: number; x: number; y: number; press: string }): Intent[] => {
  const held: Intent = { ...IDLE, x: p.x, y: p.y };
  const first: Intent = { ...held, cast: p.press === 'cast', interact: p.press === 'interact', rune: p.press.startsWith('rune') ? Number(p.press[4]) : null };
  return [first, ...Array.from({ length: p.hold - 1 }, () => held)];
};
/** A villager of the town, while they live. */
export const villagerOf = (w: World, id: string) => stateIn(w, 'town').actors.find(a => a.id === id);

/** What the mage has of an item: in the bag, and spilled on the ground (or flying to him) waiting to go in. */
export const owned = (w: World, item: string): number => countItem(w.bag, item) + w.drops.list.reduce((n, d) => n + (d.item === item ? d.count : 0), 0);
