// The mine's rules: going down floor by floor, breaking rock with earth spells, and the ways down opening.
//
// The floors are laid out in floor.ts from a seed; what the World keeps is which floor the mage is on, its
// seed, the deepest floor reached, the deepest lift stop reached (every fifth floor, tables.ts), whether this
// floor's monsters are all beaten, and per rock the chips it has taken (world.areas.mine.props). Each time he comes
// onto a floor (down the mouth, the lift or a hole) it is a fresh floor: a new seed from the World's dice, its rocks
// whole and its monsters standing.
//
// Earth spells break rock the way wind spells cut trees (timber.ts): every effect with a `chip` that lands on a rock
// chips it that much, and it breaks once its chips reach its toughness. A small earth spell chips, the big one
// breaks a plain stone at once; ore and crystal take more. A broken rock pays out what it holds on the ground
// (drops.ts), and the one the floor's hidden hole lies under shows the hole. A chip lands like a hit in a fight: the
// world holds still a moment (hitFeel.ts).
import { DOWN, MINE, floorOf, liftStop, mineFloor, CHIPS, chipsOf } from './floor';
import { LIFT_EXIT } from './mountain';
import { LIFT_EVERY, rockRow } from './tables';
import type { GameEvent } from '../../../game/events';
import { pauseFor, type Tier } from '../../../game/hitFeel';
import { spill } from '../../../game/drops';
import { alive } from '../../../game/actors';
import { packUp } from '../../../game/defense/placing';
import { removeMonsters, spawnMonster } from '../../../game/monsters';
import { rand } from '../../../game/rng';
import { skillMore } from '../../../game/skills';
import { areaHere, stateIn } from '../../../game/here';
import type { World } from '../../../game/world';
import type { FeatureRules } from '../../kinds';

export interface MineState {
  /** The floor the mage is on, or was last on: 0 before he has been down. */
  floor: number;
  /** The seed that floor was laid out from (floor.ts). */
  seed: number;
  /** The deepest floor he has reached. */
  deepest: number;
  /** The deepest lift stop he has reached (a floor that is a multiple of LIFT_EVERY), 0 for none: where the lift goes. */
  lift: number;
  /** Every monster on this floor is beaten, so the far hole is open. */
  cleared: boolean;
}

export const newMine = (): MineState => ({ floor: 0, seed: 1, deepest: 0, lift: 0, cleared: false });

/** How hard a chip and the breaking blow land, as hit tiers (hitFeel.ts), when they are the mage's. */
export const CHIP_TIER: Tier = 1, BREAK_TIER: Tier = 2;

/** How an exit into the mine takes the mage down: through a hole, by the lift, or in at the mouth. */
export const wayIn = (exit: string): 'hole' | 'lift' | 'mouth' => (exit.startsWith(DOWN) ? 'hole' : exit === LIFT_EXIT.id ? 'lift' : 'mouth');

/** The way down is lit and not yet open: her seal lies on the first floor the lift stops at. */
const wayShines = (world: World): boolean => world.floors.light && !world.descent.open;

/** The floor an exit into the mine leads to: one down through a hole, the lift's stop by the lift, else the first. While the spire's light lies on the last mage's seal (features/descent/), the lift stops there. */
export function nextFloor(world: World, exit: string): number {
  const by = wayIn(exit);
  return by === 'hole' ? world.mine.floor + 1 : by === 'lift' ? (wayShines(world) ? LIFT_EVERY : Math.max(1, world.mine.lift)) : 1;
}

/**
 * Make `floor` the floor the mage is on: a new layout from the World's dice, every rock whole, its monsters standing
 * on their spots. The defenses he set down and did not use are back in his pack, and pieces still lying on the floor he left come down with him. Returns where he arrives.
 */
export function enterFloor(world: World, floor: number, events: GameEvent[], by: 'mouth' | 'lift' | 'hole' = 'mouth'): { x: number; y: number } {
  const seed = Math.floor(rand(world.rng) * 0x7fffffff) + 1;
  const reached = floor > world.mine.deepest, stop = liftStop(floor) && floor > world.mine.lift;
  world.mine = {
    floor, seed, cleared: false,
    deepest: Math.max(world.mine.deepest, floor),
    lift: stop ? floor : world.mine.lift,
  };
  for (const a of removeMonsters(world, MINE, () => true)) delete world.states.actors[a.id];
  packUp(world, MINE);
  const state = stateIn(world, MINE);
  state.actors = [];
  state.props = {};
  const plan = mineFloor(floor, seed), start = plan.area.start;
  plan.monsters.forEach((m, i) => spawnMonster(world, MINE, m.row, `mine:${floor}:${i + 1}`, m.x, m.y));
  for (const d of world.drops.list) if (d.area === MINE) { d.x = start.x; d.y = start.y + 12; d.vx = 0; d.vy = 0; }
  events.push({ type: 'floor-entered', floor, reached, lift: stop, by });
  return start;
}

/** Once per step: the chips this step's earth spells made, rocks breaking, and the floor being cleared. */
export function stepMine(world: World, events: GameEvent[]): void {
  if (world.mage.area !== MINE) return;
  const plan = floorOf(world), area = areaHere(world), props = stateIn(world, MINE).props;
  // read only what was reported before this line: spill() below adds to the same list
  for (const e of events.slice()) {
    if (e.type !== 'effect-landed' || e.target.kind !== 'prop' || !e.effect.chip || e.effect.chip <= 0) continue;
    const id = e.target.id, rock = plan.rocks.find(r => r.id === id);
    if (!rock || !area.props.some(p => p.id === id)) continue; // not a rock, or already broken
    const row = rockRow(rock.rock), chips = Math.min(row.toughness, chipsOf(world, id) + e.effect.chip), mine = e.source === world.mage.id;
    props[id] = { [CHIPS]: chips };
    if (chips < row.toughness) {
      events.push({ type: 'rock-chipped', prop: id, rock: row.id, chips, of: row.toughness, x: rock.x, y: rock.y, pause: mine ? pauseFor(world, CHIP_TIER) : 0 });
      continue;
    }
    const count = row.min + Math.floor(rand(world.rng) * (row.max - row.min + 1)) + skillMore(world, 'rocks');
    spill(world, events, row.item, count, rock.x, rock.y - 6);
    events.push({ type: 'rock-broken', prop: id, rock: row.id, item: row.item, count, hole: id === plan.hidden, x: rock.x, y: rock.y, pause: mine ? pauseFor(world, BREAK_TIER) : 0 });
  }
  if (!world.mine.cleared && !stateIn(world, MINE).actors.some(a => a.kind === 'monster' && alive(a))) {
    world.mine.cleared = true;
    events.push({ type: 'floor-cleared', floor: world.mine.floor, x: plan.open.x, y: plan.open.y });
  }
}

export const mineRules: FeatureRules = {
  step: stepMine,
  // the mine is a fresh floor each time he comes onto one: he arrives at its ladder
  arrive: (world, exit, events) => (exit.to === MINE ? enterFloor(world, nextFloor(world, exit.id), events, wayIn(exit.id)) : null),
};
