// What the Jump to menu is sorted by: one topic for each part of the game there is to try, the newest first, so what
// was built last is at the top. Every snapshot (snapshots.ts) belongs to one. A topic names the pages of
// docs/architecture/ that describe it, and tests/snapshots.ts fails when a page about something to play has no topic
// or a topic has nothing to start from: that is how a new feature cannot come without a quick way to try it.
// Pure: it runs in Node.
import { keysOf } from '../guards';

export interface Topic {
  /** The menu's name for it. */
  label: string;
  /** Its icon in the UI kit (assets/ui/kit/). */
  icon: string;
  /** The pages of docs/architecture/ it stands for, without `.md`. */
  pages: readonly string[];
}

/** The first week's points (jumps.ts) stand under this topic, after its snapshots. */
export const WEEK = 'week';

const topics = {
  lessons: { label: 'Learning to cast', icon: 'rune_ember_20', pages: ['lessons'] },
  hills: { label: 'Hills and ledges', icon: 'icon_stone', pages: ['height'] },
  queen: { label: 'The mage queen', icon: 'icon_boss', pages: ['the-way-down', 'the-duel', 'the-last-attack', 'the-supper'] },
  tower: { label: 'The tower', icon: 'icon_deepstone', pages: ['raising-the-tower', 'tower-upgrades', 'furniture'] },
  weather: { label: 'Weather', icon: 'icon_sky_storm', pages: ['weather'] },
  growing: { label: 'The growing town', icon: 'icon_stone', pages: ['growing-town'] },
  trail: { label: "The last mage's trail", icon: 'icon_seal', pages: ['trail'] },
  villagers: { label: 'Villagers and jobs', icon: 'icon_coin', pages: ['villagers', 'memory', 'requests', 'quests'] },
  spells: { label: 'Spells, fire and water', icon: 'pip_fire', pages: ['spells', 'runes', 'states', 'land'] },
  mage: { label: 'The mage and his skills', icon: 'icon_staff', pages: ['mage', 'skills'] },
  raids: { label: 'Raids on the town', icon: 'icon_ward_barrier', pages: ['defense-night'] },
  monsters: { label: 'Monsters and bosses', icon: 'icon_boss_heart', pages: ['monsters', 'hit-feel'] },
  mine: { label: 'The mine', icon: 'icon_ore', pages: ['mine'] },
  beach: { label: 'The beach and its tide', icon: 'icon_shell', pages: ['tide'] },
  garden: { label: 'The garden', icon: 'icon_seed_herb', pages: ['garden'] },
  brewing: { label: 'Potions and store', icon: 'icon_potion_blue', pages: ['store'] },
  forest: { label: 'The forest and wood', icon: 'icon_wood', pages: ['forest', 'wood-cutting', 'drops'] },
  looks: { label: 'Cutscenes and light', icon: 'icon_sky_clear', pages: ['scenes', 'hd-stage', 'ground-shadows', 'ink-outlines'] },
  [WEEK]: { label: 'The first week', icon: 'icon_moon', pages: ['day-loop', 'story'] },
} satisfies Record<string, Topic>;

export type TopicId = keyof typeof topics;
/** The topics, in the menu's order. A new one goes at the head. */
export const TOPICS: ReadonlyArray<Topic & { id: TopicId }> = keysOf(topics).map(id => ({ id, ...topics[id] }));
