// Drops: what is taken from the world pops out, lands, settles, and flies into the bag once the mage is near. Where
// a piece comes down, when it may fly, how fast, that leaving an area keeps it and a new morning sweeps it, and that a
// save keeps it.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { canStand } from '../src/game/area';
import { areaOf } from '../src/game/areas';
import { countItem } from '../src/game/bag';
import { dropsIn, LAND_FAR, MAX_PIECES, PIECE_FEET, PULL, SETTLE, spill } from '../src/game/drops';
import { eventsOf, type GameEvent } from '../src/game/events';
import { loadSave, saveText } from '../src/game/save';
import { IDLE } from '../src/game/intent';
import { DAY_END } from '../src/game/calendar';
import { STEPS_PER_MINUTE } from '../src/game/time';
import { newWorld, stepWorld, WORLD_VERSION } from '../src/game/world';
import { dropLift, HOVER, HOVER_MID } from '../src/scenes/dropView';
import { notesFromEvents, NOTE_MERGE, type Note } from '../src/scenes/notes';
import { must } from '../src/must';
import { jsonCopy, jsonObject } from './helpers/json';

const steps = (w: ReturnType<typeof newWorld>, n: number): GameEvent[] => Array.from({ length: n }, () => stepWorld(w, IDLE)).flat();

// a spill of 7 makes MAX_PIECES pieces sharing the 7, every one in the air at first, and reports it once
{
  const w = newWorld(3);
  play(w, 'area forest; calm');
  const at = { x: w.mage.x + 120, y: w.mage.y };
  const events: GameEvent[] = [];
  spill(w, events, 'herb', 7, at.x, at.y);
  assert.deepEqual(eventsOf(events, 'dropped'), [{ type: 'dropped', item: 'herb', count: 7, x: at.x, y: at.y }]);
  assert.equal(w.drops.list.length, MAX_PIECES);
  assert.deepEqual(w.drops.list.map(d => d.count).sort(), [1, 2, 2, 2]);
  assert.ok(w.drops.list.every(d => d.h > 0 && d.vh > 0 && d.flying === 0 && d.area === 'forest'));
  assert.equal(new Set(w.drops.list.map(d => d.id)).size, MAX_PIECES, 'each piece has its own id');
  // it arcs and comes down near where it was spilled, with a tok on its first touch
  const out = steps(w, 60);
  const landed = eventsOf(out, 'drop-landed');
  assert.deepEqual([...new Set(landed.filter(e => e.bounce === 1).map(e => e.id))].length, MAX_PIECES, 'every piece lands');
  for (const d of w.drops.list) {
    assert.ok(d.h === 0 && d.vh === 0 && d.vx === 0 && d.vy === 0, 'and comes to rest');
    const far = Math.hypot(d.x - at.x, d.y - at.y);
    assert.ok(far >= 2 && far <= LAND_FAR * 1.6, `${far} from where it was spilled`);
  }
  // far from the mage, it stays where it lies, however long he waits
  assert.equal(eventsOf(steps(w, 300), 'drop-pulled').length, 0);
  assert.equal(countItem(w.bag, 'herb'), 0);
  // a spill with no count makes nothing
  spill(w, events, 'herb', 0, at.x, at.y);
  assert.equal(w.drops.list.length, MAX_PIECES);

  // he walks over: within PULL each piece flies to him, faster and faster, and goes into the bag, the run of notes adding up
  const a = must(w.drops.list[0], 'a piece');
  w.mage.x = a.x - PULL + 4; w.mage.y = a.y;
  const caught: GameEvent[] = [];
  for (let i = 0; i < 60 && w.drops.list.length; i++) caught.push(...stepWorld(w, IDLE));
  const pulled = eventsOf(caught, 'drop-pulled');
  assert.ok(pulled.length >= 1);
  assert.ok(pulled.every(e => Math.hypot(e.x - w.mage.x, e.y - w.mage.y) <= PULL));
  const got = eventsOf(caught, 'drop-collected');
  assert.equal(countItem(w.bag, 'herb'), got.reduce((n, e) => n + e.count, 0));
  assert.equal(w.bag.trip.herb, countItem(w.bag, 'herb'), 'outside the town it counts toward the trip');
  for (const e of got) assert.ok(eventsOf(caught, 'granted').some(g => g.reward.items?.[0]?.item === 'herb' && g.reward.items[0].count === e.count), 'paid out through grant');
  const notes: Note[] = [];
  notesFromEvents(notes, caught);
  assert.equal(notes.length, 1, 'pieces caught one after another share a note');
  assert.equal(must(notes[0], 'the note').text, `+${countItem(w.bag, 'herb')} Herb`);
  notesFromEvents(notes, [{ type: 'drop-collected', id: 98, item: 'thorn', count: 1, x: w.mage.x, y: w.mage.y }]);
  assert.equal(notes.length, 2, 'another item gets a note of its own');
  assert.ok(must(notes[1], 'the second note').y < must(notes[0], 'the first note').y, 'stacked over the first, not on it');
  notes.pop();
  notes.forEach(n => { n.t = NOTE_MERGE; });
  notesFromEvents(notes, [{ type: 'drop-collected', id: 99, item: 'herb', count: 1, x: 0, y: 0 }]);
  assert.equal(notes.length, 2, 'a catch after a while starts its own note');
}

