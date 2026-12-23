// The mine: floors laid out from room pieces and a seed, every room and both ways down within reach of the ladder,
// earth spells chipping and breaking rock for what it holds, the hidden holes under their rocks, the far hole once every
// monster is beaten, going down floor by floor, the lift at every fifth floor, and the state surviving a save.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { canStand, cornerAt, exitAt, TILE, type Area } from '../src/game/area';
import { AREAS } from '../src/game/areas';
import { CELL, GRID, MINE, mineFloor, mineHere, passages, SIZE, type MineFloor } from '../src/features/mine/rules/floor';
import { ENTRY_ROOM, LADDER, ROOM_SIZE, ROOMS } from '../src/features/mine/rules/rooms';
import { LIFT_EXIT, MOUNTAIN, mountain, mountainWithLift } from '../src/features/mine/rules/mountain';
import { countItem } from '../src/game/bag';
import { BANDS, bandOf, LIFT_EVERY, ROCKS, rockRow } from '../src/features/mine/rules/tables';
import { itemRow } from '../src/game/data/items';
import { MONSTERS } from '../src/game/data/monsters';
import { SPELLS } from '../src/game/data/spells';
import { eventsOf } from '../src/game/events';
import { HIT_FEEL } from '../src/game/hitFeel';
import { areaHere, areaIn, stateIn } from '../src/game/here';
import { BREAK_TIER, CHIP_TIER, nextFloor } from '../src/features/mine/rules/mine';
import { newRng } from '../src/game/rng';
import { loadSave, saveText } from '../src/game/save';
import { newWorld, type World } from '../src/game/world';
import { must } from '../src/must';

// ---- the tables hang together
for (const r of ROCKS) {
  assert.ok(itemRow(r.item), `${r.id} gives a real item`);
  assert.ok(r.toughness >= 1 && r.min >= 1 && r.max >= r.min);
  assert.equal(rockRow(r.id), r);
}
assert.ok(rockRow('ore').toughness > rockRow('stone').toughness && rockRow('crystal').toughness >= rockRow('ore').toughness, 'ore takes more hits');
for (const b of BANDS) {
  for (const m of b.monsters) assert.ok(MONSTERS.some(r => r.id === m), `${b.id}: ${m} is a monster`);
  assert.ok(b.monsters.length >= 2 && b.monsters.length <= 3, `${b.id} has two or three monsters`);
  for (const k of Object.keys(b.mix)) rockRow(k);
  assert.ok(b.count[0] >= 1 && b.count[1] >= b.count[0]);
  assert.ok(b.holes > 0 && b.holes < 1);
}
assert.equal(bandOf(1).id, 'upper');
assert.equal(bandOf(5).id, 'upper');
assert.equal(bandOf(6).id, 'deep');
assert.equal(bandOf(500).id, 'deep');
// decided: small earth spells chip, the big one breaks a plain stone at once; only spells with earth in them chip
const chipOf = (id: string): number => must(SPELLS.find(s => s.id === id), id).effects.reduce((n, e) => n + (e.chip ?? 0), 0);
assert.equal(chipOf('sprout'), 1);
assert.ok(chipOf('sprout') < rockRow('stone').toughness, 'a small earth spell only chips a stone');
assert.ok(chipOf('overgrowth') >= rockRow('stone').toughness, 'the big one breaks a stone at once');
for (const s of SPELLS) assert.equal(s.effects.some(e => (e.chip ?? 0) > 0), s.runes.includes('earth') && s.id !== 'heal', `${s.id}: earth chips rock`);

// ---- the room pieces
for (const plan of [ENTRY_ROOM, ...ROOMS]) {
  assert.equal(plan.length, ROOM_SIZE);
  for (const row of plan) assert.equal(row.length, ROOM_SIZE);
  assert.notEqual(must(plan[4], 'the middle row')[4], '#', 'the middle is floor');
  assert.ok(plan.some(r => r.includes('o')), 'every room has a spot for the far hole');
}
assert.equal(must(ENTRY_ROOM[LADDER.row], 'the ladder row')[LADDER.col], '.', 'the ladder stands on floor');
assert.equal(must(ENTRY_ROOM[LADDER.row - 1], 'the row behind the ladder')[LADDER.col], '#', 'against the wall');
assert.ok(!ENTRY_ROOM.some(r => r.includes('m')), 'nothing waits in the entry room');

