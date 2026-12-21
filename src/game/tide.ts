// The tide's steps. Where the sea is at each minute, and the area with it on, are in areas/sea.ts (re-exported here).
// An Earth wall raised on ground the tide reaches sets as a sandbank (BANKED) and stands until the sea has gone back
// down past it; every other wall falls after WALL_STEPS as usual.
//
// The area as this World has it (here.ts, `areaIn`) has the covered corners turned to water, so walking, standing,
// spells and drawing all see the tide without knowing about it. stepTide moves whoever the rising water reaches up
// onto dry sand, and takes down banked walls the sea has left.
import { alive, BANKED, isPillar, pillarSpell, type Actor } from './actors';
import { canStand, exitAt, roomNear, terrainAtPx, type Area } from './area';
import type { Feet } from './actors';
import { areaOf } from './areas';
import { HIGH_LEVEL, HIGH_TIDE, holdsWater, lowestAt, surgeOf, tideArea, tideFalling, tideLevel, TIDE_AREA } from './areas/sea';
import { eventsOf, type GameEvent } from './events';
import type { World } from './world';

export { covered, damsOf, DAM_REACH, HIGH_LEVEL, HIGH_TIDE, holdsWater, LOW_LEVEL, LOW_TIDE, lowestAt, tideArea, tideFalling, tideLevel, TIDE_AREA } from './areas/sea';

/** Is the sea over the point (x, y) of an area now (not counting water that is always there)? */
export function underTide(world: World, area: string, x: number, y: number): boolean {
  const base = areaOf(area);
  return !!base.sea && terrainAtPx(tideArea(world, base), x, y) === 'water' && terrainAtPx(base, x, y) !== 'water';
}

/** Does the tide turn on this step? It does on the first step of HIGH_TIDE. Nothing is reported: a day left alone has no events. */
export const tideTurns = (world: World): boolean => world.time.minutes === HIGH_TIDE && world.time.tick === 0;

/** The wall a pillar belongs to: its id without the pillar's number (spells.ts names them `wall-<step>-<caster>-<n>`). */
const wallOf = (a: Actor): string => a.id.replace(/-\d+$/, '');

/**
 * The nearest spot to (x, y) where feet stand on dry ground: roomNear's few rings first, then wider ones, 16 pixels
 * apart, out to 16 tiles (the clock moved on by hand can leave someone far out under the sea). (x, y) when none is.
 */
function dryNear(a: Area, x: number, y: number, feet: Feet, others: readonly Actor[], self?: Actor): { x: number; y: number } {
  const near = roomNear(a, x, y, feet, others, self);
  if (near.x !== x || near.y !== y || canStand(a, x, y, feet, others, self)) return near;
  for (let r = 7; r <= 32; r++) for (let i = 0; i < r * 8; i++) {
    const turn = (i / (r * 8)) * Math.PI * 2;
    const p = { x: x + Math.round(Math.cos(turn) * r * 16), y: y + Math.round(Math.sin(turn) * r * 16) };
    if (canStand(a, p.x, p.y, feet, others, self) && !exitAt(a, p.x, p.y)) return p;
  }
  return { x, y };
}

/**
 * Called once per step by stepWorld, after the spells. On the tide's area (wherever the mage is): an Earth wall
 * raised this step on ground the tide reaches sets as a sandbank, a sandbank the sea has gone back down past comes
 * down, and anyone the rising water has reached is moved up onto dry sand.
 */
export function stepTide(world: World, events: GameEvent[]): void {
  const base = areaOf(TIDE_AREA), st = world.areas[TIDE_AREA];
  if (!base.sea || !st) return;
  const minutes = world.time.minutes, surge = surgeOf(world), level = tideLevel(minutes, surge), falling = tideFalling(minutes);
  // a wall raised here this step with Earth in it, any of whose pillars holds tide ground the sea has not yet gone back
  // past, sets as a bank: all of its pillars
  if (world.mage.area === TIDE_AREA) {
    for (const e of eventsOf(events, 'wall-raised')) {
      const raised = e.pillars.map(p => st.actors.find(o => o.id === p.id)).filter((a): a is Actor => !!a && holdsWater(a));
      const low = Math.min(...raised.map(a => lowestAt(base, a.x, a.y)));
      if (!raised.length || low >= HIGH_LEVEL + surge || (falling && level < low)) continue;
      for (const a of raised) {
        a.state = BANKED;
        events.push({ type: 'wall-banked', id: a.id, spell: e.spell, x: a.x, y: a.y });
      }
    }
  }
  // the sea has gone back down past a bank (the lowest ground any pillar of its wall holds): the whole wall comes down
  // (and goes at the end of the step, or the next where he is not)
  // (no list is made on a step with no bank standing, which is nearly every step)
  let banks: Map<string, Actor[]> | null = null;
  for (let i = 0; i < st.actors.length; i++) {
    const a = st.actors[i];
    if (!a || !isPillar(a) || !alive(a) || a.state !== BANKED) continue;
    banks ??= new Map<string, Actor[]>();
    const k = wallOf(a);
    banks.set(k, [...banks.get(k) ?? [], a]);
  }
  for (const wall of banks?.values() ?? []) {
    if (!(falling && level < Math.min(...wall.map(a => lowestAt(base, a.x, a.y))))) continue;
    for (const a of wall) {
      a.hp = 0;
      events.push({ type: 'wall-fell', id: a.id, spell: pillarSpell(a), x: a.x, y: a.y });
    }
  }
  // whoever the water has reached is moved up onto the nearest dry ground
  const area = tideArea(world, base);
  if (area === base) return;
  const walkers = world.mage.area === TIDE_AREA ? [world.mage, ...st.actors] : st.actors;
  for (const a of walkers) {
    if (!alive(a) || a.kind === 'obstacle' || terrainAtPx(area, a.x, a.y) !== 'water') continue;
    const to = dryNear(area, a.x, a.y, a.feet, walkers, a);
    a.x = to.x; a.y = to.y;
  }
  for (const d of world.drops.list) {
    if (d.area !== TIDE_AREA || d.flying || terrainAtPx(area, d.x, d.y) !== 'water') continue;
    const to = dryNear(area, d.x, d.y, { halfW: 3, halfD: 3 }, []);
    d.x = to.x; d.y = to.y;
  }
}
