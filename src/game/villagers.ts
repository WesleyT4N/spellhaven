// Villagers. Stream C (villagers and talk) owns this file: where each villager is through the day, friendship,
// and what being hurt or killed does to them. What they say, talked to or soaked by a spell, is in talk.ts.
//
// A villager is an actor in its area's list (so spells, collision and drawing treat it like any other actor)
// plus a record here in world.villagers, keyed by the same id, for what only villagers have.
import { alive, dirOf, mend, newActor, setState, type Actor, type Dir } from './actors';
import { canStand } from './area';
import { STEP_HZ } from './clock';
import { PATHS } from './data/story';
import { VILLAGERS, type VillagerRow } from './data/villagers';
import type { GameEvent } from './events';
import { sheltering } from './defense/state';
import type { World } from './world';
import { areaIn, stateIn } from './here';
import { takenUp } from '../features/content';
import { skillTimes } from './skills';
import { speedShare } from './states';
import { missing, must } from '../must';

/** Walking speed in map pixels per second: half the mage's. Placeholder. */
export const VILLAGER_SPEED = 48;
/** Minutes since midnight when villagers head home, and when they are back at work. Placeholders. */
export const EVENING_STARTS = 18 * 60, MORNING_STARTS = 6 * 60;
/** Friendship is points; hearts are what is shown. Placeholders: 100 points a heart, five hearts. */
export const HEART_POINTS = 100, MAX_HEARTS = 5;
/** Points for the first talk with a villager each day. Placeholder: most friendship is meant to come from requests. */
export const CHAT_POINTS = 10;
/** HP a hurt villager gets back each morning. Placeholder: a third of their HP, so "a few days". */
export const REST_HP = 10;

export interface VillagerState {
  /** Friendship points, 0 to MAX_HEARTS * HEART_POINTS. */
  friendship: number;
  /** Has the mage talked to them yet? */
  met: boolean;
  /** Daytime lines heard so far (picks the next one). */
  talks: number;
  /** The day of the last talk that counted toward friendship; 0 for never. */
  talkedDay: number;
  /** The day a state they like last added friendship (missing: never). */
  likedDay?: number;
  /** Where they are on their route: standing at point `from` when the two are equal, else walking from it to `to`. */
  from: number; to: number;
  /** Their HP reached zero. They are gone for good. */
  dead: boolean;
}

export interface VillagersState {
  /** The day the villagers last saw, so a new morning is noticed whatever moved the clock. */
  day: number;
  byId: Record<string, VillagerState>;
}

export function newVillagers(): VillagersState {
  const byId: Record<string, VillagerState> = {};
  for (const v of VILLAGERS) byId[v.id] = { friendship: 0, met: false, talks: 0, talkedDay: 0, from: 0, to: 0, dead: false };
  return { day: 1, byId };
}

/** Put every villager at their daytime spot. Called by newWorld. */
export function placeVillagers(world: World): void {
  world.villagers.day = world.time.day;
  for (const v of VILLAGERS) {
    const spot = must(v.route[0], `the daytime spot of ${v.id}`);
    stateIn(world, v.area).actors.push(newActor({
      id: v.id, kind: 'villager', team: 'town', row: v.id, x: spot.x, y: spot.y, maxHp: v.hp, feet: { halfW: 9, halfD: 4 },
    }));
  }
}

// --- reading -------------------------------------------------------------------------------------------------

/** Whole hearts of friendship with a villager, 0 to MAX_HEARTS. */
export const hearts = (world: World, id: string): number => Math.floor((world.villagers.byId[id]?.friendship ?? 0) / HEART_POINTS);
/** Is this villager still alive? False for an id that is not a villager. */
export const villagerAlive = (world: World, id: string): boolean => world.villagers.byId[id]?.dead === false;
/** A villager who has lost HP is injured: they stay home until they are whole again. */
export const injured = (a: Actor): boolean => alive(a) && a.hp < a.maxHp;
/** Is it the part of the day villagers spend at home? */
export const isEvening = (world: World): boolean => world.time.minutes >= EVENING_STARTS || world.time.minutes < MORNING_STARTS;

/** The villager's actor, wherever it is. Undefined once they are dead and gone. */
export const villagerActor = (world: World, row: VillagerRow): Actor | undefined => stateIn(world, row.area).actors.find(a => a.id === row.id);
/** Is the story walking this villager about (story.ts)? Their own routine leaves them alone meanwhile. */
export const leading = (world: World, villager: string): boolean => { const l = world.story.lead; return l !== null && PATHS[l.path]?.villager === villager; };

// --- friendship ----------------------------------------------------------------------------------------------

/**
 * Change a villager's friendship by some points and report it. This is the only way friendship changes: talking
 * uses it, and so should a finished request. Nothing happens for the dead.
 */
