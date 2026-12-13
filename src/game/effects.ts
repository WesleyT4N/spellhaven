// The one effect pipeline. A spell does not know what it is for: it lands effects on targets, and each effect
// carries a tag. Everything else reacts to that: an actor loses or gains HP here, and a request, a prop, a ward or
// a sound watches for the 'effect-landed' event. Monster hits, potions, wards and traps land effects the same way.
import { hurt, mend, type Team } from './actors';
import type { GameEvent } from './events';
import { findActor, type World } from './world';

/** What an effect is made of. The four runes plus heal and plain force. Add a tag here before using it. */
export const TAGS = ['fire', 'water', 'earth', 'wind', 'heal', 'force'] as const;
export type Tag = typeof TAGS[number];

export interface Effect {
  tag: Tag;
  /** HP taken from an actor on the other side. */
  damage?: number;
  /** HP given back to an actor on the same side. */
  heal?: number;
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
 * damage only hurts the other side, and not while the target's `invuln` is counting down (a dodge roll), and heal only mends the same side (placeholder rules, no friendly fire).
 */
export function landEffect(world: World, events: GameEvent[], effect: Effect, source: Source, target: Target, x: number, y: number): void {
  events.push({ type: 'effect-landed', effect, source: source.id, target, x, y });
  if (target.kind !== 'actor') return;
  const a = findActor(world, target.id);
  if (!a || a.hp <= 0) return;
  if (effect.damage && a.team !== source.team && a.invuln <= 0) {
    const amount = hurt(a, effect.damage);
    if (amount > 0) events.push({ type: 'actor-hurt', actor: a.id, amount, hp: a.hp, tag: effect.tag, source: source.id, x: a.x, y: a.y });
    if (a.hp <= 0) events.push({ type: 'actor-died', actor: a.id, kind: a.kind, row: a.row, source: source.id, x: a.x, y: a.y });
  }
  if (effect.heal && a.team === source.team) {
    const amount = mend(a, effect.heal);
    if (amount > 0) events.push({ type: 'actor-healed', actor: a.id, amount, hp: a.hp, source: source.id, x: a.x, y: a.y });
  }
}
