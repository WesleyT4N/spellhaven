// A phone's own keyboard and the game's screen (engine/keyboardRoom.ts): the game keeps its size while a name is being
// typed and the window only got shorter, and both naming screens then fit the rows left in sight.
import assert from 'node:assert/strict';
import { H, setView, view } from '../src/engine/gfx';
import { roomFor, setShownRows, shownRows } from '../src/engine/keyboardRoom';
import { NO_UI } from '../src/scenes/controls';
import { NameOverlay, type Naming } from '../src/scenes/overlays/naming';

const whole = { w: 962, h: 432, covered: false };
// the window made shorter (the Android app), or only the part of it in sight (a browser)
assert.deepEqual(roomFor(whole, { w: 962, h: 149, seen: 149 }, true), { ...whole, covered: true });
assert.deepEqual(roomFor(whole, { w: 962, h: 432, seen: 149 }, true), { ...whole, covered: true });
// it stays so for as long as the keyboard is up, and goes back with it
assert.deepEqual(roomFor({ ...whole, covered: true }, { w: 962, h: 160, seen: 160 }, true), { ...whole, covered: true });
assert.deepEqual(roomFor({ ...whole, covered: true }, { w: 962, h: 432, seen: 432 }, true), whole);
// a window resized with nothing being typed, a phone turned round, and a browser's bar are no keyboard
assert.deepEqual(roomFor(whole, { w: 962, h: 149, seen: 149 }, false), { w: 962, h: 149, covered: false });
assert.deepEqual(roomFor(whole, { w: 432, h: 962, seen: 300 }, true), { w: 432, h: 962, covered: false });
assert.deepEqual(roomFor(whole, { w: 962, h: 380, seen: 380 }, true), { w: 962, h: 380, covered: false });
assert.deepEqual(roomFor(null, { w: 962, h: 149, seen: 149 }, true), { w: 962, h: 149, covered: false });

// the rows in sight are never more than the screen has
setShownRows(9999);
assert.equal(shownRows(), H);

// on a phone about a third of the screen is left: the button that takes the name is there to be tapped, on the narrowest screen too
const takes = (what: Naming, rows: number): number => {
  setShownRows(rows);
  let n = 0;
  for (let y = 1; y < rows; y += 4) for (let x = 1; x < view.w; x += 6) {
    let named = '';
    const o = new NameOverlay(what, name => { named = name; });
    o.update({ ...NO_UI, tap: { x, y } });
    if (named) n++;
  }
  return n;
};
for (const aspect of [4 / 3, 2.23]) {
  setView(aspect);
  for (const what of ['mage', 'town'] as const) for (const rows of [124, 132, 170, H]) assert.ok(takes(what, rows) > 100, `${what}, ${rows} rows of a ${view.w} wide screen: the whole button is in sight`);
}
setShownRows(H);

console.log('keyboardRoom: ok');
