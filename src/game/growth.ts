// The growing town. A new game starts with four huts where the homes are, a ruin for a tower and a hill gone wild,
// and the mage's own spells and deeds bring them back:
//
// - A home. Each finished request for the people who live there counts (`helped`). When the count is reached the
//   stones for a new house are laid the next time he is out of town; earth spells on them raise the walls and a wind
//   spell sets the roof. One site at a time, in the order the homes earned it.
// - The newcomer. Once two homes are stone, two travellers wait on the square. He asks one to stay ('welcome'), the
//   other goes for good, and the one who stayed has stones laid on the empty plot, raised the same way.
// - What a finished building is for. The right spell on it wakes it until the next morning (`boons`): see data/growth.ts.
// - The hill. Each wild patch is cleared for good by one spell of its element (`cleared`). The tower's look follows the
//   upgrades it has (areas/grown.ts, `towerLook`).
//
// A World made by newWorld has none of this (`growing` false): its town, tower and hill are finished, as they are in a
// save from before. What each state looks like, and what blocks the way, is areas/grown.ts, read through areaIn.
import { mend } from './actors';
import { roomNear } from './area';
import { patchOf, BATHE_USE } from './areas/grown';
import { nightOn } from './defense/state';
import { BOON, COURSES, HELP_NEEDED, HOMES, HOMES_FOR_TRAVELLERS, newcomerRow, NEWCOMERS, WILDS, type BoonId, type BoonRow, type Element } from './data/growth';
import { eventsOf, type GameEvent } from './events';
import { actorsHere, areaIn, stateIn } from './here';
import type { Intent } from './intent';
import { propStage } from './requests';
import { addFriendship, villagerAlive } from './villagers';
import { VILLAGERS } from './data/villagers';
import type { World } from './world';

/** One building: a hut, its stones laid and so many courses of wall raised, or finished. */
export interface Site { look: 'hut' | 'laid' | 'stone'; raised: number }
export interface TownState {
  /** Does the town grow in this game? False in a plain World, where everything stands finished. */
  growing: boolean;
  homes: Record<string, Site>;
  /** Requests finished for each villager, ever. */
  helps: Record<string, number>;
  /** The homes that have earned their stones and wait for a site, first come first. */
  due: string[];
  /** The empty plot: nobody yet, the travellers waiting on the square, or the newcomer's own building. */
  plot: { look: 'empty' | 'waiting' | 'laid' | 'stone'; raised: number; who: string | null };
  /** The buildings whose magic is awake, and the day it was woken: it lasts that day. `tag` is the element that did it. */
  boons: Partial<Record<BoonId, { day: number; tag: Element }>>;
  /** The bathhouse's pool today, and where the way gate leads now. */
  pool: 'dry' | 'full' | 'hot';
  way: Element | null;
  /** The wild patches of the hill he has cleared. */
  cleared: string[];
}

export const newTown = (): TownState => ({
  growing: false, homes: Object.fromEntries(HOMES.map(h => [h.id, { look: 'stone', raised: 0 }])), helps: {}, due: [],
  plot: { look: 'empty', raised: 0, who: null }, boons: {}, pool: 'dry', way: null, cleared: [],
});
/** Switch the growing town on: every home a hut, the tower a ruin, the hill wild. For a new game (world.ts). */
export function beginTown(world: World): void {
  world.town = { ...newTown(), growing: true, homes: Object.fromEntries(HOMES.map(h => [h.id, { look: 'hut', raised: 0 }])) };
}

// --- reading -------------------------------------------------------------------------------------------------

/** How much the mage has helped a villager: the one place that counts it. */
export const helped = (world: World, villager: string): number => world.town.helps[villager] ?? 0;
/** The same for everybody who lives in a home, up to what its stones take. */
export function helpFor(world: World, home: string): number {
  const row = HOMES.find(h => h.id === home);
  return row ? Math.min(HELP_NEEDED, row.people.reduce((n, v) => n + helped(world, v), 0)) : 0;
}

/** Is a building's magic awake today? */
export const boonOn = (world: World, id: BoonId): boolean => world.town.boons[id]?.day === world.time.day;
/** How many times its damage a spell of the mage's does for the smithy's tempering. */
export const temperTimes = (world: World, tag: string): number => boonOn(world, 'temper') && world.town.boons.temper?.tag === tag ? BOON.temper : 1;
/** The share of a blow the mage takes. */
export const wardShare = (world: World): number => boonOn(world, 'wardstone') ? BOON.wardstone : 1;
/** Steps between points of his mana coming back. */
export const bathedRegen = (world: World, steps: number): number => boonOn(world, 'bath') ? Math.ceil(steps * BOON.bath) : steps;

