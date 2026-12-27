// What a request asks for: how each kind of goal is counted, when it is met, and what it takes to do it. A goal is a row of
// the tables (`Goal` in data/requests.ts): one part, or 'any' or 'all' of several. Everything the rules know of one kind of
// part is its case in `partOf`, so a new kind is a line of `Goal` and a case here; requests.ts, which opens, ends and pays
// requests, names none of them.
//
// Goals never change, and every open request's is asked about on every step. So each is read once, into a `Reading` that is
// kept, and asking it makes nothing.
import { countItem } from './bag';
import type { Goal, PropStage } from './data/requests';
import { RUNES } from './data/runes';
import type { Target } from './effects';
import type { GameEvent } from './events';
import { builtArea } from './here';
import { unlocked } from './progress';
import { propStage, setPropStage } from './stages';
import { propStateOf } from './states';
import { tideTurns, underTide } from './tide';
import { villagerAlive } from './villagers';
import type { World } from './world';

/** A part of a goal that counts something. */
export type Leaf = Exclude<Goal, { kind: 'any' | 'all' }>;

/** How one part works. `n` is its count in the request's record; a part whose state the World itself holds leaves that at 0. */
interface Part {
  /** How far along it is, and out of how much. */
  done(world: World, area: string, n: number): number;
  of(world: World, area: string, n: number): number;
  /** Is it met, with nothing handed over? */
  met(world: World, area: string, n: number): boolean;
  /** How much something the step reported adds to its count, if the mage (by his id) did it. */
  adds?(e: GameEvent, mage: string): number;
  /** The stage a prop is put in when its count is full. */
  full?: PropStage;
  /** For a part that goes its own way wherever the mage is: has it come true on this step, or been ruined? */
  fate?(world: World, area: string): 'true' | 'ruined' | null;
  /** Can the mage do it with what he knows today? Always, when left out. */
  able?(world: World): boolean;
  /** Is what it is about there to be done something about? Always, when left out. */
  there?(world: World, area: string): boolean;
  /** What it still wants a spell on, by id, if anything. */
  wants?(world: World, n: number): string | null;
  /** The props it changes or watches, and those of them it wants put out. */
  props: readonly string[];
  fires?: readonly string[];
}

const sameTarget = (a: Target, b: Target): boolean =>
  a.kind === 'tile' ? b.kind === 'tile' && a.tx === b.tx && a.ty === b.ty : b.kind === a.kind && a.id === b.id;
/** Did the mage (by his id) land this tag on this target? */
export const landed = (e: GameEvent, mage: string, tag: string, target: Target): boolean =>
  e.type === 'effect-landed' && e.source === mage && e.effect.tag === tag && sameTarget(target, e.target);

/** How many of these props of an area are Burning now. */
function burning(world: World, area: string, props: readonly string[]): number {
  let n = 0;
  for (let k = 0; k < props.length; k++) { const p = props[k]; if (p !== undefined && propStateOf(world, area, p) === 'burning') n++; }
  return n;
}

/** A part that is met when it has been counted `need` times. */
const counted = (need: number): Pick<Part, 'done' | 'of' | 'met'> =>
  ({ done: (_w, _a, n) => Math.min(need, Math.floor(n)), of: () => need, met: (_w, _a, n) => n >= need });
/** A part the World answers by itself, yes or no. */
const known = (yes: (world: World, area: string) => boolean): Pick<Part, 'done' | 'of' | 'met'> =>
  ({ done: (w, a) => Number(yes(w, a)), of: () => 1, met: yes });

