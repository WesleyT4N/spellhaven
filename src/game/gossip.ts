// Gossip: how news walks through the town. A villager who knows something another has not heard leaves their work,
// walks over, and tells it out loud over their head; the other says something back, tells one thing in return, and
// they go back to work. Telling one makes the number in it grow (memory.ts, `toldCount`). Those who live together
// share at supper, and a defense night in the inn leaves nobody with a secret. When news reaches somebody who has a
// use for it, they ask the mage for help because of it (data/asks.ts).
//
// What is remembered and who knows it is kept in memory.ts. This file moves it about.
import { alive, setState, type Actor } from './actors';
import { canStand, moveActor } from './area';
import { STEP_HZ } from './clock';
import { ASKED } from './data/requests';
import { deedRow } from './data/deeds';
import { VILLAGERS, villagerRow, type VillagerRow } from './data/villagers';
import { takenUp } from '../features/content';
import { TOWN, town, townActors, sheltering } from './defense/state';
import { walkLength, wayTo } from './defense/field';
import { eventsOf, type GameEvent } from './events';
import { happening, knowing, learn, newest, newsLine, type Happening, type Knowing, type Visit } from './memory';
import { askFits, openAsk, openRequests } from './requests';
import { line, lines } from './script';
import { speedShare } from './states';
import { inIntro, told } from './story';
import { facingToward, injured, leading, VILLAGER_SPEED, villagerActor } from './villagers';
import type { World } from './world';
import { must } from '../must';

/** Placeholders: the hours news is carried about, how many are out with it at once, and the wait before the next sets off, in steps. */
export const GOSSIP = {
  from: 7 * 60, until: 17 * 60 + 20, out: 2, rest: 4 * STEP_HZ,
  /** News older than this many days is not worth a walk. */
  fresh: 2,
  /** How long a telling takes, and when in it the other answers and tells something back. */
  tell: 7 * STEP_HZ, reply: 2.5 * STEP_HZ, back: 4 * STEP_HZ,
  /** How near counts as beside them, when the mage stands in the last of the way. */
  near: 56,
  /** How near him somebody walking goes by a way that leads round him. */
  sees: 80,
  /** A walk that has taken this many times as long as it should is given up. */
  late: 3,
  /** The most asks open at once, because of anything. */
  asks: 3,
} as const;

/** Who sets off first when several have news. Isolde never leaves her forge for it: she tells whoever comes by. */
const CHATTY = ['wick', 'maren', 'tobin', 'fen'];
/** Who shares a table every evening. */
const HOUSEHOLDS = [['maren', 'wick']];

/** The visit a villager is out on, if any. */
export const visitOf = (world: World, villager: string): Visit | undefined => world.memory.visits.find(v => v.who === villager);
/** Is a villager taken up with news: out telling it, or being told? */
const busy = (world: World, villager: string): boolean => world.memory.visits.some(v => v.who === villager || (v.to === villager && v.phase !== 'back'));

/** Can this villager stop to talk now? */
function free(world: World, row: VillagerRow): Actor | null {
  const a = villagerActor(world, row);
  return a && alive(a) && !injured(a) && !busy(world, row.id) && !takenUp(world, row.id) && !sheltering(world, row.id) && !leading(world, row.id) ? a : null;
}

/** Was it done to this villager, or to something of theirs? */
const theirs = (h: Happening, villager: string): boolean => h.about === villager || deedRow(h.deed).whose === villager;

/** The newest thing one villager knows that another does not, or null. The one it was done to has no need to be told. */
export function newsFor(world: World, from: string, to: string): { h: Happening; k: Knowing } | null {
  const list = world.memory.knows[from] ?? [];
  for (let i = list.length - 1; i >= 0; i--) {
    const k = list[i], h = k && happening(world, k.id);
    if (!k || !h || theirs(h, to) || h.day <= world.time.day - GOSSIP.fresh || knowing(world, to, h.id)) continue;
    return { h, k };
  }
  return null;
}

