// The mage's rules: walking with easing, facing, sliding along walls, casting, and the dodge step.
import assert from 'node:assert/strict';
import { dirOf, vecOf } from '../src/game/actors';
import { town } from '../src/game/areas/town';
import { STEP_HZ } from '../src/game/clock';
import { spellRow } from '../src/game/data/spells';
import { eventsOf } from '../src/game/events';
import { IDLE } from '../src/game/intent';
import { landEffect } from '../src/game/effects';
import { ACCEL_STEPS, CAST_WALK, DODGE_INVULN, DODGE_REST, DODGE_SPEED, DODGE_STEPS, STOP_STEPS, WALK_SPEED } from '../src/game/mage';
import { newWorld, stepWorld } from '../src/game/world';
import { stateIn } from '../src/game/here';
import { must } from '../src/must';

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
assert.ok(w.mage.vx > 0, 'he still drifts east for a moment');
assert.equal(w.mage.dir, 'west', 'but faces the new way at once');
for (let i = 0; i < 2 * ACCEL_STEPS; i++) stepWorld(w, { ...IDLE, x: -1 });
assert.ok(near(w.mage.vx, -TOP));
// a diagonal tops out at the same speed as a straight line
w = newWorld();
for (let i = 0; i < STEP_HZ; i++) stepWorld(w, southEast);
assert.ok(near(Math.hypot(w.mage.vx, w.mage.vy), TOP));
stepWorld(w, IDLE);
assert.equal(w.mage.state, 'idle');
assert.equal(w.mage.dir, 'south-east', 'he keeps facing the way he walked');

// casting slows him to a shuffle for the spell's cast time, keeps him facing the way he aimed, and reports its
// start and end once each
w = newWorld();
const steps = spellRow('fireball').castSteps;
stepWorld(w, { ...IDLE, rune: 0 });
const started = stepWorld(w, { ...IDLE, cast: true });
assert.deepEqual(eventsOf(started, 'cast-start').map(e => [e.spell, e.steps]), [['fireball', steps]]);
assert.equal(w.mage.state, 'cast');
assert.equal(w.mage.dir, 'south');
const cx = w.mage.x;
let ends = 0;
for (let i = 0; i < steps - 1; i++) ends += eventsOf(stepWorld(w, { ...east, cast: true }), 'cast-end').length;
assert.equal(w.mage.state, 'cast');
assert.ok(w.mage.x > cx && w.mage.x - cx <= (steps - 1) * CAST_WALK * WALK_SPEED / STEP_HZ + 1e-9 && near(w.mage.vx, CAST_WALK * WALK_SPEED / STEP_HZ), 'he eases up to the cast walk and shuffles east');
assert.equal(w.mage.dir, 'south', 'and does not turn');
assert.equal(ends, 0);
const ended = stepWorld(w, east);
assert.equal(eventsOf(ended, 'cast-end').length, 1);
assert.deepEqual(eventsOf(ended, 'spell-cast').map(e => e.dir), ['south'], 'the spell goes the way he faced when he began');
assert.equal(w.mage.casting, null);
stepWorld(w, east);
assert.equal(w.mage.state, 'walk');
assert.equal(w.mage.dir, 'east');
// a cast drops him from a run to the shuffle at once
w = newWorld();
for (let i = 0; i < 20; i++) stepWorld(w, east);
stepWorld(w, { ...east, rune: 0 });
stepWorld(w, { ...east, cast: true });
assert.ok(Math.abs(Math.hypot(w.mage.vx, w.mage.vy) - WALK_SPEED * CAST_WALK / STEP_HZ) < 1e-9);

// walking into the well stops him, and pushing diagonally slides him along it
const well = must(town.props.find(t => t.id === 'well'), "town.props.find(t => t.id === 'well')");
w = newWorld();
w.mage.x = well.x - 60; w.mage.y = well.y - 4;
for (let i = 0; i < 3 * STEP_HZ; i++) stepWorld(w, east);
assert.ok(w.mage.x < well.x - must(well.solid, 'well.solid').halfW, 'the well blocks');
const stuckX = w.mage.x;
for (let i = 0; i < STEP_HZ; i++) stepWorld(w, southEast);
assert.ok(w.mage.y > well.y - 4 && w.mage.x >= stuckX, 'he slides along it');

// a villager blocks him too
w = newWorld();
const maren = must(stateIn(w, 'town').actors.find(a => a.id === 'maren'), "stateIn(w, 'town').actors.find(a => a.id === 'maren')");
w.mage.x = maren.x - 40; w.mage.y = maren.y;
for (let i = 0; i < 2 * STEP_HZ; i++) stepWorld(w, east);
assert.ok(w.mage.x <= maren.x - maren.feet.halfW - w.mage.feet.halfW, 'Maren is in the way');

