// The touch buttons' layout, on every screen shape the game takes (4:3 to 21:9): every button is on screen and
// on the right half (a touch that starts on the left half is the walk stick), no two overlap, and a finger
// anywhere on a button presses that button and no other.
import assert from 'node:assert/strict';
import { H, MAX_ASPECT, MIN_ASPECT, setView, view } from '../src/engine/gfx';
import { RUNES } from '../src/game/data/runes';
import { showTouchDefenses, touchButtonAt, touchButtons, TOUCH_SLOP } from '../src/scenes/touch';

for (let aspect = MIN_ASPECT; aspect <= MAX_ASPECT + 0.001; aspect += 0.02) {
  setView(aspect);
  const all = touchButtons();
  const where = (id: string): string => `${id} on a ${view.w} by ${H} screen`;
  assert.deepEqual(all.map(b => b.id).sort(), ['bag', 'cast', 'dodge', 'grimoire', 'hold', 'pause', 'requests', 'rune0', 'rune1', 'rune2', 'rune3', 'use']);
  assert.equal(all.filter(b => b.id.startsWith('rune')).length, RUNES.length, 'one button per rune');
  for (const b of all) {
    // drawn whole on the screen (the sprite is 2 pixels taller than the circle, for its shadow)
    assert.ok(b.x - b.r >= 0 && b.x + b.r < view.w && b.y - b.r >= 0 && b.y + b.r + 2 < H, `${where(b.id)} is on screen`);
    // even its slop is right of the middle, so the walk stick never takes a touch meant for it
    assert.ok(b.x - b.hit >= view.w / 2, `${where(b.id)} is clear of the stick's half`);
    assert.equal(b.hit, b.r + TOUCH_SLOP);
    for (const o of all) if (o !== b) assert.ok(Math.hypot(o.x - b.x, o.y - b.y) >= o.r + b.r + 2, `${where(b.id)} overlaps ${o.id}`);
    // every pixel drawn on the button presses it, and nothing outside its slop does
    for (let dy = -b.hit - 2; dy <= b.hit + 2; dy++) for (let dx = -b.hit - 2; dx <= b.hit + 2; dx++) {
      const d = Math.hypot(dx, dy), got = touchButtonAt({ x: b.x + dx, y: b.y + dy })?.id;
      if (d <= b.r) assert.equal(got, b.id, `${where(b.id)} at ${dx},${dy}`);
      else if (d > b.hit) assert.notEqual(got, b.id, `${where(b.id)} reaches too far at ${dx},${dy}`);
    }
  }
  // the thumb's buttons are big enough to hit: at least 34 game pixels across
  for (const b of all) if (!['pause', 'bag', 'grimoire', 'requests'].includes(b.id)) assert.ok(b.r * 2 >= 34, where(b.id));
  // open ground and the left half press nothing
  assert.equal(touchButtonAt({ x: 40, y: H - 40 }), null);
  assert.equal(touchButtonAt({ x: view.w / 2, y: H / 2 }), null);
}
// the defenses button joins the menu buttons once defenses are unlocked, and the layout still holds
showTouchDefenses(true);
for (let aspect = MIN_ASPECT; aspect <= MAX_ASPECT + 0.001; aspect += 0.02) {
  setView(aspect);
  const all = touchButtons(), d = all.find(b => b.id === 'defenses')!;
  assert.equal(all.length, 13);
  assert.ok(d.x - d.hit >= view.w / 2 && d.y - d.r >= 0, 'the defenses button is on screen, clear of the stick\'s half');
  for (const o of all) if (o !== d) assert.ok(Math.hypot(o.x - d.x, o.y - d.y) >= o.r + d.r + 2, `the defenses button overlaps ${o.id} on a ${view.w} wide screen`);
  assert.equal(touchButtonAt({ x: d.x, y: d.y })?.id, 'defenses');
}
showTouchDefenses(false);
setView(5 / 3);

console.log('touch ok');
