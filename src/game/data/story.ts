// The story of the first week as a table: the arrival, and one or two things each day points the mage at.
// Stream K (week script) owns it. Decided: the week as drafted (day 1 arrive, name the town, two runes and Wick's
// lantern; day 2 the board fills and the third rune; day 3 the forest; day 4 the bench; day 5 the fourth rune and
// the defenses; day 6 prepare; day 7 the defense night). Every line of text, who says it, the paths villagers walk
// and the hour the mage arrives are placeholders for Wes to edit. How a beat starts and ends is in ../story.ts.
import { TILE } from '../area';

export interface Point { x: number; y: number }
const at = (tx: number, ty: number): Point => ({ x: tx * TILE, y: ty * TILE });

/** What the town is called until the mage names it, and in a world that was not started as a new game. */
export const DEFAULT_TOWN = 'Spellhaven';
/** Names the naming screen offers, for a player with no keyboard or no idea. The first is DEFAULT_TOWN. */
export const TOWN_NAMES = [DEFAULT_TOWN, 'Willowmere', 'Emberwick', 'Hearthollow', 'Tidewell', 'Rootdale'];
/** The shortest and longest a town's name can be. */
export const NAME_MIN = 2, NAME_MAX = 14;

/** Placeholder: the mage walks into town at noon on day 1, so the first day is a short one. */
export const ARRIVE_MINUTES = 12 * 60;
/** Where he comes in: the bottom of the south road, walking north for this many steps before the player has him. */
export const ARRIVE_AT = at(24.2, 27.2), ARRIVE_STEPS = 80;

/** The rune the mage does not have yet on day 1 (decided: he starts with two and gets the third on day 2). */
export const THIRD_RUNE = 'rune-earth';

/**
 * The ways villagers lead the mage, in map pixels. The first point is where the villager waits and the last is where
 * the walk ends; every leg must be clear of props and water (tests/story.ts checks). Maren's ends on her day spot,
 * and Wick's starts on his, so each is back on their own route when the walk is over.
 */
export const PATHS: Record<string, { villager: string; points: Point[] }> = {
  // Maren meets him on the south road and walks him up to the square
  welcome: { villager: 'maren', points: [at(24.2, 23.4), at(24.4, 20.5), at(24, 17.4), at(21.3, 16.6), at(21.3, 12.4)] },
  // Wick runs ahead along the west lane as far as the sign for the tower's hill
  lane: { villager: 'wick', points: [at(20.1, 16.5), at(20.5, 14.4), at(14.5, 14.3), at(11.6, 13.8), at(9.9, 13.3), at(8.9, 11.2), at(7.4, 9.6), at(3.6, 9.1)] },
};

/** What a villager says at a point of the story: one or more pages. `{town}` becomes the town's name. */
export const LINES = {
  welcome: [
    'You came! I am Maren. I keep the inn, and I wrote the letter. We had begun to think no mage would answer it.',
    'The old mage had a name for this place that nobody has used since. A town with a new mage ought to have a new name. What will you call us?',
  ],
  named: ['{town}. Yes. That will do nicely. Come along, I will show you the square.'],
  square: [
    'This is the square, the middle of {town}. That is my inn, and the board by the well is where folk pin up what they need.',
    'Go and say hello to everyone. There are only five of us, and Wick has been asking after you since dawn.',
  ],
  wickLeads: ['Come on! Gran said I could show you the way to your tower. Follow me!'],
  lane: ['There! Up that path, past the sign. Gran says this is as far as I go. Come and tell me what it is like inside!'],
  fenRune: [
    'I have something of yours. The last mage left it with me, the night before the tower went dark.',
    'A rune stone. Root, she called it: the earth rune. It has slept in my drawer for thirty years. Take it. It is no use to me.',
  ],
  fenWarning: [
    'Count the days, mage. Every seventh night the things in the wood come for {town}. Two nights from now they will come for the inn, because that is where we will all be.',
    'The last mage did not fight them alone. She set traps and wards along the roads. You can make them now: look in your pack. And a new rune woke for you this morning, did it not?',
    'Guard the inn\'s door. If it holds until the small hours, they give up and go home.',
  ],
} satisfies Record<string, string[]>;

