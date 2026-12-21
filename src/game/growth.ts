// The growing town. A new game starts with four huts where the homes are, a ruin for a tower and a hill gone wild,
// and the mage's own spells and deeds bring them back:
//
// - A home. Every finished request counts, whoever asked (`jobs`). Enough of them bring a load of stone to the square,
//   and there he picks whose home it goes to ('lay'). The stones are laid at once in the hut's place; earth spells on
//   them raise the walls and a wind spell sets the roof.
// - The newcomers. Once two homes are stone, two travellers wait on the square. He says who builds first ('welcome');
//   the other waits, and has stones laid too once the first building stands. Both are raised the same way.
// - What a finished building is for. The right spell on it wakes it until the next morning (`boons`): see data/growth.ts.
// - The hill. Each wild patch is cleared for good by one spell of its element (`cleared`). The tower's look follows the
//   upgrades it has (areas/grown.ts, `towerLook`).
//
// A World made by newWorld has none of this (`growing` false): its town, tower and hill are finished, as they are in a
// save from before. What each state looks like, and what blocks the way, is areas/grown.ts, read through areaIn.
import { mend } from './actors';
import { roomNear } from './area';
import { LOAD, patchOf, stonesWait, BATHE_USE, STONES_USE } from './areas/grown';
import { nightOn } from './defense/state';
import { BOON, COURSES, HOMES, JOBS_PER_LOAD, HOMES_FOR_TRAVELLERS, newcomerRow, NEWCOMERS, WILDS, type BoonId, type BoonRow, type Element, type NewcomerRow } from './data/growth';
import { eventsOf, type GameEvent } from './events';
import { actorsHere, areaIn, stateIn } from './here';
import type { Intent } from './intent';
import { nearUse } from './reach';
import { propStage } from './requests';
import { addFriendship, villagerAlive } from './villagers';
import { VILLAGERS } from './data/villagers';
import type { World } from './world';

/** One building: a hut, its stones laid and so many courses of wall raised, or finished. A newcomer has none before their stones: they are not here yet, or wait on the square. */
export interface Site { look: 'hut' | 'away' | 'waiting' | 'laid' | 'stone'; raised: number }
export interface TownState {
  /** Does the town grow in this game? False in a plain World, where everything stands finished. */
  growing: boolean;
  homes: Record<string, Site>;
  /** Requests finished and not yet spent on a home: JOBS_PER_LOAD of them are a load of stone on the square. */
  jobs: number;
  /** The two travellers and what they build, by their id. */
  newcomers: Record<string, Site>;
  /** The buildings whose magic is awake, and the day it was woken: it lasts that day. `tag` is the element that did it. */
  boons: Partial<Record<BoonId, { day: number; tag: Element }>>;
  /** The bathhouse's pool today, and where the way gate leads now. */
  pool: 'dry' | 'full' | 'hot';
  way: Element | null;
  /** The wild patches of the hill he has cleared. */
  cleared: string[];
}

export const newTown = (): TownState => ({
  growing: false, homes: Object.fromEntries(HOMES.map(h => [h.id, { look: 'stone', raised: 0 }])), jobs: 0,
  newcomers: Object.fromEntries(NEWCOMERS.map(n => [n.id, { look: 'away', raised: 0 }])), boons: {}, pool: 'dry', way: null, cleared: [],
});
/** Switch the growing town on: every home a hut, the tower a ruin, the hill wild. For a new game (world.ts). */
export function beginTown(world: World): void {
  world.town = { ...newTown(), growing: true, homes: Object.fromEntries(HOMES.map(h => [h.id, { look: 'hut', raised: 0 }])) };
}

// --- reading -------------------------------------------------------------------------------------------------

/** Why the stones cannot go to this home now, or null if they can: no load waiting, it is no hut any more, the night's fight is on, or the inn's cat is up on the roof (which is what Wick is asking about). */
export function layBlock(world: World, home: string): 'items' | 'done' | 'closed' | 'busy' | null {
  const t = world.town;
  if (t.homes[home]?.look !== 'hut') return 'done';
  if (!stonesWait(t)) return 'items';
  if (nightOn(world)) return 'closed';
  return home === 'inn' && propStage(world, 'town', 'cat-roof') !== 0 ? 'busy' : null;
}
/** Is it still open which of the travellers builds first? */
export const travellersAsk = (world: World): boolean => NEWCOMERS.every(n => world.town.newcomers[n.id]?.look === 'waiting');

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

