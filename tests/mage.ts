// The mage's rules: walking with easing, facing, sliding along walls, casting, and the dodge roll.
import assert from 'node:assert/strict';
import { dirOf, vecOf } from '../src/game/actors';
import { town } from '../src/game/areas/town';
import { STEP_HZ } from '../src/game/clock';
import { spellRow } from '../src/game/data/spells';
import { eventsOf } from '../src/game/events';
import { IDLE } from '../src/game/intent';
import { landEffect } from '../src/game/effects';
import { ACCEL_STEPS, ROLL_INVULN, ROLL_REST, ROLL_SPEED, ROLL_STEPS, STOP_STEPS, WALK_SPEED } from '../src/game/mage';
import { newWorld, stepWorld } from '../src/game/world';

assert.equal(dirOf(1, 0), 'east');
assert.equal(dirOf(-1, 1), 'south-west');
assert.equal(dirOf(0, -1), 'north');
assert.equal(dirOf(0, 0), null);
assert.deepEqual(vecOf('west'), { x: -1, y: 0 });

const east = { ...IDLE, x: 1 }, southEast = { ...IDLE, x: 1, y: 1 };

// walking eases in: each step is faster than the last until top speed, reached after ACCEL_STEPS, then steady
const TOP = WALK_SPEED / STEP_HZ, near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
let w = newWorld();
const x0 = w.mage.x, y0 = w.mage.y;
assert.deepEqual({ x: x0, y: y0 }, town.start);
let last = 0;
for (let i = 1; i <= ACCEL_STEPS + 5; i++) {
  const x = w.mage.x;
  stepWorld(w, east);
  const moved = w.mage.x - x;
  if (i <= ACCEL_STEPS) assert.ok(moved > last + 1e-9 && moved <= TOP + 1e-9, 'he speeds up');
  else assert.ok(near(moved, TOP), 'then holds top speed');
  last = moved;
}
assert.ok(w.mage.y === y0 && near(w.mage.vx, TOP));
assert.equal(w.mage.state, 'walk');
assert.equal(w.mage.dir, 'east');
// letting go slides him to a stop within STOP_STEPS, a few pixels on
const xr = w.mage.x;
stepWorld(w, IDLE);
assert.equal(w.mage.state, 'idle');
assert.ok(w.mage.vx > 0 && w.mage.vx < TOP, 'still sliding');
for (let i = 1; i < STOP_STEPS; i++) stepWorld(w, IDLE);
assert.equal(w.mage.vx, 0);
const xs = w.mage.x;
assert.ok(xs > xr + 2 && xs < xr + TOP * STOP_STEPS / 2 + 1e-9);
stepWorld(w, IDLE);
assert.equal(w.mage.x, xs);
// turning round is eased too: he slows, stops and comes back, never jumping to full speed the other way
for (let i = 0; i < 20; i++) stepWorld(w, east);
stepWorld(w, { ...IDLE, x: -1 });
assert.ok(w.mage.vx > 0 && (w.mage.dir as string) === 'west', 'he faces the new way at once but still drifts east for a moment');
for (let i = 0; i < 2 * ACCEL_STEPS; i++) stepWorld(w, { ...IDLE, x: -1 });
assert.ok(near(w.mage.vx, -TOP));
// a diagonal tops out at the same speed as a straight line
w = newWorld();
for (let i = 0; i < STEP_HZ; i++) stepWorld(w, southEast);
assert.ok(near(Math.hypot(w.mage.vx, w.mage.vy), TOP));
stepWorld(w, IDLE);
assert.equal(w.mage.state, 'idle');
assert.equal(w.mage.dir, 'south-east', 'he keeps facing the way he walked');

// casting roots him for the spell's cast time, and reports its start and end once each
w = newWorld();
const steps = spellRow(w.spells.selected).castSteps;
const started = stepWorld(w, { ...IDLE, cast: true });
assert.deepEqual(eventsOf(started, 'cast-start').map(e => [e.spell, e.steps]), [['fireball', steps]]);
assert.equal(w.mage.state, 'cast');
const cx = w.mage.x;
let ends = 0;
for (let i = 0; i < steps - 1; i++) ends += eventsOf(stepWorld(w, { ...east, cast: true }), 'cast-end').length;
assert.equal(w.mage.state, 'cast');
assert.equal(w.mage.x, cx);
assert.equal(ends, 0);
assert.equal(eventsOf(stepWorld(w, east), 'cast-end').length, 1);
assert.equal(w.mage.casting, null);
stepWorld(w, east);
assert.equal(w.mage.state, 'walk');
// a cast stops him dead, even from a run
w = newWorld();
for (let i = 0; i < 20; i++) stepWorld(w, east);
stepWorld(w, { ...east, cast: true });
assert.deepEqual([w.mage.vx, w.mage.vy], [0, 0]);

