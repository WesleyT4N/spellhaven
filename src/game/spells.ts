// Casting: what a spell does when it goes off. Stream A (runes and spells) owns this file. Which spell is cast
// is decided in runes.ts (the combination of runes pressed); this file holds the spell state in the World and
// lands what the spell row says through effects.ts, the same as everything else that affects the world.
import { alive, BANKED, gapTo, isPillar, newActor, PILLAR_ROW, pillarSpell, vecOf, type Actor } from './actors';
import { actorAt, canStand, hitBox, offMap, shotPropAt, TILE } from './area';
import { STEP_HZ } from './clock';
import { SHAPE_IDS, spellRow, type ShapeId, type SpellRow } from './data/spells';
import { landEffect, type Source, type Target } from './effects';
import { eventsOf, type GameEvent } from './events';
import { lockTarget } from './mage';
import { noteCast } from './runes';
import { sightShare } from './sky';
import type { World } from './world';
import { actorsHere, areaHere, findActor, spellArea, stateHere } from './here';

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
  /** The runes pressed so far, in the order pressed: rune ids from data/runes.ts, at most MAX_RUNES. */
  combo: string[];
  /** The shape pressed for it, or null for the combination's own shape (data/spells.ts, `spellFor`). */
  shape: ShapeId | null;
  /** The combination has been cast. It stays loaded so cast repeats it; the next rune press starts a new one. */
  spent: boolean;
  /** A shape was pressed after that cast: the next rune starts its spell in that shape. Missing is no. */
  reshaped?: boolean;
  /** The grimoire: ids of the spells the mage has cast, in the order he found them. */
  known: string[];
  /** Spells he has been given a hint for and has not cast yet. */
  hinted: string[];
  /** The shapes he has learned, in the order learned (lessons.ts). A spell in any other shape will not cast. */
  shapes: ShapeId[];
  /** Shots in flight in the mage's area. */
  shots: Shot[];
}
export const newSpells = (): SpellsState => ({ combo: [], shape: null, spent: false, known: [], hinted: [], shapes: [...SHAPE_IDS], shots: [] });

// world.ts steps runes through this file, which keeps the rune rules in runes.ts without another line there
export { readRunes } from './runes';

/** How high above the ground spells leave the staff and fly, in pixels. */
export const STAFF_H = 18;
/** How close to an actor's hurt box (see `hurtBox`) a shot must pass to land on it, in pixels. */
export const SHOT_PAD = 3;

/** How long a wall stands, in steps (4 s). Placeholder. */
export const WALL_STEPS = 4 * STEP_HZ;
/** A wall's pillars: how far apart they stand along its line, their feet, and the HP a monster must knock off one to break it. Placeholders. */
export const PILLAR_GAP = 10;
export const PILLAR_FEET = { halfW: 6, halfD: 5 } as const;
export const PILLAR_HP = 24;
/** How far either side of its line a rising wall lands on things, in pixels. */
export const WALL_REACH = 8;

/** A shot bends toward a foe that is at most this far off the way the caster faces, in radians (30 degrees: just past half of the 45 between two facings, so no foe in range sits between two aims). */
export const AIM_CONE = Math.PI / 6;

/** The way from a locked mage to his target, as a unit vector; null for anyone else, or with no lock. */
function lockAim(world: World, caster: Actor): { x: number; y: number } | null {
  const o = caster === world.mage ? lockTarget(world) : null;
  if (!o) return null;
  const dx = o.x - caster.x, dy = o.y - caster.y, d = Math.hypot(dx, dy);
  return d < 1e-6 ? null : { x: dx / d, y: dy / d };
}

/**
 * Aim assist: the way a shot leaves a caster, as a unit vector. He faces one of eight ways, and a foe is rarely
 * dead on one of them, so the shot flies at the nearest living actor of the other side inside the cone around his
 * facing and within `range` pixels. With no such foe it flies at the nearest prop with a `hit` box (Wick's lantern)
 * inside the same cone and range, and with neither, the way he faces. A mage locked onto a target
 * (mage.ts) throws straight at it instead, whatever the angle or distance.
 */
export function aimShot(world: World, caster: Actor, range: number): { x: number; y: number } {
  const v = vecOf(caster.dir);
  const locked = lockAim(world, caster);
  if (locked) return locked;
  let best = v, bestD = range * sightShare(world); // he cannot aim at what the fog hides
  for (const o of actorsHere(world)) {
    if (o === caster || o.team === caster.team || !alive(o)) continue;
    const dx = o.x - caster.x, dy = o.y - caster.y, d = Math.hypot(dx, dy);
    if (d < 1e-6 || d > bestD || (dx * v.x + dy * v.y) / d < Math.cos(AIM_CONE)) continue;
    best = { x: dx / d, y: dy / d }; bestD = d;
  }
  if (best !== v) return best;
  // no foe to aim at: bend toward the nearest prop a spell is meant for (one with a `hit` box), by the same cone
  for (const p of spellArea(world).props) {
    if (!p.hit) continue;
    const dx = p.x - caster.x, dy = p.y - caster.y, d = Math.hypot(dx, dy);
    if (d < 1e-6 || d > bestD || (dx * v.x + dy * v.y) / d < Math.cos(AIM_CONE)) continue;
    best = { x: dx / d, y: dy / d }; bestD = d;
  }
  return best;
}