/** Called once per step by stepWorld, before the villagers' own routines (which leave anyone out on a visit alone). */
export function stepGossip(world: World, events: GameEvent[]): void {
  const m = world.memory;
  // the arrival has the villagers' whole attention
  if (inIntro(world)) return;
  if (m.gossips && eventsOf(events, 'day-ended').length) supper(world, events);
  for (const v of [...m.visits]) stepVisit(world, events, v);
  if (!m.gossips) return;
  if (m.rest > 0) { m.rest--; return; }
  // looking for somebody with news is only worth doing now and then
  if (world.step % 15) return;
  setOff(world);
  askBecause(world, events);
}

/** Called once per step by stepWorld, after stepMemory: of those who just saw the mage do something, the nearest says so over their head. */
export function exclaim(world: World, events: GameEvent[]): void {
  if (!world.memory.gossips) return;
  for (const e of eventsOf(events, 'remembered')) {
    const h = happening(world, e.happening);
    // a good turn is thanked for in words, and a night is talked over the next day
    if (!h || h.area !== TOWN || h.deed === 'helped' || deedRow(h.deed).all) continue;
    let best: { row: VillagerRow; a: Actor; d: number } | null = null;
    for (const row of VILLAGERS) {
      // the one it was done to has their own word for it (talk.ts)
      if (row.id === h.about || knowing(world, row.id, h.id)?.from !== 'saw') continue;
      // even halfway through telling somebody else something
      const v = villagerActor(world, row), a = v && alive(v) && !injured(v) && !sheltering(world, row.id) && !leading(world, row.id) ? v : null, d = a ? Math.hypot(a.x - h.x, a.y - h.y) : Infinity;
      if (a && d < (best?.d ?? Infinity)) best = { row, a, d };
    }
    if (!best) continue;
    best.a.dir = facingToward(h.x - best.a.x, h.y - best.a.y) ?? best.a.dir;
    events.push({ type: 'witnessed', villager: best.row.id, happening: h.id, line: told(world, line(`villager.${best.row.id}.saw.${deedRow(h.deed).tone}`)), x: best.a.x, y: best.a.y });
  }
}

// --- setting off --------------------------------------------------------------------------------------------------

function setOff(world: World): void {
  const m = world.memory, now = world.time.minutes;
  if (now < GOSSIP.from || now >= GOSSIP.until || m.visits.length >= GOSSIP.out) return;
  for (const who of CHATTY) {
    const row = villagerRow(who), a = row && free(world, row);
    if (!row || !a) continue;
    // only from their work, not halfway along their walk
    const rec = world.villagers.byId[who];
    if (!rec || rec.from !== 0 || rec.to !== 0) continue;
    let best: Visit | null = null;
    for (const other of VILLAGERS) {
      if (other.id === who || !newsFor(world, who, other.id)) continue;
      const b = free(world, other), at = b && beside(world, b, a);
      if (!at) continue;
      const len = walkLength(world, at, a.x, a.y);
      if (len === Infinity) continue;
      const walk = Math.ceil(len / (VILLAGER_SPEED / STEP_HZ));
      if (!best || walk < best.walk) best = { who, to: other.id, phase: 'go', x: at.x, y: at.y, t: 0, walk };
    }
    if (!best) continue;
    m.visits.push(best);
    m.rest = GOSSIP.rest;
    return;
  }
}

/** Where to stand to talk to somebody: at their side, the nearer one first, wherever there is room and the mage is not standing. */
function beside(world: World, b: Actor, a: Actor): { x: number; y: number } | null {
  const near = a.x <= b.x ? -1 : 1;
  for (const [dx, dy] of [[near * 30, 2], [-near * 30, 2], [near * 24, 16], [-near * 24, 16], [0, 24]] as const) {
    if (world.mage.area === TOWN && Math.hypot(b.x + dx - world.mage.x, b.y + dy - world.mage.y) < 24) continue;
    if (canStand(town(world), b.x + dx, b.y + dy, a.feet)) return { x: b.x + dx, y: b.y + dy };
  }
  return null;
}

// --- a visit ------------------------------------------------------------------------------------------------------

