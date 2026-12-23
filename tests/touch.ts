// The touch buttons' layout, on every screen shape the game takes (4:3 to 21:9): every button is on screen and
// on the right half (a touch that starts on the left half is the walk stick), no two overlap, and a finger
// anywhere on a button presses that button and no other. The cast button flicked up, up-left, left or up-right
// casts a bolt, a ring, a spray or a wall, a little off each way still counts, and the other ways cast nothing;
// it has that fan only while runes are pressed, the staff is in hand and it is not the use button.
import assert from 'node:assert/strict';
import { H, MAX_ASPECT, MIN_ASPECT, setView, view } from '../src/engine/gfx';
import { RUNES } from '../src/game/data/runes';
import { SHAPE_IDS } from '../src/game/data/spells';
import { setTouchSeen } from '../src/engine/input';
import { play } from '../src/dev/script';
import { BAR_SLOTS } from '../src/game/bag';
import { useHint } from '../src/game/useHint';
import { newWorld } from '../src/game/world';
import { stateIn } from '../src/game/here';
import { hotbarPlace, hotbarSlot, hotbarSlotAt, quickSlot, runeSlot, shapeSlot, tapTarget } from '../src/scenes/layout';
import { clearShown, fanShown, FLICK_DIST, flickCast, flickShape, FLICKS, isRuneButton, mainButtonUse, touchButtonAt, touchButtons, TOUCH_SLOP, USE_NAME } from '../src/scenes/touch';
import { must } from '../src/must';

// flicks of the cast button: each way its shape, 14 degrees off it still; up and left are a bolt and a spray, a
// thumb drifting a little right of up or below left still counts, and down or right is nothing
const way = (deg: number, len = 24): [number, number] => [Math.cos(deg * Math.PI / 180) * len, -Math.sin(deg * Math.PI / 180) * len];
for (const f of FLICKS) {
  assert.equal(flickShape(...way(f.deg)), f.shape, `a flick at ${f.deg} degrees casts a ${f.shape}`);
  assert.equal(flickShape(...way(f.deg - 14)), f.shape);
  assert.equal(flickShape(...way(f.deg + 14)), f.shape);
  assert.ok(f.deg >= 90 && f.deg <= 180, 'every way is up and left of the button, in the open corner');
}
assert.equal(flickShape(0, -24), 'bolt');
assert.equal(flickShape(-24, 0), 'spray');
assert.equal(flickShape(...way(65)), 'bolt');
assert.equal(flickShape(...way(205)), 'spray');
for (const deg of [0, 45, 225, 270, 315]) assert.equal(flickShape(...way(deg)), null, `a flick at ${deg} degrees casts nothing`);
// let go: hardly moved, the runes' own shape; slid, the way's shape or nothing
assert.equal(flickCast(0, 0), 'own');
assert.equal(flickCast(...way(90, FLICK_DIST - 1)), 'own');
assert.equal(flickCast(...way(90, FLICK_DIST)), 'bolt');
assert.equal(flickCast(...way(270, 30)), null);
for (const b of touchButtons()) assert.equal(isRuneButton(b.id), b.id.startsWith('rune'), `${b.id} is a rune button or not`);

