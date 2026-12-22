// What the town remembers: the things that happened, how often each kind has ever happened, and what every villager
// knows of them (seen with their own eyes, found out, or told by somebody). This file keeps the record and notices
// what is worth keeping. How news walks from one villager to the next is gossip.ts, what they ask for because of it
// is data/asks.ts, and what they say to the mage about it is in talk.ts.
//
// Any system can put something in the town's memory with `remember`, and read it back with `timesDone` (all time) or
// `recent` (the last few days). Reading is by plain ids, so nothing here needs to know who asks.
import { alive } from './actors';
import { aboutName, countWords, deedRow, type DeedId } from './data/deeds';
import { VILLAGERS } from './data/villagers';
import type { GameEvent } from './events';
import { stateIn } from './here';
import type { World } from './world';
import { fill } from './script';
import { TOWN } from './defense/state';

/** One thing that happened. */
export interface Happening {
  id: number;
  /** A row id in data/deeds.ts. */
  deed: DeedId;
  /** Who or what it was done to: a villager's id, a monster's row, or '' (see the deed's `about`). */
  about: string;
  day: number; minutes: number;
  area: string; x: number; y: number;
  /** How many times over: the same thing done again on the same day adds to it. */
  count: number;
}

/** What one villager knows of one happening. */
export interface Knowing {
  /** The happening's id. */
  id: number;
  /** 'saw', 'found' (worked out for themselves), or the id of the villager who told them. */
  from: string;
  /** How many tellings it has been through: 0 for one who saw it. Numbers grow with it (`toldCount`). */
  hops: number;
  /** They have talked to the mage about it. */
  said?: boolean;
}

/** A villager on their way to tell another something (gossip.ts). */
export interface Visit {
  who: string; to: string;
  phase: 'go' | 'tell' | 'back';
  /** Where they are walking, in map pixels. */
  x: number; y: number;
  /** Steps in this phase. */
  t: number;
  /** Steps the walk there should take, for when nobody is in town to watch it. */
  walk: number;
}

export interface MemoryState {
  /** Do villagers pass news on and ask because of it? True in a new game; a plain newWorld only keeps the record, as with daily jobs. */
  gossips: boolean;
  /** The next happening's id. */
  next: number;
  /** The recent happenings, oldest first. Trimmed to KEEP. */
  happened: Happening[];
  /** All-time totals, never trimmed: by deed (`helped`) and by deed and who (`helped:tobin`). */
  tally: Record<string, number>;
  /** What each villager knows, by their id, in the order they learned it. */
  knows: Record<string, Knowing[]>;
  visits: Visit[];
  /** Steps until somebody may set off with news again. */
  rest: number;
  /** The area the mage was in on the last step, to notice him coming back to town. */
  was: string;
  /** What has already been asked because of something: ask id to the happening it came from, so nobody asks twice over one thing. */
  asked: Record<string, number>;
  /** The monster row of the raid's boss that last walked in. Absent before the first. */
  boss?: string;
}

export const newMemory = (): MemoryState =>
  ({ gossips: false, next: 1, happened: [], tally: {}, knows: {}, visits: [], rest: 0, was: TOWN, asked: {} });

/** How many happenings are kept. Placeholder. */
export const KEEP = 40;
/** How far a villager sees what the mage does, in map pixels. Placeholder: about nine tiles. */
export const SEES = 290;

// --- reading ---------------------------------------------------------------------------------------------------

