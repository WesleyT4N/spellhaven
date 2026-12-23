// The forest and gathering: the road between the two areas, picking a spot and waiting for it to grow back, what
// the bag remembers of a trip, and the bag screen.
import assert from 'node:assert/strict';
import { asciiMap, describe } from '../src/dev/ascii';
import { play } from '../src/dev/script';
import { WALKER_FEET } from '../src/game/actors';
import { areaH, areaW, canStand, exitAt, TILE, type Area } from '../src/game/area';
import { AREAS, areaOf } from '../src/game/areas';
import { forest } from '../src/game/areas/forest';
import { town } from '../src/game/areas/town';
import { countItem, HOME, removeItem } from '../src/game/bag';
import { ripe, ripeOn } from '../src/game/gather';
import { PLANTS, plantRow } from '../src/game/data/plants';
import { eventsOf } from '../src/game/events';
import { newWorld } from '../src/game/world';
import { stateIn } from '../src/game/here';
import { NO_UI } from '../src/scenes/controls';
import { BAG_COLS, BAG_ROWS, BagOverlay, bagStacks, wrap } from '../src/scenes/overlays/bag';
import { must } from '../src/must';
import { jsonCopy } from './helpers/json';

// the forest is one map about as big as the town (decided), and both are in the area list
assert.ok(forest.cols * forest.rows >= town.cols * town.rows * 0.7 && forest.cols * forest.rows <= town.cols * town.rows * 1.3);
assert.equal(AREAS.forest, forest);
assert.equal(HOME, 'town');

/** Every point a walker can get to from where the area starts him, on an 8px grid. */
function reachable(area: Area): Set<string> {
  const G = 8, seen = new Set<string>(), key = (x: number, y: number): string => `${x},${y}`;
  const start = { x: Math.round(area.start.x / G) * G, y: Math.round(area.start.y / G) * G };
  const todo = [start];
  seen.add(key(start.x, start.y));
  while (todo.length) {
    const p = must(todo.pop(), 'todo.pop()');
    for (const [dx, dy] of [[G, 0], [-G, 0], [0, G], [0, -G]] as const) {
      const x = p.x + dx, y = p.y + dy;
      if (x < 0 || y < 0 || x > areaW(area) || y > areaH(area) || seen.has(key(x, y)) || !canStand(area, x, y, WALKER_FEET)) continue;
      seen.add(key(x, y));
      todo.push({ x, y });
    }
  }
  return seen;
}
/** Is there a reachable grid point within `r` pixels of (x, y)? */
const near = (seen: Set<string>, x: number, y: number, r: number): boolean => {
  for (let gx = Math.floor((x - r) / 8) * 8; gx <= x + r; gx += 8) for (let gy = Math.floor((y - r) / 8) * 8; gy <= y + r; gy += 8) {
    if (Math.hypot(gx - x, gy - y) <= r && seen.has(`${gx},${gy}`)) return true;
  }
  return false;
};

// In every area, the mage can walk to every exit, every spawn point and everything he can use. Trees are thick in
// the forest, so this is what says none of them walls anything in.
for (const area of Object.values(AREAS)) {
  const seen = reachable(area);
  for (const e of area.exits) assert.ok(near(seen, (e.x0 + e.x1) / 2, (e.y0 + e.y1) / 2, 12), `${area.id}: exit ${e.id} can be walked to`);
  for (const s of area.spawns) assert.ok(near(seen, s.x, s.y, 8), `${area.id}: spawn ${s.id} can be walked to`);
  for (const p of area.props) if (p.use) assert.ok(near(seen, p.x, p.y + (p.solid?.down ?? 0), 24), `${area.id}: ${p.id} can be walked up to`);
  for (const p of area.props) if (p.plant) {
    assert.ok(PLANTS.some(r => r.id === p.plant), `${area.id}: ${p.id} names a plant in the table`);
    assert.equal(p.use, 'gather');
    assert.equal(p.solid, undefined, 'gathering spots are walked over');
  }
  // gathering spots are far enough apart that the interact key cannot mean two at once
  const spots = area.props.filter(p => p.plant);
  for (const a of spots) for (const b of spots) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 40, `${a.id} and ${b.id} are apart`);
}
assert.ok(forest.props.filter(p => p.plant === 'herb-patch').length >= 6 && forest.props.filter(p => p.plant === 'shroom-ring').length >= 6);
// exits come in pairs: walking back through where he arrived leads to where he left
for (const area of Object.values(AREAS)) for (const e of area.exits) if (e.id !== 'camp-out') { // (the old stair leads to the camp once it is open: tests/descent.ts)
  assert.ok(areaOf(e.to).exits.some(back => back.to === area.id), `${area.id}: ${e.id} has a way back`);
}

