// The tide on the beach: its level over the day, what the sea covers, Earth walls that hold it back and set as banks,
// the water moving whoever it reaches, shells on the flats only at low tide, and Isolde's nets job.
import assert from 'node:assert/strict';
import { BANKED, isPillar, WALKER_FEET } from '../src/game/actors';
import { canStand, terrainAtPx, TILE } from '../src/game/area';
import { beach, CREEK_NECK, NET_FLAT } from '../src/game/areas/beach';
import { play } from '../src/dev/script';
import { requestRow } from '../src/game/data/requests';
import { eventsOf } from '../src/game/events';
import { areaHere, stateIn } from '../src/game/here';
import { reachTarget } from '../src/game/reach';
import { propStage } from '../src/game/requests';
import { WALL_STEPS } from '../src/game/spells';
import { covered, damsOf, HIGH_LEVEL, HIGH_TIDE, LOW_LEVEL, LOW_TIDE, tideArea, tideLevel, underTide } from '../src/game/tide';
import { tideMark } from '../src/game/areas/sea';
import { newActor } from '../src/game/actors';
import { STEPS_PER_MINUTE } from '../src/game/time';
import { newGame, newWorld, type World } from '../src/game/world';
import { must } from '../src/must';

const W = beach.cols + 1;
const corner = (tx: number, ty: number): number => Math.round(ty) * W + Math.round(tx);
const nets = must(beach.props.find(p => p.id === 'nets'), 'the nets');
const flats = beach.props.filter(p => p.id.startsWith('flat-'));

// ---- the level: low at 6 AM, high at 7 PM, rising all day and falling after
assert.equal(tideLevel(LOW_TIDE), LOW_LEVEL);
assert.ok(Math.abs(tideLevel(HIGH_TIDE) - HIGH_LEVEL) < 1e-9);
for (let m = LOW_TIDE; m < HIGH_TIDE; m += 10) assert.ok(tideLevel(m + 10) > tideLevel(m), `rising at minute ${m}`);
for (let m = HIGH_TIDE; m < 25 * 60; m += 10) assert.ok(tideLevel(m + 10) < tideLevel(m), `falling at minute ${m}`);

// ---- what the sea covers: nothing at low water; at high water the flats, the creek and the net flat
assert.deepEqual(covered(beach, LOW_LEVEL), []);
const high = new Set(covered(beach, HIGH_LEVEL));
assert.ok(high.size > 150, 'high water covers a wide strip of sand');
assert.ok(high.has(corner(NET_FLAT.x, NET_FLAT.y)) && high.has(corner(CREEK_NECK.x, CREEK_NECK.y)), 'the tide fills the net flat up the creek');
for (const f of flats) assert.ok(high.has(corner(f.x / TILE, f.y / TILE)), `${f.id} lies under high water`);
for (const s of beach.spawns) assert.ok(!high.has(corner(s.x / TILE, s.y / TILE)), `${s.id}: the crabs live above high water`);
assert.ok(!high.has(corner(beach.start.x / TILE, beach.start.y / TILE)), 'the road in stays dry');
// the sea only ever covers sand, and more of it as the level rises
for (const i of high) assert.equal(beach.corners[i], beach.corners[corner(10, 11)], 'only sand is covered');
for (let l = LOW_LEVEL; l < HIGH_LEVEL; l += 0.25) {
  const now = new Set(covered(beach, l));
  assert.ok(covered(beach, l + 0.25).length >= now.size && [...now].every(i => high.has(i)), `level ${l}: a higher tide covers what a lower one did`);
}

// ---- an Earth pillar at the creek's neck keeps the net flat dry at high water; a wall never lets more sea in
const pillar = newActor({ id: 'dam', kind: 'obstacle', team: 'town', row: 'spell-wall:sprout:wall', x: CREEK_NECK.x * TILE, y: CREEK_NECK.y * TILE, maxHp: 24 });
const dams = damsOf(beach, [pillar]);
assert.ok(dams.has(corner(CREEK_NECK.x, CREEK_NECK.y)));
const held = new Set(covered(beach, HIGH_LEVEL, dams));
assert.ok(!held.has(corner(NET_FLAT.x, NET_FLAT.y)), 'the dam keeps the net flat dry');
assert.ok([...held].every(i => high.has(i)) && held.size < high.size, 'a dam only ever keeps sea out');
const fire = { ...pillar, row: 'spell-wall:fireball:wall' };
assert.equal(damsOf(beach, [fire]).size, 0, 'a wall with no Earth in it holds no water');