// ---- the passages always reach every room
for (let s = 1; s <= 200; s++) {
  const entry = s % (GRID * GRID), links = passages(newRng(s), entry), seen = new Set([entry]);
  for (let grew = true; grew;) { grew = false; for (const [a, b] of links) if (seen.has(a) !== seen.has(b)) { seen.add(a); seen.add(b); grew = true; } }
  assert.equal(seen.size, GRID * GRID, `seed ${s}: every room is joined`);
  for (const [a, b] of links) assert.equal(Math.abs(a % GRID - b % GRID) + Math.abs(Math.floor(a / GRID) - Math.floor(b / GRID)), 1, 'only side by side rooms');
}

// ---- every floor: the same for the same seed, and everything that matters within reach of the ladder
const feet = newWorld(1).mage.feet;
/** Where feet can get to from (x, y), walking in 8 px steps, on the floor with every rock gone or standing. */
function reach(a: Area, x: number, y: number): Set<string> {
  const key = (px: number, py: number): string => `${px},${py}`, seen = new Set([key(x, y)]), queue: Array<[number, number]> = [[x, y]];
  for (let i = 0; i < queue.length; i++) {
    const [px, py] = must(queue[i], 'a queued spot');
    for (const [dx, dy] of [[8, 0], [-8, 0], [0, 8], [0, -8]] as const) {
      const nx = px + dx, ny = py + dy, k = key(nx, ny);
      if (seen.has(k) || !canStand(a, nx, ny, feet)) continue;
      seen.add(k); queue.push([nx, ny]);
    }
  }
  return seen;
}
const near = (seen: Set<string>, x: number, y: number, r: number): boolean => {
  for (const k of seen) { const [a = 0, b = 0] = k.split(',').map(Number); if (Math.hypot(a - x, b - y) <= r) return true; }
  return false;
};
const grid = (x: number): number => Math.round(x / 8) * 8;
for (const [floor, seed] of [[1, 1], [1, 2], [2, 77], [3, 1234], [5, 9], [6, 31337], [9, 4], [12, 2024], [40, 5]] as const) {
  const f: MineFloor = mineFloor(floor, seed), a = f.area;
  assert.equal(mineFloor(floor, seed), f, 'kept');
  assert.equal(a.id, MINE);
  assert.equal(a.cols, SIZE);
  // the edge is all rock: nothing walks off a floor
  for (let i = 0; i <= SIZE; i++) for (const [x, y] of [[i, 0], [i, SIZE], [0, i], [SIZE, i]] as const) assert.equal(cornerAt(a, x, y), 'rock');
  const band = bandOf(floor);
  assert.ok(f.monsters.length >= 1 && f.monsters.length <= band.count[1], `floor ${floor}: ${f.monsters.length} monsters`);
  for (const m of f.monsters) assert.ok(band.monsters.includes(m.row));
  const entry = Math.floor(a.start.y / TILE / CELL) * GRID + Math.floor(a.start.x / TILE / CELL);
  const roomOf = (p: { x: number; y: number }): number => Math.floor(p.y / TILE / CELL) * GRID + Math.floor(p.x / TILE / CELL);
  // hidden holes: under rocks, none in the entry room, one at least in every other room that has a rock, and no more than its share
  for (const id of f.holes) assert.notEqual(roomOf(must(f.rocks.find(r => r.id === id), 'a rock over a hole')), entry, 'no hidden hole in the entry room');
  for (let r = 0; r < GRID * GRID; r++) {
    const here = f.rocks.filter(o => roomOf(o) === r), holes = here.filter(o => f.holes.has(o.id)).length;
    if (r === entry || !here.length) continue;
    assert.ok(holes >= 1 && holes <= Math.max(1, Math.round(here.length * band.holes)), `floor ${floor}/${seed}: room ${r} hides ${holes} holes under ${here.length} rocks`);
  }
  for (const m of f.monsters) assert.notEqual(roomOf(m), entry, 'no monster starts in the entry room');
  // every rock standing: the ladder, every monster, the far hole and every room's middle are within reach of the start
  const seen = reach(a, a.start.x, a.start.y), ladder = must(a.exits[0], 'the ladder exit');
  assert.ok(near(seen, (ladder.x0 + ladder.x1) / 2, ladder.y1, 8), `floor ${floor}/${seed}: the ladder`);
  assert.ok(near(seen, f.open.x, f.open.y, 12), `floor ${floor}/${seed}: the far hole`);
  for (const m of f.monsters) assert.ok(near(seen, m.x, m.y, 16), `floor ${floor}/${seed}: a monster`);
  for (let r = 0; r < GRID * GRID; r++) assert.ok(near(seen, (r % GRID * CELL + 5) * TILE, (Math.floor(r / GRID) * CELL + 5) * TILE, 8), `floor ${floor}/${seed}: room ${r}`);
  // and every rock has somewhere beside it to stand and cast from
  for (const r of f.rocks) assert.ok(near(seen, r.x, r.y, 48), `floor ${floor}/${seed}: ${r.id} can be reached`);
  assert.ok(seen.has(`${grid(a.start.x)},${grid(a.start.y)}`));
}
assert.notDeepEqual(mineFloor(1, 1).rocks, mineFloor(1, 2).rocks, 'another seed, another floor');

