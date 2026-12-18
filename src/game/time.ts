// The clock, the calendar and the end of a day. Stream B (day loop and save) owns this file.
//
// The clock turns steps into game minutes and a day into the next. A day runs from 6 AM until the mage goes to
// bed, and no later than 1 AM: still awake then, he passes out and wakes late with half his mana. The whole
// change of day happens inside one step, so a save never catches the night half done.
//
// Other systems hang off this in two ways: they read `world.time` (is it evening, which day of the week), and
// they read the 'day-started' event, which stepTime reports before any other system runs in that step.
import { canStand } from './area';
import { letGo } from './furniture';
import { areaIn } from './here';
import { STEP_HZ } from './clock';
import type { GameEvent } from './events';
import { dropFlights } from './flights';
import type { Intent } from './intent';
import { nightAhead, nightOn } from './defense';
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

/** Placeholder: a day starts at 6 AM. */
export const DAY_START = 6 * 60;
/** Decided: the mage must be asleep before 1 AM. */
export const DAY_END = 25 * 60;
/** Placeholder: the hour he wakes after passing out. */
export const LATE_WAKE = 10 * 60;
/** Placeholders: when the evening and the night begin (villagers go home in the evening). */
export const EVENING_START = 18 * 60, NIGHT_START = 21 * 60;
/** Steps per game minute. 32 makes a full day, 6 AM to 1 AM, last 10 minutes 8 seconds (decided: about 10). */
export const STEPS_PER_MINUTE = 32;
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

/** Decided: the MVP is one week. */
export const WEEK_DAYS = 7;
/**
 * Decided: a defense night comes every third day. The first is day 4 (day 1 is only the afternoon he arrives, so
 * three whole days pass before it), then day 7, which closes the first week, and so on.
 */
export const DEFENSE_EVERY = 3, FIRST_DEFENSE_DAY = 4;
/** Where the mage wakes: the tower's room, at the spot the area starts him. */
export const HOME_AREA = 'tower';
/** The prop `use` that counts as a bed: the one in the tower's room. */
export const BED_USE = 'bed';

export const newTime = (): TimeState => ({ day: 1, minutes: DAY_START, tick: 0, late: false, dawnGold: 0, dawnXp: 0 });

export type Phase = 'day' | 'evening' | 'night';
export const phaseOf = (minutes: number): Phase => minutes >= NIGHT_START ? 'night' : minutes >= EVENING_START ? 'evening' : 'day';
/** Which day of its week a day is, 1 to 7. */
export const dayOfWeek = (day: number): number => (day - 1) % WEEK_DAYS + 1;
/** Which week a day is in, from 1. */
export const weekOf = (day: number): number => Math.floor((day - 1) / WEEK_DAYS) + 1;
export const isDefenseDay = (day: number): boolean => day >= FIRST_DEFENSE_DAY && (day - FIRST_DEFENSE_DAY) % DEFENSE_EVERY === 0;
/** Days until the next defense night; 0 on the day itself. */
export const daysToDefense = (day: number): number =>
  day <= FIRST_DEFENSE_DAY ? FIRST_DEFENSE_DAY - day : (DEFENSE_EVERY - (day - FIRST_DEFENSE_DAY) % DEFENSE_EVERY) % DEFENSE_EVERY;
/** Which defense night a defense day's is, from 1. */
export const nightNumber = (day: number): number => Math.floor((day - FIRST_DEFENSE_DAY) / DEFENSE_EVERY) + 1;
/** The defense night that closes a week: the week's page follows it. */
export const closesWeek = (day: number): boolean => isDefenseDay(day) && dayOfWeek(day) === WEEK_DAYS;

/** "6:00 AM". `every` rounds down to that many minutes (the HUD shows ten-minute steps). */
export function clockText(minutes: number, every = 1): string {
  const m = Math.floor(minutes / every) * every;
  const h24 = Math.floor(m / 60) % 24, h12 = h24 % 12 || 12;
  return `${h12}:${String(m % 60).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}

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
  if (++t.tick < stepsPerMinute(world)) return;
  t.tick = 0;
  t.minutes++;
  if (t.minutes >= DAY_END) endDay(world, events, 'passed-out');
}

/**
 * The night passes: close the day, then start the next one with the mage at home. The defense night ends its day
 * through here too ('defended' or 'overrun'), and he wakes as if he had slept.
 */
export function endDay(world: World, events: GameEvent[], reason: 'slept' | 'passed-out' | 'defended' | 'overrun'): void {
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
  const home = areaIn(world, HOME_AREA);
  m.area = HOME_AREA;
  const spot = freeSpot(world, home.start.x, home.start.y);
  m.x = spot.x; m.y = spot.y;
  m.dir = 'south'; m.state = 'idle'; m.t = 0; m.casting = null; m.castSteps = 0;
  m.vx = 0; m.vy = 0; m.dodgeCd = 0; m.castQueued = false; m.using = null; m.regen = 0;
  m.hp = m.maxHp;
  m.mana = t.late ? Math.floor(m.maxMana / 2) : m.maxMana;
  dropFlights(world);
  if (from !== HOME_AREA) events.push({ type: 'area-changed', from, to: HOME_AREA });
  events.push({ type: 'day-started', day: t.day, late: t.late });
}

/** The nearest spot to (x, y) in the home area where the mage can stand, in case someone is on it. */
function freeSpot(world: World, x: number, y: number): { x: number; y: number } {
  const area = areaIn(world, HOME_AREA), others = stateIn(world, HOME_AREA).actors, m = world.mage;
  for (let r = 0; r <= 320; r += 8) {
    for (let i = 0; i < (r ? 16 : 1); i++) {
      const a = i * Math.PI / 8, px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r);
      if (canStand(area, px, py, m.feet, others, m)) return { x: px, y: py };
    }
  }
  return { x, y };
}
