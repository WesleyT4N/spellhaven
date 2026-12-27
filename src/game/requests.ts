// Requests: what the villagers ask of the mage. Stream G (requests and rewards) owns this file.
//
// A request is a row of data/requests.ts plus a record here once its day has come. It opens on its day (a board
// request is pinned to the board, a talk request waits for the mage to talk to its villager), counts what the mage
// does toward its goal (goals.ts), and ends once: done (the goal was met and the reward paid), failed (the mage ruined it),
// expired (its days ran out) or closed (its villager died). Nothing here knows about spells: a goal watches the
// events the step reported (an effect with a tag reaching a target, an actor defeated or shoved) or the bag, so
// any spell, potion or ward that lands the right thing solves it, and 'any' gives a request several solutions.
//
// stepRequests runs after everything it watches. Talking is the one thing that runs the other way: stepTalk
// (talk.ts) asks requestTalk for the villager's line before it picks one of its own.
import { alive, newActor } from './actors';
import { roomNear } from './area';
import { countItem, removeItem } from './bag';
import { ASK } from './data/asks';
import { ALL_REQUESTS, DAILIES, DAILY, requestRow, type PropStage, type RequestRow } from './data/requests';
import { pick } from './rng';
import type { GameEvent } from './events';
import { castable, countEvents, goalFate, goalFires, goalMet, goalProgress, goalProps, goalStands, goalWants, handIn, landed, leaves, type Progress } from './goals';
import type { Intent } from './intent';
import { grant } from './progress';
import { giveHint } from './runes';
import { skillTimes } from './skills';
import { addFriendship, HEART_POINTS, villagerAlive } from './villagers';
import type { World } from './world';
import { builtArea, stateIn } from './here';
import { happening, knowing, newsLine } from './memory';
import { propStage, setPropStage } from './stages';
import { clearAllProps, clearProps, lightProp } from './states';
import { must } from '../must';

/** Where a request is. Only 'open' can change; the other four are ends. */
export type RequestStatus = 'open' | 'done' | 'failed' | 'expired' | 'closed';

export interface RequestState {
  status: RequestStatus;
  /** The mage has it: he took the note from the board, heard the villager ask, or made a start on it. */
  taken: boolean;
  /** How far each countable part of the goal has got, in the order leaves() lists them. */
  counts: number[];
  /** The day it opened, and the day it ended (0 while open). */
  opened: number;
  ended: number;
  /** The villager has said their piece about how it ended. */
  thanked: boolean;
  /** For an ask made because of something that happened: the happening's id (memory.ts). */
  because?: number;
}

export interface RequestsState {
  /** The day requests last saw, so a new morning is noticed whatever moved the clock. */
  day: number;
  /** One record per request whose day has come, by request id. */
  byId: Record<string, RequestState>;
  /** Deeds other systems have reported (see noteDeed). */
  deeds: string[];
  /**
   * Do the villagers post daily jobs? True in a new game (newGame). A plain newWorld has none, like the story, so
   * tests and dev scripts get the week's requests and nothing they did not ask for.
   */
  dailyJobs: boolean;
  /**
   * The taken request the player chose to follow in the quest tracker instead of the story's goal (see
   * trackedRequest), or null for the story. It goes back to null when that request ends.
   */
  tracked: string | null;
}
export const newRequests = (): RequestsState => ({ day: 0, byId: {}, deeds: [], dailyJobs: false, tracked: null });

// --- reading -------------------------------------------------------------------------------------------------

/** How far along a request is, for the HUD and the log: the way furthest along when there are several. */
export function requestProgress(world: World, id: string): { done: number; of: number } {
  const row = requestRow(id), st = world.requests.byId[id];
  return row && st ? goalProgress(world, row.area, row.goal, st.counts) : { done: 0, of: 1 };
}

