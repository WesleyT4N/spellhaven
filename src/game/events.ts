// Everything stepWorld can report. The rules never draw or play sound: they return events, and the scene turns
// them into effects, notes and (later) sounds. Other rules read the same list, in step order, to react to what
// happened earlier in the step (a request watching for an effect, for instance).
//
// Adding an event: add one line to the union under your stream's heading. Positions are map pixels.
import type { FeatureEvent } from '../features/events';
import type { ActorKind, Dir } from './actors';
import type { Face } from './area';
import type { Effect, Tag, Target } from './effects';
import type { Hit } from './hitFeel';
import type { Act } from './intent';
import type { Reward } from './progress';
import type { DeedId } from './data/deeds';
import type { ShapeId } from './data/spells';
import type { BoonId, Element } from './data/growth';
import type { Reaction, StateId } from './states';

/** Why a cast did not start: no runes pressed, a combination that means nothing, or too little mana. */
export type FizzleReason = 'empty' | 'unknown' | 'mana' | 'shape';

/**
 * Why something the player asked for at the store, the bench or from the bag did not happen: not standing at it,
 * the store is shut, too little gold, not enough of an item, the bench is not repaired (or already is), a brew is
 * already on, nothing is ready, nothing to restore (or no room for more), the mage is busy, there is no such thing, or
 * (a defense) it cannot stand on that spot.
 */
export type RefuseReason = 'far' | 'closed' | 'gold' | 'items' | 'locked' | 'done' | 'brewing' | 'not-ready' | 'full' | 'busy' | 'unknown' | 'spot' | 'way' | 'points';

