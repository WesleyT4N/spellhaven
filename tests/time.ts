// The day loop and saves: the clock's speed, going to bed, passing out at 1 AM, the week, how the time of day
// is written and tinted, and save text written, read back, upgraded and refused.
import assert from 'node:assert/strict';
import { MANA_REGEN_STEPS } from '../src/game/mage';
import { play } from '../src/dev/script';
import { readText, removeText, storageKept, writeText } from '../src/engine/storage';
import { canStand } from '../src/game/area';
import { tower } from '../src/game/areas/tower';
import { STEP_HZ } from '../src/game/clock';
import { eventsOf } from '../src/game/events';
import { IDLE } from '../src/game/intent';
import { grant } from '../src/game/progress';
import { loadSave, saveText } from '../src/game/save';
import { clockText, roughMinutes, closesWeek, DAY_END, DAY_START, dayOfWeek, daysToDefense, isDefenseDay, LATE_WAKE, phaseOf, nightNumber, weekOf } from '../src/game/calendar';
import { DAY_SECONDS, nearBed, STEPS_PER_MINUTE } from '../src/game/time';
import { newWorld, stepWorld, WORLD_VERSION, type World } from '../src/game/world';
import { stateIn } from '../src/game/here';
import { skyColour } from '../src/scenes/day';
import { must } from '../src/must';
import { obj, parseObj, type Obj } from './helpers/json';

/** A script that walks the mage to the tower door, the stand-in bed. */
const TO_BED = 'area tower; tp 6.3 5.9; face e';

// the clock: a new game is day 1 at 6 AM, a game minute is 19 steps, and a whole day is about 6 real minutes
let w = newWorld(1);
assert.deepEqual(w.time, { day: 1, minutes: DAY_START, tick: 0, late: false, dawnGold: 0, dawnXp: 0 });
play(w, `wait ${STEPS_PER_MINUTE - 1}`);
assert.equal(w.time.minutes, DAY_START);
play(w, 'wait 1');
assert.deepEqual([w.time.minutes, w.time.tick], [DAY_START + 1, 0]);
play(w, `wait ${STEPS_PER_MINUTE * 59}`);
assert.equal(clockText(w.time.minutes), '7:00 AM');
assert.ok(Math.abs(DAY_SECONDS - 6 * 60) < 15, `a day is about 6 minutes (${DAY_SECONDS} s)`);
assert.equal((DAY_END - DAY_START) * STEPS_PER_MINUTE / STEP_HZ, DAY_SECONDS);

// going to bed: only next to the bed, and then the next day begins at 6 AM with health and mana full
w = newWorld(1);
assert.ok(!nearBed(w));
assert.deepEqual(play(w, 'sleep'), [], 'no bed here, no sleep');
assert.equal(w.time.day, 1);
grant(w, [], { gold: 7, xp: 3 });
w.mage.hp = 40; w.mage.mana = 10;
play(w, `${TO_BED}; clock 21:30`);
assert.ok(nearBed(w));
let events = play(w, 'sleep');
// (other systems may answer the morning in the same step, as requests do by opening the day's)
assert.deepEqual(events.filter(e => e.type === 'day-ended' || e.type === 'day-started'), [
  { type: 'day-ended', day: 1, reason: 'slept', minutes: 21 * 60 + 30, gold: 7, xp: 3 },
  { type: 'day-started', day: 2, late: false },
]);
assert.deepEqual(w.time, { day: 2, minutes: DAY_START, tick: 0, late: false, dawnGold: 7, dawnXp: 3 });
assert.deepEqual([w.mage.hp, w.mage.mana, w.mage.area, w.mage.x, w.mage.y], [w.mage.maxHp, w.mage.maxMana, 'tower', tower.start.x, tower.start.y]);
// the next day's summary counts only that day's earnings
grant(w, [], { gold: 5 });
events = play(w, `${TO_BED}; sleep`);
assert.deepEqual(eventsOf(events, 'day-ended')[0], { type: 'day-ended', day: 2, reason: 'slept', minutes: DAY_START, gold: 5, xp: 0 });

