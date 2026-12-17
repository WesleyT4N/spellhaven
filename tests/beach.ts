// The beach: the road between it and the town, its sand and shore, what is gathered there, and that it is safe.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { asciiMap } from '../src/dev/ascii';
import { WALKER_FEET } from '../src/game/actors';
import { canStand, exitAt, terrainAtPx, TILE } from '../src/game/area';
import { AREAS } from '../src/game/areas';
import { beach } from '../src/game/areas/beach';
import { town } from '../src/game/areas/town';
import { countItem } from '../src/game/bag';
import { itemRow } from '../src/game/data/items';
import { plantRow } from '../src/game/data/plants';
import { ARRIVE_AT } from '../src/game/data/story';
import { GATES } from '../src/game/data/waves';
import { eventsOf } from '../src/game/events';
import { decalAt, groundLayers, shoreCell, tileCorners, waveLayer, WAVES } from '../src/game/ground';
import { loadSave, saveText } from '../src/game/save';
import { newWorld } from '../src/game/world';
import { stateIn } from '../src/game/here';
import { must } from '../src/must';
import { obj, parseObj } from './helpers/json';

assert.equal(AREAS.beach, beach);

// walking off the bottom of the town's south road leads to the beach, and back up the road leads home
let w = newWorld(4);
let events = play(w, 'tp 24 26.5; walk s 100');
assert.deepEqual(eventsOf(events, 'area-changed'), [{ type: 'area-changed', from: 'town', to: 'beach' }]);
assert.ok(w.mage.area === 'beach' && w.mage.dir === 'south' && exitAt(beach, w.mage.x, w.mage.y) === null);
// Shell Crabs live there: one at each spawn point, on sand it can stand on, away from where he walks in, back each morning
assert.ok(beach.spawns.length >= 3 && beach.spawns.every(s => s.monster === 'shell-crab' && s.returns === true));
assert.deepEqual(stateIn(w, 'beach').actors.map(a => a.row), beach.spawns.map(() => 'shell-crab'));
for (const s of beach.spawns) {
  assert.equal(terrainAtPx(beach, s.x, s.y), 'sand', s.id);
  assert.ok(canStand(beach, s.x, s.y, WALKER_FEET) && Math.hypot(s.x - beach.start.x, s.y - beach.start.y) > 200, s.id);
}
events = play(w, 'walk n 200');
assert.deepEqual(eventsOf(events, 'area-changed'), [{ type: 'area-changed', from: 'beach', to: 'town' }]);
assert.deepEqual([w.mage.area, w.mage.dir], ['town', 'north']);
// ... and he can walk the whole way from the square down the south road
w = newWorld(4);
play(w, 'tp 24 17.5; walk s 700');
assert.equal(w.mage.area, 'beach', 'the south road reaches the beach');
// the way out is below where the story walks the mage in and where the night's monsters come in, so neither is on it
const out = must(town.exits.find(e => e.id === 'to-beach'), "town.exits.find(e => e.id === 'to-beach')");
assert.equal(exitAt(town, ARRIVE_AT.x, ARRIVE_AT.y), null);
assert.equal(exitAt(town, must(GATES.south, 'GATES.south').x, must(GATES.south, 'GATES.south').y), null);
assert.ok(out.y0 > ARRIVE_AT.y && out.y0 > must(GATES.south, 'GATES.south').y);

