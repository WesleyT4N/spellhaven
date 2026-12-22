// The transition's circle (src/scenes/iris.ts): its radius through a crossing and the opening after it.
import assert from 'node:assert/strict';
import { CROSS_STEPS } from '../src/game/crossing';
import { irisFull, irisRadius, IRIS_OPEN_STEPS } from '../src/scenes/iris';
import { must } from '../src/must';

// the radius that shows the whole screen reaches the furthest corner from wherever he stands
assert.ok(irisFull(0, 0, 640, 384) >= Math.hypot(640, 384) && irisFull(320, 192, 640, 384) >= Math.hypot(320, 192));
assert.ok(irisFull(600, 300, 640, 384) >= Math.hypot(600, 300));

const full = irisFull(500, 100, 640, 384);
// no crossing and no opening: no circle at all
assert.equal(irisRadius(0, 0, full), null);
// closing: it starts just inside the whole screen, only ever shrinks, stops for a moment around him, and is all but shut on the last step
const closing = Array.from({ length: CROSS_STEPS }, (_, i) => must(irisRadius(CROSS_STEPS - i, 0, full), 'irisRadius(CROSS_STEPS - i, 0, full)'));
assert.ok(must(closing[0], 'closing[0]') <= full && must(closing[0], 'closing[0]') > full * 0.9);
for (let i = 1; i < closing.length; i++) assert.ok(must(closing[i], 'closing[i]') <= must(closing[i - 1], 'closing[i - 1]'), `the circle grew at step ${i} of closing`);
{
  const held = closing.filter((r, i) => i > 0 && r === closing[i - 1]);
  assert.ok(held.length >= 4 && new Set(held).size === 1 && must(held[0], 'held[0]') > 10 && must(held[0], 'held[0]') < 40, 'it holds still around him for a few steps');
}
assert.ok(must(closing[closing.length - 1], 'closing[closing.length - 1]') < 8);
// opening: shut on the step he arrives (the last of closing and the first of opening meet in black), only ever grows, the same hold, and nearly the whole screen at the end
const opening = Array.from({ length: IRIS_OPEN_STEPS }, (_, i) => must(irisRadius(0, IRIS_OPEN_STEPS - i, full), 'irisRadius(0, IRIS_OPEN_STEPS - i, full)'));
assert.equal(opening[0], 0);
for (let i = 1; i < opening.length; i++) assert.ok(must(opening[i], 'opening[i]') >= must(opening[i - 1], 'opening[i - 1]'), `the circle shrank at step ${i} of opening`);
assert.ok(opening.filter((r, i) => i > 0 && r === opening[i - 1] && r > 10 && r < 40).length >= 4, 'the same hold as it opens');
assert.ok(must(opening[opening.length - 1], 'opening[opening.length - 1]') > full * 0.85);
// a crossing wins over an opening still going (he turned straight back): the circle closes from where the rule says
assert.equal(irisRadius(CROSS_STEPS, 5, full), closing[0]);
// on an exit's stairs, before it closes: no circle, or the one still opening
assert.equal(irisRadius(CROSS_STEPS + 1, 0, full), null);
assert.equal(irisRadius(CROSS_STEPS + 1, 5, full), irisRadius(0, 5, full));
// inside a room he is drawn bigger, and the circle that holds around him is as much bigger
assert.equal(irisRadius(Math.round(CROSS_STEPS * 0.3), 0, full, 1.5), must(irisRadius(Math.round(CROSS_STEPS * 0.3), 0, full), 'irisRadius(Math.round(CROSS_STEPS * 0.3), 0, full)') * 1.5);

console.log('iris ok');
