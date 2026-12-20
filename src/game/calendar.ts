// The calendar: the hours of a day, the week, which days bring a defense night, and how a time is written.
// It is plain arithmetic on a day number or a minute of the day, with no World and no imports, so any system can
// read it without a loop. The clock that moves time on and ends a day is time.ts.

/** Placeholder: a day starts at 6 AM. */
export const DAY_START = 6 * 60;
/** Decided: the mage must be asleep before 1 AM. */
export const DAY_END = 25 * 60;
/** Placeholder: the hour he wakes after passing out. */
export const LATE_WAKE = 10 * 60;
/** Placeholders: when the evening and the night begin (villagers go home in the evening). */
export const EVENING_START = 18 * 60, NIGHT_START = 21 * 60;
/** Decided: the MVP is one week. */
export const WEEK_DAYS = 7;
/**
 * Decided: a defense night comes every third day. The first is day 4 (day 1 is only the afternoon he arrives, so
 * three whole days pass before it), then day 7, which closes the first week, and so on.
 */
export const DEFENSE_EVERY = 3, FIRST_DEFENSE_DAY = 4;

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

/** Decided: the HUD's clock and every countdown move in ten-minute steps. */
export const ROUGH_MINUTES = 10;
/** Time left, rounded up to `every` minutes: 121 is 130 and 0.2 is 10, so a countdown reads 0 only once it is over. */
export const roughMinutes = (minutes: number, every = ROUGH_MINUTES): number => Math.ceil(Math.max(0, minutes) / every) * every;

/** "6:00 AM". `every` rounds down to that many minutes (the HUD shows ten-minute steps). */
export function clockText(minutes: number, every = 1): string {
  const m = Math.floor(minutes / every) * every;
  const h24 = Math.floor(m / 60) % 24, h12 = h24 % 12 || 12;
  return `${h12}:${String(m % 60).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}
