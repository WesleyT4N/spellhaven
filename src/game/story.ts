// The story: the guided arrival on day 1 and the thing or two each later day of the first week points the mage at.
// Stream K (week script) owns this file. The words, the paths and the order are in data/story.ts.
//
// The story is a string of beats. One beat is current at a time (world.story.beat); it shows as a line at the top
// of the screen and a marker over what it points at, and it ends when the thing it asks for happens. Beats never
// lock anything: every one can be ignored, and a night clears whatever is left of the day's. Three things here do
// change the game: the mage starts a new game with one rune slot (the second is earned with XP, see runes.ts), the
// player names him as the game begins and he names the town, and during the arrival two villagers walk ahead of him (Maren to the square, then Wick, when she tells him to, to the tower's lane).
//
// Only a world started with newGame (world.ts) is guided. A plain newWorld has no story: the town is already
// named, both rune slots are open and nothing below runs. Tests and the dev tools use that.
import { alive, dirOf, setState, type Actor, type Dir } from './actors';
import { canStand, feetMeet } from './area';
import { AREAS, areaOf } from './areas';
import { benchAt } from './areas/floors';
import { STEP_HZ } from './clock';
import { AGAIN, ARRIVE_AT, ARRIVE_MINUTES, ARRIVE_STEPS, beatRow, DAYS, DEFAULT_MAGE, DEFAULT_TOWN, INTRO, LESSONS, type LessonRow, LINES, NAME_MAX, NAME_MIN, PATHS, type Aim } from './data/story';
import { VILLAGERS, villagerRow } from './data/villagers';
import type { GameEvent } from './events';
import { IDLE, type Intent } from './intent';
import { unlocked } from './progress';
import { fill } from './script';
import { learnShape, shapeKnown } from './runes';
import { hearts, villagerActor, villagerAlive } from './villagers';
import type { World } from './world';
import { areaIn, builtArea } from './here';
import { questsLeft } from './requests';
import { requestRow } from './data/requests';
import { must } from '../must';

/** A villager walking ahead of the mage along one of PATHS. */
export interface Lead {
  /** A key of PATHS. */
  path: string;
  /** The point of the path they are walking to (or standing on). */
  next: number;
  /** False while they wait at the first point for the story to send them off. */
  go: boolean;
  /** The walk is over and they are going back the way they came. */
  back: boolean;
}

export interface StoryState {
  /** This world was started as a new game, so the story runs. False in a plain newWorld. */
  guided: boolean;
  /** The current beat's id (data/story.ts), or '' between beats. */
  beat: string;
  /** What the town is called. */
  town: string;
  /** What the mage is called: the name the player gave him as the game began, or the script's `names.mage` (DEFAULT_MAGE). */
  mage: string;
  /** The mage has named it (or a night passed before he did, and it kept the name it had). */
  named: boolean;
  /** Steps left of the walk into town that opens a new game: he walks north by himself. */
  walkIn: number;
  lead: Lead | null;
  /** Beats of later days that are over, so a day's list is not gone through twice. */
  done: string[];
  /** The day the story last saw, so a new morning is noticed whatever moved the clock. */
  day: number;
  /** Counts for the end of the week: monsters beaten in sight of the mage and gold earned, since the game began. */
  tally: { monsters: number; gold: number };
}

export const newStory = (): StoryState =>
  ({ guided: false, beat: '', town: DEFAULT_TOWN, mage: DEFAULT_MAGE, named: true, walkIn: 0, lead: null, done: [], day: 1, tally: { monsters: 0, gold: 0 } });

/** Placeholders: how fast a leading villager walks (px/s), how far behind the mage may fall before they wait, how near he must be at the end, and how many steps they stand before a mage who blocks their way before they squeeze past. */
export const LEAD = { speed: 78, wait: 116, near: 76, patience: 40 };