// ---- the area a World is handed is kept while the sea's reach and the pillars stay as they were, and is always the
// one the level and the dams of that minute give: every minute of a day up and back down, with a dam coming and going
{
  const WATER = beach.corners[corner(10, beach.rows)], tw = newWorld(), st = stateIn(tw, 'beach');
  const wetOf = (): number[] => { const a = tideArea(tw, beach); return [...a.corners.keys()].filter(i => a.corners[i] === WATER && beach.corners[i] !== WATER); };
  const minutes = [...Array.from({ length: 19 * 60 + 1 }, (_, k) => LOW_TIDE + k), ...Array.from({ length: 19 * 60 + 1 }, (_, k) => 25 * 60 - k)];
  let areas = 0, was: unknown = null;
  minutes.forEach((m, n) => {
    tw.time.minutes = m;
    // the dam stands for a stretch of every 200 minutes, and moves a tile now and then while it stands
    st.actors = n % 200 < 60 ? [{ ...pillar, x: pillar.x + (n % 400 < 30 ? TILE : 0) }] : [];
    assert.deepEqual(wetOf(), covered(beach, tideLevel(m), damsOf(beach, st.actors)), `minute ${m}, ${st.actors.length} dams: the sea is where its level puts it`);
    const now = tideArea(tw, beach);
    if (now !== was) { areas++; was = now; }
  });
  assert.ok(areas > 20 && areas < 400, `the sea's reach moved ${areas} times in ${minutes.length} minutes`);
  // the mark counts the sand heights under a level: none at low water, and never fewer as the level rises
  assert.equal(tideMark(beach, LOW_LEVEL), 0);
  for (let l = LOW_LEVEL; l < HIGH_LEVEL; l += 0.05) assert.ok(tideMark(beach, l + 0.05) >= tideMark(beach, l));
  // sand as high as the level is not under it (covered leaves it dry), so its own height is counted only above it
  for (const f of flats) {
    const hgt = must(beach.sea?.[corner(f.x / TILE, f.y / TILE)], `the height of ${f.id}`);
    assert.ok(tideMark(beach, hgt) < tideMark(beach, hgt + 1e-4), `${f.id}: a level at its height does not count it`);
    assert.ok(!covered(beach, hgt).includes(corner(f.x / TILE, f.y / TILE)) && covered(beach, hgt + 1e-4).includes(corner(f.x / TILE, f.y / TILE)));
  }
}

const at = (w: World, h: string): World => { play(w, `clock ${h}; wait 1`); return w; };
let w = newWorld();
play(w, 'calm; area beach; wait 1');
const flat = must(flats[0], 'a shell on the flats');
at(w, '6:00');
assert.equal(tideArea(w, beach), beach, 'at low water the sea leaves the beach as drawn');
assert.ok(canStand(areaHere(w), flat.x, flat.y - 4, WALKER_FEET), 'the flats are walked on at low tide');
at(w, '19:00');
assert.ok(!canStand(areaHere(w), flat.x, flat.y - 4, WALKER_FEET), 'and are sea at high tide');
assert.equal(tideArea(w, beach), tideArea(w, beach), 'the same tide gives the same area');
assert.ok(underTide(w, 'beach', nets.x, nets.y));

// ---- shells on the flats are gathered only while the tide is out
w = newWorld();
play(w, `calm; area beach; clock 7:00; tp ${flat.x / TILE} ${(flat.y - 20) / TILE}; face s; wait 1`);
assert.deepEqual(reachTarget(w), { target: { kind: 'prop', id: flat.id }, use: 'gather' });
play(w, 'clock 18:30; wait 1');
assert.notDeepEqual(reachTarget(w)?.target, { kind: 'prop', id: flat.id }, 'a covered shell bed is out of reach');

