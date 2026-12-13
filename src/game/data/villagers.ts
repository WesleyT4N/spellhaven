// The starting five. Stream C owns this table. Decided: each has two spots a day, at work by day and at home in
// the evening, and friendship is shown as hearts. The spots, the route between them, the HP and every line of
// talk are placeholders (the lines are drafts for Wes to edit).
import { TILE } from '../area';

export interface Point { x: number; y: number }

export interface VillagerRow {
  id: string;
  name: string;
  /** What they do in town, shown under their name. */
  role: string;
  /** Their folder under assets/, holding idle.png and walk.png (laid out as assets/villagers/villagers.json says). */
  sprite: string;
  hp: number;
  /** The area the whole route is in. */
  area: string;
  /**
   * The way from work to home, in map pixels: the first point is where they stand by day, the last where they
   * stand in the evening, and any points between are corners of the walk. They walk it in straight lines and
   * back the same way in the morning, so every leg must be clear of props and water (tests/villagers.ts checks).
   */
  route: Point[];
  talk: {
    /** The first time the mage talks to them. */
    hello: string;
    /** By day, one per talk, in order and round again. */
    day: string[];
    /** At home in the evening. */
    evening: string;
    /** While they are hurt. */
    hurt: string;
  };
}

const at = (tx: number, ty: number): Point => ({ x: tx * TILE, y: ty * TILE });
const row = (id: string, name: string, role: string, route: Point[], talk: VillagerRow['talk']): VillagerRow =>
  ({ id, name, role, sprite: `villagers/${id}`, hp: 30, area: 'town', route, talk });

export const VILLAGERS: VillagerRow[] = [
  row('maren', 'Maren', 'Innkeeper', [at(16.5, 10.8), at(16, 9.6)], {
    hello: 'So you are the new mage. I am Maren. I keep the inn, and most days the town as well. Welcome.',
    day: [
      'If anyone needs a hand they pin a note on the board by the well. Have a look when you can.',
      'The tower stood empty for years. It is good to see a light in it again.',
      'Wick has been telling everyone we have a real mage now. Mind that he does not follow you into the woods.',
    ],
    evening: 'Supper is on. Get some rest, mage. The town will still need you in the morning.',
    hurt: 'It is only a scratch. A few days off my feet and I will be behind the counter again.',
  }),
  row('fen', 'Old Fen', 'Retired adventurer', [at(25.6, 10.4), at(24, 9.6)], {
    hello: 'A mage in the tower again. Hm. I am Fen. I knew the last one, a long time ago.',
    day: [
      'That tower has stood through worse than you would think. Its walls remember how.',
      'The woods are quiet by day. It is the nights you should think about.',
      'One rune is a tool. Two together are a craft. Try them all, that is how the last one learned.',
    ],
    evening: 'These old bones know when the dark is coming. Sleep while you can.',
    hurt: 'I have had worse and walked home on it. Still, I would not turn down a mending.',
  }),
  row('isolde', 'Isolde', 'Blacksmith', [at(27.5, 13.2), at(23.2, 12.6), at(22.6, 9.6)], {
    hello: 'Isolde. I work the forge. If it is iron you need, ask me. If it is magic, I will be asking you.',
    day: [
      'The gate hinges are next on my list. They are older than I am.',
      'My forge will not get as hot as I want it. A fire wants air, my mother used to say.',
      'Good steel takes patience. I would guess good spells do too.',
    ],
    evening: 'Forge is banked for the night. Come by tomorrow.',
    hurt: 'I can still swing a hammer. Maybe not today.',
  }),
  row('wick', 'Wick', "Maren's grandchild", [at(21.5, 15.5), at(21.5, 10.6), at(17.2, 10.6), at(17.2, 9.6)], {
    hello: 'Are you the mage? A real one? I am Wick! Can you really do magic?',
    day: [
      'Do the fire one again! Not near me. Over there.',
      'Gran says I am not to go into the woods. I was not going to. Probably.',
      'When I am big I am going to live in a tower too.',
    ],
    evening: 'Gran says it is bedtime. It is not even properly dark!',
    hurt: 'It hurts a bit. I did not cry. Much.',
  }),
  row('tobin', 'Tobin', 'Farmer', [at(7, 20.5), at(8.5, 17.9)], {
    hello: 'Tobin. I farm the plot by the west lane. Glad to have a mage about. The last few seasons were hard.',
    day: [
      'The soil is good here if it gets its water. That is always the if.',
      'Turnips, cabbages and a bit of hope. That is the farm.',
      'Rain when I want it and none when I do not. You could not manage that, could you?',
    ],
    evening: 'Up with the sun tomorrow. Good night, mage.',
    hurt: 'The field will not tend itself, but I can hardly lift the hoe like this.',
  }),
];

export const villagerRow = (id: string): VillagerRow | undefined => VILLAGERS.find(v => v.id === id);