/** How often a deed has been done, ever: in all, or to one villager or kind of monster. */
export const timesDone = (world: World, deed: DeedId, about?: string): number => world.memory.tally[about === undefined ? deed : `${deed}:${about}`] ?? 0;
/** The happenings still remembered in detail, newest first; `deed` keeps only one kind. */
export const recent = (world: World, deed?: DeedId): Happening[] => world.memory.happened.filter(h => !deed || h.deed === deed).reverse();
export const happening = (world: World, id: number): Happening | undefined => world.memory.happened.find(h => h.id === id);
/** What a villager knows of a happening, or undefined if they have not heard. */
export const knowing = (world: World, villager: string, id: number): Knowing | undefined => world.memory.knows[villager]?.find(k => k.id === id);
/** The newest item of a list that passes. */
export function newest<T>(list: readonly T[], ok: (item: T) => boolean): T | undefined {
  for (let i = list.length - 1; i >= 0; i--) { const item = list[i]; if (item !== undefined && ok(item)) return item; }
  return undefined;
}
/** Everyone who knows of a happening. */
export const knownBy = (world: World, id: number): string[] => Object.keys(world.memory.knows).filter(v => knowing(world, v, id));

/** The number a villager gives for something: the true one if they saw it, and a bigger one the more tellings it has been through. */
export const toldCount = (count: number, hops: number): number => Math.min(100, count * (1 + 2 * hops));

