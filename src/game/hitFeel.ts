// Hit feel, the part that is a rule: how hard a hit is (its tier), the hit pause, the slow motion after a
// finishing blow, and the mage's knockout. Brought over from Spell VS Steel (its hitFeel.ts and TUNING.hitStop).
// These change what the World does, so they live in the World and tests and saves agree on them. The screen kick,
// the sparks, the recoil and the damage numbers are looks only and live in src/scenes/hitFeelView.ts.
//
// Only hits the mage deals or takes pause the game. A monster hurting a villager, or (later) a ward hurting a
// monster, still gets a tier and its sparks, but the world does not stop for it.
import { roomNear } from './area';
import { STEP_HZ } from './clock';
import type { Tag } from './effects';
import { eventsOf, type GameEvent } from './events';
import { IDLE, type Intent } from './intent';
import type { World } from './world';
import { actorsHere, areaHere, findActor } from './here';

/** How hard a hit is: 0 light, 1 solid, 2 big, 3 a finishing blow. Everything else about a hit follows from it. */
export type Tier = 0 | 1 | 2 | 3;
export const TIERS: readonly Tier[] = [0, 1, 2, 3];

const steps = (seconds: number): number => Math.round(seconds * STEP_HZ);

/** Every number here is Spell VS Steel's, as a starting value to tune. */
export const HIT_FEEL = {
  /** HP a hit must take to count as solid, and as big. */
  solid: 8, big: 15,
  /** Steps the world stands still, by tier (0.045, 0.105, 0.165 and 0.375 seconds). */
  stop: [steps(0.045), steps(0.105), steps(0.165), steps(0.375)],
  /** A hit this soon after a pause does not pause again (unless it is a finishing blow), so a flurry does not stutter. */
  gap: steps(0.18),
  /** After a finishing blow the world runs at 3 steps in every 10 for this many steps (whole tens): the last monster, and the mage's knockout. */
  slowLive: 3, slowOf: 10, slowLast: 50, slowKnockout: 80,
  /** How long the mage lies knocked out before he wakes. */
  down: steps(1.5),
} as const;

export interface HitFeelState {
  /** Steps of hit pause left. */
  stop: number;
  /** Live steps since the last pause ended. */
  sinceStop: number;
  /** Steps of slow motion left. */
  slow: number;
  /** Steps the world has stood still in all, so `step - frozen` is how many it really played. */
  frozen: number;
  /**
   * Presses made while the world stood still, played once it moves again. Runes are kept in the order pressed and
   * handed on one a step, since a step reads one rune; a kept cast waits for the last of them.
   */
  held: Omit<Intent, 'x' | 'y' | 'rune' | 'act'> & { runes: number[]; act: Intent['act'] | null };
  /** Steps until the knocked-out mage wakes; 0 while he is up. */
  down: number;
  /** How long this knockout lasts in all (the defense night makes it longer). Missing in older saves: HIT_FEEL.down then. */
  downFor?: number;
}
const noPress = (): HitFeelState['held'] => ({ cast: false, dodge: false, lock: false, runes: [], interact: false, quick: null, saved: false, act: null });
export const newHitFeel = (): HitFeelState => ({ stop: 0, sinceStop: HIT_FEEL.gap, slow: 0, frozen: 0, held: noPress(), down: 0 });

const feel = (world: World): HitFeelState => world.monsters.feel;

/** Steps the world really played: frozen steps of a hit pause or slow motion are not counted. */
export const liveSteps = (world: World): number => world.step - feel(world).frozen;
/** Is the mage knocked out? */
export const isDown = (world: World): boolean => feel(world).down > 0;
/** The mage lies knocked out for this many steps from now (stepHitPause counts them down and wakes him). */
export function knockOut(world: World, steps: number): void { const f = feel(world); f.down = steps; f.downFor = steps; }
/** End any hit pause, slow motion and knockout at once, without waking him (the morning after a defense night does). */
export function settle(world: World): void { const f = feel(world); f.down = 0; f.slow = 0; f.stop = 0; }