/** Spells whose cast finished this step go off, then every shot in flight moves. */
export function stepSpells(world: World, events: GameEvent[]): void {
  for (const e of eventsOf(events, 'cast-end')) {
    const caster = findActor(world, e.actor);
    if (!caster) continue;
    castSpell(world, events, caster, spellRow(e.spell));
    if (caster === world.mage) {
      noteCast(world, events, e.spell);
      const at = world.spells.hinted.indexOf(e.spell);
      if (at >= 0) world.spells.hinted.splice(at, 1);
    }
  }
  stepShots(world, events);
  stepWalls(world, events);
}

/** A spell goes off from an actor, the way they face (a shot leans toward a foe near that line, see `aimShot`). */
export function castSpell(world: World, events: GameEvent[], caster: Actor, row: SpellRow): void {
  // a locked mage's spray is laid toward his target, not just along the nearest of his eight facings
  const v = lockAim(world, caster) ?? vecOf(caster.dir);
  const source: Source = { id: caster.id, team: caster.team };
  const shape = row.shape;
  // where a spray or a ring comes down, for whatever reads the ground under a spell (the garden)
  const at = shape.kind === 'spray' ? { x: caster.x + v.x * shape.dist, y: caster.y + v.y * shape.dist, radius: shape.radius }
    : shape.kind === 'ring' ? { x: caster.x, y: caster.y, radius: shape.radius }
    : shape.kind === 'wall' ? { x: caster.x + v.x * shape.dist, y: caster.y + v.y * shape.dist, radius: shape.len / 2 } : undefined;
  events.push({ type: 'spell-cast', actor: caster.id, spell: row.id, x: caster.x, y: caster.y, dir: caster.dir, ...(at ? { at } : {}) });
  const land = (target: Target, x: number, y: number): void => { for (const fx of row.effects) landEffect(world, events, fx, source, target, x, y); };
  if (shape.kind === 'bolt') {
    const aim = aimShot(world, caster, shape.range);
    world.spells.shots.push({ spell: row.id, source, x: caster.x, y: caster.y, vx: aim.x * shape.speed / STEP_HZ, vy: aim.y * shape.speed / STEP_HZ, left: shape.range, t: 0 });
  } else if (shape.kind === 'spray') {
    const cx = caster.x + v.x * shape.dist, cy = caster.y + v.y * shape.dist;
    for (const a of actorsHere(world)) if (a !== caster && alive(a) && gapTo(a, cx, cy) <= shape.radius) land({ kind: 'actor', id: a.id }, a.x, a.y);
    for (const p of spellArea(world).props) if (Math.hypot(p.x - cx, p.y - cy) <= shape.radius + (hitBox(p)?.halfW ?? 0)) land({ kind: 'prop', id: p.id }, p.x, p.y);
    land({ kind: 'tile', tx: Math.floor(cx / TILE), ty: Math.floor(cy / TILE) }, cx, cy);
  } else if (shape.kind === 'wall') {
    raiseWall(world, events, caster, row, v, shape.dist, shape.len, land);
  } else {
    for (const a of actorsHere(world)) if (alive(a) && gapTo(a, caster.x, caster.y) <= shape.radius) land({ kind: 'actor', id: a.id }, a.x, a.y);
    // and on the props inside the circle, as a spray does, so a wide spell reaches a whole field of plots
    for (const p of spellArea(world).props) if (Math.hypot(p.x - caster.x, p.y - caster.y) <= shape.radius + (hitBox(p)?.halfW ?? 0)) land({ kind: 'prop', id: p.id }, p.x, p.y);
  }
}

/**
 * A wall rises across the aim `v`, centred `dist` in front of the caster and `len` long. It lands its effects once on
 * every actor and prop along that line (and the tiles under it), as a spray does on its patch, so a wind wall shoves
 * monsters off it first. Then a pillar stands every PILLAR_GAP pixels along the line, where nothing else stands: an
 * obstacle on the caster's side, which blocks walkers like any other and which a monster in the way strikes down.
 * Shots of the caster's side fly over it, as over the mage's barriers. `stepWalls` takes it down after WALL_STEPS.
 */
