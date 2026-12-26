// The one effect pipeline. A spell does not know what it is for: it lands effects on targets, and each effect
// carries a tag. Everything else reacts to that: an actor loses or gains HP here, and a request, a prop, a ward or
// a sound watches for the 'effect-landed' event. Monster hits, potions, wards and traps land effects the same way.
import { dealtTimes, hitShare, takenShare } from '../features/content';
import { hurt, mend, vecOf, type Actor, type Team } from './actors';
import { moveActor } from './area';
import { isBoss, MONSTERS, RESIST_DAMAGE, WEAK_DAMAGE } from './data/monsters';
import type { GameEvent } from './events';
import type { World } from './world';
import { actorsHere, areaHere, findActor } from './here';
import { WEATHER } from './data/skies';
import { catchBreath, skillTimes } from './skills';
import { fireShare, skyHere } from './sky';
import { landElement, landPropElement, pushShare, stateOf, STEAM_DAMAGE, STEAM_REACH } from './states';

/** What an effect is made of. The four runes plus heal and plain force. Add a tag here before using it. */
export const TAGS = ['fire', 'water', 'earth', 'wind', 'heal', 'force'] as const;
export type Tag = typeof TAGS[number];

export interface Effect {
  tag: Tag;
  /** HP taken from an actor on the other side. */
  damage?: number;
  /**
   * The least damage it counts as on a monster weak to its element, before that is doubled. The mage's water, earth
   * and wind spells carry one (WEAK_BITE, or GREAT_BITE for the doubled ones): water and earth do no damage of their
   * own and wind very little, but each bites the monsters weak to it. An effect without one (a ward's water) does not.
   */
  bite?: number;
  /** HP given back to an actor on the same side. */
  heal?: number;
  /** How far, in pixels, an actor on the other side is shoved away from whoever landed it. */
  push?: number;
  /** Steps an actor on the other side walks slowly for (monsters only; a ward carries it). */
  slow?: number;
  /** How deep it bites into a tree it lands on (features/timber/): a tree falls once its cuts reach its toughness. The wind spells carry it. */
  cut?: number;
  /** How hard it chips a rock in the mine it lands on (mine.ts): a rock breaks once its chips reach its toughness. The earth spells carry it. */
  chip?: number;
  /** Mana given back to an actor on the same side that has a mana bar (the mage). Food and potions carry it. */
  mana?: number;
  /**
   * false: this element leaves no state and reacts with none (states.ts). A spell of two elements that already is
   * their reaction (Steam) or whose second element would undo the first (Mist's wind drying its water) says so.
   */
  react?: boolean;
  /** Steam's scald: it seeps into a shell, so a tucked-in crab is hurt by it. */
  seeps?: boolean;
}

/** The four elements: the tags that leave lasting states and react with them (states.ts). */
/** The four elements a rune casts: the tags a monster can be weak to or resist. */
export const ELEMENTS: readonly Tag[] = ['fire', 'water', 'earth', 'wind'];

/** The states a shelled monster is tucked in for: everything but attacking (wind-up, strike, the rest after) and being staggered. */
const TUCKED: readonly string[] = ['idle', 'notice', 'approach'];
/**
 * Is this actor a monster with a hard shell (data/monsters.ts, `shell`) that is tucked into it right now? While
 * it is, damage and pushes do nothing to it; it opens up only to attack.
 */
export function shelled(a: Actor): boolean {
  return a.kind === 'monster' && TUCKED.includes(a.state) && MONSTERS.some(m => m.id === a.row && m.shell === true);
}

/** What an effect lands on: an actor or a prop by id, or a tile of the area the mage is in. */
export type Target =
  | { kind: 'actor'; id: string }
  | { kind: 'prop'; id: string }
  | { kind: 'tile'; tx: number; ty: number };

/** Who landed it. */
export interface Source { id: string; team: Team }

/**
 * Land one effect on one target at (x, y). Always emits 'effect-landed'. On an actor it also changes HP:
 * damage only hurts the other side, and not while the target's `invuln` is counting down (a dodge step), and heal only mends the same side (placeholder rules, no friendly fire).
 * A push shoves an actor on the other side away from the source, as far as there is room. A monster tucked in its shell (`shelled`) takes neither: 'hit-blocked' is emitted instead. Mana goes to the mage only, from his own side.
 */
