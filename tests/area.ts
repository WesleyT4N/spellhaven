// Areas: the town's tiles all have art, and standing, blocking, moving and exits work on any area.
import assert from 'node:assert/strict';
import { newActor, WALKER_FEET } from '../src/game/actors';
import { actorAt, areaH, blocksShot, canStand, cornerAt, exitAt, moveActor, newArea, paint, propAt, tileAt, TILE, type Area } from '../src/game/area';
import { AREAS } from '../src/game/areas';
import { hill, TOWER_DOOR } from '../src/game/areas/hill';
import { DOORS, town } from '../src/game/areas/town';
import { VILLAGERS } from '../src/game/data/villagers';
import { eventsOf } from '../src/game/events';
import { newWorld } from '../src/game/world';
import { play } from '../src/dev/script';

// A tile may touch only one non-grass terrain (each atlas blends one terrain with grass), and the two diagonal
// tiles are avoided: they are stitched together by scripts/tiles.py and look rough. True of every area.
for (const area of Object.values(AREAS)) {
  for (let ty = 0; ty < area.rows; ty++) for (let tx = 0; tx < area.cols; tx++) {
    const kinds = new Set([cornerAt(area, tx, ty), cornerAt(area, tx + 1, ty), cornerAt(area, tx, ty + 1), cornerAt(area, tx + 1, ty + 1)]);
    kinds.delete('grass');
    assert.ok(kinds.size <= 1, `${area.id} tile ${tx},${ty} mixes ${[...kinds].join(' and ')}`);
    const t = tileAt(area, tx, ty);
    if (t) assert.ok(t.index !== 6 && t.index !== 9, `${area.id} tile ${tx},${ty} is a diagonal (${t.terrain})`);
  }
  assert.ok(canStand(area, area.start.x, area.start.y, WALKER_FEET), `the mage can stand where ${area.id} starts him`);
  assert.equal(new Set(area.props.map(p => p.id)).size, area.props.length, `${area.id} prop ids are unique`);
  for (const p of area.props) if (p.solid) {
    assert.ok(!canStand(area, p.x, p.y - 1, WALKER_FEET), `${p.id} blocks its own base`);
    assert.equal(propAt(area, p.x, p.y - 1), p);
  }
  for (const s of area.spawns) assert.ok(canStand(area, s.x, s.y, WALKER_FEET), `spawn ${s.id} is standable`);
  for (const e of area.exits) {
    assert.ok(AREAS[e.to], `exit ${e.id} leads to an area that exists`);
    assert.ok(canStand(AREAS[e.to], e.at.x, e.at.y, WALKER_FEET), `exit ${e.id} arrives somewhere standable`);
    assert.equal(exitAt(AREAS[e.to], e.at.x, e.at.y), null, `exit ${e.id} does not arrive on another exit`);
  }
}

// the town
assert.ok(!canStand(town, 38 * TILE, 22 * TILE, WALKER_FEET), 'the pond is not walkable');
assert.ok(!canStand(town, -5, 100, WALKER_FEET) && !canStand(town, 100, areaH(town) + 5, WALKER_FEET), 'the map edge blocks');
assert.ok(blocksShot(town, -1, 50) && !blocksShot(town, 38 * TILE, 22 * TILE), 'the edge stops a shot, water does not');
for (const v of VILLAGERS) for (const spot of v.route) {
  assert.ok(canStand(AREAS[v.area], spot.x, spot.y, WALKER_FEET), `${v.id} can stand at every point of their route`);
}