/** A line about a happening, with its words filled in: {who} it was done to, {count} of what as this villager tells it, and {teller} who told them. */
export function newsLine(text: string, h: Happening, k: Pick<Knowing, 'from' | 'hops'>): string {
  const row = deedRow(h.deed);
  const said = fill(text, { who: aboutName(row, h.about), count: countWords(row, h.about, toldCount(h.count, k.hops)), teller: VILLAGERS.find(v => v.id === k.from)?.name ?? '' });
  // a number or a name may have come to begin a sentence
  return said.replace(/(^|[.!?] )([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase());
}

// --- keeping ---------------------------------------------------------------------------------------------------

/**
 * Something happened that the town will remember. The same deed on the same day to the same one adds to the last, as
 * long as the news is not out yet or it happened in town. Whoever stands close enough to see it knows at once.
 */
export function remember(world: World, events: GameEvent[], deed: DeedId, at: { about?: string; area: string; x: number; y: number; count?: number; /** It is a mark reached, not an amount done: the day's highest is what counts, and the tally counts each time as one. */ mark?: number }): Happening {
  const m = world.memory, about = at.about ?? '', n = at.count ?? 1, row = deedRow(deed);
  m.tally[deed] = (m.tally[deed] ?? 0) + n;
  if (about) m.tally[`${deed}:${about}`] = (m.tally[`${deed}:${about}`] ?? 0) + n;
  let h = newest(m.happened, o => o.deed === deed && o.about === about && o.day === world.time.day);
  if (h && (h.area === TOWN || !knownBy(world, h.id).length)) h.count = at.mark === undefined ? h.count + n : Math.max(h.count, at.mark);
  else {
    h = { id: m.next++, deed, about, day: world.time.day, minutes: world.time.minutes, area: at.area, x: at.x, y: at.y, count: at.mark ?? n };
    m.happened.push(h);
    if (m.happened.length > KEEP) forget(world);
    events.push({ type: 'remembered', happening: h.id, deed, about, x: at.x, y: at.y });
  }
  for (const v of VILLAGERS) {
    if (row.all) { if (living(world, v.id)) learn(world, events, v.id, h, 'saw', 0); continue; }
    if (v.area !== at.area) continue;
    const a = stateIn(world, v.area).actors.find(o => o.id === v.id);
    if (a && alive(a) && (v.id === about || Math.hypot(a.x - at.x, a.y - at.y) <= SEES)) learn(world, events, v.id, h, 'saw', 0);
  }
  return h;
}

const living = (world: World, villager: string): boolean => world.villagers.byId[villager]?.dead === false;

/** A villager comes to know of a happening. Returns false if they already did. */
export function learn(world: World, events: GameEvent[], villager: string, h: Happening, from: string, hops: number): boolean {
  const list = world.memory.knows[villager] ??= [];
  if (list.some(k => k.id === h.id)) return false;
  list.push({ id: h.id, from, hops });
  events.push({ type: 'learned', villager, happening: h.id, deed: h.deed, from });
  return true;
}

/** Drop the oldest happenings past KEEP, and what everyone knew of them. The tally keeps their number. */
function forget(world: World): void {
  const m = world.memory;
  m.happened.splice(0, m.happened.length - KEEP);
  const kept = new Set(m.happened.map(h => h.id));
  for (const [v, list] of Object.entries(m.knows)) m.knows[v] = list.filter(k => kept.has(k.id));
}

// --- the step ----------------------------------------------------------------------------------------------------

/** Called once per step by stepWorld, near its end: what this step's events leave in the town's memory, and who finds out what nobody saw. */
export function stepMemory(world: World, events: GameEvent[]): void {
  const m = world.memory, mage = world.mage;
  // what is added below is news about the step, not part of it
  const seen = events.length;
  let morning = false;
  for (let i = 0; i < seen; i++) {
    const e = events[i];
    if (!e) continue;
    const here = { area: mage.area, x: mage.x, y: mage.y };
    if (e.type === 'state-changed') {
      if (e.why === 'wore-off' || !living(world, e.actor)) continue;
      if (e.to === 'wet') remember(world, events, 'soaked', { area: TOWN, x: e.x, y: e.y, about: e.actor });
      else if (e.to === 'muddy') remember(world, events, 'muddied', { area: TOWN, x: e.x, y: e.y, about: e.actor });
    } else if (e.type === 'actor-healed') {
      if (e.source === mage.id && living(world, e.actor)) remember(world, events, 'healed', { area: TOWN, x: e.x, y: e.y, about: e.actor });
    } else if (e.type === 'request-done') remember(world, events, 'helped', { ...here, about: e.villager });
    else if (e.type === 'actor-died') {
      // the night's monsters are told as the night's: held, and the boss beaten
      if (e.kind === 'monster' && e.source === mage.id && !world.defense.night) remember(world, events, 'beat', { area: mage.area, x: e.x, y: e.y, about: e.row });
    } else if (e.type === 'tree-felled') remember(world, events, 'felled', { area: mage.area, x: e.x, y: e.y });
    else if (e.type === 'building-raised') remember(world, events, 'raised-building', { area: TOWN, x: e.x, y: e.y, about: e.villager });
    else if (e.type === 'newcomer-settled') remember(world, events, 'newcomer-settled', { area: TOWN, x: e.x, y: e.y, about: e.who });
    else if (e.type === 'floor-entered') { if (e.reached) remember(world, events, 'dug-deep', { ...here, mark: e.floor }); }
    else if (e.type === 'mage-down') { if (!world.defense.night) remember(world, events, 'fainted', here); }
    else if (e.type === 'boss-arrived') m.boss = e.row;
    else if (e.type === 'boss-fell') remember(world, events, 'beat-boss', { ...here, about: m.boss ?? '' });
    else if (e.type === 'night-ended') {
      const at = { area: TOWN, x: mage.x, y: mage.y };
      remember(world, events, e.result === 'won' ? 'held-night' : 'lost-night', at);
      for (const v of e.hurt) remember(world, events, 'hurt-night', { ...at, about: v });
    } else if (e.type === 'day-ended') { if (e.reason === 'passed-out') remember(world, events, 'fainted', here); }
    else if (e.type === 'day-started') morning = true;
  }
  const back = mage.area === TOWN && m.was !== TOWN;
  m.was = mage.area;
  if (morning || back) findOut(world, events, morning);
}

/**
 * What nobody saw comes out anyway. As the mage walks back into town, whoever would notice does (Fen the thorns in his
 * robe, Isolde the stone dust). By the next morning a deed's finder has found it, wherever it happened.
 */
function findOut(world: World, events: GameEvent[], morning: boolean): void {
  for (const h of world.memory.happened) {
    const finder = deedRow(h.deed).finder;
    if (!finder || !living(world, finder) || (h.area === TOWN && !morning) || knownBy(world, h.id).length) continue;
    learn(world, events, finder, h, 'found', 0);
  }
}