function partOf(g: Leaf): Part {
  switch (g.kind) {
    case 'tag': {
      const { tag, target, count: need = 1, stage } = g, prop = target.kind === 'prop' ? target.id : null;
      return {
        ...counted(need), adds: (e, mage) => Number(landed(e, mage, tag, target)),
        ...(prop !== null && stage !== undefined ? { full: { prop, stage } } : {}),
        able: w => RUNES.some(r => r.tag === tag && (!r.unlock || unlocked(w, r.unlock))),
        there: w => target.kind !== 'actor' || villagerAlive(w, target.id),
        wants: (_w, n) => (n < need ? prop : null),
        props: prop === null ? [] : [prop],
      };
    }
    // they are given by talking (requestTalk), so having them is not enough
    case 'items': return { done: w => Math.min(g.count, countItem(w.bag, g.item)), of: () => g.count, met: () => false, props: [] };
    case 'defeat': return { ...counted(g.count), adds: (e, mage) => Number(e.type === 'actor-died' && e.source === mage && e.row === g.monster), props: [] };
    case 'push': return { ...counted(g.dist), adds: (e, mage) => (e.type === 'actor-pushed' && e.source === mage && e.actor === g.actor ? Math.hypot(e.dx, e.dy) : 0), props: [] };
    // (a deed is named after the prop it is done to, where there is one)
    case 'deed': return { ...known(w => w.requests.deeds.includes(g.deed)), wants: w => (w.requests.deeds.includes(g.deed) ? null : g.deed), props: [] };
    case 'stage': return { ...known((w, a) => propStage(w, a, g.prop) === g.stage), props: [g.prop] };
    case 'quench': return {
      done: (_w, _a, n) => n, of: (w, a, n) => Math.max(1, n + burning(w, a, g.props)), met: (w, a, n) => n > 0 && burning(w, a, g.props) === 0,
      adds: (e, mage) => Number(e.type === 'reaction' && e.source === mage && e.prop !== undefined && g.props.includes(e.prop) && (e.reaction === 'doused' || e.reaction === 'smothered')),
      there: (w, a) => burning(w, a, g.props) > 0,
      props: g.props, fires: g.props,
    };
    // the sea keeps its own hours: over the prop it ruins the job, and turning (tide.ts) with the prop dry does it
    case 'tide': return {
      ...counted(1),
      fate: (w, a) => {
        const p = builtArea(w, a).props.find(o => o.id === g.prop);
        return p && underTide(w, a, p.x, p.y) ? 'ruined' : tideTurns(w) ? 'true' : null;
      },
      able: w => w.spells.shapes.includes('wall'), // holding back the sea takes an Earth wall
      props: [g.prop],
    };
  }
}

/** A goal as it is walked: a part, with its place in the record's counts, or several goals together. */
type Branch = { part: Part; i: number } | { all: boolean; of: readonly Branch[] };
interface Reading { leaves: readonly Leaf[]; parts: readonly Part[]; top: Branch; props: ReadonlySet<string>; fires: readonly string[]; fated: boolean }
const readings = new WeakMap<Goal, Reading>();

function read(goal: Goal): Reading {
  const had = readings.get(goal);
  if (had) return had;
  const leaves: Leaf[] = [], parts: Part[] = [];
  const walk = (g: Goal): Branch => {
    if (g.kind !== 'any' && g.kind !== 'all') { const part = partOf(g); leaves.push(g); parts.push(part); return { part, i: parts.length - 1 }; }
    if (g.kind === 'any' && !g.of.length) throw new Error("a request goal of kind 'any' has no parts");
    return { all: g.kind === 'all', of: g.of.map(walk) };
  };
  const top = walk(goal);
  const made = { leaves, parts, top, props: new Set(parts.flatMap(p => p.props)), fires: parts.flatMap(p => p.fires ?? []), fated: parts.some(p => p.fate) };
  readings.set(goal, made);
  return made;
}

/** The parts of a goal that count something, depth first. `counts` in a request's record lines up with this list. */
export const leaves = (goal: Goal): readonly Leaf[] => read(goal).leaves;
/** The props a goal changes or watches, and those it wants put out. */
export const goalProps = (goal: Goal): ReadonlySet<string> => read(goal).props;
export const goalFires = (goal: Goal): readonly string[] => read(goal).fires;

/** Where a goal has got to. */
export interface Progress { done: number; of: number }