// --- the dodge step ---
const dodge = { ...IDLE, dodge: true };
// from a standstill he dodges the way he faces: a quick burst that covers a little under two tiles, reported once
w = newWorld();
w.mage.dir = 'east';
let dodges = eventsOf(stepWorld(w, dodge), 'dodge-start');
assert.deepEqual(dodges, [{ type: 'dodge-start', actor: 'mage', x: x0, y: y0, dir: 'east' }]);
assert.equal(w.mage.state, 'dodge');
assert.ok(near(w.mage.x - x0, DODGE_SPEED / STEP_HZ), 'the first step is the fastest');
// the direction is locked: holding west or pressing dodge again changes nothing until it ends
for (let i = 1; i < DODGE_STEPS; i++) {
  const x = w.mage.x;
  assert.deepEqual(stepWorld(w, { ...IDLE, x: -1, dodge: true }), []);
  assert.ok(w.mage.state === 'dodge' && w.mage.dir === 'east' && w.mage.x - x >= TOP);
}
const dodged = w.mage.x - x0;
assert.ok(dodged > 54 && dodged < 60 && w.mage.y === y0, `a dodge covers a little under two tiles (${dodged})`);
// he comes out of it at a walk and slides to a stop
stepWorld(w, IDLE);
assert.equal(w.mage.state, 'idle');
assert.ok(w.mage.vx > 0 && w.mage.vx <= TOP);
// he cannot dodge again until he has rested
for (let i = 1; i < DODGE_REST; i++) assert.equal(eventsOf(stepWorld(w, dodge), 'dodge-start').length, 0);
assert.equal(w.mage.dodgeCd, 1);
stepWorld(w, IDLE);
assert.equal(eventsOf(stepWorld(w, dodge), 'dodge-start').length, 1);
// with a direction held he dodges that way, whatever he was facing
w = newWorld();
dodges = eventsOf(stepWorld(w, { ...dodge, x: -1, y: -1 }), 'dodge-start');
assert.equal(must(dodges[0], 'dodges[0]').dir, 'north-west');
assert.ok(w.mage.x < x0 && w.mage.y < y0);
// nothing can hurt him for the first DODGE_INVULN steps of a dodge; after that he can be hit again
w = newWorld();
const bite = (): number => {
  const events: ReturnType<typeof stepWorld> = [];
  landEffect(w, events, { tag: 'force', damage: 5 }, { id: 'something', team: 'wild' }, { kind: 'actor', id: 'mage' }, w.mage.x, w.mage.y);
  assert.equal(eventsOf(events, 'effect-landed').length, 1, 'the effect is still reported');
  return eventsOf(events, 'actor-hurt').length;
};
stepWorld(w, dodge);
for (let i = 1; i < DODGE_INVULN; i++) { assert.equal(bite(), 0, `dodged on step ${i}`); stepWorld(w, IDLE); }
assert.equal(bite(), 0);
assert.equal(w.mage.hp, w.mage.maxHp);
stepWorld(w, IDLE);
assert.equal(w.mage.invuln, 0);
assert.equal(bite(), 1, 'the end of the dodge is not safe');
assert.equal(w.mage.hp, w.mage.maxHp - 5);
// a dodge interrupts a cast: the cast is cancelled, its spell never goes off, and he is dodging at once
w = newWorld();
stepWorld(w, { ...IDLE, rune: 0 });
stepWorld(w, { ...IDLE, cast: true });
for (let i = 0; i < 10; i++) stepWorld(w, IDLE);
let cut = stepWorld(w, { ...dodge, x: -1 });
assert.deepEqual(cut.map(e => e.type), ['cast-cancelled', 'dodge-start']);
assert.deepEqual(eventsOf(cut, 'cast-cancelled')[0], { type: 'cast-cancelled', actor: 'mage', spell: 'fireball' });
assert.ok(w.mage.state === 'dodge' && w.mage.casting === null && w.mage.dir === 'west' && w.mage.x < x0);
cut = [];
for (let i = 0; i < 120; i++) cut.push(...stepWorld(w, IDLE));
assert.deepEqual(cut, [], 'the cancelled spell never goes off');
assert.equal(w.spells.shots.length, 0);
// but a dodge that is still resting cannot interrupt: the cast carries on
w = newWorld();
stepWorld(w, { ...IDLE, rune: 0 });
stepWorld(w, dodge);
for (let i = 0; i < DODGE_STEPS; i++) stepWorld(w, IDLE);
stepWorld(w, { ...IDLE, cast: true });
assert.equal(w.mage.state, 'cast');
assert.deepEqual(stepWorld(w, dodge), []);
assert.equal(w.mage.state, 'cast');
// a cast pressed during a dodge is remembered and starts on the step the dodge ends
w = newWorld();
stepWorld(w, { ...IDLE, rune: 0 });
stepWorld(w, dodge);
assert.deepEqual(stepWorld(w, { ...IDLE, cast: true }), []);
assert.ok(w.mage.castQueued && w.mage.state === 'dodge');
for (let i = 2; i < DODGE_STEPS; i++) assert.deepEqual(stepWorld(w, IDLE), []);
assert.deepEqual(stepWorld(w, IDLE).map(e => e.type), ['cast-start']);
assert.equal(w.mage.state, 'cast');
assert.ok(!w.mage.castQueued);
// and only once: after that cast he is idle again
for (let i = 0; i < steps; i++) stepWorld(w, IDLE);
assert.equal(w.mage.state, 'idle');
for (let i = 0; i < 30; i++) assert.equal(eventsOf(stepWorld(w, IDLE), 'cast-start').length, 0);
// dodging into the well stops him flush against it, not inside it and not short of it
w = newWorld();
w.mage.x = well.x - must(well.solid, 'well.solid').halfW - w.mage.feet.halfW - 21.5; w.mage.y = well.y - 4; w.mage.dir = 'east';
for (let i = 0; i <= DODGE_STEPS; i++) stepWorld(w, i ? IDLE : dodge);
const gap = well.x - must(well.solid, 'well.solid').halfW - w.mage.feet.halfW - w.mage.x;
assert.ok(gap >= 0 && gap < 2, `flush against the well (${gap})`);
assert.equal(w.mage.vx, 0, 'the wall takes his speed');
// with no HP left he does nothing
w = newWorld();
for (let i = 0; i < 10; i++) stepWorld(w, east);
w.mage.hp = 0;
const xd = w.mage.x;
stepWorld(w, { ...east, dodge: true });
assert.ok(w.mage.x === xd && w.mage.vx === 0 && w.mage.state !== 'dodge');

console.log('mage ok');