/** The props of its area an open request still wants something of, in the order its goal lists them: a spell on each. (A deed is named after the prop it is done to, where there is one.) */
export function questsLeft(world: World, id: string): string[] {
  const row = requestRow(id), st = world.requests.byId[id];
  return row && st?.status === 'open' ? goalWants(world, row.goal, st.counts) : [];
}

/** The last day a request can still be done: it runs out on the morning after. */
export const lastDay = (row: RequestRow, st: RequestState): number => st.opened + row.openDays - 1;

/** Open requests, in table order. */
export const openRequests = (world: World): RequestRow[] => ALL_REQUESTS.filter(r => world.requests.byId[r.id]?.status === 'open');
/** Open requests the mage has taken: what the HUD tracks and the log lists first. */
export const takenRequests = (world: World): RequestRow[] => openRequests(world).filter(r => world.requests.byId[r.id]?.taken);
/** The notes on the board: board requests that are open, taken or not. */
/** The request the quest tracker follows instead of the story's goal: the one chosen, while it is taken and open. */
export function trackedRequest(world: World): RequestRow | null {
  const id = world.requests.tracked;
  return id === null ? null : takenRequests(world).find(r => r.id === id) ?? null;
}
/** The board's notes: board requests that are open, taken or not. */
export const boardRequests = (world: World): RequestRow[] => openRequests(world).filter(r => r.source === 'board');

/** What a villager has to say about requests, for the mark over their head: something to ask, to thank for, or to take. */
export function villagerMark(world: World, villager: string): 'ask' | 'thanks' | 'give' | null {
  if (!villagerAlive(world, villager)) return null;
  for (const row of ALL_REQUESTS) {
    if (row.from !== villager) continue;
    const st = world.requests.byId[row.id];
    if (!st) continue;
    if ((st.status === 'done' || st.status === 'failed') && !st.thanked) return 'thanks';
    if (st.status !== 'open') continue;
    const way = handIn(row.goal);
    if (way && countItem(world.bag, way.item) >= way.count) return 'give';
    if (row.source === 'talk' && !st.taken) return 'ask';
  }
  return null;
}

// --- changing ------------------------------------------------------------------------------------------------

function setStages(world: World, row: RequestRow, stages: PropStage[] | undefined): void {
  for (const s of stages ?? []) setPropStage(world, row.area, s.prop, s.stage);
}

/** Another system reports something a 'deed' goal waits for (the defense stream: a ward set at a gate). */
export function noteDeed(world: World, deed: string): void {
  if (!world.requests.deeds.includes(deed)) world.requests.deeds.push(deed);
}

/** The mage takes a request: it goes in his log, and its spell hint in his grimoire. */
function take(world: World, events: GameEvent[], row: RequestRow, st: RequestState): void {
  if (st.taken) return;
  st.taken = true;
  events.push({ type: 'request-taken', request: row.id, villager: row.from });
  if (row.hintSpell) giveHint(world, events, row.hintSpell);
}

/** A request's day has come. */
function open(world: World, events: GameEvent[], row: RequestRow): void {
  world.requests.byId[row.id] = { status: 'open', taken: false, counts: leaves(row.goal).map(() => 0), opened: world.time.day, ended: 0, thanked: false };
  setStages(world, row, row.opens);
  for (const prop of row.lights ?? []) lightProp(world, events, row.area, prop);
  if (row.spawn) {
    const s = row.spawn, here = stateIn(world, row.area).actors;
    const actors = world.mage.area === row.area ? [world.mage, ...here] : here;
    const at = roomNear(builtArea(world, row.area), s.x, s.y, s.feet, actors);
    here.push(newActor({ id: s.id, kind: 'obstacle', team: 'wild', row: s.row, x: at.x, y: at.y, maxHp: s.hp, feet: { ...s.feet } }));
  }
  events.push({ type: 'request-opened', request: row.id, source: row.source });
}