function stepVisit(world: World, events: GameEvent[], v: Visit): void {
  const m = world.memory, drop = (): void => { m.visits = m.visits.filter(o => o !== v); };
  const row = must(villagerRow(v.who), `the villager ${v.who}`), a = villagerActor(world, row);
  const other = villagerRow(v.to), b = other && villagerActor(world, other);
  // the bell, the story or a hurt calls them away: their own routine takes over from where it left them
  if (!a || !alive(a) || injured(a) || takenUp(world, v.who) || sheltering(world, v.who) || leading(world, v.who)) { drop(); return; }
  a.t++; v.t++;
  const home = must(row.route[0], `the daytime spot of ${v.who}`), watched = world.mage.area === TOWN;
  if (v.phase !== 'back' && (!b || !alive(b) || takenUp(world, v.to) || sheltering(world, v.to) || leading(world, v.to))) turnBack(world, v, a, home);
  if (v.phase === 'tell') {
    if (b) talkTogether(world, events, v, a, b);
    if (v.t < GOSSIP.tell) return;
    // the rest is told as they part, so that nobody walks over twice in a morning with old news
    tellAll(world, events, v.who, v.to);
    tellAll(world, events, v.to, v.who);
    turnBack(world, v, a, home);
    return;
  }
  // nobody in town to see it: the walk only takes its time, and they stand where they would
  const there = watched ? walkOn(world, a, v) : v.t >= v.walk;
  if (!there && v.t < v.walk * GOSSIP.late + STEP_HZ) return;
  if (v.phase === 'back') {
    // home again, or so long on the way that they may as well be
    if (!there && watched) return;
    if (!watched) { a.x = v.x; a.y = v.y; }
    // their own day goes on from the end of their route they were sent to
    const rec = world.villagers.byId[v.who], at = row.route.findIndex(p => p.x === v.x && p.y === v.y);
    if (rec && at >= 0) rec.from = rec.to = at;
    a.dir = 'south'; setState(a, 'idle');
    drop();
    return;
  }
  if (!there) { turnBack(world, v, a, home); return; }
  if (!watched) { a.x = v.x; a.y = v.y; }
  v.phase = 'tell'; v.t = 0;
  setState(a, 'idle');
}

/** Send a villager to their daytime spot (or to where they spend the evening) from wherever they stand, round whatever is in the way, as they go home from a visit. */
export function walkBack(world: World, a: Actor, to: 'work' | 'home' = 'work'): void {
  const route = villagerRow(a.id)?.route ?? [], home = to === 'work' ? route[0] : route[route.length - 1];
  if (!home) return;
  const v: Visit = { who: a.id, to: a.id, phase: 'back', x: home.x, y: home.y, t: 0, walk: 0 };
  turnBack(world, v, a, home);
  world.memory.visits.push(v);
}

function turnBack(world: World, v: Visit, a: Actor, home: { x: number; y: number }): void {
  v.phase = 'back'; v.t = 0; v.x = home.x; v.y = home.y;
  v.walk = Math.ceil(Math.min(4000, walkLength(world, home, a.x, a.y)) / (VILLAGER_SPEED / STEP_HZ));
}

/** One step of a villager's walk through the town to (v.x, v.y). True once there, or, on the way to tell somebody something, as near as the mage standing there leaves room for. */
export function walkOn(world: World, a: Actor, v: Pick<Visit, 'x' | 'y'> & { phase?: Visit['phase'] }): boolean {
  const left = Math.hypot(v.x - a.x, v.y - a.y), s = (VILLAGER_SPEED / STEP_HZ) * speedShare(world, a.id);
  if (left <= Math.max(s, 1)) { a.x = v.x; a.y = v.y; return true; }
  // (if he stands about in front of them, round him)
  const m = world.mage, near = Math.hypot(m.x - a.x, m.y - a.y) < GOSSIP.sees;
  const next = (left > 20 ? wayTo(world, v, a.x, a.y, near ? m : undefined) : null) ?? v;
  const dx = next.x - a.x, dy = next.y - a.y, len = Math.hypot(dx, dy) || 1, go = Math.min(len, s);
  // villagers pass each other, as on their own routes, and step round the mage
  const others = [world.mage, ...townActors(world).filter(o => o.kind !== 'villager')];
  const ux = dx / len, uy = dy / len;
  for (const [mx, my] of [[ux, uy], [-uy, ux], [uy, -ux]] as const) {
    if (!moveActor(town(world), others, a, mx * go, my * go)) continue;
    a.dir = facingToward(mx, my) ?? a.dir;
    setState(a, 'walk');
    return false;
  }
  setState(a, 'idle');
  return v.phase === 'go' && left <= GOSSIP.near;
}

