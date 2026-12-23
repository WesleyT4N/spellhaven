// The clock and the end of a day. Stream B (day loop and save) owns this file. The calendar it counts in (the
// hours of a day, the week, which days bring a defense night) is calendar.ts.
//
// The clock turns steps into game minutes and a day into the next. A day runs from 6 AM until the mage goes to
// bed, and no later than 1 AM: still awake then, he passes out and wakes late with half his mana. The whole
// change of day happens inside one step, so a save never catches the night half done.
//
// Other systems hang off this in two ways: they read `world.time` (is it evening, which day of the week), and
// they read the 'day-started' event, which stepTime reports before any other system runs in that step.
import { holdsClock } from '../features/content';
import { canStand } from './area';
import { DAY_END, DAY_START, EVENING_START, LATE_WAKE } from './calendar';
import { letGo } from './furniture';
import { areaIn } from './here';
import { STEP_HZ } from './clock';
import type { GameEvent } from './events';
import { dropFlights } from './flights';
import type { Intent } from './intent';
import { clockHeld, nightAhead, nightOn } from './defense/state';
import type { World } from './world';
import { stateIn } from './here';
import { REACH, REACH_RADIUS } from './reach';

export interface TimeState {
  /** Day 1 is the first day. */
  day: number;
  /** Minutes since the midnight the day began on. It runs past 1440 after midnight: 1 AM is 1500. */
  minutes: number;
  /** Steps into the current minute. */
  tick: number;
  /** Today began late, because the mage passed out the night before. */
  late: boolean;
  /** Gold and XP as the day began, so the day's summary can say what was earned. */
  dawnGold: number;
  dawnXp: number;
}

/** Steps per game minute. 25 makes a full day, 6 AM to 1 AM, last 7 minutes 55 seconds (decided: about 8). */
export const STEPS_PER_MINUTE = 25;
/** A full day in real seconds. */
export const DAY_SECONDS = (DAY_END - DAY_START) * STEPS_PER_MINUTE / STEP_HZ;
/**
 * Steps per game minute while a defense night is on. Its waves are timed in game minutes, so the clock slows to
 * the pace they were tuned at: the fight keeps its length in real time (from 9 PM it lasts at most 3 minutes 51
 * seconds) while the rest of the day runs at STEPS_PER_MINUTE.
 */
export const NIGHT_STEPS_PER_MINUTE = 63;
/** How many steps the current game minute takes. */
export const stepsPerMinute = (world: World): number => nightOn(world) ? NIGHT_STEPS_PER_MINUTE : STEPS_PER_MINUTE;

/** Where the mage wakes: the tower's room, at the spot the area starts him. */
export const HOME_AREA = 'tower';
/** The prop `use` that counts as a bed: the one in the tower's room. */
export const BED_USE = 'bed';

export const newTime = (): TimeState => ({ day: 1, minutes: DAY_START, tick: 0, late: false, dawnGold: 0, dawnXp: 0 });

/** Whether a bed is within the mage's reach, whichever way he faces. */
export function nearBed(world: World): boolean {
  const m = world.mage;
  return areaIn(world, m.area).props.some(p => {
    if (p.use !== BED_USE) return false;
    const s = p.solid ?? { halfW: 0, up: 0, down: 0 };
    const dx = Math.max(p.x - s.halfW - m.x, 0, m.x - (p.x + s.halfW)), dy = Math.max(p.y - s.up - m.y, 0, m.y - (p.y + s.down));
    return Math.hypot(dx, dy) <= REACH + REACH_RADIUS;
  });
}

/** Can he lie down until dusk? Only by the bed, on a day whose night is still to come, before the evening. */
export const canRest = (world: World): boolean =>
  nearBed(world) && nightAhead(world) && world.time.minutes < EVENING_START && world.mage.hp > 0;

/** Called once per step by stepWorld, before every other system. */
export function stepTime(world: World, intent: Intent, events: GameEvent[]): void {
  const t = world.time;
  // no sleeping through a defense night: the bed says no until the night is over (defense.ts ends that day itself)
  if (intent.sleep && nearBed(world) && !nightAhead(world)) { endDay(world, events, 'slept'); return; }
  // on such a day he can lie down until dusk instead: the clock jumps to the evening and he gets up rested
  if (intent.rest && canRest(world)) {
    const m = world.mage, from = t.minutes;
    t.minutes = EVENING_START; t.tick = 0;
    m.hp = m.maxHp; m.mana = m.maxMana;
    events.push({ type: 'rested', from, minutes: t.minutes });
    return;
  }
  // a boss still standing as the night's time runs out holds the clock: the night lasts until it falls or the inn does
  // (and so does a feature whose fight is on: the duel with the queen)
  if (clockHeld(world) || holdsClock(world)) return;
  if (++t.tick < stepsPerMinute(world)) return;
  t.tick = 0;
  t.minutes++;
  if (t.minutes >= DAY_END) endDay(world, events, 'passed-out');
}

/**
 * The night passes: close the day, then start the next one with the mage at home. The defense night ends its day
 * through here too ('defended' or 'overrun'), and he wakes as if he had slept. The night he beats the mage queen ends with
 * him coming out of the mountain instead ('dawn', features/siege/): `at` is where he is in the morning.
 */
export function endDay(world: World, events: GameEvent[], reason: 'slept' | 'passed-out' | 'defended' | 'overrun' | 'dawn', at?: { area: string; x: number; y: number }): void {
  const t = world.time, m = world.mage, p = world.progress;
  events.push({ type: 'day-ended', day: t.day, reason, minutes: t.minutes, gold: p.gold - t.dawnGold, xp: p.xp - t.dawnXp });

  t.day++;
  t.late = reason === 'passed-out';
  t.minutes = t.late ? LATE_WAKE : DAY_START;
  t.tick = 0;
  t.dawnGold = p.gold; t.dawnXp = p.xp;

  // he wakes at home, whatever he was doing and wherever he was. Sleep restores health (decided); passing out
  // costs half the mana bar (decided)
  const from = m.area;
  letGo(world); // a piece of furniture he was floating goes back where it stood
  const to = at ?? { area: HOME_AREA, ...areaIn(world, HOME_AREA).start };
  m.area = to.area;
  const spot = freeSpot(world, to.area, to.x, to.y);
  m.x = spot.x; m.y = spot.y;
  m.dir = 'south'; m.state = 'idle'; m.t = 0; m.casting = null; m.castSteps = 0;
  m.vx = 0; m.vy = 0; m.dodgeCd = 0; m.castQueued = false; m.using = null; m.regen = 0;
  m.hp = m.maxHp;
  m.mana = t.late ? Math.floor(m.maxMana / 2) : m.maxMana;
  dropFlights(world);
  if (from !== to.area) events.push({ type: 'area-changed', from, to: to.area });
  events.push({ type: 'day-started', day: t.day, late: t.late });
}

/** The nearest spot to (x, y) in an area where the mage can stand, in case someone is on it. */
function freeSpot(world: World, id: string, x: number, y: number): { x: number; y: number } {
  const area = areaIn(world, id), others = stateIn(world, id).actors, m = world.mage;
  for (let r = 0; r <= 320; r += 8) {
    for (let i = 0; i < (r ? 16 : 1); i++) {
      const a = i * Math.PI / 8, px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r);
      if (canStand(area, px, py, m.feet, others, m)) return { x: px, y: py };
    }
  }
  return { x, y };
}