for (let aspect = MIN_ASPECT; aspect <= MAX_ASPECT + 0.001; aspect += 0.02) {
  setView(aspect);
  const all = touchButtons();
  const where = (id: string): string => `${id} on a ${view.w} by ${H} screen`;
  assert.deepEqual(all.map(b => b.id).sort(), ['bag', 'cast', 'clear', 'dodge', 'grimoire', 'lock', 'pause', 'requests', 'rune0', 'rune1', 'rune2', 'rune3']);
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
  // the hotbar is on screen with the touch buttons: six slots in a row along the bottom, each tapped as itself,
  // clear of every button's reach and of the walk stick's base
  setTouchSeen(true);
  for (let i = 0; i < BAR_SLOTS; i++) {
    const s = hotbarSlot(i);
    assert.ok(s.x >= 110 && s.x + s.w <= view.w && s.y + s.h <= H, `hotbar slot ${i} on a ${view.w} wide screen is at ${s.x}`);
    if (i) assert.ok(s.x >= hotbarSlot(i - 1).x + s.w + 1, 'slots do not overlap');
    for (const p of [{ x: s.x, y: s.y }, { x: s.x + s.w - 1, y: s.y + s.h - 1 }, { x: s.x + s.w / 2, y: s.y + s.h / 2 }]) {
      assert.equal(hotbarSlotAt(p), i);
      assert.equal(touchButtonAt(p), null, `hotbar slot ${i} is under a button on a ${view.w} wide screen`);
    }
  }
  // what a tap means, with the touch buttons on screen: every button's middle is that button, every bar slot is
  // itself (so no button's reach covers a slot), a rune slot of the bar is not pressed (the rune buttons do that),
  // and the clear button takes a touch only while it is shown
  const mid = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
  const corners = (r: { x: number; y: number; w: number; h: number }) => [{ x: r.x, y: r.y }, { x: r.x + r.w - 1, y: r.y + r.h - 1 }, mid(r)];
  const touch = { touch: true, clear: true, row: SHAPE_IDS };
  for (const b of all) assert.deepEqual(tapTarget(b, touch), { on: 'button', id: b.id }, where(b.id));
  for (let i = 0; i < BAR_SLOTS; i++) for (const p of corners(hotbarSlot(i))) assert.deepEqual(tapTarget(p, touch), { on: 'hotbar', slot: i }, `hotbar slot ${i} on a ${view.w} wide screen`);
  for (let i = 0; i < 2; i++) for (const p of corners(quickSlot(i))) assert.deepEqual(tapTarget(p, touch), { on: 'quick', slot: i }, `quick slot ${i} on a ${view.w} wide screen`);
  for (let i = 0; i < RUNES.length; i++) assert.notEqual(tapTarget(mid(runeSlot(i)), touch)?.on, 'rune');
  for (let i = 0; i < SHAPE_IDS.length; i++) assert.notEqual(tapTarget(mid(shapeSlot(i)), touch)?.on, 'shape');
  const clear = must(all.find(b => b.id === 'clear'), "all.find(b => b.id === 'clear')");
  assert.notEqual(tapTarget(clear, { ...touch, clear: false })?.on, 'button', 'a clear button that is not shown takes no touch');
  assert.equal(tapTarget({ x: 40, y: H - 120 }, touch), null, 'bare ground');
  setTouchSeen(false);
  assert.equal(hotbarPlace().gap, 3);
  // and with a mouse: no touch buttons, so the spell row's buttons are clicked, with the key under each, and each bar's slots are their own
  const mouse = { touch: false, clear: false, row: SHAPE_IDS };
  for (const b of all) assert.notEqual(tapTarget(b, mouse)?.on, 'button', 'no touch buttons without a touch');
  for (let i = 0; i < RUNES.length; i++) for (const p of corners(runeSlot(i))) assert.deepEqual(tapTarget(p, mouse), { on: 'rune', slot: i });
  for (let i = 0; i < SHAPE_IDS.length; i++) for (const p of corners(shapeSlot(i))) assert.deepEqual(tapTarget(p, mouse), { on: 'shape', slot: i });
  for (const [on, at, n] of [['rune', runeSlot, RUNES.length], ['shape', shapeSlot, SHAPE_IDS.length]] as const) for (let i = 0; i < n; i++) {
    const b = at(i);
    assert.ok(b.x >= 0 && b.x + b.w <= view.w, `${on} button ${i} is on a ${view.w} wide screen`);
    assert.deepEqual(tapTarget({ x: b.x + b.w / 2, y: b.y + b.h + 8 }, mouse), { on, slot: i }, 'its key presses it too');
    // a shape he has not learned has no button, and without the staff in hand there is no row at all
    assert.equal(tapTarget(mid(b), { ...mouse, row: null }), null);
    if (on === 'shape') assert.equal(tapTarget(mid(b), { ...mouse, row: SHAPE_IDS.filter(id => id !== SHAPE_IDS[i]) }), null);
  }
  for (let i = 0; i < BAR_SLOTS; i++) for (const p of corners(hotbarSlot(i))) assert.deepEqual(tapTarget(p, mouse), { on: 'hotbar', slot: i });
  for (let i = 0; i < 2; i++) for (const p of corners(quickSlot(i))) assert.deepEqual(tapTarget(p, mouse), { on: 'quick', slot: i });
  assert.equal(tapTarget({ x: view.w / 2, y: H / 2 }, mouse), null);
}
setView(5 / 3);