export function landEffect(world: World, events: GameEvent[], effect: Effect, source: Source, target: Target, x: number, y: number): void {
  events.push({ type: 'effect-landed', effect, source: source.id, target, x, y });
  // a prop that catches fire (hay, brambles) takes an element's state; effects land on props in the mage's area
  if (target.kind === 'prop' && effect.react !== false && ELEMENTS.includes(effect.tag)) landPropElement(world, events, effect.tag, source, world.mage.area, target.id);
  if (target.kind !== 'actor') return;
  const a = findActor(world, target.id);
  if (!a || a.hp <= 0) return;
  // where a hit shows: on whoever it hurt, but on something as wide as the shield over the inn, where it landed
  const at = a.feet.round ? { x, y } : a;
  // a hard shell turns away what would hurt or shove it, and says so, so the scene can show the hit bouncing off
  // (fire on a Wet shell steams inside it, and the scald that follows seeps in too)
  const steamedIn = effect.seeps === true || (effect.tag === 'fire' && stateOf(world, a.id) === 'wet');
  const shut = a.team !== source.team && shelled(a) && !steamedIn;
  if (shut && (effect.damage || effect.push)) events.push({ type: 'hit-blocked', actor: a.id, tag: effect.tag, source: source.id, x: a.x, y: a.y });
  // a monster's weak element hurts it double and one it resists half; a spell of an element that carries little or
  // no damage of its own (water, earth, wind) still bites a monster that is weak to it (its `bite`)
  const share = hitShare(world, a);
  const weak = isWeakTo(a, effect.tag), resisted = resists(a, effect.tag) || share < 1;
  const damage = baseDamage(effect, weak || allBite(a));
  if (damage && a.team !== source.team && a.invuln <= 0 && !shut) {
    // the mage's own spells hit harder with the Power skill, and what a feature adds to them or takes off a blow at him (a
    // growing town's smithy and ward stone); rain takes the bite from fire
    const base = (source.id === world.mage.id ? damage * skillTimes(world, 'damage') * dealtTimes(world, effect.tag) * ambush(world, a) : a === world.mage ? Math.round(damage * takenShare(world) * skillTimes(world, 'hurtTaken')) : damage)
      * (effect.tag === 'fire' && effect.react !== false ? fireShare(world) : 1);
    // a Lantern Shade made Wet has its light out, and takes more from everything until it dries
    const doused = stateOf(world, a.id) === 'wet' ? douseTimes(a) : 1;
    const amount = hurt(a, base * (weak ? WEAK_DAMAGE * (source.id === world.mage.id ? skillTimes(world, 'weakDamage') : 1) : resists(a, effect.tag) ? RESIST_DAMAGE : 1) * share * doused);
    if (amount > 0) events.push({ type: 'actor-hurt', actor: a.id, amount, hp: a.hp, tag: effect.tag, source: source.id, x: at.x, y: at.y, ...(weak ? { weak } : {}), ...(resisted ? { resisted } : {}) });
    if (a === world.mage) catchBreath(world, events);
    if (a.hp <= 0) events.push({ type: 'actor-died', actor: a.id, kind: a.kind, row: a.row, source: source.id, x: a.x, y: a.y });
  }
  if (effect.slow && a.hp > 0 && a.team !== source.team) {
    const brain = world.monsters.brains[a.id];
    if (brain) {
      brain.slow = Math.max(brain.slow ?? 0, effect.slow);
      events.push({ type: 'actor-slowed', actor: a.id, source: source.id, steps: effect.slow, x: a.x, y: a.y });
    }
  }
  // a push moves anything but a boss
  if (effect.push && a.hp > 0 && a.team !== source.team && !shut && !(a.kind === 'monster' && isBoss(a.row))) shove(world, events, a, source, effect.push);
  if (effect.heal && a.team === source.team) {
    const amount = mend(a, effect.heal);
    if (amount > 0) events.push({ type: 'actor-healed', actor: a.id, amount, hp: a.hp, source: source.id, x: a.x, y: a.y });
  }
  if (effect.mana && a.team === source.team && a === world.mage) {
    const m = world.mage, amount = Math.max(0, Math.min(m.maxMana - m.mana, effect.mana));
    m.mana += amount;
    if (amount > 0) events.push({ type: 'mana-restored', actor: m.id, amount, mana: m.mana, source: source.id, x: m.x, y: m.y });
  }
  // what it leaves behind, or how it reacts with what was there (states.ts). Fire on something Wet scalds
  // everyone on the other side close to it: that damage reacts with nothing, so it cannot steam twice
  // (no friendly fire, Wes 2026-12-18: an element leaves no state on its own side, the caster included; but a
  // villager can be soaked or muddied by the mage, and fire never lands on one, see landElement)
  if (a.hp > 0 && (a.team !== source.team || a.kind === 'villager') && effect.react !== false && ELEMENTS.includes(effect.tag) && landElement(world, events, effect.tag, source, a) === 'steam') {
    for (const o of actorsHere(world)) {
      if (o.team !== source.team && o.hp > 0 && Math.hypot(o.x - a.x, o.y - a.y) <= STEAM_REACH) {
        landEffect(world, events, { tag: 'fire', damage: STEAM_DAMAGE, react: false, seeps: true }, source, { kind: 'actor', id: o.id }, o.x, o.y);
      }
    }
  }
}

