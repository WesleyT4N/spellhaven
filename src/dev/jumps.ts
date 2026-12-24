// Jump points: places in the first week a playtester can start from, so that trying a change does not begin with
// a new game. None of them is a stored file. The test player (bot.ts, week.ts) plays the week from New game
// through the real rules, and the World is copied out at each point on the way: a jump point is always a state
// the current rules produce, whatever has changed since. tests/jumps.ts checks every one of them.
// Pure: it runs in Node. The dev build runs it in the page when the Jump menu is first opened (devMenus.ts).
import { loadSave, saveText } from '../game/save';
import { EVENING_START, isDefenseDay } from '../game/calendar';
import { newGame, type World } from '../game/world';
import { Bot } from './bot';
import { playWeek } from './week';

export interface Jump {
  /** `arrived`, `day-3`, `day-7-evening` ... */
  id: string;
  /** What the menu calls it. */
  label: string;
  /** A defense night comes on this point's day: the menu marks it. */
  night?: true;
  /** The World at that point, as save text (game/save.ts). */
  save: string;
}

/** The story beat the arrival ends on: the mage has met the town and is free to walk. */
const ARRIVED = 'tower';
/** The beat that lets him loose in the square: from it he meets the villagers, each with a first job for him. */
const LET_LOOSE = 'meet';
/** The beat before Maren has Wick show him the way to the tower: the villagers' first jobs are done. */
const JOBS_DONE = 'ask-maren';

/** Play the week once and keep a save at each jump point, in the order they are reached. */
export function makeJumps(seed = 1): Jump[] {
  const bot = new Bot(newGame(seed)), w = bot.world, jumps: Jump[] = [];
  const keep = (id: string, label: string): void => { if (!jumps.some(j => j.id === id)) jumps.push({ id, label, ...(isDefenseDay(w.time.day) ? { night: true as const } : {}), save: saveText(w) }); };
  let arrived = false, evening = 0;
  playWeek(bot, {
    watch: events => {
      if (w.story.beat === LET_LOOSE) keep('square', 'Day 1: in the square');
      if (w.story.beat === JOBS_DONE) keep('first-jobs', 'Day 1: the first jobs done');
      if (!arrived && w.time.day === 1 && w.story.beat === ARRIVED) { arrived = true; keep('arrived', 'Day 1: arrival done'); }
      for (const e of events) if (e.type === 'day-started') keep(`day-${e.day}`, isDefenseDay(e.day) ? `Day ${e.day}: morning (raid)` : `Day ${e.day}: morning`);
      // the evening of a defense night, with the day's preparing done and the night still to come
      if (evening !== w.time.day && isDefenseDay(w.time.day) && w.time.minutes >= EVENING_START) {
        evening = w.time.day;
        keep(`day-${w.time.day}-evening`, `Day ${w.time.day}: evening (raid)`);
      }
    },
  });
  return jumps;
}

/** A jump point's World, ready to play. Each call gives a World of its own. */
export function jumpWorld(jump: Jump): World {
  const world = loadSave(jump.save);
  if (!world) throw new Error(`the jump point ${jump.id} does not load`);
  return world;
}