// walking east along the town's road leads into the forest, and west along the path leads back
let w = newWorld(4);
let events = play(w, 'tp 45 12; walk e 100');
assert.deepEqual(eventsOf(events, 'area-changed'), [{ type: 'area-changed', from: 'town', to: 'forest' }]);
assert.ok(w.mage.area === 'forest' && w.mage.dir === 'east' && exitAt(forest, w.mage.x, w.mage.y) === null);
assert.equal(stateIn(w, 'forest').actors.filter(a => a.kind === 'monster').length, forest.spawns.length, 'the forest monsters are waiting');
events = play(w, 'walk w 200');
assert.deepEqual(eventsOf(events, 'area-changed'), [{ type: 'area-changed', from: 'forest', to: 'town' }]);
assert.deepEqual([w.mage.area, w.mage.dir], ['town', 'west']);
assert.ok(w.mage.x < 47 * TILE);
// ... and he can walk the whole way from the square by following the road round its bend
w = newWorld(4);
play(w, 'tp 31 14; walk e 110; walk ne 60; walk e 600');
assert.equal(w.mage.area, 'forest', 'the road from the square reaches the forest');

// gathering: interact with a ripe spot and its item pops out onto the ground beside him, then flies into the bag
w = newWorld(4);
play(w, 'area forest');
const herb1 = must(forest.props.find(p => p.id === 'herb-1'), "forest.props.find(p => p.id === 'herb-1')");
assert.ok(ripe(w, 'forest', herb1) && ripeOn(w, 'forest', herb1) === null);
events = play(w, 'tp 7 10.7; face n; interact');
assert.equal(countItem(w.bag, 'herb'), 0, 'not in the bag yet: it is on its way to the ground');
assert.ok(w.drops.list.length >= 1 && w.drops.list.every(d => d.item === 'herb'));
events.push(...play(w, 'wait 90'));
assert.equal(w.drops.list.length, 0, 'he stood beside it, so it all came to him');
const got = eventsOf(events, 'gathered');
assert.equal(got.length, 1);
assert.deepEqual({ ...got[0], count: 0 }, { type: 'gathered', prop: 'herb-1', plant: 'herb-patch', item: 'herb', count: 0, x: herb1.x, y: herb1.y });
const herbRow = plantRow('herb-patch');
assert.ok(must(got[0], 'got[0]').count >= herbRow.min && must(got[0], 'got[0]').count <= herbRow.max);
assert.equal(countItem(w.bag, 'herb'), must(got[0], 'got[0]').count);
assert.deepEqual(w.bag.trip, { herb: must(got[0], 'got[0]').count });
assert.equal(eventsOf(events, 'granted').reduce((n, e) => n + (e.reward.items?.[0]?.count ?? 0), 0), must(got[0], 'got[0]').count, 'each piece pays out through grant');
assert.deepEqual(eventsOf(events, 'interact').map(e => e.use), ['gather']);
assert.ok(asciiMap(w).includes(',') && describe(w).includes(`herb ${must(got[0], 'got[0]').count}`));