/** End a request one way or another: the map is put right and whatever it put there goes. */
function end(world: World, events: GameEvent[], row: RequestRow, st: RequestState, status: Exclude<RequestStatus, 'open'>, stages = row.after): void {
  st.status = status;
  st.ended = world.time.day;
  // the quest tracker goes back to the story's goal
  if (world.requests.tracked === row.id) world.requests.tracked = null;
  setStages(world, row, stages);
  clearProps(world, row.area, [...row.lights ?? [], ...goalFires(row.goal)]);
  if (row.spawn) {
    const spawned = row.spawn.id, a = stateIn(world, row.area).actors.find(o => o.id === spawned);
    if (a && alive(a)) {
      a.hp = 0; // stepWorld sweeps it away at the end of the step
      events.push({ type: 'request-cleared', request: row.id, actor: a.id, row: a.row, x: a.x, y: a.y });
    }
  }
}

/** The goal is met: pay the reward and the hearts. */
function finish(world: World, events: GameEvent[], row: RequestRow, st: RequestState): void {
  st.taken = true; // done before he ever took it: it is his now, with no word about a new request
  end(world, events, row, st, 'done');
  // the Good neighbour skill pays more gold
  const reward = row.reward.gold ? { ...row.reward, gold: Math.round(row.reward.gold * skillTimes(world, 'requestGold')) } : row.reward;
  events.push({ type: 'request-done', request: row.id, villager: row.from, reward, hearts: row.hearts });
  grant(world, events, reward);
  addFriendship(world, events, row.from, row.hearts * HEART_POINTS);
}

function fail(world: World, events: GameEvent[], row: RequestRow, st: RequestState, reason: 'spoiled' | 'expired' | 'closed'): void {
  end(world, events, row, st, reason === 'spoiled' ? 'failed' : reason, reason === 'spoiled' ? row.spoil?.after ?? row.after : row.after);
  // nobody is left to speak for a request that ran out or whose villager died
  if (reason !== 'spoiled') st.thanked = true;
  events.push({ type: 'request-failed', request: row.id, villager: row.from, reason });
}

/** A new morning: requests whose days are up run out, and the day's requests open. */
function newDay(world: World, events: GameEvent[]): void {
  const rs = world.requests, today = world.time.day;
  rs.day = today;
  // nothing burns or stays soaked overnight
  clearAllProps(world);
  for (const row of ALL_REQUESTS) {
    const st = rs.byId[row.id];
    if (st?.status === 'open' && today > lastDay(row, st)) {
      // a daily job nobody took comes off the board without a word
      if (row.daily && !st.taken) { end(world, [], row, st, 'expired'); st.thanked = true; }
      else fail(world, events, row, st, 'expired');
    }
    // a request whose days have all gone by before it was ever seen (the calendar jumped) never opens
    if (!row.daily && !row.because && !st && row.day <= today && today < row.day + row.openDays && villagerAlive(world, row.from) && !(row.raids && world.defense.over)) open(world, events, row);
  }
  if (rs.dailyJobs && today >= DAILY.from) openDailies(world, events);
}

/**
 * Can this daily job be asked this morning? Its villager is alive, it was not yesterday's, what it reuses is free
 * and the mage knows the rune it takes.
 */
function dailyFits(world: World, row: RequestRow): boolean {
  const rs = world.requests, st = rs.byId[row.id];
  if (!villagerAlive(world, row.from) || st?.status === 'open' || st?.opened === world.time.day - 1) return false;
  if (row.waitsFor) { const first = rs.byId[row.waitsFor]; if (!first || first.status === 'open') return false; }
  // what somebody is already asking about is not asked for again under another name
  if ([...propsOf(row)].some(p => propBusy(world, row.area, p))) return false;
  return castable(world, row.goal);
}

/** How many small jobs a morning brings: what villagers ask because of something that happened counts first, and the written list fills the rest. */
const JOBS = 2;