// it does not fly before it has landed and been out SETTLE steps, even with him right there
{
  const w = newWorld(3);
  play(w, 'area forest; calm');
  const events: GameEvent[] = [];
  spill(w, events, 'wood', 1, w.mage.x + 10, w.mage.y);
  for (let t = 1; t < SETTLE; t++) {
    stepWorld(w, IDLE);
    assert.equal(must(w.drops.list[0], 'the piece').flying, 0, `step ${t}`);
  }
  const out = steps(w, 40);
  assert.equal(eventsOf(out, 'drop-collected').length, 1);
  assert.equal(countItem(w.bag, 'wood'), 1);
  // in the town it is not part of a trip
  play(w, 'area town');
  spill(w, [], 'wood', 1, w.mage.x + 10, w.mage.y);
  steps(w, 80);
  assert.equal(countItem(w.bag, 'wood'), 2);
  assert.equal(w.bag.trip.wood ?? 0, 0);
}

// with a delay the pieces are not out yet: unseen, unmoving, until their time comes
{
  const w = newWorld(3);
  play(w, 'area forest; calm');
  spill(w, [], 'wood', 2, w.mage.x + 120, w.mage.y, undefined, 20);
  const at = jsonCopy(w.drops.list);
  steps(w, 19);
  assert.deepEqual(w.drops.list.map(d => [d.x, d.y, d.h]), at.map(d => [d.x, d.y, d.h]));
  assert.ok(w.drops.list.every(d => d.t < 0));
  steps(w, 3);
  assert.ok(w.drops.list.every(d => d.t > 0 && d.h !== 6));
}

// he is knocked out: nothing flies to him until he is up again
{
  const w = newWorld(3);
  play(w, 'area forest; calm');
  spill(w, [], 'herb', 1, w.mage.x + 10, w.mage.y);
  w.mage.hp = 0;
  steps(w, 60);
  assert.equal(must(w.drops.list[0], 'the piece').flying, 0);
}

// a piece spilled into a wall or water never comes to rest inside it
{
  const w = newWorld(3);
  play(w, 'area forest; calm');
  const trunk = must(areaOf('forest').props.find(p => p.tree && p.solid), 'a tree trunk');
  spill(w, [], 'wood', 4, trunk.x, trunk.y);
  steps(w, 60);
  // (spilled from inside the trunk, each rolls out onto free ground as it comes to rest)
  assert.ok(w.drops.list.length > 0);
  for (const d of w.drops.list) assert.ok(canStand(areaOf('forest'), d.x, d.y, PIECE_FEET), `${d.x},${d.y}`);
}

// left behind: it waits in its area while he is away, comes to him when he is back, and a new morning sweeps the ground
{
  const w = newWorld(3);
  play(w, 'area forest; calm');
  spill(w, [], 'shroom', 2, w.mage.x + 120, w.mage.y);
  steps(w, 60);
  const lying = jsonCopy(dropsIn(w, 'forest'));
  play(w, 'area town; wait 200');
  assert.deepEqual(dropsIn(w, 'forest'), lying, 'nothing moves in an area he is not in');
  assert.equal(dropsIn(w, 'town').length, 0);
  // a save keeps them, and a save from before drops loads with none
  const loaded = must(loadSave(saveText(w)), 'the save');
  assert.deepEqual(loaded.drops, w.drops);
  const old = jsonObject(JSON.parse(saveText(w))).world, older = jsonObject(old);
  delete older.drops; older.version = WORLD_VERSION - 1;
  const upgraded = must(loadSave(JSON.stringify({ game: 'spellhaven', version: WORLD_VERSION - 1, world: older })), 'an older save');
  assert.deepEqual(upgraded.drops, { list: [], next: 1 });
  // the night passes: the ground is clear in the morning
  w.time.minutes = DAY_END - 1; w.time.tick = STEPS_PER_MINUTE - 1;
  const out = stepWorld(w, IDLE);
  assert.equal(eventsOf(out, 'day-started').length, 1);
  assert.equal(w.drops.list.length, 0);
}

// on the stage: a resting piece hovers a little, a piece in the air is drawn at its height
{
  const w = newWorld(3);
  spill(w, [], 'herb', 1, w.mage.x + 100, w.mage.y);
  const d = must(w.drops.list[0], 'the piece');
  assert.equal(dropLift(d, 0), d.h);
  steps(w, 120);
  const lifts = Array.from({ length: 120 }, (_, i) => dropLift(d, i));
  assert.ok(Math.min(...lifts) >= HOVER_MID - HOVER - 0.01 && Math.max(...lifts) <= HOVER_MID + HOVER + 0.01 && Math.max(...lifts) - Math.min(...lifts) > HOVER);
}

console.log('drops ok');
