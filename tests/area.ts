// Areas: the town's tiles all have art, and standing, blocking, moving and exits work on any area.
import assert from 'node:assert/strict';
import { newActor, WALKER_FEET } from '../src/game/actors';
import { actorAt, areaH, blocksShot, canStand, cornerAt, exitAt, moveActor, newArea, paint, propAt, tileAt, TILE } from '../src/game/area';
import { AREAS } from '../src/game/areas';
import { town } from '../src/game/areas/town';
import { VILLAGERS } from '../src/game/data/villagers';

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
assert.ok(!canStand(town, 31.5 * TILE, 19.5 * TILE, WALKER_FEET), 'the pond is not walkable');
assert.ok(!canStand(town, -5, 100, WALKER_FEET) && !canStand(town, 100, areaH(town) + 5, WALKER_FEET), 'the map edge blocks');
assert.ok(blocksShot(town, -1, 50) && !blocksShot(town, 31.5 * TILE, 19.5 * TILE), 'the edge stops a shot, water does not');
for (const v of VILLAGERS) for (const spot of [v.day, v.evening]) {
  assert.ok(canStand(AREAS[v.area], spot.x, spot.y, WALKER_FEET), `${v.id} can stand at both daily spots`);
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

console.log('area ok');
