// The story of the first week as a table: the arrival, and one or two things each day points the mage at.
// Stream K (week script) owns it. Decided: the week as drafted (day 1 arrive, name the town, four runes in one slot and a small
// job for each; day 2 the board fills and Old Fen teaches the shapes; day 3 Old Fen's warning, the forest and the defenses;
// day 4 the first, small defense night; day 5 the bench; day 6 prepare; day 7 the second night). Every line of text is in the script (script/script.json, see ../script.ts), not here; who says what, the paths
// villagers walk and the hour the mage arrives are placeholders for Wes to edit. How a beat starts and ends is in ../story.ts.
import { TILE } from '../area';
import { nightNumber } from '../calendar';
import { raidOf } from './waves';
import { line, lines, maybe } from '../script';

export interface Point { x: number; y: number }
const at = (tx: number, ty: number): Point => ({ x: tx * TILE, y: ty * TILE });

/** Names the naming screen offers, for a player with no keyboard or no idea (the script's `names.town`). */
export const TOWN_NAMES = lines('names.town');
/** What the town is called until the mage names it, and in a world that was not started as a new game: the first of them. */
export const DEFAULT_TOWN = line('names.town');
/** What the mage is called unless the player types another name as a new game begins, and in a world that was not started as a new game (the script's `names.mage`). */
export const DEFAULT_MAGE = line('names.mage');
/** The shortest and longest a name can be: the town's or the mage's. */
export const NAME_MIN = 2, NAME_MAX = 14;

/** Placeholder: the mage walks into town at nine on day 1, with time for the villagers' first four jobs before dark. */
export const ARRIVE_MINUTES = 9 * 60;
/** Where he comes in: the bottom of the south road, walking north for this many steps before the player has him. */
export const ARRIVE_AT = at(24.2, 27.2), ARRIVE_STEPS = 80;


/**
 * The ways villagers lead the mage, in map pixels. The first point is where the villager waits and the last is where
 * the walk ends; every leg must be clear of props and water (tests/story.ts checks). Maren's ends on her day spot,
 * and Wick's starts on his, so each is back on their own route when the walk is over.
 */
export const PATHS: Record<string, { villager: string; points: Point[] }> = {
  // Maren meets him on the south road and walks him up to the square
  welcome: { villager: 'maren', points: [at(24.2, 23.4), at(24.4, 20.5), at(24, 17.4), at(21.3, 16.6), at(21.3, 12.4)] },
  // Maren sends Wick with him, who runs ahead along the west lane as far as the sign for the tower's hill
  lane: { villager: 'wick', points: [at(20.1, 16.5), at(20.5, 14.4), at(14.5, 14.3), at(11.6, 13.8), at(9.9, 13.3), at(8.9, 11.2), at(7.4, 9.6), at(3.6, 9.1)] },
};

/**
 * What a villager says at a point of the story: one or more pages, from the script (entries `story.<key>`).
 * `{town}` becomes the town's name and `{name}` the mage's.
 */
export const LINES = {
  welcome: lines('story.welcome'),
  named: lines('story.named'),
  square: lines('story.square'),
  sendOff: lines('story.sendOff'),
  wickLeads: lines('story.wickLeads'),
  lane: lines('story.lane'),
  fenWarning: lines('story.fenWarning'),
  ringLesson: lines('story.ringLesson'),
} satisfies Record<string, string[]>;

/** The pages the story reads out in a cutscene: as a new game opens, and the first time he steps into the tower (entries `card.<id>`). */
export const CARDS: Record<string, string[]> = {
  opening: lines('card.opening'),
  home: lines('card.home'),
  'omen-first': lines('card.omen-first'),
  omen: lines('card.omen'),
  'scout-first': lines('card.scout-first'),
  'scout-deep': lines('card.scout-deep'),
  'scout-briar': lines('card.scout-briar'),
  'scout-dusk': lines('card.scout-dusk'),
  'dusk-first': lines('card.dusk-first'),
  'dusk-deep': lines('card.dusk-deep'),
  'dusk-briar': lines('card.dusk-briar'),
  'dusk-dusk': lines('card.dusk-dusk'),
};

/** Where a beat points: a villager, a prop of an area, or just an area (the way there is worked out). */
export type Aim = { villager: string } | { area: string; prop?: string };

