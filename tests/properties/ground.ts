// The ground underfoot: where a walker can stand, moving over it, ledges, walking between areas, and the pictures a tile is drawn from.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { describe } from '../../src/dev/ascii';
import { dirOf, newActor, vecOf, WALKER_FEET } from '../../src/game/actors';
import { areaH, areaW, canStand, exitAt, HEAD_ROOM, moveActor, newArea, propAt, shotPropAt, terrainAtPx, TERRAINS, TILE } from '../../src/game/area';
import { groundLayers, LAYER_ORDER } from '../../src/game/ground';
import { heightAt, pointsAcross, RISE, STEEP, steepAt } from '../../src/game/height';
import { AREAS, areaOf } from '../../src/game/areas';
import { ease, shape, sinkWater } from '../../src/game/areas/shaping';
import { town } from '../../src/game/areas/town';
import { countItem } from '../../src/game/bag';
import { STEP_HZ } from '../../src/game/clock';
import { eventsOf } from '../../src/game/events';
import { MAX_STEP_DIST, WALK_SPEED } from '../../src/game/mage';
import { CROSS_STEPS, crossSteps } from '../../src/game/crossing';
import { newWorld, stepWorld } from '../../src/game/world';
import { actorsHere, areaHere } from '../../src/game/here';
import { must } from '../../src/must';
import { axis, check, seed, session, standable } from './kit';

check('anywhere a walker can stand is on the map, out of the water and clear of every solid prop', standable, p => {
  assert.ok(p.x >= 0 && p.y >= 0 && p.x <= areaW(town) && p.y <= areaH(town));
  assert.notEqual(terrainAtPx(town, p.x, p.y), 'water');
  assert.equal(propAt(town, p.x, p.y), null);
});

check('standing looks only at the props near a point, and says the same as checking every solid prop of the area',
  fc.tuple(fc.constantFrom(...Object.values(AREAS)), fc.nat(), fc.double({ min: -1, max: 1, noNaN: true }), fc.double({ min: -1, max: 1, noNaN: true }),
    fc.record({ halfW: fc.integer({ min: 1, max: 24 }), halfD: fc.integer({ min: 1, max: 16 }) })), ([a, pick, fx, fy, feet]) => {
    // a row of points across a solid prop's blocked ground and just past its sides, where the feet may straddle two strips
    const solids = a.props.filter(p => p.solid), p = must(solids[pick % solids.length], 'a solid prop');
    const s = must(p.solid, 'its box');
    const y = p.y + (fy < 0 ? fy * (s.up + feet.halfD + 2) : fy * (s.down + feet.halfD + 2)), reach = s.halfW + feet.halfW + 2;
    for (let x = p.x - reach + fx; x <= p.x + reach; x++) {
      const plain = !(x < feet.halfW || y < HEAD_ROOM || x > areaW(a) - feet.halfW || y > areaH(a) - feet.halfD) && !['water', 'rock'].includes(terrainAtPx(a, x, y)) && !steepAt(a, x, y) &&
        a.props.every(q => !q.solid || !(Math.abs(x - q.x) < q.solid.halfW + feet.halfW && y + feet.halfD > q.y - q.solid.up && y - feet.halfD < q.y + q.solid.down));
      assert.equal(canStand(a, x, y, feet), plain, `${a.id} at (${x}, ${y}) by ${p.id}`);
    }
  });

check('a spell lands on a prop wherever its ground is blocked, and a hit box never blocks walking',
  fc.record({ x: fc.double({ min: 0, max: areaW(town), noNaN: true }), y: fc.double({ min: 0, max: areaH(town), noNaN: true }) }), p => {
    const solid = propAt(town, p.x, p.y), hit = shotPropAt(town, p.x, p.y);
    if (solid) assert.ok(hit, 'a shot stops at least where a walker does');
    // over ground no prop blocks, only a prop given a `hit` box catches a shot
    if (hit && !solid) assert.ok(hit.hit, `${hit.id} catches a shot there through its hit box`);
  });