// still awake at 1 AM: he passes out wherever he is, mid-cast or not, and wakes late with half his mana
w = newWorld(1);
play(w, 'walk e 30; rune 1; cast; wait 20');
w.time.minutes = DAY_END - 1; w.time.tick = STEPS_PER_MINUTE - 12; // twelve steps before 1 AM, mid-cast
assert.equal(w.mage.state, 'cast');
events = play(w, `wait ${STEPS_PER_MINUTE}`);
assert.deepEqual(eventsOf(events, 'day-ended').map(e => e.reason), ['passed-out']);
assert.deepEqual(eventsOf(events, 'day-started'), [{ type: 'day-started', day: 2, late: true }]);
assert.equal(eventsOf(events, 'cast-end').length, 0, 'the cast he was in is dropped');
assert.deepEqual([w.time.day, w.time.minutes, w.time.late], [2, LATE_WAKE, true]);
assert.deepEqual([w.mage.hp, w.mage.casting, w.spells.shots.length], [w.mage.maxHp, null, 0]);
// half a bar on waking late, and whatever has trickled back in the steps since
assert.ok(w.mage.mana >= w.mage.maxMana / 2 && w.mage.mana <= w.mage.maxMana / 2 + Math.ceil(STEPS_PER_MINUTE / MANA_REGEN_STEPS), `woke late with ${w.mage.mana} mana`);
// a good night after that puts the day back to normal
play(w, `${TO_BED}; sleep`);
assert.deepEqual([w.time.day, w.time.minutes, w.time.late, w.mage.mana], [3, DAY_START, false, w.mage.maxMana]);

// nobody presses anything: every day is as long as the last, and each ends at 1 AM
w = newWorld(4);
const firstDay = (DAY_END - DAY_START) * STEPS_PER_MINUTE, lateDay = (DAY_END - LATE_WAKE) * STEPS_PER_MINUTE;
const ends: number[] = [];
for (let i = 0; i < firstDay + lateDay * 2; i++) if (stepWorld(w, IDLE).some(e => e.type === 'day-ended')) ends.push(w.step);
assert.deepEqual(ends, [firstDay, firstDay + lateDay, firstDay + lateDay * 2]);
assert.equal(w.time.day, 4);

// waking with someone standing on his spot: he wakes beside them, not inside them
w = newWorld(1);
const maren = must(stateIn(w, 'town').actors.find(a => a.id === 'maren'), "stateIn(w, 'town').actors.find(a => a.id === 'maren')");
stateIn(w, 'town').actors.splice(stateIn(w, 'town').actors.indexOf(maren), 1);
stateIn(w, 'tower').actors.push(maren);
maren.x = tower.start.x; maren.y = tower.start.y;
play(w, `${TO_BED}; sleep`);
assert.ok(canStand(tower, w.mage.x, w.mage.y, w.mage.feet, stateIn(w, 'tower').actors, w.mage));
assert.ok(Math.hypot(w.mage.x - tower.start.x, w.mage.y - tower.start.y) <= 32);

// the week: seven days. A defense night comes every third day: day 4 first, then day 7, which closes the week
assert.deepEqual([1, 7, 8, 14, 15].map(dayOfWeek), [1, 7, 1, 7, 1]);
assert.deepEqual([1, 7, 8, 15].map(weekOf), [1, 1, 2, 3]);
assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 10].map(daysToDefense), [3, 2, 1, 0, 2, 1, 0, 2, 0]);
assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14].filter(isDefenseDay), [4, 7, 10, 13]);
assert.deepEqual([4, 7, 10].map(nightNumber), [1, 2, 3]);
assert.deepEqual([4, 7, 10, 14].map(closesWeek), [false, true, false, false], 'only the night of a week\'s seventh day closes it');

// how the time reads and looks
assert.deepEqual([360, 719, 720, 1439, 1440, 1499].map(m => clockText(m)), ['6:00 AM', '11:59 AM', '12:00 PM', '11:59 PM', '12:00 AM', '12:59 AM']);
assert.equal(clockText(1439, 10), '11:50 PM');
// time left is shown in ten-minute steps, rounded up: it reads 0 only once it is over
assert.deepEqual([133, 130, 121, 10, 0.2, 0, -3].map(m => roughMinutes(m)), [140, 130, 130, 10, 10, 0, 0]);
assert.equal(roughMinutes(7, 1), 7);
assert.deepEqual([360, 1079, 1080, 1260, 1499].map(phaseOf), ['day', 'day', 'evening', 'night', 'night']);
assert.deepEqual(skyColour(12 * 60), [255, 255, 255], 'midday is untinted');
const night = skyColour(DAY_END - 1);
assert.ok(night[2] > night[0] && night[0] < 100, 'the night is dark and blue');
for (let m = DAY_START; m < DAY_END; m++) for (const v of skyColour(m)) assert.ok(Number.isInteger(v) && v >= 0 && v <= 255);