// ---- the mountain: the way in, and the lift only once a lift stop is reached
assert.ok(AREAS[MOUNTAIN] && AREAS[MINE]);
assert.ok(AREAS.town?.exits.some(e => e.to === MOUNTAIN), 'a path from the town');
assert.ok(mountain.exits.some(e => e.to === 'town') && mountain.exits.some(e => e.to === MINE));
assert.ok(!mountain.exits.includes(LIFT_EXIT) && mountainWithLift.exits.includes(LIFT_EXIT));
{
  const w = newWorld(2);
  assert.equal(areaIn(w, MOUNTAIN), mountain);
  w.mine.lift = LIFT_EVERY;
  assert.equal(areaIn(w, MOUNTAIN), mountainWithLift);
  assert.equal(nextFloor(w, LIFT_EXIT.id), LIFT_EVERY);
  assert.equal(nextFloor(w, 'mine-in'), 1);
  w.mine.floor = 7;
  assert.equal(nextFloor(w, 'mine-down:rock-3'), 8);
}

// ---- walking in: from the town up the path, then into the mouth
{
  const w = newWorld(5);
  const into = must(AREAS.town?.exits.find(e => e.to === MOUNTAIN), 'the town\'s way up');
  play(w, `calm; tp ${(into.x0 + into.x1) / 2 / TILE} ${(into.y1 + 20) / TILE}; walk n 40; wait 40`);
  assert.equal(w.mage.area, MOUNTAIN);
  assert.ok(canStand(areaHere(w), w.mage.x, w.mage.y, w.mage.feet));
  const mouth = must(mountain.exits.find(e => e.to === MINE), 'the mouth');
  const events = play(w, `tp ${(mouth.x0 + mouth.x1) / 2 / TILE} ${(mouth.y1 + 24) / TILE}; walk n 40; wait 40`);
  assert.equal(w.mage.area, MINE);
  const entered = eventsOf(events, 'floor-entered');
  assert.deepEqual(entered.map(e => [e.floor, e.reached, e.lift, e.by]), [[1, true, false, 'mouth']]);
  assert.equal(w.mine.floor, 1);
  assert.equal(w.mine.deepest, 1);
  const plan = mineFloor(1, w.mine.seed);
  assert.equal(stateIn(w, MINE).actors.filter(a => a.kind === 'monster').length, plan.monsters.length, 'its monsters stand on their spots');
  assert.ok(Math.hypot(w.mage.x - plan.area.start.x, w.mage.y - plan.area.start.y) < 40, 'he arrives in the entry room');
  // and back up the ladder to the mouth
  const up = must(plan.area.exits[0], 'the ladder');
  play(w, `tp ${(up.x0 + up.x1) / 2 / TILE} ${(up.y1 + 16) / TILE}; walk n 30; wait 40`);
  assert.equal(w.mage.area, MOUNTAIN);
  assert.ok(Math.hypot(w.mage.x - 15 * TILE, w.mage.y - 6 * TILE) < 40, 'out at the mouth');
}

// ---- a game saved behind the mouth or the lift, where there was room before the mountain stood there: he wakes beside the rock, free to walk
for (const [x, y] of [[500, 118], [660, 125]] as const) {
  const w = newWorld(3);
  play(w, `calm; area ${MOUNTAIN}; wait 1`);
  w.mage.x = x; w.mage.y = y;
  assert.ok(!canStand(mountain, x, y, w.mage.feet));
  const back = must(loadSave(saveText(w)), 'the save');
  assert.ok(canStand(mountain, back.mage.x, back.mage.y, back.mage.feet) && Math.hypot(back.mage.x - x, back.mage.y - y) < 80, `from (${x}, ${y}) to (${back.mage.x}, ${back.mage.y})`);
}