check('a move never goes further than asked, and never ends somewhere unstandable',
  fc.tuple(standable, fc.double({ min: -8, max: 8, noNaN: true }), fc.double({ min: -8, max: 8, noNaN: true })), ([p, dx, dy]) => {
    const a = newActor({ id: 'a', kind: 'villager', team: 'town', x: p.x, y: p.y, maxHp: 1 });
    const moved = moveActor(town, [a], a, dx, dy);
    assert.ok(canStand(town, a.x, a.y, a.feet));
    assert.ok((a.x === p.x || a.x === p.x + dx) && (a.y === p.y || a.y === p.y + dy), 'each axis moves all the way or not at all');
    // compared field by field: fast-check sometimes hands over an object with no prototype, which deepEqual tells apart
    if (!moved) assert.deepEqual([a.x, a.y], [p.x, p.y]);
  });

const hillPoint = fc.record({ x: fc.integer({ min: 0, max: areaW(areaOf('hill')) }), y: fc.integer({ min: 0, max: areaH(areaOf('hill')) }) }).filter(p => canStand(areaOf('hill'), p.x, p.y, WALKER_FEET));
check('nobody gets over the face of a ledge, however fast he goes', fc.tuple(hillPoint, fc.array(fc.tuple(axis, axis, fc.integer({ min: 1, max: 40 }), fc.constantFrom(WALK_SPEED / STEP_HZ, MAX_STEP_DIST)), { maxLength: 30 })), ([p, legs]) => {
  const hill = areaOf('hill'), a = newActor({ id: 'a', kind: 'villager', team: 'town', x: p.x, y: p.y, maxHp: 1 });
  for (const [dx, dy, steps, speed] of legs) for (let i = 0; i < steps; i++) {
    const was = { x: a.x, y: a.y }, high = heightAt(hill, a.x, a.y);
    moveActor(hill, [a], a, dx * speed, dy * speed);
    for (let t = 0; t <= 1; t += 0.25) assert.ok(!steepAt(hill, a.x, was.y + (a.y - was.y) * t) && !steepAt(hill, was.x + (a.x - was.x) * t, was.y), `over a ledge at ${a.x},${a.y}`);
    assert.ok(Math.abs(heightAt(hill, a.x, a.y) - high) <= 2.2 * STEEP * (Math.abs(a.x - was.x) + Math.abs(a.y - was.y)), 'and his height goes on without a jump');
  }
});

check('two actors never end up standing in each other', fc.tuple(standable, standable, fc.array(fc.tuple(axis, axis), { maxLength: 200 })), ([p, q, steps]) => {
  const a = newActor({ id: 'a', kind: 'villager', team: 'town', x: p.x, y: p.y, maxHp: 1 });
  const b = newActor({ id: 'b', kind: 'villager', team: 'town', x: q.x, y: q.y, maxHp: 1 });
  fc.pre(canStand(town, a.x, a.y, a.feet, [b]));
  // a walks toward b with some random steps mixed in
  for (const [rx, ry] of steps) {
    moveActor(town, [a, b], a, (Math.sign(b.x - a.x) + rx) * 1.6, (Math.sign(b.y - a.y) + ry) * 1.6);
    assert.ok(Math.abs(a.x - b.x) >= a.feet.halfW + b.feet.halfW || Math.abs(a.y - b.y) >= a.feet.halfD + b.feet.halfD);
  }
});

check('a facing and its vector agree', fc.tuple(axis, axis), ([x, y]) => {
  const d = dirOf(x, y);
  if (!x && !y) { assert.equal(d, null); return; }
  const v = vecOf(must(d, 'd'));
  assert.ok(Math.abs(Math.hypot(v.x, v.y) - 1) < 1e-12, 'unit length');
  assert.deepEqual([Math.sign(v.x), Math.sign(v.y)], [x, y]);
});

