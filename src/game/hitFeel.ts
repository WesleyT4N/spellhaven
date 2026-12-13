// Hit feel, the part that is a rule: how hard a hit is (its tier), the hit pause, the slow motion after a
// finishing blow, and the mage's knockout. Brought over from Spell VS Steel (its hitFeel.ts and TUNING.hitStop).
// These change what the World does, so they live in the World and tests and saves agree on them. The screen kick,
// the sparks, the recoil and the damage numbers are looks only and live in src/scenes/hitFeelView.ts.
//
// Only hits the mage deals or takes pause the game. A monster hurting a villager, or (later) a ward hurting a
// monster, still gets a tier and its sparks, but the world does not stop for it.
import { canStand } from './area';
import { STEP_HZ } from './clock';
import type { Tag } from './effects';
import { eventsOf, type GameEvent } from './events';
import { IDLE, type Intent } from './intent';
import { actorsHere, areaHere, findActor, type World } from './world';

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
  /** Presses made while the world stood still, played on the next live step. */
  held: Pick<Intent, 'cast' | 'rune' | 'interact' | 'quick' | 'saved'>;
  /** Steps until the knocked-out mage wakes; 0 while he is up. */
  down: number;
}
const NO_PRESS: HitFeelState['held'] = { cast: false, rune: null, interact: false, quick: null, saved: false };
export const newHitFeel = (): HitFeelState => ({ stop: 0, sinceStop: HIT_FEEL.gap, slow: 0, frozen: 0, held: { ...NO_PRESS }, down: 0 });

const feel = (world: World): HitFeelState => world.monsters.feel;

/** Steps the world really played: frozen steps of a hit pause or slow motion are not counted. */
export const liveSteps = (world: World): number => world.step - feel(world).frozen;
/** Is the mage knocked out? */
export const isDown = (world: World): boolean => feel(world).down > 0;

/** The tier of a hit that took `amount` HP. A kill is always big; `finishing` (the last monster, the mage) tops it. */
export function tierOf(amount: number, died: boolean, finishing: boolean): Tier {
  if (died && finishing) return 3;
  if (died || amount >= HIT_FEEL.big) return 2;
  return amount >= HIT_FEEL.solid ? 1 : 0;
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
  if (frozen) {
    f.frozen++;
    f.held = { cast: f.held.cast || intent.cast, rune: intent.rune ?? f.held.rune, interact: f.held.interact || intent.interact,
      quick: intent.quick ?? f.held.quick, saved: f.held.saved || intent.saved };
    return null;
  }
  if (f.sinceStop < HIT_FEEL.gap) f.sinceStop++;
  const h = f.held;
  const live: Intent = { ...intent, cast: intent.cast || h.cast, rune: intent.rune ?? h.rune, interact: intent.interact || h.interact,
    quick: intent.quick ?? h.quick, saved: intent.saved || h.saved };
  f.held = { ...NO_PRESS };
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
    const tier = tierOf(e.amount, dead, e.actor === m.id || lastFoe(e.actor));
    const hit: Hit = { actor: e.actor, source: e.source, amount: e.amount, tag: e.tag, tier, died: dead, x: e.x, y: e.y,
      dx: len ? (e.x - src!.x) / len : 0, dy: len ? (e.y - src!.y) / len : 0 };
    hits.push(hit);
    const pauses = e.source === m.id || e.actor === m.id;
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
    m.state = 'idle'; m.t = 0; m.casting = null;
    f.down = HIT_FEEL.down;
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
  let spot = area.start;
  // look outward from the start in rings until there is room to stand
  search: for (let r = 0; r <= 12; r++) for (let i = 0; i < Math.max(1, r * 8); i++) {
    const a = (i / Math.max(1, r * 8)) * Math.PI * 2;
    const p = { x: area.start.x + Math.round(Math.cos(a) * r * 8), y: area.start.y + Math.round(Math.sin(a) * r * 8) };
    if (canStand(area, p.x, p.y, m.feet, others, m)) { spot = p; break search; }
  }
  m.x = spot.x; m.y = spot.y; m.dir = 'south';
  events.push({ type: 'mage-woke', x: m.x, y: m.y, from });
}