/** One of PATHS: a lead's path, by its key. */
const pathOf = (id: string): { villager: string; points: Array<{ x: number; y: number }> } => must(PATHS[id], `the story path ${id}`);
/** A point of a path. */
const pointOf = (path: { points: Array<{ x: number; y: number }> }, i: number): { x: number; y: number } => must(path.points[i], `point ${i} of a story path`);

/** The town's name. */
export const townName = (world: World): string => world.story.town;
/** The mage's name. */
export const mageName = (world: World): string => world.story.mage;
/** A line of the script as this world says it: `{town}` becomes the town's name and `{name}` the mage's. */
export const told = (world: World, text: string): string => fill(text, { town: world.story.town, name: world.story.mage });
/** Is the arrival still going on? */
export const inIntro = (world: World): boolean => world.story.guided && INTRO.some(b => b.id === world.story.beat);

/** A name as the town or the mage can carry it: letters, spaces, apostrophes and hyphens, a capital first, NAME_MIN to NAME_MAX long. Null if nothing usable is left. */
export function cleanName(raw: string): string | null {
  const s = raw.replace(/[^A-Za-z' -]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
  return s.length < NAME_MIN ? null : s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Turn a fresh World into the start of a new game: nine in the morning of day 1, the mage at the bottom of the south road with one
 * rune slot, and Maren waiting for him a little way up it. `name` is what the player called him (cleaned as a name is;
 * DEFAULT_MAGE if nothing usable is left). Called by newGame.
 */
export function beginStory(world: World, name: string = DEFAULT_MAGE): void {
  const s = world.story, m = world.mage;
  Object.assign(s, newStory(), { guided: true, beat: 'arrive', mage: cleanName(name) ?? DEFAULT_MAGE, named: false, walkIn: ARRIVE_STEPS, day: world.time.day });
  world.progress.skills = []; // the second rune slot is the skill tree's first skill, bought with his first level
  world.time.minutes = ARRIVE_MINUTES;
  m.area = 'town'; m.x = ARRIVE_AT.x; m.y = ARRIVE_AT.y; m.dir = 'north';
  s.lead = { path: 'welcome', next: 0, go: false, back: false };
  const maren = leader(world);
  if (maren) { const p = pointOf(pathOf('welcome'), 0); maren.x = p.x; maren.y = p.y; maren.dir = 'south'; }
}

/** While the mage walks into town at the start of a new game, the player's keys are not read: he walks north. */
export const storyIntent = (world: World, intent: Intent): Intent =>
  world.story.guided && world.story.walkIn > 0 ? { ...IDLE, y: -1 } : intent;

// --- small tools ---------------------------------------------------------------------------------------------

const pages = (world: World, key: keyof typeof LINES): string[] => LINES[key].map(l => told(world, l));

function setBeat(world: World, events: GameEvent[], beat: string): void {
  if (world.story.beat === beat) return;
  world.story.beat = beat;
  events.push({ type: 'story-beat', beat });
}

/** The nearest of the 8 facings to a direction. */
function dirToward(dx: number, dy: number): Dir | null {
  if (!dx && !dy) return null;
  const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  return dirOf(Math.round(Math.cos(a)), Math.round(Math.sin(a)));
}

/** The actor of the villager who is leading, if they are alive. */
function leader(world: World): Actor | undefined {
  const l = world.story.lead, row = l && villagerRow(pathOf(l.path).villager);
  const a = row ? villagerActor(world, row) : undefined;
  return a && alive(a) ? a : undefined;
}

/** A villager says something without being asked: the talk box opens as if the mage had talked to them. */
function say(world: World, events: GameEvent[], villager: string, key: keyof typeof LINES): void {
  const row = villagerRow(villager), a = row && villagerActor(world, row), m = world.mage, p = pages(world, key);
  if (a && m.area === row.area) a.dir = dirToward(m.x - a.x, m.y - a.y) ?? a.dir;
  events.push({ type: 'talk', villager, line: must(p[0], `the story lines ${key}`), ...(p.length > 1 ? { more: p.slice(1) } : {}) });
}

// --- the beats -----------------------------------------------------------------------------------------------

/** The lesson a beat is, if it is one (data/story.ts, LESSONS). */
const lessonOf = (beat: string): LessonRow | undefined => LESSONS.find(l => l.beat === beat);

/** Is there nothing more to a lesson: its job has ended one way or another (and he has heard the thanks, where the beat waits for them), or nobody is left to ask it? */
function lessonOver(world: World, l: LessonRow): boolean {
  const st = world.requests.byId[l.request];
  if (!villagerAlive(world, l.villager)) return true;
  // (a job whose day has only just begun is opened a moment after the day's beats are)
  return st !== undefined && st.status !== 'open' && !(st.status === 'done' && l.told !== undefined && !st.thanked);
}

/** The arrival's next lesson that is not over (he may do them in any order), or on to Maren and the tower. */
function nextLesson(world: World, events: GameEvent[]): void {
  const next = LESSONS.find(l => INTRO.some(b => b.id === l.beat) && !lessonOver(world, l));
  setBeat(world, events, next?.beat ?? 'ask-maren');
}

/** Is there nothing left for this beat to ask for, before it has even begun? Such a beat is passed over. */
function moot(world: World, beat: string): boolean {
  if (beat === 'fen-warning') return !villagerAlive(world, 'fen');
  if (beat === 'bench') return unlocked(world, 'brewing');
  if (beat === 'brew') return world.tower.brew !== null;
  if (beat === 'place' || beat === 'ready') return world.defense.over;
  const l = lessonOf(beat);
  return l !== undefined && lessonOver(world, l);
}

/** Move on to the day's next beat that still means something, or to none. */
function nextBeat(world: World, events: GameEvent[]): void {
  const s = world.story;
  const next = (DAYS[world.time.day] ?? []).find(b => !s.done.includes(b.id) && !moot(world, b.id));
  setBeat(world, events, next?.id ?? '');
}

/** A beat of a later day is over. */
function finish(world: World, events: GameEvent[], beat: string): void {
  const s = world.story;
  if (!s.done.includes(beat)) s.done.push(beat);
  if (s.beat === beat || s.beat === '') nextBeat(world, events);
}

/** A new morning: whatever was left of yesterday is dropped (the arrival too), and the day's first beat begins. */
function newDay(world: World, events: GameEvent[]): void {
  const s = world.story;
  s.day = world.time.day;
  // a night ends the arrival wherever it had got to: the town keeps the name it has, and anyone who was leading
  // goes back to their own day (stepVillagers puts every villager in place on a new morning)
  s.named = true;
  s.walkIn = 0;
  s.lead = null;
  s.beat = '';
  s.done = s.done.filter(id => !AGAIN.includes(id));
  nextBeat(world, events);
}

/** The mage chose a name on the naming screen. Only the 'name' beat listens. */
function nameTown(world: World, events: GameEvent[], raw: string): void {
  const s = world.story;
  if (s.beat !== 'name') return;
  s.town = cleanName(raw) ?? DEFAULT_TOWN;
  s.named = true;
  events.push({ type: 'town-named', name: s.town });
  if (!leader(world)) { s.lead = null; setBeat(world, events, 'meet'); return; }
  say(world, events, 'maren', 'named');
  s.lead = { path: 'welcome', next: 1, go: true, back: false };
  setBeat(world, events, 'follow-maren');
}

/** The leading villager is at the end of the walk with the mage beside them. */
function arrived(world: World, events: GameEvent[], lead: Lead, a: Actor): void {
  const s = world.story, path = pathOf(lead.path);
  if (lead.path === 'welcome') {
    say(world, events, path.villager, 'square');
    release(world, a);
    setBeat(world, events, 'meet');
  } else {
    say(world, events, path.villager, 'lane');
    lead.back = true;
    lead.next = Math.max(0, path.points.length - 2);
    if (s.beat === 'follow-wick') setBeat(world, events, 'tower');
  }
}

/** The walk is over and the villager stands on the first point of their own route again: their routine takes them back. */
function release(world: World, a: Actor): void {
  const rec = world.villagers.byId[a.id];
  if (rec) rec.from = rec.to = 0;
  a.dir = 'south';
  setState(a, 'idle');
  world.story.lead = null;
}

/** One step of the villager who is leading: wait for the word, walk on, wait for a mage who has fallen behind, or walk home. */
function stepLead(world: World, events: GameEvent[]): void {
  const s = world.story, lead = s.lead;
  if (!lead) return;
  const a = leader(world), path = pathOf(lead.path), m = world.mage;
  if (!a) { s.lead = null; return; }
  a.t++;
  const row = must(villagerRow(path.villager), `the villager ${path.villager}`), here = m.area === row.area;
  const gap = here ? Math.hypot(m.x - a.x, m.y - a.y) : Infinity;
  const wait = (): void => { if (here && gap < LEAD.wait * 2) a.dir = dirToward(m.x - a.x, m.y - a.y) ?? a.dir; setState(a, 'idle'); };
  if (!lead.go) { wait(); return; }
  const last = path.points.length - 1;
  // nobody is watching: they are simply where the walk ends
  if (!here) { const end = pointOf(path, lead.back ? 0 : last); a.x = end.x; a.y = end.y; lead.next = lead.back ? 0 : last; }
  const p = pointOf(path, lead.next);
  const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy);
  if (d < 0.5) {
    if (lead.back) { if (lead.next === 0) release(world, a); else lead.next--; return; }
    if (lead.next < last) { lead.next++; return; }
    wait();
    if (gap <= LEAD.near) arrived(world, events, lead, a);
    return;
  }
  const reach = LEAD.speed / STEP_HZ, arrive = d <= reach;
  const nx = arrive ? p.x : a.x + dx / d * reach, ny = arrive ? p.y : a.y + dy / d * reach;
  // the mage has fallen behind (a way off, further from the end of the walk than they are, and this step would leave him further still):
  // stand and look back at him
  const end = pointOf(path, last);
  if (!lead.back && gap > LEAD.wait && Math.hypot(nx - m.x, ny - m.y) >= gap && Math.hypot(end.x - m.x, end.y - m.y) > Math.hypot(end.x - a.x, end.y - a.y)) { wait(); return; }
  // the mage is in the way
  if (here && !canStand(builtArea(world, row.area), nx, ny, a.feet, [m], a)) {
    const ends = lead.next === (lead.back ? 0 : last), idle = a.state === 'idle' && a.t > LEAD.patience;
    // he is standing where the walk ends: this is near enough
    if (ends && !lead.back && d <= LEAD.near) { wait(); arrived(world, events, lead, a); return; }
    // they stop for him, and if he does not move they squeeze past, but never stop on top of him
    if (!(idle || feetMeet(a.x, a.y, a.feet, m, 1)) || (ends && feetMeet(p.x, p.y, a.feet, m, 1))) { wait(); return; }
  }
  a.dir = dirToward(dx, dy) ?? a.dir;
  a.x = nx; a.y = ny;
  setState(a, 'walk');
}

// --- the step ------------------------------------------------------------------------------------------------

/** Called by stepWorld right after the clock: a new day's beat, the town's name, and the villager who is leading. */
export function stepStory(world: World, intent: Intent, events: GameEvent[]): void {
  const s = world.story;
  if (!s.guided) return;
  if (world.time.day !== s.day) newDay(world, events);
  if (intent.act?.kind === 'name') nameTown(world, events, intent.act.name);
  if (s.walkIn > 0) s.walkIn--;
  // Maren has just told Wick to show the way (storyTalk): he answers once her talk box is shut, and sets off
  if (s.beat === 'follow-wick' && s.lead && !s.lead.go && leader(world)) { say(world, events, 'wick', 'wickLeads'); s.lead.go = true; }
  stepLead(world, events);
}

/** Hearts of friendship with Old Fen before he teaches the Ring shape. Placeholder. */
export const RING_LESSON_HEARTS = 2;

/**
 * Called by stepTalk (talk.ts) before a villager picks a line of their own: what the story has them say to
 * the mage now, as pages, or null. Saying it is what moves the story on.
 */
export function storyTalk(world: World, events: GameEvent[], villager: string): string[] | null {
  const s = world.story;
  if (s.guided && s.beat === 'arrive' && villager === 'maren') { setBeat(world, events, 'name'); return pages(world, 'welcome'); }
  if (s.guided && s.beat === 'ask-maren' && villager === 'maren') {
    // she calls Wick over to show him the way (stepStory sends him off on the next step), from wherever the hour has him on his own route
    s.lead = { path: 'lane', next: 1, go: false, back: false };
    setBeat(world, events, 'follow-wick');
    // her washing may have been the last of the jobs: thanks for it comes first
    const washing = world.requests.byId['maren-washing'], row = requestRow('maren-washing');
    const owed = washing?.status === 'done' && !washing.thanked && row ? [told(world, row.thanks)] : [];
    if (washing && owed.length) washing.thanked = true;
    return [...owed, ...pages(world, 'sendOff')];
  }
  if (s.guided && s.beat === 'fen-warning' && villager === 'fen') { finish(world, events, 'fen-warning'); return pages(world, 'fenWarning'); }
  // once he is a friend, Old Fen teaches the Ring shape, guided or not (the forest's rune stone teaches Wall: lessons.ts)
  if (villager === 'fen' && !shapeKnown(world, 'ring') && hearts(world, 'fen') >= RING_LESSON_HEARTS) {
    learnShape(world, events, 'ring', 'fen');
    return pages(world, 'ringLesson');
  }
  return null;
}

/** Called by stepWorld after everything it watches: this step's events end the current beat if they are what it asked for. */
export function storyAfter(world: World, events: GameEvent[]): void {
  const s = world.story, m = world.mage;
  for (const e of events) {
    if (e.type === 'actor-died' && e.kind === 'monster') s.tally.monsters++;
    if (e.type === 'granted' && e.reward.gold) s.tally.gold += e.reward.gold;
  }
  if (!s.guided) return;
  const now = lessonOf(s.beat);
  if (now && lessonOver(world, now)) { if (INTRO.some(b => b.id === now.beat)) nextLesson(world, events); else finish(world, events, now.beat); return; }
  const has = (type: GameEvent['type']): boolean => events.some(e => e.type === type);
  switch (s.beat) {
    case 'meet':
      if (VILLAGERS.every(v => world.villagers.byId[v.id]?.dead || world.villagers.byId[v.id]?.met)) nextLesson(world, events);
      break;
    case 'ask-maren':
      // nobody to ask, or nobody for her to send: straight on to the tower
      if (!villagerAlive(world, 'maren') || !villagerAlive(world, 'wick')) setBeat(world, events, 'tower');
      break;
    case 'follow-wick':
      // the mage went on ahead, or lost his guide: the tower is the next thing either way
      if (m.area !== 'town' || !s.lead) {
        if (s.lead && !s.lead.back) { s.lead.back = true; s.lead.next = Math.max(0, s.lead.next - 1); }
        setBeat(world, events, 'tower');
      }
      break;
    case 'tower':
      if (m.area === 'tower') { setBeat(world, events, 'home'); events.push({ type: 'story-card', card: 'home' }); }
      break;
    case 'board': if (events.some(e => (e.type === 'interact' && e.use === 'board') || (e.type === 'request-taken' && requestRow(e.request)?.source === 'board'))) finish(world, events, 'board'); break;
    case 'forest': if (m.area === 'forest') finish(world, events, 'forest'); break;
    case 'gather': if (has('gathered')) finish(world, events, 'gather'); break;
    case 'bench': if (has('repaired') || unlocked(world, 'brewing')) finish(world, events, 'bench'); break;
    case 'brew': if (has('brew-started')) finish(world, events, 'brew'); break;
    case 'craft': if (has('defense-made') || has('defense-placed')) finish(world, events, 'craft'); break;
    case 'place': if (has('defense-placed')) finish(world, events, 'place'); break;
    case 'ready': if (has('night-started')) finish(world, events, 'ready'); break;
  }
}

// --- reading: what the screen shows --------------------------------------------------------------------------

/** A point the screen can mark: map pixels in an area, and how far above it the marker floats. */
export interface Spot { area: string; x: number; y: number; up: number; /** The villager it is, when it is one. */ villager?: string }

export interface Objective {
  beat: string;
  /** The quest tracker's line, with any count filled in. `[action]` is still a key for the screen to name. */
  goal: string;
  hint?: string;
  /** What to mark. Several while he is meeting the villagers. */
  spots: Spot[];
}

function spotOf(world: World, aim: Aim): Spot | null {
  if ('villager' in aim) {
    const row = villagerRow(aim.villager), a = row && villagerActor(world, row);
    return row && a && alive(a) ? { area: row.area, x: a.x, y: a.y, up: 52, villager: row.id } : null;
  }
  // (the bench goes up to the workshop with that floor)
  if (aim.prop === 'bench') aim = benchAt(world);
  if (!AREAS[aim.area]) return null;
  const area = areaIn(world, aim.area), p = aim.prop ? area.props.find(q => q.id === aim.prop) : undefined;
  return p ? { area: area.id, x: p.x, y: p.y, up: p.foot.y + 6 } : { area: area.id, x: area.start.x, y: area.start.y, up: 0 };
}

/** What the story asks for right now, or null when it asks for nothing. */
export function objective(world: World): Objective | null {
  const s = world.story, row = s.guided ? beatRow(s.beat) : undefined;
  if (!row) return null;
  let goal = row.goal, hint = row.hint, aims: Aim[] = row.aim ? [row.aim] : [];
  if (row.id === 'meet') {
    const left = VILLAGERS.filter(v => !world.villagers.byId[v.id]?.dead && !world.villagers.byId[v.id]?.met);
    goal = fill(goal, { n: VILLAGERS.length - left.length, of: VILLAGERS.length });
    aims = left.map(v => ({ villager: v.id }));
  }
  const l = lessonOf(row.id);
  if (l) {
    const st = world.requests.byId[l.request];
    if (st?.status === 'done') { goal = l.told ?? goal; hint = undefined; aims = [{ villager: l.villager }]; }
    else if (!st?.taken) { goal = l.ask; hint = undefined; aims = [{ villager: l.villager }]; }
    else aims = questsLeft(world, l.request).slice(0, 1).map(prop => ({ area: 'town', prop }));
  }
  return { beat: row.id, goal, hint, spots: aims.map(a => spotOf(world, a)).filter((p): p is Spot => p !== null) };
}

/**
 * Where to point for a spot, from where the mage is: the spot itself if it is in his area, else the exit that
 * starts the shortest way there. Null if there is no way.
 */
export function wayTo(world: World, spot: Spot): { x: number; y: number; up: number; exit: boolean } | null {
  const from = world.mage.area;
  if (spot.area === from) return spot.up > 0 ? { x: spot.x, y: spot.y, up: spot.up, exit: false } : null;
  // breadth first over the areas, remembering the first exit taken
  const seen = new Set([from]);
  let edge = areaOf(from).exits.map(e => ({ first: e, to: e.to }));
  while (edge.length) {
    const next: typeof edge = [];
    for (const step of edge) {
      const to = AREAS[step.to];
      if (seen.has(step.to) || !to) continue;
      if (step.to === spot.area) return { x: (step.first.x0 + step.first.x1) / 2, y: (step.first.y0 + step.first.y1) / 2, up: 26, exit: true };
      seen.add(step.to);
      for (const e of to.exits) next.push({ first: step.first, to: e.to });
    }
    edge = next;
  }
  return null;
}