/** Every way into an area: the spot each exit arrives at, and where the area starts him. */
const doorways = Object.values(AREAS).flatMap(a => [{ area: a.id, ...a.start }, ...a.exits.map(e => ({ area: e.to, x: e.at.x, y: e.at.y }))]);
check('walking between areas, he always arrives somewhere he can stand and nothing follows him',
  fc.tuple(seed, fc.constantFrom(...doorways), session), ([s, door, steps]) => {
    const w = newWorld(s);
    w.mage.area = door.area; w.mage.x = door.x; w.mage.y = door.y;
    for (const i of steps) {
      const from = w.mage.area, crossing = w.crossing;
      const events = stepWorld(w, i);
      const moved = eventsOf(events, 'area-changed');
      // he only ever changes area on the last step of a crossing, CROSS_STEPS steps after stepping onto the exit or off the last of its stairs
      const exit = exitAt(areaHere(w), w.mage.x, w.mage.y);
      assert.ok(w.crossing >= 0 && w.crossing <= (exit ? crossSteps(exit) : 0));
      assert.equal(moved.length, crossing === 1 ? 1 : 0, 'he arrives as the crossing ends, and only then');
      assert.equal(eventsOf(events, 'area-leaving').length, crossing !== CROSS_STEPS && w.crossing === CROSS_STEPS ? 1 : 0, 'the closing of the screen starts with its event');
      assert.ok(AREAS[w.mage.area], 'he is in an area that exists');
      assert.ok(canStand(areaHere(w), w.mage.x, w.mage.y, w.mage.feet, actorsHere(w), w.mage), `standing in something: ${describe(w)}`);
      if (w.mage.area === from) assert.equal(moved.length, 0);
      else {
        assert.deepEqual(moved, [{ type: 'area-changed', from, to: w.mage.area }], 'one change, reported once');
        assert.equal(w.spells.shots.length, 0, 'shots do not follow');
        assert.equal(exitAt(areaHere(w), w.mage.x, w.mage.y), null, 'he does not arrive on an exit');
      }
      // what the bag remembers of the trip is never more than it holds
      for (const [item, n] of Object.entries(w.bag.trip)) assert.ok(n > 0 && n <= countItem(w.bag, item));
    }
  });

// Ground: whatever terrains meet at a tile's corners, it has pictures to draw. The bottom one leaves no gap (a
// fill tile, or a terrain blended with grass), only the terrains with a cut-out sheet are laid over another, and
// the top layer is the highest-ranked terrain present.
check('any mix of terrains at a tile draws', fc.array(fc.constantFrom(...TERRAINS), { minLength: 4, maxLength: 4 }), c => {
  const a = newArea('mix', 1, 1);
  c.forEach((t, i) => { a.corners[i] = TERRAINS.indexOf(t); });
  const layers = groundLayers(a, 0, 0);
  // the mine's walls: a tile of only stone and cave rock, with some rock, is one cell of cave.png. Cave rock meets
  // nothing else in a real area, and where it does it is left out like grass
  if (c.includes('rock') && c.every(t => t === 'rock' || t === 'stone')) {
    assert.deepEqual(layers.map(l => l.sheet), ['tiles/cave.png']);
    return;
  }
  const kinds = new Set<string>(c.filter(t => t !== 'grass' && t !== 'rock'));
  assert.ok(layers.length >= 1 && layers.length <= Math.max(1, kinds.size));
  assert.doesNotMatch(must(layers[0], 'layers[0]').sheet, /-over/);
  for (const l of layers.slice(1)) assert.match(l.sheet, /^tiles\/(sand|dirt|cobble|water)-over\.png$/);
  // sand and water alone are the shore, which has one sheet of its own; anything else ends with its top terrain
  const shore = kinds.size === 2 && kinds.has('sand') && kinds.has('water') && c.every(t => t === 'sand' || t === 'water');
  assert.equal(layers.some(l => l.sheet === 'tiles/shore.png'), shore);
  if (shore) assert.equal(layers.length, 1);
  const top = [...LAYER_ORDER].reverse().find(t => kinds.has(t)) ?? 'grass';
  if (!shore) assert.ok(must(layers[layers.length - 1], 'layers[layers.length - 1]').sheet.startsWith(`tiles/${top}`), `${c.join(',')} ends with ${must(layers[layers.length - 1], 'layers[layers.length - 1]').sheet}`);
  assert.deepEqual(groundLayers(a, 0, 0), layers);
});

check('ground near water is brought down by its nearest wet corner, as if every one on the map were measured',
  fc.tuple(fc.array(fc.nat(13 * 11 - 1), { maxLength: 12 }), fc.constantFrom(0.4, 1, 1.5, 2.6, 4.2)), ([wet, run]) => {
    const a = newArea('shore', 12, 10), across = pointsAcross(a);
    shape(a, (x, y) => 20 + x * 3 + y);
    const before = Float32Array.from(must(a.heights, 'its heights'));
    sinkWater(a, run, wet);
    must(a.heights, 'its heights').forEach((h, k) => {
      const x = k % across * RISE / TILE, y = Math.floor(k / across) * RISE / TILE;
      const near = Math.min(...wet.map(c => Math.hypot(x - c % 13, y - Math.floor(c / 13))));
      assert.equal(h, Math.fround((before[k] ?? 0) * ease((near - 0.8) / run)));
    });
  });
