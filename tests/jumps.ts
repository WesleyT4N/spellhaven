// The jump points of the dev build's "Jump to" menu (src/dev/jumps.ts): the test player plays the week and a
// save is kept at each point. This checks that every point is there, loads as a save, is where its name says,
// and can be played on from; and that the Cheats menu's edits leave a World the rules still accept.
import assert from 'node:assert/strict';
import { jumpWorld, makeJumps } from '../src/dev/jumps';
import { CHEATS } from '../src/dev/devMenus';
import { nightOn } from '../src/game/defense';
import { runeKnown } from '../src/game/runes';
import { RUNES } from '../src/game/data/runes';
import { IDLE } from '../src/game/intent';
import { loadSave, saveText } from '../src/game/save';
import { DAY_START, EVENING_START, isDefenseDay } from '../src/game/calendar';
import { stepWorld } from '../src/game/world';
import { must } from '../src/must';

const jumps = makeJumps();
const ids = jumps.map(j => j.id);
assert.equal(new Set(ids).size, ids.length, 'no point twice');
assert.deepEqual(ids.slice(0, 3), ['square', 'first-jobs', 'arrived'], 'the first points are the square, the villagers\' first jobs done and the end of the arrival');
for (let day = 2; day <= 8; day++) assert.ok(ids.includes(`day-${day}`), `the morning of day ${day} is there`);
assert.ok(ids.includes('day-7-evening'), 'the evening before the defense night is there');

for (const j of jumps) {
  const w = jumpWorld(j);
  assert.notEqual(jumpWorld(j), w, 'each jump gets a World of its own');
  const day = /^day-(\d+)/.exec(j.id);
  if (day) assert.equal(w.time.day, Number(day[1]), `${j.id} is on its day`);
  if (/^day-\d+$/.test(j.id)) {
    assert.equal(w.time.minutes, DAY_START, `${j.id} is a morning`);
    assert.equal(w.mage.area, 'tower', `${j.id} wakes at home`);
  }
  if (j.id.endsWith('-evening')) {
    assert.ok(isDefenseDay(w.time.day) && w.time.minutes >= EVENING_START && !nightOn(w), `${j.id} is the evening of a night still to come`);
    assert.ok(w.defense.placed.length >= 3, `${j.id} has the defenses set (${w.defense.placed.length})`);
  }
  if (j.id === 'square') assert.deepEqual([w.time.day, w.story.beat], [1, 'meet'], 'the villagers are still to be met');
  if (j.id === 'first-jobs') assert.deepEqual([w.time.day, w.story.beat], [1, 'ask-maren'], 'Maren is the one to see next');
  if (j.id === 'arrived') {
    assert.equal(w.time.day, 1);
    assert.ok(w.story.guided && must(w.villagers.byId.maren, 'w.villagers.byId.maren').met, 'the arrival is behind him');
  }
  assert.equal(j.night === true, isDefenseDay(w.time.day), `${j.id} is marked if its day has a defense night`);
  assert.ok(j.label.length <= (j.night ? 24 : 30), `"${j.label}" fits its button`);
  assert.ok(w.mage.hp > 0, `${j.id}: he is on his feet`);
  // it plays on: ten seconds of standing still, and the save it makes then loads again
  for (let i = 0; i < 600; i++) stepWorld(w, { ...IDLE });
  assert.ok(loadSave(saveText(w)), `${j.id} still saves after playing on`);
}

// the evening point runs into the night by itself
const eve = jumpWorld(must(jumps.find(j => j.id === 'day-7-evening'), "jumps.find(j => j.id === 'day-7-evening')"));
for (let i = 0; i < 60 * 60 * 6 && !nightOn(eve); i++) stepWorld(eve, { ...IDLE });
assert.ok(nightOn(eve), 'the night comes');

// the cheats: every one runs on a morning's World, and the World steps and saves afterwards
const w = jumpWorld(must(jumps.find(j => j.id === 'day-3'), "jumps.find(j => j.id === 'day-3')"));
let slept = 0;
const scene = { sleepSoon: (): void => { slept++; } };
const gold = w.progress.gold;
for (const cheat of CHEATS) {
  assert.ok(cheat.label(w).length > 0 && cheat.label(w).length <= 30, `"${cheat.label(w)}" fits its button`);
  cheat.run(w, scene);
  for (let i = 0; i < 30; i++) stepWorld(w, { ...IDLE });
}
assert.equal(w.progress.gold, gold + 100);
assert.ok(RUNES.every(r => runeKnown(w, r)), 'every rune is unlocked');
assert.equal(slept, 1, 'the sleep cheat asks the scene to press sleep');
assert.ok(loadSave(saveText(w)), 'a cheated World still saves');
// the sleep cheat stands him where the bed takes him
const bedside = jumpWorld(must(jumps.find(j => j.id === 'day-3'), "jumps.find(j => j.id === 'day-3')"));
must(CHEATS.find(c => c.label(bedside) === 'Sleep until morning'), "CHEATS.find(c => c.label(bedside) === 'Sleep until morning')").run(bedside, scene);
assert.ok(stepWorld(bedside, { ...IDLE, sleep: true }).some(e => e.type === 'day-ended'), 'sleeping from the cheat ends the day');
console.log('jumps ok');