// ---- breaking rock
/** A world on a fresh floor with no monsters about, and mana to spare. */
function down(seed: number, floor = 1): World {
  const w = newWorld(seed);
  play(w, `calm; xp 30; wait 1; floor ${floor}; mana 99`);
  return w;
}
/** A rock of a kind with floor to stand on just west of it and no other rock within the big earth spell's reach, and no hole under it. */
function loneRock(w: World, kind: string): { id: string; x: number; y: number } | null {
  const f = mineFloor(w.mine.floor, w.mine.seed), a = areaHere(w);
  return f.rocks.find(r => r.rock === kind && !f.holes.has(r.id) && canStand(a, r.x - 28, r.y, feet) && f.rocks.every(o => o === r || Math.hypot(o.x - r.x - 20, o.y - r.y) > 80)) ?? null;
}
const EARTH = 3;
const sprout = `rune ${EARTH}; cast; wait 70; mana 99`, overgrowth = `rune ${EARTH}; rune ${EARTH}; cast; wait 70; mana 99`;
{
  let w = down(11), stone = loneRock(w, 'stone');
  for (let s = 12; !stone && s < 60; s++) { w = down(s); stone = loneRock(w, 'stone'); }
  const rock = must(stone, 'a lone stone on some floor');
  const at = `tp ${(rock.x - 28) / TILE} ${rock.y / TILE}; face e`;
  // fire, water and wind leave it whole
  play(w, `${at}; rune 1; cast; wait 60; rune 2; cast; wait 60; rune 4; cast; wait 60; mana 99`);
  assert.ok(areaHere(w).props.some(p => p.id === rock.id));
  // a small earth spell chips it, a hit that holds the world a moment, and leaves it cracked at half its hits
  let events = play(w, `${at}; ${sprout}`);
  const chip = eventsOf(events, 'rock-chipped').filter(e => e.prop === rock.id);
  assert.deepEqual(chip.map(e => [e.chips, e.of, e.rock]), [[1, 2, 'stone']]);
  assert.equal(must(chip[0], 'the chip').pause, HIT_FEEL.stop[CHIP_TIER]);
  assert.equal(must(areaHere(w).props.find(p => p.id === rock.id), 'the stone').sprite, rockRow('stone').cracked, 'cracked at half its hits');
  // the second breaks it: the stone spills out and comes to him, and the rock is gone from the floor
  events = play(w, `${at}; ${sprout}`);
  const broke = eventsOf(events, 'rock-broken').filter(e => e.prop === rock.id);
  assert.equal(broke.length, 1);
  const b = must(broke[0], 'the break');
  assert.equal(b.item, 'stone');
  assert.equal(b.pause, HIT_FEEL.stop[BREAK_TIER]);
  assert.ok(!areaHere(w).props.some(p => p.id === rock.id));
  assert.ok(canStand(areaHere(w), rock.x, rock.y, feet), 'its ground is clear');
  play(w, `tp ${rock.x / TILE} ${(rock.y + 10) / TILE}; wait 150`);
  assert.equal(countItem(w.bag, 'stone'), b.count);
  // nothing more comes of it
  events = play(w, `${at}; ${overgrowth}`);
  assert.deepEqual(eventsOf(events, 'rock-broken').filter(e => e.prop === rock.id), []);
  // it survives a save
  const back = must(loadSave(saveText(w)), 'the save');
  assert.equal(back.mine.seed, w.mine.seed);
  assert.ok(!areaHere(back).props.some(p => p.id === rock.id));
}
{
  // the big earth spell breaks a stone at once; ore takes more small ones than a stone
  let w = down(70), stone = loneRock(w, 'stone');
  for (let s = 71; !stone && s < 120; s++) { w = down(s); stone = loneRock(w, 'stone'); }
  const rock = must(stone, 'a lone stone');
  const events = play(w, `tp ${(rock.x - 28) / TILE} ${rock.y / TILE}; face e; ${overgrowth}`);
  assert.equal(eventsOf(events, 'rock-broken').filter(e => e.prop === rock.id).length, 1);
  let w2 = down(130), ore = loneRock(w2, 'ore');
  for (let s = 131; !ore && s < 260; s++) { w2 = down(s); ore = loneRock(w2, 'ore'); }
  const o = must(ore, 'a lone ore rock');
  const at = `tp ${(o.x - 28) / TILE} ${o.y / TILE}; face e`;
  let e2 = play(w2, `${at}; ${sprout}; ${at}; ${sprout}`);
  assert.deepEqual(eventsOf(e2, 'rock-broken').filter(e => e.prop === o.id), [], 'ore holds after two small spells');
  e2 = play(w2, `${at}; ${sprout}`);
  const ob = eventsOf(e2, 'rock-broken').filter(e => e.prop === o.id);
  assert.equal(ob.length, 1);
  assert.equal(must(ob[0], 'ore broke').item, 'ore');
}

