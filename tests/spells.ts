// Casting: the rune circle plays during the cast, and each placeholder spell starts its effects when it goes off.
import assert from 'node:assert/strict';
import { EFFECTS, fxFrame, fxSteps, spawnFx, stepFx, type Fx } from '../src/game/fx';
import { CAST_STEPS, newMage, stepMage } from '../src/game/mage';
import { castEnd, castStart, newSpells, SHOT_RANGE, stepSpells } from '../src/game/spells';
import { things } from '../src/game/town';

// every sheet's layout adds up
for (const [name, d] of Object.entries(EFFECTS)) {
  assert.ok(d.frames > 0 && d.columns > 0 && d.fps > 0 && d.anchor.length === 2, name);
  assert.ok(d.layer === 'behind' || d.layer === 'front', `${name} layer`);
}

// a one-shot effect holds its last frame and is removed when it has played through
const list: Fx[] = [];
const once = spawnFx(list, 'fireball-impact', 0, 0);
for (let i = 0; i < fxSteps('fireball-impact') - 1; i++) stepFx(list);
assert.equal(list.length, 1);
assert.equal(fxFrame(once), EFFECTS['fireball-impact'].frames - 1);
stepFx(list);
assert.equal(list.length, 0);

// stepMage reports the cast's start and end, and the circle lasts exactly that long
const names = (s: { fx: Fx[] }): string[] => s.fx.map(f => f.name).sort();
let m = newMage(), s = newSpells();
assert.equal(stepMage(m, { x: 0, y: 0, cast: true }), 'cast-start');
castStart(s, m);
assert.deepEqual(names(s), ['cast-circle-ground', 'cast-circle-motes']);
let ended = 0;
for (let i = 0; i < CAST_STEPS; i++) {
  if (stepMage(m, { x: 0, y: 0, cast: false }) === 'cast-end') ended++;
  stepSpells(s);
}
assert.equal(ended, 1);
assert.equal(s.fx.length, 0, 'the circle is gone when the cast ends');

// fireball: flies the way he faces, bursts at the end of its range
m.dir = 'east';
castEnd(s, m);
assert.deepEqual(names(s), ['fireball-shot']);
let steps = 0;
while (s.shots.length) { stepSpells(s); assert.ok(++steps < 600); }
assert.deepEqual(names(s), ['fireball-impact']);
assert.ok(Math.abs(s.fx[0].x - (m.x + SHOT_RANGE)) <= 4, 'it bursts at the end of its range');

// fireball: bursts early on something solid (the well, fired from just west of it)
const well = things.find(t => t.id === 'well')!;
m = newMage(); s = newSpells();
m.x = well.x - 60; m.y = well.y - 8; m.dir = 'east';
castEnd(s, m);
while (s.shots.length) stepSpells(s);
assert.ok(s.fx[0].x < well.x, 'the well stops it');

// sprinkle mirrors when he faces west; heal plays both of its layers on him
s = newSpells(); s.selected = 'sprinkle'; m.dir = 'north-west';
castEnd(s, m);
assert.ok(s.fx[0].flip && s.fx[0].x < m.x);
s = newSpells(); s.selected = 'heal';
castEnd(s, m);
assert.deepEqual(names(s), ['heal-plus', 'heal-ring']);

console.log('spells ok');
