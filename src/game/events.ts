// Everything stepWorld can report. The rules never draw or play sound: they return events, and the scene turns
// them into effects, notes and (later) sounds. Other rules read the same list, in step order, to react to what
// happened earlier in the step (a request watching for an effect, for instance).
//
// Adding an event: add one line to the union under your stream's heading. Positions are map pixels.
import type { ActorKind, Dir } from './actors';
import type { Effect, Tag, Target } from './effects';
import type { Hit } from './hitFeel';
import type { Act } from './intent';
import type { Reward } from './progress';

/** Why a cast did not start: no runes pressed, a combination that means nothing, or too little mana. */
export type FizzleReason = 'empty' | 'unknown' | 'mana';

/**
 * Why something the player asked for at the store, the bench or from the bag did not happen: not standing at it,
 * the store is shut, too little gold, not enough of an item, the bench is not repaired (or already is), a brew is
 * already on, nothing is ready, nothing to restore, the mage is busy, or there is no such thing.
 */
export type RefuseReason = 'far' | 'closed' | 'gold' | 'items' | 'locked' | 'done' | 'brewing' | 'not-ready' | 'full' | 'busy' | 'unknown';

export type GameEvent =
  // casting and spells
  | { type: 'cast-start'; actor: string; spell: string; x: number; y: number; steps: number }
  | { type: 'cast-end'; actor: string; spell: string }
  | { type: 'cast-cancelled'; actor: string; spell: string }
  | { type: 'spell-cast'; actor: string; spell: string; x: number; y: number; dir: Dir }
  | { type: 'shot-burst'; spell: string; x: number; y: number; target: Target | null }
  // the effect pipeline
  | { type: 'effect-landed'; effect: Effect; source: string; target: Target; x: number; y: number }
  | { type: 'actor-hurt'; actor: string; amount: number; hp: number; tag: Tag; source: string; x: number; y: number }
  | { type: 'actor-healed'; actor: string; amount: number; hp: number; source: string; x: number; y: number }
  | { type: 'actor-died'; actor: string; kind: ActorKind; row: string; source: string; x: number; y: number }
  | { type: 'actor-pushed'; actor: string; source: string; x: number; y: number; dx: number; dy: number }
  // the world
  | { type: 'interact'; target: Target; use: string }
  | { type: 'dodge-start'; actor: string; x: number; y: number; dir: Dir }
  | { type: 'area-changed'; from: string; to: string }
  | { type: 'lock-on'; target: string; x: number; y: number }
  | { type: 'lock-off'; target: string; reason: 'pressed' | 'lost' | 'died' }
  | { type: 'granted'; reward: Reward }
  // runes and spells (stream A)
  | { type: 'rune-pressed'; rune: string; combo: string[] }
  | { type: 'rune-locked'; rune: string }
  | { type: 'rune-unlocked'; rune: string }
  | { type: 'spell-fizzled'; actor: string; reason: FizzleReason; combo: string[]; x: number; y: number }
  | { type: 'spell-discovered'; spell: string }
  | { type: 'spell-hinted'; spell: string }
  // day loop and save (stream B)
  | { type: 'day-ended'; day: number; reason: 'slept' | 'passed-out'; minutes: number; gold: number; xp: number }
  | { type: 'day-started'; day: number; late: boolean }
  // villagers and talk (stream C)
  | { type: 'talk'; villager: string; line: string; request?: string; about?: 'thanks' | 'sorry' | 'ask' | 'remind' }
  | { type: 'friendship'; villager: string; gained: number; points: number; hearts: number }
  // forest and gathering (stream D)
  | { type: 'gathered'; prop: string; plant: string; item: string; count: number; x: number; y: number }
  // monsters and hit feel (stream E)
  | { type: 'monster-noticed'; actor: string; row: string; x: number; y: number }
  | { type: 'monster-windup'; actor: string; row: string; x: number; y: number; steps: number }
  | { type: 'monster-strike'; actor: string; row: string; x: number; y: number }
  | { type: 'spit-landed'; row: string; x: number; y: number; hit: boolean }
  | ({ type: 'hit'; pause: number } & Hit)
  | { type: 'mage-down'; x: number; y: number }
  | { type: 'mage-woke'; x: number; y: number; from: { x: number; y: number } }
  // requests and rewards (stream G)
  | { type: 'request-opened'; request: string; source: 'board' | 'talk' }
  | { type: 'request-taken'; request: string; villager: string }
  | { type: 'request-progress'; request: string; done: number; of: number; x: number; y: number }
  | { type: 'request-done'; request: string; villager: string; reward: Reward; hearts: number }
  | { type: 'request-failed'; request: string; villager: string; reason: 'spoiled' | 'expired' | 'closed' }
  | { type: 'request-cleared'; request: string; actor: string; row: string; x: number; y: number }
  // alchemy, repair and store (stream H)
  | { type: 'mana-restored'; actor: string; amount: number; mana: number; source: string; x: number; y: number }
  | { type: 'bought'; item: string; gold: number }
  | { type: 'sold'; item: string; gold: number }
  | { type: 'repaired'; repair: string; prop: string; x: number; y: number }
  | { type: 'brew-started'; recipe: string; readyAt: number; x: number; y: number }
  | { type: 'brew-ready'; recipe: string }
  | { type: 'brew-collected'; recipe: string; item: string; x: number; y: number }
  | { type: 'use-start'; actor: string; item: string; steps: number; x: number; y: number }
  | { type: 'use-cancelled'; actor: string; item: string }
  | { type: 'item-used'; actor: string; item: string; x: number; y: number }
  | { type: 'quick-set'; slot: number; item: string }
  | { type: 'act-refused'; act: Act['kind']; reason: RefuseReason }
  // defense night (stream I)
  ;

export type EventType = GameEvent['type'];
/** The events of one type from a step's list. */
export const eventsOf = <T extends EventType>(events: readonly GameEvent[], type: T): Array<Extract<GameEvent, { type: T }>> =>
  events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