/** The morning's daily jobs: one pinned to the board and one a villager asks for, from two different villagers where that can be. */
function openDailies(world: World, events: GameEvent[]): void {
  const fits = DAILIES.filter(r => dailyFits(world, r));
  const room = JOBS - openRequests(world).filter(r => r.because).length;
  if (room <= 0) return;
  const board = fits.filter(r => r.source === 'board');
  const first = board.length ? pick(world.rng, board) : null;
  if (first) open(world, events, first);
  if (room < JOBS && first) return;
  const talk = fits.filter(r => r.source === 'talk'), others = talk.filter(r => r.from !== first?.from);
  const second = others.length ? pick(world.rng, others) : talk.length ? pick(world.rng, talk) : null;
  if (second) open(world, events, second);
}

/** Open a request now, as its morning would, even a daily job the morning did not pick (the dev scripts' `job`). */
export function openRequest(world: World, events: GameEvent[], id: string): void {
  const row = requestRow(id);
  if (row && world.requests.byId[id]?.status !== 'open') open(world, events, row);
}

/** Open the first day's requests. Called by newWorld, after the villagers are placed; nothing is reported. */
export function placeRequests(world: World): void { newDay(world, []); }

/** Has an open request a hand on this prop: does it change its stage, or count what lands on it? */
export const propBusy = (world: World, area: string, prop: string): boolean => openRequests(world).some(r => r.area === area && propsOf(r).has(prop));

const propsUsed = new WeakMap<RequestRow, ReadonlySet<string>>();
/** The props a request changes or watches. */
export function propsOf(row: RequestRow): ReadonlySet<string> {
  let set = propsUsed.get(row);
  if (!set) {
    set = new Set([...(row.opens ?? []), ...(row.after ?? [])].map(s => s.prop).concat(row.lights ?? [], ...goalProps(row.goal)));
    propsUsed.set(row, set);
  }
  return set;
}

/** Can this ask be made now? Its villager is alive, no open request has its props, what it asks is still wrong, and the mage knows how. */
export function askFits(world: World, row: RequestRow): boolean {
  const rs = world.requests, why = row.because, last = rs.byId[row.id];
  if (!why || last?.status === 'open' || (last && !why.often && world.time.day - last.opened < ASK.again) || !villagerAlive(world, row.from) || !castable(world, row.goal)) return false;
  if (row.waitsFor) { const first = rs.byId[row.waitsFor]; if (!first || first.status === 'open') return false; }
  if (why.while && propStage(world, row.area, why.while.prop) !== why.while.stage) return false;
  return goalStands(world, row.area, row.goal) && ![...propsOf(row)].some(p => propBusy(world, row.area, p));
}

/** Make an ask, because of a happening. */
export function openAsk(world: World, events: GameEvent[], row: RequestRow, because: number): void {
  open(world, events, row);
  must(world.requests.byId[row.id], `the state of ${row.id}`).because = because;
}

/** Where a goal has got to, written over by each request that asks. */
const now: Progress = { done: 0, of: 0 };

/**
 * Called once per step by stepWorld, after everything it watches. A new morning runs out old requests and opens
 * the day's; then this step's events are counted toward every open request, and the ones whose goal is met pay out.
 */
export function stepRequests(world: World, intent: Intent, events: GameEvent[]): void {
  const rs = world.requests, today = world.time.day, here = world.mage.area;
  if (rs.day !== today) newDay(world, events);
  // read only what was reported before this line: paying out adds to the same list
  const seen = events.length;
  if (intent.take) {
    const row = requestRow(intent.take), st = rs.byId[intent.take];
    if (row && st?.status === 'open') take(world, events, row, st);
  }
  // follow a taken request in the quest tracker, or ('' or the one already followed) go back to the story's goal
  if (intent.track !== undefined) {
    const st = rs.byId[intent.track];
    rs.tracked = intent.track !== rs.tracked && st?.taken && st.status === 'open' ? intent.track : null;
    events.push({ type: 'quest-tracked', request: rs.tracked });
  }
  for (const row of ALL_REQUESTS) {
    const st = rs.byId[row.id];
    if (st?.status !== 'open') continue;
    if (!villagerAlive(world, row.from)) { fail(world, events, row, st, 'closed'); continue; }
    // what goes its own way (the tide) is read first, and wherever he is
    const fate = goalFate(world, row.area, row.goal, st.counts);
    if (fate === 'ruined') { fail(world, events, row, st, 'spoiled'); continue; }
    if (fate === 'met') { finish(world, events, row, st); continue; }
    if (here !== row.area) continue;
    const before = countEvents(world, row.area, row.goal, st.counts, events, seen, now);
    if (spoiledBy(world, row, events, seen)) { fail(world, events, row, st, 'spoiled'); continue; }
    if (goalMet(world, row.area, row.goal, st.counts)) { finish(world, events, row, st); continue; }
    if (before < 0 || goalProgress(world, row.area, row.goal, st.counts, now).done <= before) continue;
    take(world, events, row, st);
    events.push({ type: 'request-progress', request: row.id, done: now.done, of: now.of, x: world.mage.x, y: world.mage.y });
  }
}