// a picked spot gives nothing more until its days have passed
assert.ok(!ripe(w, 'forest', herb1));
assert.equal(ripeOn(w, 'forest', herb1), 1 + herbRow.regrowDays);
assert.deepEqual(eventsOf(play(w, 'interact; wait 30; interact'), 'gathered'), []);
assert.deepEqual(eventsOf(play(w, `day ${herbRow.regrowDays - 1}; interact`), 'gathered'), [], 'a day early is too early');
events = play(w, 'day 1; interact');
assert.equal(eventsOf(events, 'gathered').length, 1, 'it grew back');
assert.equal(ripeOn(w, 'forest', herb1), w.time.day + herbRow.regrowDays);
// other spots are not touched by picking this one, and he cannot gather mid-cast or from too far away
assert.ok(forest.props.filter(p => p.plant && p.id !== 'herb-1').every(p => ripe(w, 'forest', p)));
assert.deepEqual(eventsOf(play(w, 'tp 9.5 15.2; face n; rune 1; cast; interact; wait 40'), 'gathered'), []);
assert.deepEqual(eventsOf(play(w, 'tp 9.5 17; face n; interact'), 'gathered'), []);
assert.equal(eventsOf(play(w, 'tp 9.5 15.2; face n; interact; wait 90'), 'gathered').length, 1);
// a spot right behind him is picked without turning to it first, and he turns to face it; one a step further is not
events = play(w, 'tp 14 9; face n; interact; wait 90');
assert.deepEqual(eventsOf(events, 'gathered').map(e => e.prop), ['herb-3']);
assert.equal(w.mage.dir, 'south');
assert.deepEqual(eventsOf(play(w, 'day 2; tp 14 8.4; face n; interact'), 'gathered'), []);
assert.equal(w.mage.dir, 'north');
// a redcap
events = play(w, 'tp 18.5 21.7; face n; interact; wait 90');
assert.deepEqual(eventsOf(events, 'gathered').map(e => [e.item, e.count]), [['shroom', 1]]);

// the trip: what was gathered since leaving home. Taking items out shrinks it, and coming home clears it
const herbs = countItem(w.bag, 'herb');
assert.deepEqual(w.bag.trip, { herb: herbs, shroom: 1 });
assert.ok(removeItem(w.bag, 'herb', herbs - 1));
assert.deepEqual(w.bag.trip, { herb: 1, shroom: 1 });
assert.ok(removeItem(w.bag, 'shroom'));
assert.deepEqual(w.bag.trip, { herb: 1 });
play(w, 'tp 2 11.5; walk w 80');
assert.equal(w.mage.area, 'town');
play(w, 'wait 1');
assert.deepEqual(w.bag.trip, {});
assert.equal(countItem(w.bag, 'herb'), 1, 'the items themselves come home');

// a save holds which spots are picked: the loaded copy agrees about every spot and plays on the same
w = newWorld(9);
play(w, 'area forest; tp 7 10.7; face n; interact; day 1; tp 14 10.2; interact');
const loaded = jsonCopy(w);
for (const p of forest.props) assert.equal(ripe(loaded, 'forest', p), ripe(w, 'forest', p));
const rest = 'day 1; tp 7 10.7; interact; tp 14 10.2; interact; tp 21.5 5.2; interact';
assert.deepEqual(play(loaded, rest), play(w, rest));
assert.deepEqual(loaded, w);

// the bag screen: stacks in item-table order, arrows move the choice inside the grid, Esc closes
w = newWorld();
w.bag.items = { shroom: 2, herb: 5 };
assert.deepEqual(bagStacks(w).map(s => [s.row.id, s.count]), [['herb', 5], ['shroom', 2]]);
const screen = new BagOverlay(w);
screen.update({ ...NO_UI, left: true });
screen.update({ ...NO_UI, up: true });
assert.equal(screen.selected, 0, 'it stops at the edge');
screen.update({ ...NO_UI, right: true });
screen.update({ ...NO_UI, down: true });
assert.equal(screen.selected, BAG_COLS + 1);
for (let i = 0; i < 10; i++) screen.update({ ...NO_UI, down: true, right: true });
assert.equal(screen.selected, BAG_COLS * BAG_ROWS - 1);
assert.equal(screen.update(NO_UI), undefined);
assert.equal(screen.update({ ...NO_UI, cancel: true }), 'close');
assert.equal(screen.update({ ...NO_UI, tap: { x: 1, y: 1 } }), 'close', 'a tap outside closes it');
assert.deepEqual(wrap('one two three four', 9, s => s.length), ['one two', 'three', 'four']);
assert.deepEqual(wrap('', 9, s => s.length), []);

console.log('forest ok');