// walking into the well stops him, and pushing diagonally slides him along it
const well = town.props.find(t => t.id === 'well')!;
w = newWorld();
w.mage.x = well.x - 60; w.mage.y = well.y - 4;
for (let i = 0; i < 3 * STEP_HZ; i++) stepWorld(w, east);
assert.ok(w.mage.x < well.x - well.solid!.halfW, 'the well blocks');
const stuckX = w.mage.x;
for (let i = 0; i < STEP_HZ; i++) stepWorld(w, southEast);
assert.ok(w.mage.y > well.y - 4 && w.mage.x >= stuckX, 'he slides along it');

// a villager blocks him too
w = newWorld();
const maren = w.areas.town.actors.find(a => a.id === 'maren')!;
w.mage.x = maren.x - 40; w.mage.y = maren.y;
for (let i = 0; i < 2 * STEP_HZ; i++) stepWorld(w, east);
assert.ok(w.mage.x <= maren.x - maren.feet.halfW - w.mage.feet.halfW, 'Maren is in the way');

// --- the dodge roll ---
const roll = { ...IDLE, roll: true };
// from a standstill he rolls the way he faces: a quick burst that covers about two tiles, reported once
w = newWorld();
w.mage.dir = 'east';
let rolls = eventsOf(stepWorld(w, roll), 'roll-start');
assert.deepEqual(rolls, [{ type: 'roll-start', actor: 'mage', x: x0, y: y0, dir: 'east' }]);
assert.equal(w.mage.state, 'roll');
assert.ok(near(w.mage.x - x0, ROLL_SPEED / STEP_HZ), 'the first step is the fastest');
// the direction is locked: holding west, pressing cast or roll again changes nothing until it ends
for (let i = 1; i < ROLL_STEPS; i++) {
  const x = w.mage.x;
  assert.deepEqual(stepWorld(w, { ...IDLE, x: -1, cast: true, roll: true }), []);
  assert.ok(w.mage.state === 'roll' && w.mage.dir === 'east' && w.mage.x - x >= TOP);
}
const rolled = w.mage.x - x0;
assert.ok(rolled > 55 && rolled < 64 && w.mage.y === y0, `a roll covers a little under two tiles (${rolled})`);
// he comes out of it at a walk and slides to a stop
stepWorld(w, IDLE);
assert.equal(w.mage.state, 'idle');
assert.ok(w.mage.vx > 0 && w.mage.vx <= TOP);
// he cannot roll again until he has rested
for (let i = 1; i < ROLL_REST; i++) assert.equal(eventsOf(stepWorld(w, roll), 'roll-start').length, 0);
assert.equal(w.mage.rollCd, 1);
stepWorld(w, IDLE);
assert.equal(eventsOf(stepWorld(w, roll), 'roll-start').length, 1);
// with a direction held he rolls that way, whatever he was facing
w = newWorld();
rolls = eventsOf(stepWorld(w, { ...roll, x: -1, y: -1 }), 'roll-start');
assert.equal(rolls[0].dir, 'north-west');
assert.ok(w.mage.x < x0 && w.mage.y < y0);
// nothing can hurt him for the first ROLL_INVULN steps of a roll; after that he can be hit again
w = newWorld();
const bite = (): number => {
  const events: ReturnType<typeof stepWorld> = [];
  landEffect(w, events, { tag: 'force', damage: 5 }, { id: 'something', team: 'wild' }, { kind: 'actor', id: 'mage' }, w.mage.x, w.mage.y);
  assert.equal(eventsOf(events, 'effect-landed').length, 1, 'the effect is still reported');
  return eventsOf(events, 'actor-hurt').length;
};
stepWorld(w, roll);
for (let i = 1; i < ROLL_INVULN; i++) { assert.equal(bite(), 0, `dodged on step ${i}`); stepWorld(w, IDLE); }
assert.equal(bite(), 0);
assert.equal(w.mage.hp, w.mage.maxHp);
stepWorld(w, IDLE);
assert.equal(w.mage.invuln, 0);
assert.equal(bite(), 1, 'the end of the roll is not safe');
assert.equal(w.mage.hp, w.mage.maxHp - 5);
// he cannot roll out of a cast
w = newWorld();
stepWorld(w, { ...IDLE, cast: true });
assert.deepEqual(stepWorld(w, roll), []);
assert.equal(w.mage.state, 'cast');
// rolling into the well stops him flush against it, not inside it and not short of it
w = newWorld();
w.mage.x = well.x - well.solid!.halfW - w.mage.feet.halfW - 21.5; w.mage.y = well.y - 4; w.mage.dir = 'east';
for (let i = 0; i <= ROLL_STEPS; i++) stepWorld(w, i ? IDLE : roll);
const gap = well.x - well.solid!.halfW - w.mage.feet.halfW - w.mage.x;
assert.ok(gap >= 0 && gap < 2, `flush against the well (${gap})`);
assert.equal(w.mage.vx, 0, 'the wall takes his speed');
// with no HP left he does nothing
w = newWorld();
for (let i = 0; i < 10; i++) stepWorld(w, east);
w.mage.hp = 0;
const xd = w.mage.x;
stepWorld(w, { ...east, roll: true });
assert.ok(w.mage.x === xd && w.mage.vx === 0 && w.mage.state !== 'roll');

console.log('mage ok');
