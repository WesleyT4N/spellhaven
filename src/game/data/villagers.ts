// The starting five. Stream C owns this table. Decided: each has two spots a day, at work by day and at home in
// the evening, and friendship is shown as hearts. The spots, the route between them and the HP are placeholders. What they say
// is not here: it is in the script (script/script.json, see ../script.ts), drafts for Wes to edit.
import { TILE } from '../area';
import { DOORS } from '../areas/town';
import { line, lines } from '../script';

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
    /** By day instead of those, once the town is safe for good (`DefenseState.over`). */
    peace: string[];
    /** At home in the evening. */
    evening: string;
    /** While they are hurt. */
    hurt: string;
    /** Said over their head when a spell leaves them Wet, or Muddy (states.ts). */
    wet: string;
    muddy: string;
  };
  /** How they take being made Wet or Muddy: a state they like adds a little friendship once a day. Missing: they only remark on it. */
  feels: Partial<Record<Soaked, 'likes' | 'dislikes'>>;
}

/** The states a villager can be left in: no friendly fire, so never Burning or Baked (Wes, 2026-12-18). */
export const SOAKED = ['wet', 'muddy'] as const;
export type Soaked = (typeof SOAKED)[number];
export const isSoaked = (s: string | null): s is Soaked => SOAKED.some(k => k === s);

const at = (tx: number, ty: number): Point => ({ x: tx * TILE, y: ty * TILE });
/** A villager. What they say is the script's: entries `villager.<id>.hello`, `.day`, `.peace`, `.evening`, `.hurt`, `.wet` and `.muddy`. */
const row = (id: string, name: string, role: string, route: Point[], feels: VillagerRow['feels'] = {}): VillagerRow =>
  ({ id, name, role, sprite: `villagers/${id}`, hp: 30, area: 'town', route, feels,
    talk: { hello: line(`villager.${id}.hello`), day: lines(`villager.${id}.day`), peace: lines(`villager.${id}.peace`), evening: line(`villager.${id}.evening`), hurt: line(`villager.${id}.hurt`),
      wet: line(`villager.${id}.wet`), muddy: line(`villager.${id}.muddy`) } });

export const VILLAGERS: VillagerRow[] = [
  // who likes what is Claude's placeholder, from the design (Tobin loves rain over his field, Maren hates anything wet near her washing)
  row('maren', 'Maren', 'Innkeeper', [at(21.3, 12.4), DOORS.inn], { wet: 'dislikes' }),
  row('fen', 'Old Fen', 'Retired adventurer', [at(25.4, 13.2), at(22, 13.6), { x: DOORS.cottage.x, y: 13.6 * TILE }, DOORS.cottage]),
  row('isolde', 'Isolde', 'Blacksmith', [DOORS.anvil, DOORS.smithy]),
  row('wick', 'Wick', "Maren's grandchild", [at(20.1, 16.5), at(20.1, 11.2)], { muddy: 'likes' }),
  row('tobin', 'Tobin', 'Farmer', [at(7.5, 22.5), DOORS.farmhouse], { wet: 'likes' }),
];

export const villagerRow = (id: string): VillagerRow | undefined => VILLAGERS.find(v => v.id === id);