/** What spell a building or a wild patch of the mage's area is waiting for, and how far along it is; null for a prop that waits for none. */
export function wants(world: World, prop: string): { element: Element; done: number; of: number } | null {
  const t = world.town;
  if (!t.growing) return null;
  const site = world.mage.area === 'town' ? siteOf(world, prop) : null;
  if (site?.look === 'laid') return site.raised < COURSES ? { element: 'earth', done: site.raised, of: COURSES } : { element: 'wind', done: 0, of: 1 };
  const patch = world.mage.area === 'hill' ? patchOf(prop) : null, row = WILDS.find(w => w.id === patch);
  return row ? { element: row.clears, done: 0, of: 1 } : null;
}

/** The state of the building a prop is: a home, or the newcomer's. */
function siteOf(world: World, prop: string): { look: string; raised: number } | null {
  const t = world.town, home = t.homes[prop];
  if (home) return home;
  return newcomerRow(t.plot.who)?.building === prop ? t.plot : null;
}
/** The boon of a finished building, by its prop (the bath's is woken in its pool). */
export function boonOf(world: World, prop: string): BoonRow | null {
  const t = world.town, home = HOMES.find(h => h.id === prop);
  if (home) return t.homes[prop]?.look === 'stone' ? home.boon : null;
  const who = newcomerRow(t.plot.who);
  if (!who || t.plot.look !== 'stone') return null;
  return prop === (who.building === 'bathhouse' ? 'pool' : who.building) ? who.boon : null;
}

// --- the step ------------------------------------------------------------------------------------------------

/** Called once per step by stepWorld, after the requests: it reads what the step's spells landed on and which requests were finished. */
export function stepGrowth(world: World, intent: Intent, events: GameEvent[]): void {
  const t = world.town;
  if (!t.growing) return;
  for (const e of eventsOf(events, 'request-done')) t.helps[e.villager] = helped(world, e.villager) + 1;
  for (const h of HOMES) if (t.homes[h.id]?.look === 'hut' && !t.due.includes(h.id) && helpFor(world, h.id) >= HELP_NEEDED) t.due.push(h.id);
  if (events.some(e => e.type === 'day-started')) { t.pool = 'dry'; t.way = null; }
  openNext(world, events);
  if (intent.act?.kind === 'welcome') welcome(world, events, intent.act.who);

  // a spell that covers several things lands on each, and a wide one may land twice: each building takes one a step
  const hit = new Set<string>();
  for (const e of eventsOf(events, 'effect-landed')) {
    if (e.target.kind !== 'prop' || hit.has(e.target.id)) continue;
    const el = element(e.effect.tag);
    if (el && landed(world, events, e.target.id, el)) hit.add(e.target.id);
  }
  if (boonOn(world, 'channels')) for (const p of Object.values(world.garden.plots)) p.watered = true;
  for (const e of eventsOf(events, 'interact')) if (e.use === BATHE_USE) bathe(world, events);
}

const element = (tag: string): Element | null => tag === 'fire' || tag === 'water' || tag === 'earth' || tag === 'wind' ? tag : null;

/** Lay the next stones owed, or bring the travellers, while he is out of town and nothing else is being built: a town changes while he is away. */
function openNext(world: World, events: GameEvent[]): void {
  const t = world.town;
  if (world.mage.area === 'town' || nightOn(world)) return;
  const building = t.plot.look === 'laid' || HOMES.some(h => t.homes[h.id]?.look === 'laid');
  // (not the inn's while its cat is up on the roof: it is what Wick is asking about)
  const next = building ? undefined : t.due.find(id => id !== 'inn' || propStage(world, 'town', 'cat-roof') === 0);
  const site = next === undefined ? undefined : t.homes[next];
  if (next !== undefined && site) {
    t.due = t.due.filter(id => id !== next);
    site.look = 'laid'; site.raised = 0;
    events.push({ type: 'site-opened', building: next, villager: HOMES.find(h => h.id === next)?.people[0] ?? '' });
    clearGround(world);
  }
  if (t.plot.look === 'empty' && HOMES.filter(h => t.homes[h.id]?.look === 'stone').length >= HOMES_FOR_TRAVELLERS) {
    t.plot.look = 'waiting';
    events.push({ type: 'travellers-came' });
    clearGround(world);
  }
}