// a small made-up area: actors block each other, the dead do not, and movement slides
const yard = newArea('yard', 10, 10);
paint(yard, 'water', 6, 0, 10, 10);
yard.props.push({ id: 'crate', sprite: '', x: 96, y: 160, w: 32, h: 32, foot: { x: 16, y: 30 }, solid: { halfW: 16, up: 16, down: 0 } });
const walker = newActor({ id: 'a', kind: 'villager', team: 'town', x: 64, y: 64, maxHp: 10 });
const other = newActor({ id: 'b', kind: 'monster', team: 'wild', x: 100, y: 64, maxHp: 10 });
assert.ok(!canStand(yard, 96, 64, walker.feet, [walker, other], walker), 'another actor is in the way');
assert.ok(canStand(yard, 64, 64, walker.feet, [walker, other], walker), 'an actor does not block itself');
assert.equal(actorAt([walker, other], 101, 65, 3), other);
assert.equal(actorAt([walker, other], 101, 65, 3, 'b'), null);
other.hp = 0;
assert.ok(canStand(yard, 96, 64, walker.feet, [walker, other], walker), 'the dead do not block');
assert.equal(actorAt([walker, other], 101, 65, 3), null);
assert.ok(!canStand(yard, 7 * TILE, 64, walker.feet), 'water blocks');
// pushing down-right into the crate's top edge: x keeps moving, y stops
walker.x = 90; walker.y = 139;
assert.ok(moveActor(yard, [walker], walker, 2, 2));
assert.deepEqual([walker.x, walker.y], [92, 139]);

// exits are strips of ground
yard.exits.push({ id: 'gate', x0: 0, y0: 288, x1: 64, y1: 320, to: 'town', at: { x: 400, y: 400 } });
assert.equal(exitAt(yard, 32, 300)?.id, 'gate');
assert.equal(exitAt(yard, 70, 300), null);

// every exit has a way back: the area it leads to has an exit that returns
for (const area of Object.values(AREAS)) for (const e of area.exits) {
  assert.ok(AREAS[e.to].exits.some(back => back.to === area.id), `${area.id} can be reached again from ${e.to}`);
}

/** Every spot (on an 8px grid) a walker can get to from the area's start, as "x,y" keys. */
function reachable(area: Area): Set<string> {
  const key = (x: number, y: number): string => `${x},${y}`, snap = (v: number): number => Math.round(v / 8) * 8;
  const first = { x: snap(area.start.x), y: snap(area.start.y) };
  const seen = new Set([key(first.x, first.y)]), todo = [first];
  while (todo.length) {
    const p = todo.pop()!;
    for (const [dx, dy] of [[8, 0], [-8, 0], [0, 8], [0, -8]]) {
      const q = { x: p.x + dx, y: p.y + dy };
      if (seen.has(key(q.x, q.y)) || !canStand(area, q.x, q.y, WALKER_FEET)) continue;
      seen.add(key(q.x, q.y)); todo.push(q);
    }
  }
  return seen;
}
/** Can a walker get from the area's start to within a step or two of (x, y)? */
const reaches = (seen: Set<string>, x: number, y: number): boolean =>
  [-8, 0, 8].some(dx => [-8, 0, 8].some(dy => seen.has(`${Math.round(x / 8) * 8 + dx},${Math.round(y / 8) * 8 + dy}`)));

// nothing is walled in: from where an area starts him a walker can get to every exit, every arrival, every spawn,
// every usable prop and every point of every villager's day
for (const area of Object.values(AREAS)) {
  const seen = reachable(area);
  for (const e of area.exits) assert.ok(reaches(seen, (e.x0 + e.x1) / 2, (e.y0 + e.y1) / 2), `${area.id}: exit ${e.id} can be walked to`);
  for (const other of Object.values(AREAS)) for (const e of other.exits) {
    if (e.to === area.id) assert.ok(reaches(seen, e.at.x, e.at.y), `${area.id}: the arrival from ${other.id} is not walled in`);
  }
  for (const s of area.spawns) assert.ok(reaches(seen, s.x, s.y), `${area.id}: spawn ${s.id} is not walled in`);
  for (const p of area.props) if (p.use) {
    const down = p.solid?.down ?? 0;
    assert.ok([10, 14, 18].some(d => reaches(seen, p.x, p.y + down + d)), `${area.id}: ${p.id} can be walked up to from below`);
  }
  for (const v of VILLAGERS) if (v.area === area.id) for (const spot of v.route) assert.ok(reaches(seen, spot.x, spot.y), `${v.id}'s route can be walked to`);
}

