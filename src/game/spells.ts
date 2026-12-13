// Casting: what a spell does when it goes off. Stream A (runes and spells) owns this file. Today it is a
// stand-in for the rune system: the 1, 2 and 3 keys pick a row of the spell table and cast casts it. What a
// spell lands goes through effects.ts, the same as everything else that affects the world.
import { alive, vecOf, type Actor } from './actors';
import { actorAt, offMap, propAt, TILE } from './area';
import { STEP_HZ } from './clock';
import { SPELLS, spellRow, type SpellRow } from './data/spells';
import { landEffect, type Source, type Target } from './effects';
import { eventsOf, type GameEvent } from './events';
import type { Intent } from './intent';
import { actorsHere, areaHere, findActor, type World } from './world';

/** A spell in flight. (x, y) is the spot on the ground under it. */
export interface Shot {
  spell: string;
  /** Who cast it. */
  source: Source;
  x: number; y: number;
  /** Pixels per step. */
  vx: number; vy: number;
  /** Pixels left to fly. */
  left: number;
  /** Steps in flight. */
  t: number;
}

export interface SpellsState {
  /** The spell cast casts: a row id in data/spells.ts. */
  selected: string;
  /** Shots in flight in the mage's area. */
  shots: Shot[];
}
export const newSpells = (): SpellsState => ({ selected: SPELLS[0].id, shots: [] });

/** How high above the ground spells leave the staff and fly, in pixels. */
export const STAFF_H = 18;
/** How close to an actor's feet a shot must pass to land on it, in pixels. */
export const SHOT_PAD = 3;

/** A rune key was pressed. For now it picks the stand-in spell in that slot. */
export function readRunes(world: World, intent: Intent, _events: GameEvent[]): void {
  if (intent.rune !== null && SPELLS[intent.rune]) world.spells.selected = SPELLS[intent.rune].id;
}

/** Spells whose cast finished this step go off, then every shot in flight moves. */
export function stepSpells(world: World, events: GameEvent[]): void {
  for (const e of eventsOf(events, 'cast-end')) {
    const caster = findActor(world, e.actor);
    if (caster) castSpell(world, events, caster, spellRow(e.spell));
  }
  stepShots(world, events);
}

/** A spell goes off from an actor, the way they face. */
export function castSpell(world: World, events: GameEvent[], caster: Actor, row: SpellRow): void {
  const v = vecOf(caster.dir);
  const source: Source = { id: caster.id, team: caster.team };
  events.push({ type: 'spell-cast', actor: caster.id, spell: row.id, x: caster.x, y: caster.y, dir: caster.dir });
  const shape = row.shape;
  const land = (target: Target, x: number, y: number): void => { for (const fx of row.effects) landEffect(world, events, fx, source, target, x, y); };
  if (shape.kind === 'shot') {
    world.spells.shots.push({ spell: row.id, source, x: caster.x, y: caster.y, vx: v.x * shape.speed / STEP_HZ, vy: v.y * shape.speed / STEP_HZ, left: shape.range, t: 0 });
  } else if (shape.kind === 'spray') {
    const cx = caster.x + v.x * shape.dist, cy = caster.y + v.y * shape.dist;
    for (const a of actorsHere(world)) if (a !== caster && alive(a) && Math.hypot(a.x - cx, a.y - cy) <= shape.radius) land({ kind: 'actor', id: a.id }, a.x, a.y);
    for (const p of areaHere(world).props) if (Math.hypot(p.x - cx, p.y - cy) <= shape.radius + (p.solid?.halfW ?? 0)) land({ kind: 'prop', id: p.id }, p.x, p.y);
    land({ kind: 'tile', tx: Math.floor(cx / TILE), ty: Math.floor(cy / TILE) }, cx, cy);
  } else {
    for (const a of actorsHere(world)) if (alive(a) && Math.hypot(a.x - caster.x, a.y - caster.y) <= shape.radius) land({ kind: 'actor', id: a.id }, a.x, a.y);
  }
}

/** Move every shot one step. A shot lands on the first actor or solid prop it meets, or bursts at the end of its range. */
function stepShots(world: World, events: GameEvent[]): void {
  const area = areaHere(world), shots = world.spells.shots;
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    s.x += s.vx; s.y += s.vy; s.t++;
    s.left -= Math.hypot(s.vx, s.vy);
    const actor = actorAt(actorsHere(world), s.x, s.y, SHOT_PAD, s.source.id);
    const prop = actor ? null : propAt(area, s.x, s.y);
    if (!actor && !prop && s.left > 0 && !offMap(area, s.x, s.y)) continue;
    const target: Target | null = actor ? { kind: 'actor', id: actor.id } : prop ? { kind: 'prop', id: prop.id } : null;
    shots.splice(i, 1);
    events.push({ type: 'shot-burst', spell: s.spell, x: s.x, y: s.y, target });
    if (target) for (const fx of spellRow(s.spell).effects) landEffect(world, events, fx, s.source, target, s.x, s.y);
  }
}
