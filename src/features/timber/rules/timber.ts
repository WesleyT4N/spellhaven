// Wood cutting: the wind does the axe work.
//
// A tree is a Prop with a `tree` (a row of tables.ts). In an area where trees can be cut (the forest), every
// effect that lands on one with a `cut` bites that deep into its trunk: the plain wind spell cuts 1 and the same
// rune twice cuts through at once. When the cuts reach the row's toughness the tree falls, pays its wood out
// on the ground where the crown fell (drops.ts), and leaves a stump. The stump blocks the ground the trunk did, so nothing about walking changes.
// The tree stands again once its row's regrowDays have passed, so nothing has to tick: like a gathering spot, the
// calendar moving on is what grows it back.
//
// A cut the mage makes lands like a hit in a fight: the world holds still for a moment (hitFeel.ts), and the scene
// shakes the tree and the screen.
//
// Spells reach a tree through the 'effect-landed' event, the same as everything else that reacts to a spell, so a
// bolt, a spray or a ring that carries a cut all work, and a wide one cuts every tree it covers.
import type { Prop } from '../../../game/area';
import { areaOf } from '../../../game/areas';
import { spill } from '../../../game/drops';
import type { GameEvent } from '../../../game/events';
import { findActor, stateIn } from '../../../game/here';
import { pauseFor, type Tier } from '../../../game/hitFeel';
import { rand } from '../../../game/rng';
import { skillMore } from '../../../game/skills';
import type { World } from '../../../game/world';
import type { FeatureRules } from '../../kinds';
import { treeRow } from './tables';

/** The areas whose trees can be cut. Decided: the forest; the trees of the town and the hill stay standing. */
export const TIMBER_AREAS: readonly string[] = ['forest'];

/** How hard a cut and the felling stroke land, as hit tiers (hitFeel.ts): the mage's own pause the world like a solid hit and a big one. */
export const CUT_TIER: Tier = 1, FELL_TIER: Tier = 2;
/**
 * A felled tree's wood pops out where its crown comes down: this far to the side it falls (map pixels), this many
 * steps after the felling stroke, which is when the view (../look/view.ts) has the crown land.
 */
export const FALL_SPILL = 46, FALL_STEPS = 35;

/** The prop-state keys: cuts made in a standing tree, and the day it was felled. */
const CUTS = 'cuts', FELLED = 'felledDay';

/** Can this prop be cut down here? */
export const cuttable = (area: string, prop: Prop): boolean => !!prop.tree && TIMBER_AREAS.includes(area);

/** Is this tree down, a stump growing back? False for a prop that is not a tree. */
export function felled(world: World, area: string, prop: Prop): boolean {
  if (!prop.tree) return false;
  const day = stateIn(world, area).props[prop.id]?.[FELLED];
  return day !== undefined && world.time.day < day + treeRow(prop.tree).regrowDays;
}

/** The day a felled tree stands again, or null if it is standing now (or is not a tree). */
export function standsOn(world: World, area: string, prop: Prop): number | null {
  const day = stateIn(world, area).props[prop.id]?.[FELLED];
  if (!prop.tree || day === undefined || !felled(world, area, prop)) return null;
  return day + treeRow(prop.tree).regrowDays;
}

/** How many cuts a standing tree has taken: 0 for one that is whole, down, or has grown back. */
export function cutsIn(world: World, area: string, prop: Prop): number {
  const state = stateIn(world, area).props[prop.id];
  if (!prop.tree || !state || state[FELLED] !== undefined) return 0;
  return state[CUTS] ?? 0;
}

/** The cuts this step's effects made, and the trees they brought down. */
function stepTimber(world: World, events: GameEvent[]): void {
  const here = world.mage.area;
  if (!TIMBER_AREAS.includes(here)) return;
  // read only what was reported before this line: spill() below adds to the same list
  for (const e of events.slice()) {
    if (e.type !== 'effect-landed' || e.target.kind !== 'prop' || !e.effect.cut || e.effect.cut <= 0) continue;
    const id = e.target.id;
    const prop = areaOf(here).props.find(p => p.id === id);
    if (!prop?.tree || !cuttable(here, prop) || felled(world, here, prop)) continue;
    const row = treeRow(prop.tree), props = stateIn(world, here).props;
    const cuts = Math.min(row.toughness, cutsIn(world, here, prop) + e.effect.cut);
    // it falls away from whoever cut it: east if they stand to its west (or dead in line), else west
    const from = findActor(world, e.source);
    const away: 1 | -1 = from && from.x > prop.x ? -1 : 1;
    const mine = e.source === world.mage.id;
    if (cuts < row.toughness) {
      props[id] = { [CUTS]: cuts };
      events.push({ type: 'tree-cut', prop: id, tree: row.id, cuts, of: row.toughness, away, x: prop.x, y: prop.y, pause: mine ? pauseFor(world, CUT_TIER) : 0 });
      continue;
    }
    const count = row.min + Math.floor(rand(world.rng) * (row.max - row.min + 1)) + skillMore(world, 'logs');
    props[id] = { [FELLED]: world.time.day };
    spill(world, events, row.item, count, prop.x + away * FALL_SPILL, prop.y, undefined, FALL_STEPS);
    events.push({ type: 'tree-felled', prop: id, tree: row.id, item: row.item, count, away, x: prop.x, y: prop.y, pause: mine ? pauseFor(world, FELL_TIER) : 0 });
  }
}

export const timberRules: FeatureRules = { step: stepTimber };
