// Villagers. Stream C (villagers and talk) owns this file: where each villager is through the day, talking to
// them, friendship, and what being hurt or killed does to them.
//
// A villager is an actor in its area's list (so spells, collision and drawing treat it like any other actor)
// plus a record here in world.villagers, keyed by the same id, for what only villagers have.
import { alive, dirOf, mend, newActor, setState, type Actor, type Dir } from './actors';
import { canStand } from './area';
import { areaOf } from './areas';
import { STEP_HZ } from './clock';
import { isSoaked, VILLAGERS, villagerRow, type VillagerRow } from './data/villagers';
import { eventsOf, type GameEvent } from './events';
import { sheltering } from './defense';
import { requestTalk } from './requests';
import { withTown } from './script';
import { leading, storyTalk, townName } from './story';
import type { World } from './world';
import { stateIn } from './here';
import { speedShare } from './states';
import { must } from '../must';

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

// --- friendship ----------------------------------------------------------------------------------------------

/**
 * Change a villager's friendship by some points and report it. This is the only way friendship changes: talking
 * uses it, and so should a finished request. Nothing happens for the dead.
 */
export function addFriendship(world: World, events: GameEvent[], id: string, points: number): void {
  const rec = world.villagers.byId[id];
  if (!rec || rec.dead) return;
  const before = rec.friendship;
  rec.friendship = Math.max(0, Math.min(MAX_HEARTS * HEART_POINTS, before + points));
  if (rec.friendship !== before) events.push({ type: 'friendship', villager: id, gained: rec.friendship - before, points: rec.friendship, hearts: hearts(world, id) });
}

// --- the step ------------------------------------------------------------------------------------------------

/** The nearest of the 8 facings to a direction. */
function dirToward(dx: number, dy: number): Dir | null {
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
  remark(world, events);
  const vs = world.villagers;
  const morning = world.time.day !== vs.day;
  vs.day = world.time.day;
  for (const row of VILLAGERS) {
    const rec = must(vs.byId[row.id], `the state of ${row.id}`);
    // I: from the bell on a defense day until the morning after, the defense night moves the villagers (defense.ts)
    // K: and the story walks whoever is showing the mage the way (story.ts)
    if (rec.dead || sheltering(world, row.id) || leading(world, row.id)) continue;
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
  const area = areaOf(row.area), others = inTheWay(world, row);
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
  if (!canStand(areaOf(row.area), nx, ny, a.feet, inTheWay(world, row), a)) { setState(a, 'idle'); return; }
  a.dir = dirToward(dx, dy) ?? a.dir;
  a.x = nx; a.y = ny;
  setState(a, 'walk');
  if (!arrive) return;
  rec.from = rec.to;
  if (rec.from === goal) { a.dir = 'south'; setState(a, 'idle'); }
}

// --- remarks -------------------------------------------------------------------------------------------------

/**
 * A spell left a villager Wet or Muddy this step (a 'state-changed' from stepStates' landing, not a wearing off):
 * they say their line for it over their head ('villager-remark'), and a state they like adds a little friendship,
 * once a day. Being made Wet again while Wet says nothing.
 */
function remark(world: World, events: GameEvent[]): void {
  for (const e of eventsOf(events, 'state-changed')) {
    if (e.why === 'wore-off' || !isSoaked(e.to)) continue;
    const row = villagerRow(e.actor), rec = world.villagers.byId[e.actor];
    if (!row || !rec || rec.dead) continue;
    const feels = row.feels[e.to] ?? 'remarks';
    events.push({ type: 'villager-remark', villager: row.id, line: withTown(e.to === 'wet' ? row.talk.wet : row.talk.muddy, townName(world)), state: e.to, feels, x: e.x, y: e.y });
    if (feels === 'likes' && rec.likedDay !== world.time.day) {
      rec.likedDay = world.time.day;
      addFriendship(world, events, row.id, CHAT_POINTS);
    }
  }
}

// --- talking -------------------------------------------------------------------------------------------------

/**
 * Called by stepWorld right after stepInteract. If the interact key reached a villager, they turn to the mage and
 * say a line ('talk'), and the first talk of each day adds a little friendship.
 */
export function stepTalk(world: World, events: GameEvent[]): void {
  for (const e of eventsOf(events, 'interact')) {
    if (e.target.kind !== 'actor') continue;
    const row = villagerRow(e.target.id), rec = world.villagers.byId[e.target.id];
    const a = row && villagerActor(world, row);
    if (!row || !rec || rec.dead || !a || !alive(a)) continue;
    a.dir = dirToward(world.mage.x - a.x, world.mage.y - a.y) ?? a.dir;
    let line: string;
    // K: the story comes first, when it has something for them to say (story.ts)
    const told = storyTalk(world, events, row.id);
    // once they have met, a request comes before small talk: handing in, thanks, asking, a reminder (requests.ts)
    const asked = !told && !injured(a) && rec.met ? requestTalk(world, events, row.id) : null;
    if (told) line = must(told[0], 'a story line');
    else if (injured(a)) line = row.talk.hurt;
    else if (!rec.met) line = row.talk.hello;
    else if (asked) line = asked.line;
    else if (isEvening(world)) line = row.talk.evening;
    else line = must(row.talk.day[rec.talks++ % row.talk.day.length], `a day line of ${row.id}`);
    rec.met = true;
    // any line of the script may name the town
    line = withTown(line, townName(world));
    events.push(asked ? { type: 'talk', villager: row.id, line, request: asked.request, about: asked.about }
      : told && told.length > 1 ? { type: 'talk', villager: row.id, line, more: told.slice(1) } : { type: 'talk', villager: row.id, line });
    if (rec.talkedDay !== world.time.day) {
      rec.talkedDay = world.time.day;
      addFriendship(world, events, row.id, CHAT_POINTS);
    }
  }
}