/** The tier of a hit that took `amount` HP. A kill is always big; `finishing` (the last monster, the mage) tops it. */
export function tierOf(amount: number, died: boolean, finishing: boolean): Tier {
  if (died && finishing) return 3;
  if (died || amount >= HIT_FEEL.big) return 2;
  return amount >= HIT_FEEL.solid ? 1 : 0;
}

/**
 * Start the hit pause for a blow of this tier that is not on an actor (the mage's wind biting into a tree), by the
 * same rule as a hit: not again so soon after the last pause. Returns the steps it holds the world, 0 for none.
 */
export function pauseFor(world: World, tier: Tier): number {
  const f = feel(world);
  if (tier < 3 && f.sinceStop < HIT_FEEL.gap) return 0;
  const pause = HIT_FEEL.stop[tier];
  f.stop = Math.max(f.stop, pause);
  return pause;
}

/**
 * The first thing stepWorld does. While a hit pause or a slow-motion beat holds the world it returns null, and
 * stepWorld returns without moving anything; presses made meanwhile are kept. Otherwise it returns the intent to
 * play this step: the player's, plus any kept presses, or nothing at all while the mage is knocked out.
 */
export function stepHitPause(world: World, intent: Intent, events: GameEvent[]): Intent | null {
  const f = feel(world);
  let frozen = false;
  if (f.stop > 0) {
    f.stop--;
    frozen = true;
    if (f.stop === 0) f.sinceStop = 0;
  } else if (f.slow > 0) {
    f.slow--;
    frozen = f.slow % HIT_FEEL.slowOf >= HIT_FEEL.slowLive;
  }
  const h = f.held;
  if (intent.rune !== null) h.runes.push(intent.rune);
  if (frozen) {
    f.frozen++;
    h.cast ||= intent.cast; h.dodge ||= intent.dodge; h.lock ||= intent.lock; h.interact ||= intent.interact; h.saved ||= intent.saved;
    h.quick = intent.quick ?? h.quick;
    h.act = intent.act ?? h.act;
    if (intent.take) h.take = intent.take;
    if (intent.track !== undefined) h.track = intent.track;
    if (intent.hold !== undefined) { h.hold = intent.hold; delete h.cycle; }
    else if (intent.cycle) h.cycle = intent.cycle;
    if (intent.sleep) h.sleep = true;
    if (intent.rest) h.rest = true;
    if (intent.shape) h.shape = intent.shape;
    if (intent.clear) { h.clear = true; h.runes = []; delete h.shape; }
    return null;
  }
  if (f.sinceStop < HIT_FEEL.gap) f.sinceStop++;
  // the oldest kept rune goes first; a cast kept with runes behind it waits its turn
  const rune = h.runes.shift() ?? null, more = h.runes.length > 0;
  const live: Intent = { ...intent, cast: !more && (intent.cast || h.cast), dodge: intent.dodge || h.dodge, lock: intent.lock || h.lock, rune, interact: intent.interact || h.interact,
    quick: intent.quick ?? h.quick, saved: intent.saved || h.saved };
  const act = intent.act ?? h.act;
  if (act) live.act = act;
  if (h.take && !live.take) live.take = h.take;
  if (h.track !== undefined && live.track === undefined) live.track = h.track;
  if (h.clear) live.clear = true;
  if (h.shape && !live.shape) live.shape = h.shape;
  if (live.hold === undefined && !live.cycle) { if (h.hold !== undefined) live.hold = h.hold; else if (h.cycle) live.cycle = h.cycle; }
  if (h.sleep) live.sleep = true;
  if (h.rest) live.rest = true;
  f.held = { ...noPress(), runes: h.runes, cast: more && (intent.cast || h.cast) };
  if (f.down > 0) {
    if (--f.down === 0) wake(world, events);
    return { ...IDLE };
  }
  return live;
}

