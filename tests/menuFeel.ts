// The menu highlight's motion (src/scenes/menuFeel.ts): it pops when it lands on an item, dips when the item is
// chosen, and otherwise sits still.
import assert from 'node:assert/strict';
import { FLASH, POP, PRESS, feelFrame, feelHighlight, feelPress, feelReset, feelStill } from '../src/scenes/menuFeel';
import { must } from '../src/must';

const TICK = 1000 / 60;
let t = 0;
/** Draw one frame with these highlights on screen and return how each is drawn. */
type Look = { grow: number; flash: number };
const draw = (...keys: string[]): Look[] => { feelFrame(t); t += TICK; return keys.map(feelHighlight); };
/** The same with one highlight, or two. */
const drawOne = (key: string): Look => must(draw(key)[0], key);
const drawTwo = (a: string, b: string): [Look, Look] => { const [x, y] = draw(a, b); return [must(x, a), must(y, b)]; };

// a highlight that appears pops through POP, flashes through FLASH, then rests at its own size
feelReset();
const grows: number[] = [], flashes: number[] = [];
for (let i = 0; i < POP.length + 5; i++) { const a = drawOne('a'); grows.push(a.grow); flashes.push(a.flash); }
assert.deepEqual(grows.slice(0, POP.length), POP);
assert.ok(grows.slice(POP.length).every(g => g === 0), 'it comes to rest');
assert.deepEqual(flashes.slice(0, FLASH.length), FLASH);
assert.ok(flashes.slice(FLASH.length).every(f => f === 0));
assert.ok(Math.max(...POP) <= 3 && Math.min(...POP) >= -1 && POP[POP.length - 1] === 0, 'a small pop that ends at rest');

// moving the cursor: the highlight at the new place pops, and one that stayed where it was does not
let [stay, moved] = drawTwo('a', 'b');
assert.equal(stay.grow, 0);
assert.equal(moved.grow, POP[0]);
// moving back to a place it left pops again
for (let i = 0; i < 20; i++) draw('b');
stay = drawOne('a');
assert.equal(stay.grow, POP[0], 'a highlight that went away and came back has landed again');

// choosing: every highlight on screen dips through PRESS and comes back
for (let i = 0; i < 20; i++) draw('a', 'b');
feelPress();
const dips: number[] = [];
for (let i = 0; i < PRESS.length + 3; i++) dips.push(drawTwo('a', 'b')[1].grow);
assert.deepEqual(dips.slice(0, PRESS.length - 1), PRESS.slice(1), 'the dip is under way by the next frame drawn');
assert.equal(dips[dips.length - 1], 0);
assert.equal(PRESS[PRESS.length - 1], 0);

// a slow screen (30 frames a second) sees the same motion in the same time, skipping every other value
feelReset(); t = 0;
const slow: number[] = [];
for (let i = 0; i < 5; i++) { feelFrame(t); t += TICK * 2; slow.push(feelHighlight('a').grow); }
assert.deepEqual(slow, [POP[0], POP[2], POP[4], POP[6], POP[8]]);

// held still (the dev build's stopped clock), a highlight that lands or is chosen is drawn at rest; let go, a new one pops again
feelReset();
feelStill(true);
assert.deepEqual(draw('s')[0], { grow: 0, flash: 0 }, 'a highlight landing while held is at rest');
feelPress();
assert.deepEqual(draw('s')[0], { grow: 0, flash: 0 }, 'and so is one chosen');
feelStill(false);
for (let i = 0; i < PRESS.length; i++) draw();
assert.equal(draw('t')[0]?.grow, POP[0], 'let go, a new highlight pops');
feelReset();
console.log('menu feel ok');