// ---- the rising water moves whoever it reaches up onto dry sand
w = newWorld();
play(w, `calm; area beach; clock 7:00; tp ${flat.x / TILE} ${(flat.y - 6) / TILE}; wait 1; clock 19:00; wait 2`);
assert.equal(w.mage.area, 'beach');
assert.notEqual(terrainAtPx(areaHere(w), w.mage.x, w.mage.y), 'water', 'the mage is moved out of the sea');
for (const a of stateIn(w, 'beach').actors) assert.notEqual(terrainAtPx(areaHere(w), a.x, a.y), 'water', `${a.id} stands on dry ground`);

// ---- an Earth wall across the neck sets as a bank, stands past WALL_STEPS, holds the flat dry and falls as the sea goes out
const wallAtNeck = `calm; area beach; clock 12:00; tp ${CREEK_NECK.x} ${CREEK_NECK.y - 0.8}; face s; rune 3; shape wall; cast; wait 90`;
w = newWorld();
let events = play(w, wallAtNeck);
const banked = eventsOf(events, 'wall-banked');
assert.ok(banked.length >= 2, 'the Earth wall sets as a bank');
const pillars = (): number => stateIn(w, 'beach').actors.filter(a => isPillar(a) && a.state === BANKED).length;
assert.equal(pillars(), banked.length);
play(w, `wait ${WALL_STEPS + 10}`);
assert.equal(pillars(), banked.length, 'a bank outlasts a wall');
play(w, `clock 18:59; wait ${STEPS_PER_MINUTE + 2}`);
assert.equal(w.time.minutes, HIGH_TIDE, 'high water');
assert.ok(!underTide(w, 'beach', nets.x, nets.y), 'the bank kept the net flat dry through high water');
events = play(w, 'clock 0:30; wait 2');
assert.ok(eventsOf(events, 'wall-fell').length >= banked.length && pillars() === 0, 'once the sea has gone back past it, the bank comes down');

// ---- a wall with no Earth in it is not banked and falls as any wall does
w = newWorld();
events = play(w, wallAtNeck.replace('rune 3', 'rune 1'));
assert.ok(eventsOf(events, 'wall-raised').length === 1 && eventsOf(events, 'wall-banked').length === 0);
play(w, `wait ${WALL_STEPS}`);
assert.equal(stateIn(w, 'beach').actors.filter(isPillar).length, 0);

// ---- Isolde's nets: asked only once the mage knows Wall; a bank at the neck keeps them dry until the tide turns
const row = must(requestRow('daily-nets'), 'the nets job');
assert.equal(row.from, 'isolde');
assert.equal(row.area, 'beach');
const g = newGame();
g.story.guided = false; g.story.walkIn = 0;
for (let d = 0; d < 20; d++) {
  play(g, 'day 1; wait 2');
  assert.notEqual(g.requests.byId['daily-nets']?.opened, g.time.day, 'never asked of a mage who cannot raise a wall');
}
// kept dry: done at high water, paid, the nets taken in
w = newWorld();
play(w, 'job daily-nets; wait 1');
assert.equal(propStage(w, 'beach', 'nets'), 1, 'the nets are set out');
const gold = w.progress.gold;
play(w, wallAtNeck);
events = play(w, `area town; clock 18:59; wait ${STEPS_PER_MINUTE + 2}`);
assert.deepEqual(eventsOf(events, 'request-done').map(e => e.request), ['daily-nets'], 'done as the tide turns, wherever the mage is');
assert.ok(w.progress.gold > gold);
assert.equal(propStage(w, 'beach', 'nets'), 0);
// left to the sea: the job fails and the nets tangle
w = newWorld();
play(w, 'job daily-nets; wait 1');
events = play(w, 'clock 18:00; wait 2');
assert.deepEqual(eventsOf(events, 'request-failed').map(e => [e.request, e.reason]), [['daily-nets', 'spoiled']]);
assert.equal(propStage(w, 'beach', 'nets'), 2);

console.log('tide ok');