function raiseWall(world: World, events: GameEvent[], caster: Actor, row: SpellRow, v: { x: number; y: number }, dist: number, len: number, land: (t: Target, x: number, y: number) => void): void {
  const cx = caster.x + v.x * dist, cy = caster.y + v.y * dist, ux = -v.y, uy = v.x, half = len / 2;
  /** How far a point is from the wall's line (a segment), in pixels. */
  const off = (x: number, y: number): number => {
    const along = Math.max(-half, Math.min(half, (x - cx) * ux + (y - cy) * uy));
    return Math.hypot(x - (cx + ux * along), y - (cy + uy * along));
  };
  const n = Math.max(2, Math.round(len / PILLAR_GAP) + 1), spots: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < n; i++) { const along = -half + len * i / (n - 1); spots.push({ x: cx + ux * along, y: cy + uy * along }); }
  for (const a of actorsHere(world)) if (a !== caster && alive(a) && !isPillar(a) && off(a.x, a.y) <= WALL_REACH + Math.max(a.feet.halfW, a.feet.halfD)) land({ kind: 'actor', id: a.id }, a.x, a.y);
  for (const p of spellArea(world).props) if (off(p.x, p.y) <= WALL_REACH + (hitBox(p)?.halfW ?? 0)) land({ kind: 'prop', id: p.id }, p.x, p.y);
  const tiles = new Set<string>();
  for (const s of spots) {
    const tx = Math.floor(s.x / TILE), ty = Math.floor(s.y / TILE), key = `${tx},${ty}`;
    if (!tiles.has(key)) { tiles.add(key); land({ kind: 'tile', tx, ty }, s.x, s.y); }
  }
  // the pillars, where there is room for one now that the effects have landed (a shove may have made some)
  const area = areaHere(world), here = stateHere(world), raised: Array<{ id: string; x: number; y: number }> = [];
  spots.forEach((s, i) => {
    if (!canStand(area, s.x, s.y, PILLAR_FEET, actorsHere(world))) return;
    const id = `wall-${world.step}-${caster.id}-${i}`;
    here.actors.push(newActor({ id, kind: 'obstacle', team: caster.team, row: PILLAR_ROW + row.id, x: s.x, y: s.y, maxHp: PILLAR_HP, feet: { ...PILLAR_FEET }, state: 'standing' }));
    raised.push({ id, x: s.x, y: s.y });
  });
  events.push({ type: 'wall-raised', spell: row.id, pillars: raised });
}

/**
 * Walls stand WALL_STEPS, in whichever area they were raised, then each pillar comes down (and goes at the end of the
 * step). A pillar banked against the sea is the tide's to take down (tide.ts).
 */
function stepWalls(world: World, events: GameEvent[]): void {
  const here = stateHere(world);
  for (const id in world.areas) {
    const st = world.areas[id];
    if (!st) continue;
    let fallen = false;
    for (const a of st.actors) {
      if (!isPillar(a)) continue;
      if (!alive(a)) { fallen = true; continue; }
      if (a.state === BANKED) continue;
      if (++a.t < WALL_STEPS) continue;
      a.hp = 0; fallen = true;
      events.push({ type: 'wall-fell', id: a.id, spell: pillarSpell(a), x: a.x, y: a.y });
    }
    // the sweep at the end of the step takes the fallen ones out of the mage's own area; this takes them out of the rest
    if (fallen && st !== here) st.actors = st.actors.filter(a => !isPillar(a) || alive(a));
  }
}

/**
 * Move every shot one step. A shot lands on the first actor or prop (its hit box, see `hitBox` in area.ts) it meets, or bursts at the end of its range.
 * It flies over what its own side has built (the mage's barriers, the inn's door), so he can fight from behind his wall.
 */
function stepShots(world: World, events: GameEvent[]): void {
  const area = spellArea(world), shots = world.spells.shots;
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    if (!s) continue;
    s.x += s.vx; s.y += s.vy; s.t++;
    s.left -= Math.hypot(s.vx, s.vy);
    const actor = actorAt(actorsHere(world).filter(o => o.kind !== 'obstacle' || o.team !== s.source.team), s.x, s.y, SHOT_PAD, s.source.id);
    const prop = actor ? null : shotPropAt(area, s.x, s.y);
    if (!actor && !prop && s.left > 0 && !offMap(area, s.x, s.y)) continue;
    const target: Target | null = actor ? { kind: 'actor', id: actor.id } : prop ? { kind: 'prop', id: prop.id } : null;
    shots.splice(i, 1);
    events.push({ type: 'shot-burst', spell: s.spell, x: s.x, y: s.y, target });
    if (target) for (const fx of spellRow(s.spell).effects) landEffect(world, events, fx, s.source, target, s.x, s.y);
  }
}