export type GameEvent =
  // casting and spells
  | { type: 'cast-start'; actor: string; spell: string; x: number; y: number; steps: number }
  | { type: 'cast-end'; actor: string; spell: string }
  | { type: 'cast-cancelled'; actor: string; spell: string }
  /** `at` is where a spray or a ring came down and how wide (a shot has none: it lands where it bursts). */
  | { type: 'spell-cast'; actor: string; spell: string; x: number; y: number; dir: Dir; at?: { x: number; y: number; radius: number } }
  | { type: 'shot-burst'; spell: string; x: number; y: number; target: Target | null }
  /** A wall spell rose: its pillars stand at these points (spells.ts, `raiseWall`). Some may be left out where something stood. */
  | { type: 'wall-raised'; spell: string; pillars: Array<{ id: string; x: number; y: number }> }
  /** A wall's pillar came down: its time ran out, or it was knocked down. */
  | { type: 'wall-fell'; id: string; spell: string; x: number; y: number }
  /** An Earth wall's pillar raised in the tide's way set as a sandbank (tide.ts): it stands until the sea has gone back down past it. */
  | { type: 'wall-banked'; id: string; spell: string; x: number; y: number }
  /** The tide in an area reached high water and began to go out (tide.ts). Once a day. */
  // the effect pipeline
  | { type: 'effect-landed'; effect: Effect; source: string; target: Target; x: number; y: number }
  | { type: 'actor-hurt'; actor: string; amount: number; hp: number; tag: Tag; source: string; x: number; y: number; /** It struck the monster's weak element. */ weak?: boolean; /** It was of an element the monster resists. */ resisted?: boolean; /** Burning's damage over time (states.ts): no hit pause, shove or stagger. */ dot?: boolean }
  /** An actor's lasting state changed (states.ts): `why` is the reaction that did it, or 'wore-off'. */
  | { type: 'state-changed'; actor: string; row: string; from: StateId | null; to: StateId | null; why: Reaction | 'wore-off'; x: number; y: number }
  /** An element landed on an actor's state, or a prop's, and reacted (states.ts): Steam, Doused, Fanned and so on. One of `actor` and `prop` names what held it. */
  | { type: 'reaction'; reaction: Reaction; actor?: string; prop?: string; source: string; x: number; y: number }
  /** A prop's lasting state changed (states.ts, props that catch fire): as 'state-changed', for a prop of `area`. */
  | { type: 'prop-state-changed'; area: string; prop: string; from: StateId | null; to: StateId | null; why: Reaction | 'wore-off'; x: number; y: number; /** Its fire burned it away (`catches.burnsTo`): 'brambles-burned' follows. */ gone?: boolean }
  | { type: 'actor-healed'; actor: string; amount: number; hp: number; source: string; x: number; y: number }
  | { type: 'actor-died'; actor: string; kind: ActorKind; row: string; source: string; x: number; y: number }
  | { type: 'actor-pushed'; actor: string; source: string; x: number; y: number; dx: number; dy: number }
  // the world
  | { type: 'interact'; target: Target; use: string }
  | { type: 'dodge-start'; actor: string; x: number; y: number; dir: Dir }
  | { type: 'area-leaving'; from: string; to: string; x: number; y: number }
  | { type: 'area-changed'; from: string; to: string }
  | { type: 'lock-on'; target: string; x: number; y: number }
  | { type: 'lock-off'; target: string; reason: 'pressed' | 'lost' | 'died' }
  | { type: 'granted'; reward: Reward }
  // runes and spells (stream A)
  | { type: 'rune-pressed'; rune: string; combo: string[] }
  | { type: 'shape-pressed'; shape: ShapeId }
  | { type: 'combo-cleared' }
  | { type: 'rune-locked'; rune: string }
  | { type: 'rune-unlocked'; rune: string }
  // XP filled the bar: a new level, and the skill points he now has to spend; a point spent on a skill (skills.ts)
  | { type: 'level-up'; level: number; points: number }
  | { type: 'skill-learned'; skill: string; points: number }
  | { type: 'shape-refused'; shape: ShapeId }
  | { type: 'shape-learned'; shape: ShapeId; from: 'fen' | 'stone' }
  | { type: 'brambles-burned'; area: string; prop: string; x: number; y: number }
  | { type: 'spell-fizzled'; actor: string; reason: FizzleReason; combo: string[]; x: number; y: number }
  | { type: 'spell-discovered'; spell: string }
  | { type: 'spell-hinted'; spell: string }
  // day loop and save (stream B)
  | { type: 'day-ended'; day: number; reason: 'slept' | 'passed-out' | 'defended' | 'overrun'; minutes: number; gold: number; xp: number }
  | { type: 'day-started'; day: number; late: boolean }
  // villagers and talk (stream C)
  /** A spell left a villager Wet or Muddy and they say so over their head; `feels` is how they take it. */
  | { type: 'villager-remark'; villager: string; line: string; state: 'wet' | 'muddy'; feels: 'likes' | 'dislikes' | 'remarks'; x: number; y: number }
  | { type: 'talk'; villager: string; line: string; /** Pages after the first, when they have more to say. */ more?: string[]; request?: string; about?: 'thanks' | 'sorry' | 'ask' | 'remind' }
  // the town's memory (memory.ts, gossip.ts): something worth remembering happened; a villager came to know of it
  // (`from`: 'saw', 'found', or who told them); one told another, in these words over their head; and what the other
  // said to it, or one who saw it happen (`reply` to whom, when it was told)
  | { type: 'remembered'; happening: number; deed: DeedId; about: string; x: number; y: number }
  | { type: 'learned'; villager: string; happening: number; deed: DeedId; from: string }
  | { type: 'gossip'; villager: string; to: string; happening: number; line: string; x: number; y: number }
  /** Somebody watching says what they think of what the mage just did. */
  | { type: 'witnessed'; villager: string; happening: number; line: string; x: number; y: number }
  | { type: 'gossip-reply'; villager: string; happening: number; line: string; x: number; y: number }
  | { type: 'friendship'; villager: string; gained: number; points: number; hearts: number }
  // forest and gathering (stream D)
  | { type: 'gathered'; prop: string; plant: string; item: string; count: number; x: number; y: number }
  // drops (drops.ts): something taken from the world spilled as pieces at (x, y), a piece touching the ground (its
  // first touch is bounce 1), a settled piece starting to fly to the mage, and one reaching him and going into the bag
  | { type: 'dropped'; item: string; count: number; x: number; y: number }
  | { type: 'drop-landed'; id: number; item: string; x: number; y: number; bounce: number }
  | { type: 'drop-pulled'; id: number; item: string; x: number; y: number }
  | { type: 'drop-collected'; id: number; item: string; count: number; x: number; y: number }
  // wood cutting: a wind spell bit into a tree (`away` is the side it leans and will fall to: 1 east, -1 west), and a tree came down
  | { type: 'tree-cut'; prop: string; tree: string; cuts: number; of: number; away: 1 | -1; x: number; y: number; /** Steps of hit pause it started. */ pause: number }
  | { type: 'tree-felled'; prop: string; tree: string; item: string; count: number; away: 1 | -1; x: number; y: number; pause: number }
  // the garden: a tile made into a plot by an earth spell, a plot watered, a seed sown, a crop harvested, and why nothing
  // happened (the interact key at a plot with nothing to do, or an earth spell with the garden already full)
  | { type: 'plot-made'; tx: number; ty: number; x: number; y: number }
  | { type: 'plot-watered'; tx: number; ty: number; x: number; y: number }
  /** Earth landed on a watered plot and its crop grew a day there and then (once a day a plot): `growth` is its days now. */
  | { type: 'plot-fed'; tx: number; ty: number; crop: string; growth: number; x: number; y: number }
  | { type: 'sown'; tx: number; ty: number; crop: string; x: number; y: number }
  | { type: 'harvested'; tx: number; ty: number; crop: string; item: string; count: number; x: number; y: number }
  | { type: 'plot-refused'; reason: 'seeds' | 'dry' | 'growing' | 'full' }
  // the living ground (land.ts), each at the middle of a cell: tall grass caught fire, a fire was put out, flowers came
  // up on watered ash, a ditch was dug, filled in, or took its first water. `quiet`: it makes no sound of its own (fire
  // running on by itself, water already on its way, the rest of a furrow)
  | { type: 'land-lit'; x: number; y: number; quiet?: boolean }
  | { type: 'land-doused'; x: number; y: number; quiet?: boolean }
  | { type: 'land-bloomed'; x: number; y: number; quiet?: boolean }
  | { type: 'land-dug'; x: number; y: number; quiet?: boolean }
  | { type: 'land-filled'; x: number; y: number; quiet?: boolean }
  | { type: 'land-flowed'; x: number; y: number; quiet?: boolean }
  // monsters and hit feel (stream E)
  | { type: 'monster-noticed'; actor: string; row: string; x: number; y: number }
  // `move`: the boss's move being made (data/monsters.ts, `Move.move`); absent for a monster with one attack
  | { type: 'monster-windup'; actor: string; row: string; x: number; y: number; steps: number; move?: string }
  | { type: 'monster-strike'; actor: string; row: string; x: number; y: number; move?: string; /** Where a slam lands (a brute's strike). */ ax?: number; ay?: number }
  | { type: 'spit-landed'; row: string; x: number; y: number; hit: boolean; radius: number }
  // a mender's croak went out: `mended` monsters within `radius` got HP back (each also reports 'actor-healed')
  | { type: 'monster-mended'; actor: string; row: string; x: number; y: number; radius: number; mended: number }
  // a boss's howl brought monsters to its side (each also reports 'monster-arrived', with the gate 'called')
  | { type: 'monster-called'; actor: string; row: string; called: string[]; x: number; y: number }
  /** A hit bounced off a monster tucked in its shell (effects.ts, `shelled`): no damage, no shove. */
  | { type: 'hit-blocked'; actor: string; tag: Tag; source: string; x: number; y: number }
  | ({ type: 'hit'; pause: number } & Hit)
  | { type: 'mage-down'; x: number; y: number }
  | { type: 'mage-woke'; x: number; y: number; from: { x: number; y: number } }
  // requests and rewards (stream G)
  | { type: 'request-opened'; request: string; source: 'board' | 'talk' }
  | { type: 'request-taken'; request: string; villager: string }
  /** The quest tracker follows this request now, or (null) the story's goal again. */
  | { type: 'quest-tracked'; request: string | null }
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
  // tower upgrades: ordered and paid for at the smithy, built by the next morning
  | { type: 'upgrade-ordered'; upgrade: string; gold: number }
  | { type: 'upgrade-built'; upgrade: string }
  | { type: 'brew-collected'; recipe: string; item: string; x: number; y: number }
  | { type: 'use-start'; actor: string; item: string; steps: number; x: number; y: number }
  | { type: 'use-cancelled'; actor: string; item: string }
  | { type: 'item-used'; actor: string; item: string; x: number; y: number }
  | { type: 'quick-set'; slot: number; item: string }
  | { type: 'act-refused'; act: Act['kind']; reason: RefuseReason }
  // the tower's furniture (furniture.ts): a piece lifted into the air, turned there, set down at a new spot or sent back, or every piece put back
  | { type: 'furniture-lifted'; prop: string }
  | { type: 'furniture-turned'; prop: string; face: Face }
  | { type: 'furniture-returned'; prop: string }
  | { type: 'furniture-moved'; prop: string; x: number; y: number; face: Face }
  | { type: 'furniture-tidied' }
  // the hotbar: a slot taken in hand, an item put on or taken off the bar, a rune or cast pressed without the staff in hand
  | { type: 'held'; slot: number; item: string | null }
  | { type: 'bar-set'; slot: number; item: string | null }
  | { type: 'no-staff' }
  // defense night (stream I)
  | { type: 'defense-made'; ward: string }
  | { type: 'defenses-unlocked' }
  | { type: 'defense-placed'; id: string; ward: string; x: number; y: number }
  | { type: 'defense-lifted'; id: string; ward: string; x: number; y: number; refund: boolean }
  | { type: 'defense-fired'; id: string; ward: string; x: number; y: number; left: number }
  | { type: 'defense-spent'; id: string; ward: string; x: number; y: number }
  | { type: 'actor-slowed'; actor: string; source: string; steps: number; x: number; y: number }
  | { type: 'bell-rang'; day: number }
  /** A defense day shows a sign of its night: `night` is which night it is, from 1. */
  | { type: 'night-omen'; day: number; night: number; omen: 'morning' | 'scout' | 'dusk' }
  /** The mage lay down on a defense day and got up at dusk. */
  | { type: 'rested'; from: number; minutes: number }
  | { type: 'villager-sheltered'; villager: string; x: number; y: number }
  | { type: 'night-started'; day: number }
  | { type: 'wave-started'; wave: number; of: number }
  | { type: 'monster-arrived'; actor: string; row: string; gate: string; x: number; y: number }
  | { type: 'monster-fled'; actor: string; row: string; x: number; y: number }
  // the raid's boss walked in at a gate (it also reports 'monster-arrived'), and it was beaten
  | { type: 'boss-arrived'; actor: string; row: string; gate: string; hp: number; x: number; y: number }
  | { type: 'boss-fell'; actor: string; day: number }
  | { type: 'barrier-raised'; id: string; x: number; y: number }
  | { type: 'barrier-broken'; id: string; x: number; y: number }
  /** An earth spell churned a frost ward's ground to mud (`longer` when there was mud already), and the mud dried (defense/moat.ts). */
  | { type: 'moat-made'; id: string; x: number; y: number; longer: boolean }
  | { type: 'moat-dried'; id: string; x: number; y: number }
  | { type: 'night-ended'; day: number; result: 'won' | 'lost'; killed: number; innHp: number; reward: Reward; lostGold: number; hurt: string[]; died: string[] }
  // the story (stream K): the current beat changed ('' for none), the town was named, a page of story to show over black
  | { type: 'story-beat'; beat: string }
  | { type: 'town-named'; name: string }
  | { type: 'story-card'; card: string }
  // the growing town (growth.ts): a load of stone on the square, stones laid for a building (`villager` is whose it
  // is), a course of its walls up, its roof on, the two travellers on the square, one of them starting to build, a wild patch of the hill
  // cleared (`pieces` is where its things stood, `left` how many patches there still are), a finished building's
  // magic woken for the day, and the mage out of the hot bath
  | { type: 'stones-came'; x: number; y: number }
  | { type: 'site-opened'; building: string; villager: string }
  | { type: 'course-raised'; building: string; course: number; x: number; y: number }
  | { type: 'building-raised'; building: string; villager: string; x: number; y: number }
  | { type: 'travellers-came' }
  | { type: 'newcomer-settled'; who: string; x: number; y: number }
  | { type: 'patch-cleared'; patch: string; element: Element; x: number; y: number; pieces: Array<{ x: number; y: number }>; left: number }
  | { type: 'building-woke'; boon: BoonId; element: Element; x: number; y: number }
  | { type: 'bathed'; x: number; y: number }
  // what the features report (src/features/): the mine's rocks and floors, the last mage's old spells
  | FeatureEvent
  ;

export type EventType = GameEvent['type'];
/** The events of one type from a step's list. */
export const eventsOf = <T extends EventType>(events: readonly GameEvent[], type: T): Array<Extract<GameEvent, { type: T }>> =>
  events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