/** The town's ground changed under people: anyone now standing in a wall is set down beside it. */
function clearGround(world: World): void {
  const area = areaIn(world, 'town'), here = world.mage.area === 'town', actors = here ? actorsHere(world) : stateIn(world, 'town').actors;
  for (const a of actors) { const p = roomNear(area, a.x, a.y, a.feet, actors, a); a.x = p.x; a.y = p.y; }
}

/** He asks one of the travellers to stay: the other leaves, and stones are laid on the plot. */
function welcome(world: World, events: GameEvent[], who: string): void {
  const t = world.town, row = newcomerRow(who);
  if (!row || t.plot.look !== 'waiting' || world.mage.area !== 'town') { events.push({ type: 'act-refused', act: 'welcome', reason: 'unknown' }); return; }
  t.plot = { look: 'laid', raised: 0, who };
  events.push({ type: 'newcomer-settled', who, left: NEWCOMERS.find(n => n.id !== who)?.id ?? '' }, { type: 'site-opened', building: row.building, villager: who });
  clearGround(world);
}

/** An element came down on a prop. True if it did something. */
function landed(world: World, events: GameEvent[], prop: string, el: Element): boolean {
  const t = world.town, m = world.mage;
  const area = areaIn(world, m.area), p = area.props.find(q => q.id === prop);
  if (!p) return false;
  const want = wants(world, prop);
  if (want) {
    if (want.element !== el) return false;
    const patch = m.area === 'hill' ? patchOf(prop) : null;
    if (patch !== null) {
      // a whole patch goes at once
      const pieces = area.props.filter(q => patchOf(q.id) === patch).map(q => ({ x: q.x, y: q.y }));
      t.cleared = [...t.cleared, patch];
      events.push({ type: 'patch-cleared', patch, element: el, x: p.x, y: p.y, pieces, left: WILDS.length - t.cleared.length });
      // the pond has filled: he is not left standing in it
      const at = roomNear(areaIn(world, 'hill'), m.x, m.y, m.feet, actorsHere(world), m);
      m.x = at.x; m.y = at.y;
      return true;
    }
    const site = t.homes[prop] ?? t.plot;
    if (el === 'earth') { site.raised++; events.push({ type: 'course-raised', building: prop, course: site.raised, x: p.x, y: p.y }); }
    else {
      site.look = 'stone';
      events.push({ type: 'building-raised', building: prop, villager: HOMES.find(h => h.id === prop)?.people[0] ?? t.plot.who ?? '', x: p.x, y: p.y });
    }
    return true;
  }
  const boon = m.area === 'town' ? boonOf(world, prop) : null;
  return boon !== null && boon.wakes.includes(el) && wake(world, events, boon.id, el, p);
}

/** A finished building's magic, woken by a spell. Each wakes once a day; the gate turns to a new place whenever it is asked. */
function wake(world: World, events: GameEvent[], id: BoonId, el: Element, at: { x: number; y: number }): boolean {
  const t = world.town, day = world.time.day;
  if (id === 'way') {
    if (t.way === el) return false;
    t.way = el;
  } else if (id === 'bath') {
    // water fills the pool and fire heats it: it is ready once it has had both, in that order
    if (t.pool === 'dry' && el === 'water') t.pool = 'full';
    else if (t.pool === 'full' && el === 'fire') t.pool = 'hot';
    else return false;
  } else {
    if (boonOn(world, id)) return false;
    t.boons[id] = { day, tag: el };
    if (id === 'feast') {
      for (const v of VILLAGERS) if (villagerAlive(world, v.id)) addFriendship(world, events, v.id, BOON.feast);
      mend(world.mage, world.mage.maxHp);
    }
  }
  events.push({ type: 'building-woke', boon: id, element: el, x: at.x, y: at.y });
  return true;
}

/** He gets into the hot pool: health and mana full, and his mana quicker for the rest of the day. */
function bathe(world: World, events: GameEvent[]): void {
  const m = world.mage, t = world.town;
  if (t.pool !== 'hot') return;
  mend(m, m.maxHp);
  m.mana = m.maxMana;
  t.boons.bath = { day: world.time.day, tag: 'water' };
  events.push({ type: 'bathed', x: m.x, y: m.y });
}