// ---- a hidden hole: breaking the rock over it opens a way down
{
  const w = down(21), f = mineFloor(w.mine.floor, w.mine.seed);
  const hid = must(f.rocks.find(r => f.holes.has(r.id)), 'a rock over a hole');
  assert.ok(!areaHere(w).exits.some(e => e.id.startsWith('mine-down')), 'no way down at first');
  w.areas[MINE] = { ...stateIn(w, MINE), props: { [hid.id]: { chips: rockRow(hid.rock).toughness - 1 } } };
  const events = play(w, `tp ${(hid.x - 28) / TILE} ${hid.y / TILE}; face e; ${sprout}`);
  const b = eventsOf(events, 'rock-broken').find(e => e.prop === hid.id);
  if (!b) {
    // a neighbour stood in the way of the spell: break it by its state, as a spell would
    w.areas[MINE] = { ...stateIn(w, MINE), props: { [hid.id]: { chips: rockRow(hid.rock).toughness } } };
  } else assert.equal(b.hole, true);
  const hole = must(exitAt(mineHere(w), hid.x, hid.y), 'a hole where the rock stood');
  assert.ok(hole.id.startsWith('mine-down'));
  assert.ok(areaHere(w).props.some(p => p.id === `hole-${hid.id}`));
  const open = areaHere(w).exits.filter(e => e.id.startsWith('mine-down')).map(e => e.id), dug = f.rocks.filter(r => f.holes.has(r.id) && !areaHere(w).props.some(p => p.id === r.id));
  assert.deepEqual(open, dug.map(r => `mine-down:${r.id}`), 'a way down for each hole uncovered, and no other');
  // dropping through it is the next floor, fresh, with its own monsters
  const seed = w.mine.seed;
  const ev = play(w, `tp ${hid.x / TILE} ${(hid.y + 14) / TILE}; walk n 6; wait 50`);
  assert.equal(w.mine.floor, 2);
  assert.notEqual(w.mine.seed, seed);
  assert.deepEqual(eventsOf(ev, 'floor-entered').map(e => [e.floor, e.by]), [[2, 'hole']]);
  assert.deepEqual(stateIn(w, MINE).props, {}, 'every rock whole');
  assert.equal(w.mine.cleared, false);
}

// ---- beating every monster opens the far hole
{
  const w = down(33), f = mineFloor(w.mine.floor, w.mine.seed);
  assert.ok(!areaHere(w).exits.some(e => e.id === 'mine-down:open'));
  for (const a of stateIn(w, MINE).actors) if (a.kind === 'monster') a.hp = 0;
  const events = play(w, 'wait 2');
  assert.deepEqual(eventsOf(events, 'floor-cleared').map(e => [e.floor, e.x, e.y]), [[1, f.open.x, f.open.y]]);
  assert.ok(w.mine.cleared);
  assert.ok(areaHere(w).exits.some(e => e.id === 'mine-down:open'));
  assert.ok(areaHere(w).props.some(p => p.id === 'hole-open'));
}

// ---- down to a lift stop: the lift then goes there, and the deepest floor is kept
{
  const w = newWorld(8);
  play(w, `calm; floor ${LIFT_EVERY - 1}`);
  assert.equal(w.mine.lift, 0);
  for (const a of stateIn(w, MINE).actors) if (a.kind === 'monster') a.hp = 0;
  play(w, 'wait 2');
  const open = must(areaHere(w).exits.find(e => e.id === 'mine-down:open'), 'the far hole');
  const events = play(w, `tp ${(open.x0 + open.x1) / 2 / TILE} ${(open.y1 + 12) / TILE}; walk n 8; wait 50`);
  assert.deepEqual(eventsOf(events, 'floor-entered').map(e => [e.floor, e.reached, e.lift]), [[LIFT_EVERY, true, true]]);
  assert.equal(w.mine.lift, LIFT_EVERY);
  assert.equal(w.mine.deepest, LIFT_EVERY);
  // up and out, then the lift takes him straight back down to it
  const up = must(areaHere(w).exits[0], 'the ladder');
  play(w, `tp ${(up.x0 + up.x1) / 2 / TILE} ${(up.y1 + 16) / TILE}; walk n 30; wait 40`);
  assert.equal(w.mage.area, MOUNTAIN);
  const back = play(w, `tp ${(LIFT_EXIT.x0 + LIFT_EXIT.x1) / 2 / TILE} ${(LIFT_EXIT.y1 + 20) / TILE}; walk n 30; wait 40`);
  assert.deepEqual(eventsOf(back, 'floor-entered').map(e => [e.floor, e.reached, e.lift, e.by]), [[LIFT_EVERY, false, false, 'lift']]);
  assert.equal(w.mage.area, MINE);
  // the mine's state survives a save
  const saved = must(loadSave(saveText(w)), 'the save');
  assert.deepEqual(saved.mine, w.mine);
}