/** How many times its damage the mage's spell does to a monster that has not seen him in the fog. */
function ambush(world: World, a: Actor): number {
  if (a.kind !== 'monster' || skyHere(world) !== 'fog') return 1;
  return world.monsters.brains[a.id]?.target === world.mage.id ? 1 : WEATHER.ambush;
}

/** The damage an effect counts as before weak and resisted elements change it: its own, or its bite on a monster it `bites` (one weak to its element, or with no weak element at all) if that is more. */
export const baseDamage = (effect: Effect, bites: boolean): number => Math.max(effect.damage ?? 0, bites ? effect.bite ?? 0 : 0);

/** How many times its damage a hit does to a monster while it is Wet: its row's `dousedTimes`, or 1. */
export const douseTimes = (a: Actor): number => (a.kind === 'monster' ? MONSTERS.find(r => r.id === a.row)?.dousedTimes ?? 1 : 1);

/** A monster takes more from its weak element. */
export function isWeakTo(a: Actor, tag: Tag): boolean {
  return a.kind === 'monster' && MONSTERS.some(r => r.id === a.row && r.weak === tag);
}

/** A monster with no weak element is bitten by the spells of every one. */
export const allBite = (a: Actor): boolean => a.kind === 'monster' && MONSTERS.some(r => r.id === a.row && r.weak === null);

/** A monster takes less from the elements it resists. */
export function resists(a: Actor, tag: Tag): boolean {
  return a.kind === 'monster' && MONSTERS.some(r => r.id === a.row && r.resists.includes(tag));
}

/** The longest single move of a shove, in pixels: short enough that nothing is pushed through a wall or an actor. */
const SHOVE_STEP = 4;

/** Shove an actor directly away from the source (the way the source faces if they stand on the same spot). */
function shove(world: World, events: GameEvent[], a: Actor, source: Source, push: number): void {
  const from = findActor(world, source.id);
  const dist = push * pushShare(world, a.id); // a Wet thing slides farther
  if (!from || from === a) return;
  let dx = a.x - from.x, dy = a.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len > 0) { dx /= len; dy /= len; } else ({ x: dx, y: dy } = vecOf(from.dir));
  const x0 = a.x, y0 = a.y, area = areaHere(world), others = actorsHere(world);
  for (let left = dist; left > 0; left -= SHOVE_STEP) {
    const d = Math.min(SHOVE_STEP, left);
    if (!moveActor(area, others, a, dx * d, dy * d)) break;
  }
  if (a.x !== x0 || a.y !== y0) events.push({ type: 'actor-pushed', actor: a.id, source: source.id, x: a.x, y: a.y, dx: a.x - x0, dy: a.y - y0 });
}