// the buildings: each is far bigger than the people who use it, blocks the ground under its walls, and leaves the
// spot at its door free with the wall right behind it
const building = (area: Area, id: string) => area.props.find(p => p.id === id)!;
for (const [id, door] of Object.entries({ inn: DOORS.inn, cottage: DOORS.cottage, smithy: DOORS.smithy, farmhouse: DOORS.farmhouse })) {
  const b = building(town, id);
  assert.ok(b.w >= 5 * TILE && b.h >= 4.5 * TILE, `${id} is at least five tiles wide and four and a half tall`);
  assert.ok(canStand(town, door.x, door.y, WALKER_FEET), `${id}: the door spot is free`);
  assert.equal(propAt(town, door.x, door.y - 12), b, `${id}: its wall is right behind the door spot`);
  assert.ok(Math.abs(door.x - b.x) < b.solid!.halfW, `${id}: the door is in its front wall`);
}
assert.ok(canStand(town, DOORS.anvil.x, DOORS.anvil.y, WALKER_FEET), 'there is room to stand at the anvil');

// the tower stands on its own hill, not in the town
assert.equal(AREAS.hill, hill);
assert.ok(!town.props.some(p => p.use === 'tower-door') && building(hill, 'tower').use === 'tower-door');
assert.ok(building(hill, 'tower').h >= 9 * TILE, 'the tower is at least nine tiles tall');
assert.ok(canStand(hill, TOWER_DOOR.x, TOWER_DOOR.y, WALKER_FEET) && propAt(hill, TOWER_DOOR.x, TOWER_DOOR.y - 12) === building(hill, 'tower'));
// walking west along the lane leads up the hill, the door there can be used, and the path leads back
{
  const w = newWorld(3);
  let events = play(w, 'tp 3 9; walk w 80');
  assert.deepEqual(eventsOf(events, 'area-changed'), [{ type: 'area-changed', from: 'town', to: 'hill' }]);
  assert.ok(w.mage.area === 'hill' && w.mage.dir === 'west' && exitAt(hill, w.mage.x, w.mage.y) === null);
  assert.equal(w.areas.hill.actors.length, 0, 'nobody lives or spawns on the hill');
  w.mage.x = TOWER_DOOR.x; w.mage.y = TOWER_DOOR.y;
  events = play(w, 'face n; interact');
  assert.deepEqual(events, [{ type: 'interact', target: { kind: 'prop', id: 'tower' }, use: 'tower-door' }]);
  events = play(w, 'tp 29 16; walk e 120');
  assert.deepEqual(eventsOf(events, 'area-changed'), [{ type: 'area-changed', from: 'hill', to: 'town' }]);
  assert.deepEqual([w.mage.area, w.mage.dir], ['town', 'east']);
}

// the important buildings each have the standard sign beside them: the same post and board, a different icon
for (const [area, kind, b] of [[town, 'inn', 'inn'], [town, 'smithy', 'smithy'], [town, 'store', 'stall'], [hill, 'tower', 'tower']] as const) {
  const sign = area.props.find(p => p.id === `sign-${kind}`), at = building(area, b);
  assert.ok(sign, `${b} has a sign`);
  assert.deepEqual([sign.w, sign.h, sign.foot, sign.solid], [39, 59, { x: 7, y: 57 }, { halfW: 3, up: 3, down: 1 }], `${kind}: the standard sign`);
  assert.ok(Math.abs(sign.x - at.x) < at.w && Math.abs(sign.y - at.y) < 2 * TILE && sign.y > at.y, `${kind}: the sign stands in front of its building`);
}
assert.ok(!town.props.some(p => p.id.startsWith('sign-') && p.y > 15 * TILE), 'homes have no sign');

console.log('area ok');
