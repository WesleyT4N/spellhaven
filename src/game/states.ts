// Lasting states: what a spell leaves behind on whoever it lands on (Wet, Burning, Muddy, Baked), and how the next
// spell reacts with it. effects.ts calls `landElement` for every element effect that lands on an actor, and
// stepWorld calls `stepStates` once a step to count them down and let Burning hurt. Each actor holds at most one
// state, and every state wears off on its own. For now the mage and monsters hold states; villagers, props, crops
// and the ground come with the world reacting (the spell crafting design's next step).
import { alive, hurt, type Actor, type Team } from './actors';
import type { Tag } from './effects';
import type { GameEvent } from './events';
import { actorsHere, findActor } from './here';
import { monsterRow, MONSTERS } from './data/monsters';
import type { World } from './world';
import { STEP_HZ } from './clock';

export const STATE_IDS = ['wet', 'burning', 'muddy', 'baked'] as const;
export type StateId = typeof STATE_IDS[number];
export const isStateId = (s: string): s is StateId => STATE_IDS.some(id => id === s);

/** How long each state lasts when it is first left, in steps (placeholders from the design: 20, 4, 8 and 3 seconds). */
export const STATE_STEPS: Readonly<Record<StateId, number>> = { wet: 20 * STEP_HZ, burning: 4 * STEP_HZ, muddy: 8 * STEP_HZ, baked: 3 * STEP_HZ };
/** A state made to last longer (water on Wet, fire on Burning, earth on Muddy) never runs past this many times its first length. */
export const LONGEST = 2;

/** A state on one actor: which, how many steps it has left, and who left it (Burning hurts on their behalf). */
export interface Held { id: StateId; left: number; by: string; team: Team }

export interface StatesState {
  /** By actor id. An actor with no state has no entry. */
  actors: Record<string, Held>;
}

export const newStates = (): StatesState => ({ actors: {} });

/**
 * What happened when an element landed on what an actor held. `wet`, `caught` (set Burning), `muddied` and
 * `baked` leave a state; `steam`, `doused`, `smothered`, `dried` and `washed` end one; `fanned` spreads Burning to
 * flammable things nearby; `longer` makes the state already there last longer.
 */
export const REACTIONS = ['wet', 'caught', 'muddied', 'baked', 'steam', 'doused', 'smothered', 'dried', 'washed', 'fanned', 'longer'] as const;
export type Reaction = typeof REACTIONS[number];

/** Burning takes this much HP every BURN_EVERY steps, from whoever is on the other side of the one who lit it. */
export const BURN_DAMAGE = 2, BURN_EVERY = STEP_HZ;
/** Steam's scald: everyone on the other side within this many pixels of a Wet thing that fire lands on takes this much fire damage. */
export const STEAM_REACH = 24, STEAM_DAMAGE = 8;
/** Fanned flames jump to flammable actors this close, in pixels. */
export const FAN_REACH = 40;
/** How near a Burning monster that `spreads` (the Bramble Imp) sets others alight, in map pixels. */
export const SPREAD_REACH = 32;
/** A Wet actor is shoved this many times as far. A Muddy one walks at this share of its speed; a Baked one not at all. */
export const WET_PUSH = 1.5, MUDDY_SPEED = 0.5;

/** Can this actor hold a state? The mage and monsters, for now. */
export const holdsStates = (a: Actor): boolean => a.kind === 'mage' || a.kind === 'monster' || a.kind === 'villager';
/** Does fire set this actor Burning? Monsters whose row says `burns`. Anything else only takes fire's damage. */
export const flammable = (a: Actor): boolean => a.kind === 'monster' && MONSTERS.some(m => m.id === a.row && m.burns === true);

/** The state an actor holds, or null. */
export const stateOf = (world: World, id: string): StateId | null => world.states.actors[id]?.id ?? null;

/** How fast an actor walks for its state, as a share of its usual speed: half while Muddy, not at all while Baked. */
export function speedShare(world: World, id: string): number {
  const s = stateOf(world, id);
  return s === 'muddy' ? MUDDY_SPEED : s === 'baked' ? 0 : 1;
}

/** How far a shove carries an actor for its state, as a share of the usual: farther while Wet. */
export const pushShare = (world: World, id: string): number => (stateOf(world, id) === 'wet' ? WET_PUSH : 1);

/** Leave a state on an actor, or take its state away (null). Says so with 'state-changed' when that changes anything. */
function put(world: World, events: GameEvent[], a: Actor, to: StateId | null, by: { id: string; team: Team }, why: Reaction | 'wore-off'): void {
  const had = world.states.actors[a.id];
  const from = had?.id ?? null;
  if (to === null) delete world.states.actors[a.id];
  else world.states.actors[a.id] = { id: to, left: STATE_STEPS[to], by: by.id, team: by.team };
  if (from !== to) events.push({ type: 'state-changed', actor: a.id, row: a.row, from, to, why, x: a.x, y: a.y });
}