export function addFriendship(world: World, events: GameEvent[], id: string, points: number): void {
  const rec = world.villagers.byId[id];
  if (!rec || rec.dead) return;
  const before = rec.friendship;
  rec.friendship = Math.max(0, Math.min(MAX_HEARTS * HEART_POINTS, before + (points > 0 ? Math.round(points * skillTimes(world, 'friendship')) : points)));
  if (rec.friendship !== before) events.push({ type: 'friendship', villager: id, gained: rec.friendship - before, points: rec.friendship, hearts: hearts(world, id) });
}

// --- the step ------------------------------------------------------------------------------------------------

/** The nearest of the 8 facings to a direction. */
export function facingToward(dx: number, dy: number): Dir | null {
  if (!dx && !dy) return null;
  const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  return dirOf(Math.round(Math.cos(a)), Math.round(Math.sin(a)));
}

/** Who a walking villager waits for: the mage and monsters. Villagers pass each other, so two never jam a lane. */
const inTheWay = (world: World, row: VillagerRow): Actor[] => [
  ...(world.mage.area === row.area ? [world.mage] : []),
  ...stateIn(world, row.area).actors.filter(a => a.kind !== 'villager'),
];

/**
 * Called once per step by stepWorld. Each villager: notices death, rests on a new morning, and walks toward the
 * end of their route that fits the time of day, one straight leg at a time. A villager nobody can see (the mage
 * is in another area, or a night has passed) is simply put where they should be.
 */
export function stepVillagers(world: World, events: GameEvent[]): void {
  const vs = world.villagers;
  const morning = world.time.day !== vs.day;
  vs.day = world.time.day;
  for (const row of VILLAGERS) {
    const rec = vs.byId[row.id] ?? missing(`the state of ${row.id}`);
    // I: from the bell on a defense day until the morning after, the defense night moves the villagers (defense.ts)
    // K: and the story walks whoever is showing the mage the way (story.ts)
    // and a villager out telling news is walked by gossip.ts, and one at supper by features/supper/
    if (rec.dead || takenUp(world, row.id) || sheltering(world, row.id) || leading(world, row.id) || world.memory.visits.some(v => v.who === row.id)) continue;
    const a = villagerActor(world, row);
    if (!a || !alive(a)) { rec.dead = true; continue; }
    a.t++;
    if (morning && injured(a)) {
      const amount = mend(a, REST_HP);
      events.push({ type: 'actor-healed', actor: a.id, amount, hp: a.hp, source: 'rest', x: a.x, y: a.y });
    }
    const goal = injured(a) || isEvening(world) ? row.route.length - 1 : 0;
    if (morning || world.mage.area !== row.area) settle(world, row, rec, a, goal);
    else walk(world, row, rec, a, goal);
  }
}

/** Put a villager straight on the route point nearest their goal that is free (the mage may be standing on it). */
function settle(world: World, row: VillagerRow, rec: VillagerState, a: Actor, goal: number): void {
  const area = areaIn(world, row.area), others = inTheWay(world, row);
  const back = goal === 0 ? 1 : -1;
  for (let i = goal; i >= 0 && i < row.route.length; i += back) {
    const p = row.route[i];
    if (!p || !canStand(area, p.x, p.y, a.feet, others, a)) continue;
    a.x = p.x; a.y = p.y;
    rec.from = rec.to = i;
    if (i === goal) a.dir = 'south';
    setState(a, 'idle');
    return;
  }
}

/** One step along the route toward point `goal`. A villager whose next step is blocked waits. */
function walk(world: World, row: VillagerRow, rec: VillagerState, a: Actor, goal: number): void {
  if (rec.from === rec.to) {
    if (rec.from === goal) { setState(a, 'idle'); return; }
    rec.to = rec.from + Math.sign(goal - rec.from);
  } else if (Math.sign(goal - rec.from) !== Math.sign(rec.to - rec.from)) {
    // the goal changed mid-leg: turn round and walk back along the same leg
    [rec.from, rec.to] = [rec.to, rec.from];
  }
  const p = must(row.route[rec.to], `point ${rec.to} of ${row.id}'s route`);
  // half speed while Muddy (states.ts)
  const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy), reach = (VILLAGER_SPEED / STEP_HZ) * speedShare(world, a.id);
  const arrive = d <= reach;
  const nx = arrive ? p.x : a.x + (dx / d) * reach, ny = arrive ? p.y : a.y + (dy / d) * reach;
  if (!canStand(areaIn(world, row.area), nx, ny, a.feet, inTheWay(world, row), a)) { setState(a, 'idle'); return; }
  a.dir = facingToward(dx, dy) ?? a.dir;
  a.x = nx; a.y = ny;
  setState(a, 'walk');
  if (!arrive) return;
  rec.from = rec.to;
  if (rec.from === goal) { a.dir = 'south'; setState(a, 'idle'); }
}
