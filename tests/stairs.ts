// The stairs of an exit (src/game/crossing.ts): he walks up or down all of them before the screen closes on him, his
// place in the World stays at their foot until he is through, and each footfall is heard.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { TOWER_TOP } from '../src/game/areas/towerTop';
import { WORKSHOP } from '../src/game/areas/workshop';
import { CROSS_STEPS, onStairs, type OnStairs } from '../src/game/crossing';
import { eventsOf } from '../src/game/events';
import { UPGRADES } from '../src/game/data/upgrades';
import { loadSave, saveText } from '../src/game/save';
import { newWorld, stepWorld, type World } from '../src/game/world';
import { IDLE } from '../src/game/intent';
import { must } from '../src/must';
import { footstepAt } from '../src/scenes/sound';

/** In a tower with its top floor open, walk one way until he steps onto the stairs. */
function stepOn(script: string, y: number): World {
  const w = newWorld(5);
  play(w, `${UPGRADES.map(u => `upgrade ${u.id}; wait 2`).join('; ')}; ${script}`);
  for (let i = 0; i < 90 && w.crossing === 0; i++) stepWorld(w, { ...IDLE, y });
  assert.ok(w.crossing > CROSS_STEPS, 'he is on the stairs');
  return w;
}

for (const [script, walk, to, up] of [
  ['area tower; tp 1.5 3.8', -1, WORKSHOP, true], [`area ${WORKSHOP}; tp 6.95 3.7`, 1, 'tower', false],
  [`area ${WORKSHOP}; tp 1.5 3.8`, -1, TOWER_TOP, true], [`area ${TOWER_TOP}; tp 2.1 3.7`, 1, WORKSHOP, false],
] as const) {
  const w = stepOn(script, walk), from = { ...w.mage };
  const path: OnStairs[] = [must(onStairs(w), 'the stairs')];
  let feet = 0;
  while (w.crossing > CROSS_STEPS) {
    const events = stepWorld(w, { ...IDLE, x: 1, dodge: true });
    path.push(must(onStairs(w), 'the stairs'));
    if (footstepAt(w)) feet++;
    assert.equal(eventsOf(events, 'area-leaving').length, w.crossing === CROSS_STEPS ? 1 : 0, 'the screen begins to close once he is off the last stair');
    assert.deepEqual([w.mage.x, w.mage.y, w.mage.area], [from.x, from.y, from.area], 'his place in the World is where he stepped on');
  }
  const first = must(path[0], 'the first step'), last = must(path[path.length - 1], 'the last step');
  assert.deepEqual([first.x, first.y, Math.abs(first.h)], [from.x, from.y, 0], 'he starts from where he stood');
  assert.ok(path.every(p => p.dir === (up ? 'north' : 'south')));
  assert.ok(Math.abs(last.end) > 30 && Math.abs(last.h - last.end) < 3, `he ends at the end of them (${last.h} of ${last.end})`);
  for (let i = 1; i < path.length; i++) {
    const a = must(path[i - 1], 'a step'), b = must(path[i], 'a step');
    assert.ok(up ? b.h >= a.h && b.y <= a.y : b.h <= a.h && b.y >= a.y, 'he never turns back');
    assert.ok(Math.hypot(b.x - a.x, b.y - a.y) < 2.5 && Math.abs(b.h - a.h) < 2, `no jump at step ${i}`);
  }
  // he goes at one even pace once he is on them, not in a hop for each stair
  const pace = path.slice(14, -4).map((b, i) => b.h - must(path[i + 13], 'the step before').h);
  assert.ok(Math.max(...pace) - Math.min(...pace) < 1e-9, 'an even slope');
  assert.deepEqual([first.way, last.way, Math.sign(last.end)], [0, 1, up ? 1 : -1]);
  assert.ok(feet >= 3 && feet <= 6, `${feet} footfalls`);
  // he stands on the last stair, without a sound, while the screen closes
  const back = must(loadSave(saveText(w)), 'the save');
  for (let i = 1; i < CROSS_STEPS; i++) {
    assert.deepEqual(stepWorld(w, { ...IDLE }), []);
    const on = must(onStairs(w), 'the stairs');
    assert.deepEqual([on.walking, on.x, on.y, on.h, footstepAt(w)], [false, last.x, last.y, last.h, false]);
  }
  stepWorld(w, { ...IDLE });
  assert.deepEqual([w.mage.area, w.crossing, onStairs(w)], [to, 0, null]);
  play(back, `wait ${CROSS_STEPS}`);
  assert.equal(back.mage.area, to, 'a save made on the way arrives too');
}

// an exit with no stairs closes at once
{
  const w = newWorld(5);
  play(w, 'area tower; tp 4.5 8');
  for (let i = 0; i < 90 && w.crossing === 0; i++) stepWorld(w, { ...IDLE, y: 1 });
  assert.deepEqual([w.crossing, onStairs(w)], [CROSS_STEPS, null]);
}

console.log('stairs ok');