/** Make the state an actor holds last longer: its first length again on top, up to LONGEST times that. */
function lengthen(held: Held): void {
  held.left = Math.min(held.left + STATE_STEPS[held.id], STATE_STEPS[held.id] * LONGEST);
}

/**
 * An element effect landed on an actor: leave a state, or react with the one it holds (the design's reaction
 * table, rows the element, columns the state). Emits 'reaction' for every named reaction. Returns the reaction, so
 * effects.ts can add what needs the effect pipeline (Steam's scald), or null when nothing happened.
 */
export function landElement(world: World, events: GameEvent[], tag: Tag, by: { id: string; team: Team }, a: Actor): Reaction | null {
  if (!holdsStates(a) || !alive(a)) return null;
  // no friendly fire: fire does nothing to a villager, so one is only ever Wet or Muddy
  if (a.kind === 'villager' && tag === 'fire') return null;
  const held = world.states.actors[a.id];
  const now = held?.id ?? null;
  let r: Reaction | null = null;
  if (tag === 'fire') {
    if (now === 'wet') { r = 'steam'; put(world, events, a, null, by, r); }
    else if (now === 'burning' && held) { r = 'longer'; lengthen(held); held.by = by.id; held.team = by.team; }
    else if (now === 'muddy') { r = 'baked'; put(world, events, a, 'baked', by, r); }
    else if (now === null && flammable(a)) { r = 'caught'; put(world, events, a, 'burning', by, r); }
  } else if (tag === 'water') {
    if (now === 'wet' && held) { r = 'longer'; lengthen(held); }
    else if (now === 'burning') { r = 'doused'; put(world, events, a, 'wet', by, r); }
    else if (now === 'muddy') { r = 'washed'; put(world, events, a, null, by, r); }
    else if (now === null) { r = 'wet'; put(world, events, a, 'wet', by, r); }
  } else if (tag === 'earth') {
    if (now === 'wet') { r = 'muddied'; put(world, events, a, 'muddy', by, r); }
    else if (now === 'burning') { r = 'smothered'; put(world, events, a, null, by, r); }
    else if (now === 'muddy' && held) { r = 'longer'; lengthen(held); }
  } else if (tag === 'wind') {
    if (now === 'wet' || now === 'muddy') { r = 'dried'; put(world, events, a, null, by, r); }
    else if (now === 'burning') {
      events.push({ type: 'reaction', reaction: 'fanned', actor: a.id, source: by.id, x: a.x, y: a.y });
      fan(world, events, a, by);
      return 'fanned';
    }
  }
  if (r) events.push({ type: 'reaction', reaction: r, actor: a.id, source: by.id, x: a.x, y: a.y });
  return r;
}

/** Wind on something Burning: the flames jump to every flammable actor close by that holds no state yet. */
function fan(world: World, events: GameEvent[], from: Actor, by: { id: string; team: Team }, reach = FAN_REACH, why: Reaction = 'fanned'): void {
  const lit = world.states.actors[from.id];
  if (!lit) return;
  for (const o of actorsHere(world)) {
    if (o === from || !alive(o) || !flammable(o) || world.states.actors[o.id] || Math.hypot(o.x - from.x, o.y - from.y) > reach) continue;
    put(world, events, o, 'burning', { id: lit.by, team: lit.team }, why);
    events.push({ type: 'reaction', reaction: 'caught', actor: o.id, source: by.id, x: o.x, y: o.y });
  }
}

/**
 * Once a step: every state counts down and wears off at 0 ('state-changed' with why 'wore-off'), and Burning takes
 * BURN_DAMAGE every BURN_EVERY steps from a holder on the other side of whoever lit it. Those hurts are marked
 * `dot`, so they make no hit pause, shove or stagger. A state on an actor that is down, or not in the mage's area
 * (he left it), goes with it.
 */
export function stepStates(world: World, events: GameEvent[]): void {
  for (const [id, held] of Object.entries(world.states.actors)) {
    const a = findActor(world, id);
    if (!a || !alive(a)) { delete world.states.actors[id]; continue; }
    held.left--;
    if (held.id === 'burning' && held.left % BURN_EVERY === 0 && held.team !== a.team && a.invuln <= 0) {
      const amount = hurt(a, BURN_DAMAGE);
      if (amount > 0) events.push({ type: 'actor-hurt', actor: a.id, amount, hp: a.hp, tag: 'fire', source: held.by, x: a.x, y: a.y, dot: true });
      if (a.hp <= 0) {
        events.push({ type: 'actor-died', actor: a.id, kind: a.kind, row: a.row, source: held.by, x: a.x, y: a.y });
        delete world.states.actors[id];
        continue;
      }
    }
    // a Burning imp sets the others that burn near it alight, once a second, in the name of whoever lit it
    if (held.id === 'burning' && held.left % BURN_EVERY === 0 && a.kind === 'monster' && monsterRow(a.row).spreads) {
      fan(world, events, a, { id: held.by, team: held.team }, SPREAD_REACH, 'caught');
    }
    if (held.left <= 0) put(world, events, a, null, { id: held.by, team: held.team }, 'wore-off');
  }
}