/** One hit, worked out from an 'actor-hurt' event: who, how hard, and which way it travelled. */
export interface Hit {
  actor: string; source: string;
  amount: number; tag: Tag; tier: Tier;
  /** It struck the monster's weak element. */
  weak?: boolean;
  /** It was of an element the monster resists. */
  resisted?: boolean;
  /** Burning's damage over time (states.ts): it pauses, shoves and staggers nothing. */
  dot?: boolean;
  died: boolean;
  x: number; y: number;
  /** A unit vector from whoever landed it to whoever took it (0, 0 when they stand on the same spot). */
  dx: number; dy: number;
}

/**
 * Read this step's 'actor-hurt' events, report each as a 'hit' with its tier and direction, and start the hit
 * pause for the ones the mage dealt or took. `lastFoe` says whether an actor's death leaves no monster standing.
 * Called by stepMonsters once everything that can hurt has run. Returns the hits so it can make monsters recoil.
 */
export function noteHits(world: World, events: GameEvent[], lastFoe: (id: string) => boolean): Hit[] {
  const f = feel(world), m = world.mage, hits: Hit[] = [];
  const died = new Set(eventsOf(events, 'actor-died').map(e => e.actor));
  for (const e of eventsOf(events, 'actor-hurt')) {
    const src = findActor(world, e.source);
    const len = src ? Math.hypot(e.x - src.x, e.y - src.y) : 0;
    const dead = died.has(e.actor);
    const tier = e.dot ? 0 : tierOf(e.amount, dead, e.actor === m.id || lastFoe(e.actor));
    const away = src && len && !e.dot;
    const hit: Hit = { actor: e.actor, source: e.source, amount: e.amount, tag: e.tag, tier, died: dead, x: e.x, y: e.y,
      dx: away ? (e.x - src.x) / len : 0, dy: away ? (e.y - src.y) / len : 0, ...(e.weak ? { weak: true } : {}), ...(e.resisted ? { resisted: true } : {}), ...(e.dot ? { dot: true } : {}) };
    hits.push(hit);
    const pauses = !e.dot && (e.source === m.id || e.actor === m.id);
    let pause = 0;
    if (pauses && (tier === 3 || f.sinceStop >= HIT_FEEL.gap)) {
      pause = HIT_FEEL.stop[tier];
      f.stop = Math.max(f.stop, pause);
    }
    if (pauses && tier === 3) f.slow = Math.max(f.slow, e.actor === m.id ? HIT_FEEL.slowKnockout : HIT_FEEL.slowLast);
    events.push({ type: 'hit', ...hit, pause });
  }
  if (m.hp <= 0 && f.down === 0) {
    // knocked out: whatever he was doing stops, and he lies there until stepHitPause wakes him
    m.state = 'idle'; m.t = 0; m.casting = null; m.using = null; m.castQueued = false; m.vx = 0; m.vy = 0; m.invuln = 0; m.lock = null;
    knockOut(world, HIT_FEEL.down);
    events.push({ type: 'mage-down', x: m.x, y: m.y });
  }
  return hits;
}

/**
 * The mage wakes with full HP at the start of the area he fell in (or the nearest free ground to it). Placeholder:
 * the design has him wake in the tower the next morning without some of what he gathered, which needs the day
 * loop and the bag's trip record. Those can react to 'mage-woke'.
 */
function wake(world: World, events: GameEvent[]): void {
  const m = world.mage, area = areaHere(world), others = actorsHere(world);
  const from = { x: m.x, y: m.y };
  m.hp = m.maxHp;
  const spot = roomNear(area, area.start.x, area.start.y, m.feet, others, m);
  m.x = spot.x; m.y = spot.y; m.dir = 'south';
  events.push({ type: 'mage-woke', x: m.x, y: m.y, from });
}