/** The telling: the news, what the other makes of it, and one thing back. */
function talkTogether(world: World, events: GameEvent[], v: Visit, a: Actor, b: Actor): void {
  a.dir = facingToward(b.x - a.x, b.y - a.y) ?? a.dir;
  b.dir = facingToward(a.x - b.x, a.y - b.y) ?? b.dir;
  if (v.t === 1) tell(world, events, v.who, v.to, a);
  else if (v.t === GOSSIP.reply) {
    const h = lastTold(world, v.to, v.who);
    if (h) events.push({ type: 'gossip-reply', villager: v.to, happening: h.id, line: told(world, line(`villager.${v.to}.takes.${deedRow(h.deed).tone}`)), x: b.x, y: b.y });
  } else if (v.t === GOSSIP.back) tell(world, events, v.to, v.who, b);
}

/** One villager tells another the newest thing they have not heard, out loud. */
function tell(world: World, events: GameEvent[], from: string, to: string, a: Actor): void {
  const news = newsFor(world, from, to);
  if (!news) return;
  const { h, k } = news;
  learn(world, events, to, h, from, k.hops + 1);
  const words = lines(`gossip.${h.deed}`), said = (theirs(h, from) ? words[1] : undefined) ?? words[0] ?? '';
  events.push({ type: 'gossip', villager: from, to, happening: h.id, line: told(world, newsLine(said, h, k)), x: a.x, y: a.y });
}

/** Everything else one knows that the other has not heard, passed on without a word of it shown. */
function tellAll(world: World, events: GameEvent[], from: string, to: string): void {
  for (let news = newsFor(world, from, to); news; news = newsFor(world, from, to)) learn(world, events, to, news.h, from, news.k.hops + 1);
}

/** The last thing `villager` was told by `by`. */
function lastTold(world: World, villager: string, by: string): Happening | undefined {
  const k = newest(world.memory.knows[villager] ?? [], o => o.from === by);
  return k && happening(world, k.id);
}

// --- when nobody is looking -----------------------------------------------------------------------------------------

/** The day is over: those who live together share what they know. */
function supper(world: World, events: GameEvent[]): void {
  for (const v of world.memory.visits) {
    const a = stateOfVillager(world, v.who), home = villagerRow(v.who)?.route[0];
    if (a && home) { a.x = home.x; a.y = home.y; }
  }
  world.memory.visits = [];
  for (const [one, two] of HOUSEHOLDS) {
    if (!one || !two || world.villagers.byId[one]?.dead || world.villagers.byId[two]?.dead) continue;
    tellAll(world, events, one, two);
    tellAll(world, events, two, one);
  }
}
const stateOfVillager = (world: World, id: string): Actor | undefined => { const row = villagerRow(id); return row && villagerActor(world, row); };

// --- asking because of it -------------------------------------------------------------------------------------------

/** Somebody who knows of something, and has a use for it, asks: one new ask at a time, one a villager, each happening asked about once by each. */
function askBecause(world: World, events: GameEvent[]): void {
  const m = world.memory, open = openRequests(world).filter(r => r.because);
  if (open.length >= GOSSIP.asks || world.time.minutes >= GOSSIP.until) return;
  for (const row of ASKED) {
    const why = row.because;
    if (!why || open.some(r => r.from === row.from) || !world.villagers.byId[row.from]?.met || visitOf(world, row.from)) continue;
    const list = m.knows[row.from] ?? [];
    const k = newest(list, o => {
      const h = happening(world, o.id);
      return h !== undefined && h.deed === why.deed && (m.asked[row.id] ?? 0) < h.id && h.day > world.time.day - GOSSIP.fresh
        && (why.about === undefined || h.about === why.about) && h.about !== why.not && h.about !== row.from;
    });
    if (!k || !askFits(world, row)) continue;
    m.asked[row.id] = k.id;
    openAsk(world, events, row, k.id);
    return;
  }
}