// the dev script's clock command
assert.throws(() => play(newWorld(), 'clock 1:00'), /the day ends at 1:00/);
assert.throws(() => play(newWorld(), 'clock noon'), /expected a time/);

// --- saves ---------------------------------------------------------------------------------------------------
// save text reads back as the same World, mid-cast with a shot in flight and the clock part way through a minute
w = newWorld(3);
play(w, 'walk e 40; rune 1; cast; wait 37; walk s 5; rune 1; cast; wait 11');
assert.ok(w.spells.shots.length === 1 && w.mage.state === 'cast' && w.time.tick > 0);
let loaded = must(loadSave(saveText(w)), 'loadSave(saveText(w))');
assert.deepEqual(loaded, w);
const rest = `wait 40; walk nw 90; rune 3; cast; wait 50; ${TO_BED}; sleep; walk e 30`;
assert.deepEqual(play(loaded, rest), play(w, rest));
assert.deepEqual(loaded, w);
assert.equal(loaded.time.day, 2);

// what is not a save is refused, quietly
const text = saveText(newWorld(2));
for (const bad of ['', 'not json', 'null', '[]', '{}', '{"game":"spellhaven"}', '{"game":"other","version":2,"world":{}}',
  text.replace('"game":"spellhaven"', '"game":"chess"'), text.slice(0, text.length / 2)]) assert.equal(loadSave(bad), null, bad.slice(0, 40));
const edit = (change: (save: Obj) => void): World | null => {
  const save = parseObj(text);
  change(save);
  return loadSave(JSON.stringify(save));
};
assert.equal(edit(s => { s.version = obj(s, 'world').version = WORLD_VERSION + 1; }), null, 'a save from a newer build');
assert.equal(edit(s => { s.version = 0; obj(s, 'world').version = 0; }), null, 'a version with no way up');
assert.equal(edit(s => { obj(s, 'world.mage').area = 'the-moon'; }), null, 'an area this build does not have');
assert.equal(edit(s => { obj(s, 'world.mage').x = null; }), null);
assert.equal(edit(s => { const areas = obj(s, 'world.areas'); delete areas.town; areas.town = 3; }), null);

// saving began at version 6: a World from before it has no way up and is dropped
assert.equal(edit(s => { s.version = obj(s, 'world').version = 5; }), null, 'a save from before saving began');
// a version 6 save (before the hotbar) is brought up: the mage is handed his staff, on the hotbar and in his hand
{
  const old = must(edit(s => { const world = obj(s, 'world'); s.version = world.version = 6; world.bag = { items: { herb: 2 }, trip: {} }; }), 'the version 6 save');
  assert.equal(old.version, WORLD_VERSION);
  assert.deepEqual(old.bag.items, { herb: 2, staff: 1 });
  assert.deepEqual([old.bag.bar[0], old.bag.held, old.bag.bar.length], ['staff', 0, 6]);
}

// a save from before a system or a field existed is given the new game's value for it, and nothing else changes
loaded = must(edit(s => { const world = obj(s, 'world'), progress = obj(world, 'progress'); delete world.tower; delete progress.unlocks; progress.gold = 9; obj(world, 'time').day = 5; }), 'the save with fields taken out');
assert.deepEqual(loaded.tower, newWorld().tower);
assert.deepEqual([loaded.progress.unlocks, loaded.progress.gold, loaded.time.day], [[], 9, 5]);

// storage: Node has no browser storage, so text is kept in memory and says so
assert.equal(storageKept(), false);
assert.equal(readText('test-slot'), null);
assert.equal(writeText('test-slot', 'abc'), false);
assert.equal(readText('test-slot'), 'abc');
removeText('test-slot');
assert.equal(readText('test-slot'), null);

console.log('time ok');