/** Leave how far a goal has got in `out`: 'all' adds its parts up, 'any' takes the part furthest along (the first of equals). */
function measure(b: Branch, world: World, area: string, counts: readonly number[], out: Progress): void {
  if ('part' in b) { const n = counts[b.i] ?? 0; out.done = b.part.done(world, area, n); out.of = b.part.of(world, area, n); return; }
  let done = 0, of = 0;
  for (let k = 0; k < b.of.length; k++) {
    const g = b.of[k];
    if (!g) continue;
    measure(g, world, area, counts, out);
    if (b.all) { done += out.done; of += out.of; }
    else if (k === 0 || out.done / out.of > done / of) { done = out.done; of = out.of; }
  }
  out.done = done; out.of = of;
}
/** How far a goal has got, written into `out`. */
export function goalProgress(world: World, area: string, goal: Goal, counts: readonly number[], out: Progress = { done: 0, of: 0 }): Progress {
  measure(read(goal).top, world, area, counts, out);
  return out;
}

function metBy(b: Branch, world: World, area: string, counts: readonly number[]): boolean {
  if ('part' in b) return b.part.met(world, area, counts[b.i] ?? 0);
  for (let k = 0; k < b.of.length; k++) { const g = b.of[k]; if (g && metBy(g, world, area, counts) !== b.all) return !b.all; }
  return b.all;
}
/** Is a goal met without handing anything over? Items never count here: they are given by talking (see requestTalk). */
export const goalMet = (world: World, area: string, goal: Goal, counts: readonly number[]): boolean => metBy(read(goal).top, world, area, counts);

const ableTo = (b: Branch, world: World): boolean => ('part' in b ? b.part.able?.(world) ?? true : b.all ? b.of.every(g => ableTo(g, world)) : b.of.some(g => ableTo(g, world)));
/** Can the mage meet this goal with the runes and shapes he knows today? A spell chore is not asked before its rune is known. */
export const castable = (world: World, goal: Goal): boolean => ableTo(read(goal).top, world);
/** Is all that a goal is about there now: fires that burn, villagers who live? */
export const goalStands = (world: World, area: string, goal: Goal): boolean => read(goal).parts.every(p => p.there?.(world, area) ?? true);
/** What a goal still wants a spell on, by id, in the order it lists them. */
export const goalWants = (world: World, goal: Goal, counts: readonly number[]): string[] => read(goal).parts.flatMap((p, i) => p.wants?.(world, counts[i] ?? 0) ?? []);

/** The items a request can be settled with, if it has such a way: an items goal at the top or under 'any'. */
export function handIn(goal: Goal): { item: string; count: number } | null {
  if (goal.kind === 'items') return goal;
  if (goal.kind === 'any') for (const g of goal.of) { const way = handIn(g); if (way) return way; }
  return null;
}

/**
 * Count what the step reported toward a goal: the first `seen` events, the mage's own. A part whose count that fills puts its
 * prop in the stage it names. Gives how far the goal had got before, or -1 when nothing was added; `out` is only room to work in.
 */
export function countEvents(world: World, area: string, goal: Goal, counts: number[], events: readonly GameEvent[], seen: number, out: Progress): number {
  const { parts } = read(goal), mage = world.mage.id;
  let before = -1;
  for (let i = 0; i < parts.length && seen > 0; i++) {
    const p = parts[i], had = counts[i] ?? 0;
    if (!p?.adds) continue;
    let n = had;
    for (let k = 0; k < seen; k++) { const e = events[k]; if (e) n += p.adds(e, mage); }
    if (n === had) continue;
    if (before < 0) before = goalProgress(world, area, goal, counts, out).done;
    counts[i] = n;
    if (p.full && !p.met(world, area, had) && p.met(world, area, n)) setPropStage(world, area, p.full.prop, p.full.stage);
  }
  return before;
}

/**
 * The parts of a goal that go their own way wherever the mage is (the tide's), for this step: 'ruined' as soon as one is,
 * 'met' when one has come true and the whole goal is met by it, and null for a goal that goes on.
 */
export function goalFate(world: World, area: string, goal: Goal, counts: number[]): 'ruined' | 'met' | null {
  const { parts, fated } = read(goal);
  if (!fated) return null;
  let some = false;
  for (let i = 0; i < parts.length; i++) {
    const fate = parts[i]?.fate?.(world, area);
    if (fate === 'ruined') return fate;
    if (fate === 'true') { counts[i] = 1; some = true; }
  }
  return some && goalMet(world, area, goal, counts) ? 'met' : null;
}
