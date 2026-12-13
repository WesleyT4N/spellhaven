// The mage's rules: walking, facing, sliding along walls, and casting.
import assert from 'node:assert/strict';
import { CAST_STEPS, dirOf, newMage, stepMage, STEP_HZ, WALK_SPEED } from '../src/game/mage';
import { things } from '../src/game/town';

const still = { x: 0, y: 0, cast: false };

assert.equal(dirOf(1, 0), 'east');
assert.equal(dirOf(-1, 1), 'south-west');
assert.equal(dirOf(0, -1), 'north');
assert.equal(dirOf(0, 0), null);

// one second of walking east covers WALK_SPEED pixels; a diagonal covers the same distance
let m = newMage();
const x0 = m.x, y0 = m.y;
for (let i = 0; i < STEP_HZ; i++) stepMage(m, { x: 1, y: 0, cast: false });
assert.ok(Math.abs(m.x - x0 - WALK_SPEED) < 1e-6 && m.y === y0);
assert.equal(m.state, 'walk');
assert.equal(m.dir, 'east');
m = newMage();
for (let i = 0; i < STEP_HZ; i++) stepMage(m, { x: 1, y: 1, cast: false });
assert.ok(Math.abs(Math.hypot(m.x - x0, m.y - y0) - WALK_SPEED) < 1e-6);
stepMage(m, still);
assert.equal(m.state, 'idle');
assert.equal(m.dir, 'south-east', 'he keeps facing the way he walked');

// casting roots him for the length of the clip
m = newMage();
stepMage(m, { x: 0, y: 0, cast: true });
assert.equal(m.state, 'cast');
const cx = m.x;
for (let i = 0; i < CAST_STEPS - 1; i++) stepMage(m, { x: 1, y: 0, cast: false });
assert.equal(m.state, 'cast');
assert.equal(m.x, cx);
assert.equal(stepMage(m, { x: 1, y: 0, cast: false }), 'cast-end');
stepMage(m, { x: 1, y: 0, cast: false });
assert.equal(m.state, 'walk');

// walking into the well stops him, and pushing diagonally slides him along it
const well = things.find(t => t.id === 'well')!;
m = newMage();
m.x = well.x - 60; m.y = well.y - 4;
for (let i = 0; i < 3 * STEP_HZ; i++) stepMage(m, { x: 1, y: 0, cast: false });
assert.ok(m.x < well.x - well.solid!.halfW, 'the well blocks');
const stuckX = m.x;
for (let i = 0; i < STEP_HZ; i++) stepMage(m, { x: 1, y: 1, cast: false });
assert.ok(m.y > well.y - 4 && m.x >= stuckX, 'he slides along it');

console.log('mage ok');