/** The state of the building a prop is: a home, or a newcomer's. */
function siteOf(world: World, prop: string): Site | null {
  const who = NEWCOMERS.find(n => n.building === prop);
  return world.town.homes[prop] ?? (who && world.town.newcomers[who.id]) ?? null;
}
/** Whose building a prop is, in the events. */
const ownerOf = (prop: string): string => HOMES.find(h => h.id === prop)?.owner ?? NEWCOMERS.find(n => n.building === prop)?.id ?? '';
/** The boon of a finished building, by its prop (the bath's is woken in its pool). */
export function boonOf(world: World, prop: string): BoonRow | null {
  const t = world.town, home = HOMES.find(h => h.id === prop);
  if (home) return t.homes[prop]?.look === 'stone' ? home.boon : null;
  const who = NEWCOMERS.find(n => prop === (n.building === 'bathhouse' ? 'pool' : n.building));
  return who && t.newcomers[who.id]?.look === 'stone' ? who.boon : null;
}

// --- the step ------------------------------------------------------------------------------------------------

/** Called once per step by stepWorld, after the requests: it reads what the step's spells landed on and which requests were finished. */
export function stepGrowth(world: World, intent: Intent, events: GameEvent[]): void {
  const t = world.town;
  if (!t.growing) return;
  const waited = stonesWait(t);
  t.jobs += eventsOf(events, 'request-done').length;
  if (!waited && stonesWait(t)) { events.push({ type: 'stones-came', x: LOAD.x, y: LOAD.y }); clearGround(world); }
  if (events.some(e => e.type === 'day-started')) { t.pool = 'dry'; t.way = null; }
  openNext(world, events);
  if (intent.act?.kind === 'lay') lay(world, events, intent.act.home);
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

/** While he is out of town and no fight is on: bring the travellers, or lay the second one's stones once the first one's building stands. */
function openNext(world: World, events: GameEvent[]): void {
  const t = world.town;
  if (world.mage.area === 'town' || nightOn(world)) return;
  const built = NEWCOMERS.some(n => t.newcomers[n.id]?.look === 'stone'), next = NEWCOMERS.find(n => t.newcomers[n.id]?.look === 'waiting');
  if (built && next) settle(world, events, next);
  if (NEWCOMERS.every(n => t.newcomers[n.id]?.look === 'away') && HOMES.filter(h => t.homes[h.id]?.look === 'stone').length >= HOMES_FOR_TRAVELLERS) {
    for (const n of NEWCOMERS) t.newcomers[n.id] = { look: 'waiting', raised: 0 };
    events.push({ type: 'travellers-came' });
    clearGround(world);
  }
}

/** The town's ground changed under people: anyone now standing in a wall is set down beside it. */
function clearGround(world: World): void {
  const area = areaIn(world, 'town'), here = world.mage.area === 'town', actors = here ? actorsHere(world) : stateIn(world, 'town').actors;
  for (const a of actors) { const p = roomNear(area, a.x, a.y, a.feet, actors, a); a.x = p.x; a.y = p.y; }
}

/** He gives the load of stone on the square to a home: it is laid in the hut's place, there and then. */
function lay(world: World, events: GameEvent[], home: string): void {
  const t = world.town, no = !t.homes[home] ? 'unknown' : !nearUse(world, STONES_USE) ? 'far' : layBlock(world, home);
  if (no) { events.push({ type: 'act-refused', act: 'lay', reason: no }); return; }
  t.jobs -= JOBS_PER_LOAD;
  t.homes[home] = { look: 'laid', raised: 0 };
  events.push({ type: 'site-opened', building: home, villager: ownerOf(home) });
  clearGround(world);
}

/** He says which of the travellers builds first. The other stays on the square until that building stands. */
function welcome(world: World, events: GameEvent[], who: string): void {
  const row = newcomerRow(who);
  if (!row || !travellersAsk(world) || world.mage.area !== 'town') { events.push({ type: 'act-refused', act: 'welcome', reason: 'unknown' }); return; }
  settle(world, events, row);
}
function settle(world: World, events: GameEvent[], row: NewcomerRow): void {
  world.town.newcomers[row.id] = { look: 'laid', raised: 0 };
  events.push({ type: 'newcomer-settled', who: row.id }, { type: 'site-opened', building: row.building, villager: row.id });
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
    const site = siteOf(world, prop);
    if (!site) return false;
    if (el === 'earth') { site.raised++; events.push({ type: 'course-raised', building: prop, course: site.raised, x: p.x, y: p.y }); }
    else {
      site.look = 'stone';
      events.push({ type: 'building-raised', building: prop, villager: ownerOf(prop), x: p.x, y: p.y });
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