/** Did the mage land what ruins this request, among the first `seen` events? */
function spoiledBy(world: World, row: RequestRow, events: readonly GameEvent[], seen: number): boolean {
  const tag = row.spoil?.tag, target = row.spoil?.target;
  if (!tag || !target) return false;
  for (let k = 0; k < seen; k++) { const e = events[k]; if (e && landed(e, world.mage.id, tag, target)) return true; }
  return false;
}

/** How they ask: an ask made because of something says so, in one way if they saw it and another if they were told. */
function askLine(world: World, row: RequestRow, st: RequestState): string {
  const h = st.because === undefined ? undefined : happening(world, st.because), k = h && knowing(world, row.from, h.id);
  if (!h || !k) return row.ask;
  k.said = true;
  return newsLine(world.villagers.byId[k.from] && row.heard ? row.heard : row.ask, h, k);
}

function remindLine(world: World, row: RequestRow, st: RequestState): string {
  const h = happening(world, st.because ?? 0), k = h && knowing(world, row.from, h.id);
  return h && k ? newsLine(row.remind, h, k) : row.remind;
}

/**
 * What a villager says about requests when the mage talks to them, or null to let them chat. In order: taking
 * the items a request can be settled with (which finishes it), a word about one that just ended, asking a talk
 * request, and a reminder of one the mage has taken. Called by stepTalk, before stepRequests in the step.
 */
export function requestTalk(world: World, events: GameEvent[], villager: string): { line: string; request: string; about: 'thanks' | 'sorry' | 'ask' | 'remind' } | null {
  const mine = ALL_REQUESTS.filter(r => r.from === villager && world.requests.byId[r.id]);
  const stateOf = (r: RequestRow): RequestState => must(world.requests.byId[r.id], `the state of request ${r.id}`);
  for (const row of mine) {
    const st = stateOf(row), way = handIn(row.goal);
    if (st.status !== 'open' || !way || countItem(world.bag, way.item) < way.count) continue;
    removeItem(world.bag, way.item, way.count);
    finish(world, events, row, st);
    st.thanked = true;
    return { line: row.thanks, request: row.id, about: 'thanks' };
  }
  for (const row of mine) {
    const st = stateOf(row);
    if (st.thanked || (st.status !== 'done' && st.status !== 'failed')) continue;
    st.thanked = true;
    return st.status === 'done' ? { line: row.thanks, request: row.id, about: 'thanks' } : { line: row.spoil?.line ?? row.remind, request: row.id, about: 'sorry' };
  }
  for (const row of mine) {
    const st = stateOf(row);
    if (st.status !== 'open' || st.taken || row.source !== 'talk') continue;
    take(world, events, row, st);
    return { line: askLine(world, row, st), request: row.id, about: 'ask' };
  }
  for (const row of mine) {
    const st = stateOf(row);
    if (st.status === 'open' && st.taken) return { line: st.because === undefined ? row.remind : remindLine(world, row, st), request: row.id, about: 'remind' };
  }
  return null;
}