// the big button: it is the action button until there is something to use, and then it is that
{
  const w = newWorld();
  const maren = must(stateIn(w, 'town').actors.find(a => a.kind === 'villager'), "stateIn(w, 'town').actors.find(a => a.kind === 'villager')");
  assert.equal(mainButtonUse(w), null, 'nothing in reach on open ground');
  w.mage.x = maren.x; w.mage.y = maren.y + 20; w.mage.dir = 'north';
  assert.equal(useHint(w), 'talk');
  assert.equal(USE_NAME[must(mainButtonUse(w), 'mainButtonUse(w)')], 'Talk');
  // facing away she is still in reach right beside him; a step further off she is not
  w.mage.dir = 'south';
  assert.equal(mainButtonUse(w), 'talk');
  w.mage.y = maren.y + 44;
  assert.equal(mainButtonUse(w), null);
  w.mage.y = maren.y + 20; w.mage.dir = 'north';
  // runes pressed and not yet cast keep it the cast button (the spell may be for her); once cast, or cleared, it is Talk again
  assert.equal(fanShown(w), false, 'no runes pressed, no fan');
  play(w, 'rune 1');
  assert.equal(clearShown(w), true);
  assert.equal(mainButtonUse(w), null);
  assert.equal(fanShown(w), true, 'runes pressed: a finger on the cast button opens the fan');
  assert.equal(useHint(w), 'talk');
  assert.deepEqual(play(w, 'clear').map(e => e.type), ['combo-cleared']);
  assert.deepEqual([w.spells.combo, clearShown(w), mainButtonUse(w), fanShown(w)], [[], false, 'talk', false]);
  // runes cast already keep the fan (a flick casts them again in another shape) until there is someone to use
  w.mage.y = maren.y + 44; w.mage.dir = 'south';
  play(w, 'rune 2; cast; wait 60');
  assert.deepEqual([w.spells.spent, fanShown(w)], [true, true]);
  w.mage.y = maren.y + 20; w.mage.dir = 'north';
  assert.deepEqual([mainButtonUse(w), fanShown(w)], ['talk', false], 'the use button has no fan');
  // without the staff in hand there is no spell to shape
  play(w, 'hold 2');
  assert.equal(fanShown(w), false);
  play(w, 'hold staff; clear');
  assert.deepEqual(play(w, 'clear'), [], 'nothing to clear says nothing');
  // what the button promises is what the key does
  assert.ok(play(w, 'interact').some(e => e.type === 'talk'));
  // locked onto a foe it stays the action button, whoever is standing by
  w.mage.lock = 'someone';
  assert.equal(mainButtonUse(w), null);
  w.mage.lock = null;
  // a monster in reach is nothing to use, and nor is a villager who has died
  play(w, 'monster bramble-imp 45.5 6.8');
  const imp = stateIn(w, 'town').actors.find(a => a.kind === 'monster');
  assert.ok(imp);
  { w.mage.x = imp.x; w.mage.y = imp.y + 20; assert.equal(useHint(w), null); }
  w.mage.x = maren.x; w.mage.y = maren.y + 20;
  must(w.villagers.byId[maren.id], 'w.villagers.byId[maren.id]').dead = true;
  assert.equal(useHint(w), null);
}

console.log('touch ok');