// the ground: sand to walk on, the sea along the bottom, and the shore drawn from its own sheet
assert.equal(terrainAtPx(beach, 10 * TILE, 11 * TILE), 'sand');
assert.ok(canStand(beach, 10 * TILE, 11 * TILE, WALKER_FEET) && !canStand(beach, 20 * TILE, 21 * TILE, WALKER_FEET), 'sand is walked on, the sea is not');
let shore = 0, lilies = 0;
for (let ty = 0; ty < beach.rows; ty++) for (let tx = 0; tx < beach.cols; tx++) {
  const c = tileCorners(beach, tx, ty), layers = groundLayers(beach, tx, ty);
  const meets = c.includes('sand') && c.includes('water') && c.every(t => t === 'sand' || t === 'water');
  assert.equal(layers.some(l => l.sheet === 'tiles/shore.png'), meets, `tile ${tx},${ty}`);
  if (meets) {
    shore++;
    // the cell counts the water corners: NW 1, NE 2, SW 4, SE 8
    const wet = c.reduce((m, t, n) => m | (t === 'water' ? 1 << n : 0), 0);
    assert.deepEqual(layers, [{ sheet: 'tiles/shore.png', sx: (wet % 4) * TILE, sy: Math.floor(wet / 4) * TILE }]);
  }
  if (decalAt(beach, tx, ty)?.sprite === 'decals/lilypad.png') lilies++;
}
assert.ok(shore >= 30, 'there is a long shoreline');
// the waves: every shore tile, and no other, has a cell of the wave sheet for each moment, the same cell of a later
// atlas, and the loop comes round
for (let ty = 0; ty < beach.rows; ty++) for (let tx = 0; tx < beach.cols; tx++) {
  const wet = shoreCell(beach, tx, ty), l = waveLayer(beach, tx, ty, 0);
  assert.equal(l === null, wet === null);
  if (wet === null || !l) continue;
  assert.deepEqual(l, { sheet: WAVES.sheet, sx: (wet % 4) * TILE, sy: Math.floor(wet / 4) * TILE });
  const loop = WAVES.frames * 60 / WAVES.fps;
  assert.deepEqual(waveLayer(beach, tx, ty, loop), l);
  assert.equal(must(waveLayer(beach, tx, ty, loop - 1), 'waveLayer(beach, tx, ty, loop - 1)').sy, l.sy + (WAVES.frames - 1) * 4 * TILE);
}
for (let ty = 0; ty < town.rows; ty++) for (let tx = 0; tx < town.cols; tx++) assert.equal(waveLayer(town, tx, ty, 0), null, 'the town has no shore');
assert.equal(lilies, 0, 'no lily pads on the sea');
assert.ok(asciiMap(play(w, 'wait 1') && w).includes('-'), 'the text map shows sand');

// gathering: shells, salt and driftwood, each paying its own item
const spots = (row: string): number => beach.props.filter(p => p.plant === row).length;
assert.ok(spots('shell-bed') >= 5 && spots('salt-rock') >= 3 && spots('driftwood') >= 3);
for (const row of ['shell-bed', 'salt-rock', 'driftwood']) assert.ok(itemRow(plantRow(row).item), `${row} gives an item in the table`);
assert.ok(must(itemRow('shell'), "itemRow('shell')").sell > 0 && must(itemRow('shell'), "itemRow('shell')").buy === null, 'shells are sold, never bought');
w = newWorld(4);
play(w, 'area beach');
for (const [id, item] of [['shell-1', 'shell'], ['salt-1', 'salt'], ['drift-1', 'firewood']] as const) {
  const p = must(beach.props.find(q => q.id === id), 'beach.props.find(q => q.id === id)');
  const before = countItem(w.bag, item);
  events = play(w, `tp ${p.x / TILE} ${(p.y + 14) / TILE}; face n; interact; wait 90`);
  const got = eventsOf(events, 'gathered');
  assert.deepEqual(got.map(e => [e.prop, e.item]), [[id, item]]);
  const row = plantRow(must(p.plant, 'p.plant'));
  assert.ok(must(got[0], 'got[0]').count >= row.min && must(got[0], 'got[0]').count <= row.max);
  assert.equal(countItem(w.bag, item), before + must(got[0], 'got[0]').count);
}
assert.ok((w.bag.trip.shell ?? 0) >= 1, 'what is gathered on the beach counts as part of the trip');

// a save from before the beach existed has no slot for it and no crab's brain: loading gives it an empty one, and
// a save made since keeps its crabs
const old = parseObj(saveText(newWorld(7)));
assert.equal(must(must(loadSave(JSON.stringify(old)), 'loadSave(JSON.stringify(old))').areas.beach, 'loadSave(JSON.stringify(old)).areas.beach').actors.length, beach.spawns.length);
delete obj(old, 'world.areas').beach;
const brains = obj(old, 'world.monsters.brains');
for (const id of Object.keys(brains)) if (id.startsWith('beach:')) delete brains[id];
const loaded = loadSave(JSON.stringify(old));
assert.ok(loaded, 'the older save still loads');
assert.deepEqual(must(loaded, 'loaded').areas.beach, { actors: [], props: {} });

console.log('beach ok');