export interface BeatRow {
  id: string;
  /** The quest tracker's line. `{n}` and `{of}` are a count, `[action]` a key (scenes/storyView.ts fills it in). */
  goal: string;
  /** How to do it, under the goal in the quest log. */
  hint?: string;
  /** That smaller line on a touch screen, where it names a button instead of a key. */
  touch?: string;
  aim?: Aim;
}

/** A beat: what it points at is here, and its words are the script's (`beat.<id>.goal`, `.hint` and `.touch`). */
const beat = (id: string, aim?: Aim): BeatRow => {
  const row: BeatRow = { id, goal: line(`beat.${id}.goal`) };
  const hint = maybe(`beat.${id}.hint`), touch = maybe(`beat.${id}.touch`);
  if (hint) row.hint = hint;
  if (touch) row.touch = touch;
  if (aim) row.aim = aim;
  return row;
};

/** A beat that is a villager's request: it runs from asking for it to the request's end. */
export interface LessonRow {
  /** The beat's id, whose words are the script's: `beat.<id>.goal` once he has the job, and `.ask` before that. */
  beat: string;
  request: string;
  villager: string;
  ask: string;
  /** Its goal once the job is done, until the villager has said thanks (`beat.<id>.told`). Without one the beat ends with the job. */
  told?: string;
}
const lesson = (id: string, request: string, villager: string): LessonRow => {
  const told = maybe(`beat.${id}.told`);
  return { beat: id, request, villager, ask: line(`beat.${id}.ask`), ...(told ? { told } : {}) };
};
/**
 * The jobs that teach casting. On the first day four villagers ask for one small spell each, so he has used every
 * element once (decided: Wes, 2026-12-23): fire lights, water soaks, earth breaks rock and wind
 * dries. On the second Old Fen shows him the two shapes, a target for each (decided too).
 */
export const LESSONS: readonly LessonRow[] = [
  lesson('lantern', 'wick-lantern', 'wick'), lesson('field', 'tobin-plots', 'tobin'), lesson('boulder', 'isolde-boulder', 'isolde'), lesson('washing', 'maren-washing', 'maren'),
  lesson('practice', 'fen-targets', 'fen'),
];

/** The arrival, in order. Each leads to the next; a night ends whatever is left of it. */
export const INTRO: BeatRow[] = [
  beat('arrive', { villager: 'maren' }),
  beat('name'),
  beat('follow-maren', { villager: 'maren' }),
  beat('meet'),
  beat('lantern'), beat('field'), beat('boulder'), beat('washing'),
  beat('ask-maren', { villager: 'maren' }),
  beat('follow-wick', { villager: 'wick' }),
  beat('tower', { area: 'tower' }),
  beat('home', { area: 'tower', prop: 'bed' }),
];

/** The two goals of every defense night: set a defense the day before (and on the day), and be there when it falls. */
const PLACE = beat('place'), READY = beat('ready');

/** What each later day points at, in order. A day's beats end with the day, done or not. */
export const DAYS: Record<number, BeatRow[]> = {
  2: [beat('board', { area: 'town', prop: 'board' }), beat('practice')],
  3: [beat('fen-warning', { villager: 'fen' }), beat('forest', { area: 'forest' }), beat('gather'), beat('craft')],
  4: [PLACE, READY],
  5: [beat('bench', { area: 'tower', prop: 'bench' }), beat('brew', { area: 'tower', prop: 'bench' })],
  6: [PLACE],
  7: [READY],
};

/** Beats that come round again with each defense night: done once, they are asked for again the next time their day lists them. */
export const AGAIN = ['place', 'ready'];

/**
 * The pages of a defense day (see Omen in ../defense/state.ts): what he reads on waking, and the words under the
 * two looks at the east gate. The looks show that night's raid, so each raid has its own two pages
 * (`scout-<raid id>`, `dusk-<raid id>`); the dusk page says what leads it and what that fears.
 */
export const omenCard = (omen: 'morning' | 'scout' | 'dusk', day: number): string =>
  omen === 'morning' ? (nightNumber(day) <= 1 ? 'omen-first' : 'omen') : `${omen}-${raidOf(day).id}`;

export const beatRow = (id: string): BeatRow | undefined => INTRO.find(b => b.id === id) ?? Object.values(DAYS).flat().find(b => b.id === id);
