// The mage's rules: walking, facing, sliding along walls, and casting.
import assert from 'node:assert/strict';
import { dirOf, vecOf } from '../src/game/actors';
import { town } from '../src/game/areas/town';
import { STEP_HZ } from '../src/game/clock';
import { spellRow } from '../src/game/data/spells';
import { eventsOf } from '../src/game/events';
import { IDLE } from '../src/game/intent';
import { CAST_WALK, WALK_SPEED } from '../src/game/mage';
import { newWorld, stepWorld } from '../src/game/world';

assert.equal(dirOf(1, 0), 'east');
assert.equal(dirOf(-1, 1), 'south-west');
assert.equal(dirOf(0, -1), 'north');
assert.equal(dirOf(0, 0), null);
assert.deepEqual(vecOf('west'), { x: -1, y: 0 });

const east = { ...IDLE, x: 1 }, southEast = { ...IDLE, x: 1, y: 1 };

// one second of walking east covers WALK_SPEED pixels; a diagonal covers the same distance
let w = newWorld();
const x0 = w.mage.x, y0 = w.mage.y;
assert.deepEqual({ x: x0, y: y0 }, town.start);
for (let i = 0; i < STEP_HZ; i++) stepWorld(w, east);
assert.ok(Math.abs(w.mage.x - x0 - WALK_SPEED) < 1e-6 && w.mage.y === y0);
assert.equal(w.mage.state, 'walk');
assert.equal(w.mage.dir, 'east');
w = newWorld();
for (let i = 0; i < STEP_HZ; i++) stepWorld(w, southEast);
assert.ok(Math.abs(Math.hypot(w.mage.x - x0, w.mage.y - y0) - WALK_SPEED) < 1e-6);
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
assert.ok(Math.abs(w.mage.x - cx - (steps - 1) * CAST_WALK * WALK_SPEED / STEP_HZ) < 1e-6, 'he shuffles east at the cast walk');
assert.equal(w.mage.dir, 'south', 'and does not turn');
assert.equal(ends, 0);
const ended = stepWorld(w, east);
assert.equal(eventsOf(ended, 'cast-end').length, 1);
assert.deepEqual(eventsOf(ended, 'spell-cast').map(e => e.dir), ['south'], 'the spell goes the way he faced when he began');
assert.equal(w.mage.casting, null);
stepWorld(w, east);
assert.equal(w.mage.state, 'walk');
assert.equal(w.mage.dir, 'east');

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

console.log('mage ok');