/** The pages shown over black: as a new game opens, and the first time he steps into the tower. */
export const CARDS: Record<string, string[]> = {
  opening: [
    'The letter has been in your pocket for three days of road.',
    '"We have a tower and no mage to put in it. If you will have us, come. Maren, innkeeper."',
    'The road ends at a small town with smoke over its roofs.',
  ],
  home: [
    'Your tower. Dusty and quiet, but yours.',
    'The alchemy bench has seen better days. The bed, at least, is made.',
    'Sleeping ends the day. Be in bed before 1 AM.',
  ],
};

/** Where a beat points: a villager, a prop of an area, or just an area (the way there is worked out). */
export type Aim = { villager: string } | { area: string; prop?: string };

export interface BeatRow {
  id: string;
  /** The line at the top of the screen. `{n}` and `{of}` are a count, `[action]` a key (scenes/storyView.ts fills it in). */
  goal: string;
  /** A smaller line under it: how to do it. */
  hint?: string;
  aim?: Aim;
}

/** The arrival, in order. Each leads to the next; a night ends whatever is left of it. */
export const INTRO: BeatRow[] = [
  { id: 'arrive', goal: 'Talk to Maren', hint: '[interact] talks', aim: { villager: 'maren' } },
  { id: 'name', goal: 'Name the town' },
  { id: 'follow-maren', goal: 'Follow Maren', aim: { villager: 'maren' } },
  { id: 'meet', goal: 'Meet the villagers  {n}/{of}' },
  { id: 'lantern', goal: 'Light the lantern in the square', hint: 'Press [rune0] for Ember, then [cast]', aim: { area: 'town', prop: 'lantern' } },
  { id: 'follow-wick', goal: 'Follow Wick', aim: { villager: 'wick' } },
  { id: 'tower', goal: 'Go up to your tower', aim: { area: 'tower' } },
  { id: 'home', goal: 'Sleep in the bed when you are ready', aim: { area: 'tower', prop: 'bed' } },
];

/** What each later day points at, in order. A day's beats end with the day, done or not. */
export const DAYS: Record<number, BeatRow[]> = {
  2: [
    { id: 'board', goal: 'Read the request board by the well', aim: { area: 'town', prop: 'board' } },
    { id: 'fen-rune', goal: 'Old Fen wants a word', aim: { villager: 'fen' } },
  ],
  3: [
    { id: 'forest', goal: 'Visit the forest, east of town', aim: { area: 'forest' } },
    { id: 'gather', goal: 'Gather something', hint: 'Stand by a plant and press [interact]' },
  ],
  4: [
    { id: 'bench', goal: 'Mend the alchemy bench in your tower', hint: 'It takes gold, herbs and redcaps', aim: { area: 'tower', prop: 'bench' } },
    { id: 'brew', goal: 'Brew a potion at the bench', aim: { area: 'tower', prop: 'bench' } },
  ],
  5: [
    { id: 'fen-warning', goal: 'Old Fen has a warning', aim: { villager: 'fen' } },
    { id: 'craft', goal: 'Make a defense', hint: '[craft] opens the Craft tab of your pack' },
  ],
  6: [
    { id: 'place', goal: 'Set a defense on a road to the inn', hint: 'Hold it and press [cast]' },
  ],
  7: [
    { id: 'ready', goal: 'Monsters come tonight', hint: 'Be in town when the bell rings at 6 PM' },
  ],
};

export const beatRow = (id: string): BeatRow | undefined => INTRO.find(b => b.id === id) ?? Object.values(DAYS).flat().find(b => b.id === id);
