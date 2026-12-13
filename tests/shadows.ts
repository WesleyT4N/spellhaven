// Ground shadows, the part that is plain arithmetic: the light at each time of day, where a point of a sprite
// lands in its shadow, and which props throw one. The drawing itself is checked in the browser with `npm run drive`.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import fc from 'fast-check';
import { AREAS } from '../src/game/areas';
import { HIGH_SUN, INDOORS, LOW_SUN, MOON, MOONLIGHT, SUNRISE, SUNSET, isIndoors, lightAt, ovalOf, shadowPoint, throwsShadow } from '../src/scenes/shadows';

// the named moments
assert.deepEqual(lightAt(SUNRISE), LOW_SUN);
assert.deepEqual(lightAt(SUNSET), LOW_SUN);
assert.deepEqual(lightAt((SUNRISE + SUNSET) / 2), HIGH_SUN);
assert.deepEqual(lightAt(MOON), MOONLIGHT);
assert.deepEqual(lightAt(2 * 60), MOONLIGHT);
// the clock runs past midnight without starting a new day: 1 AM is 1500
assert.deepEqual(lightAt(25 * 60), lightAt(60));
assert.deepEqual(lightAt(13 * 60, true), INDOORS);
assert.ok(isIndoors('tower') && !isIndoors('town'));

fc.assert(fc.property(fc.integer({ min: 0, max: 25 * 60 }), m => {
  const l = lightAt(m);
  // one light direction all day: always east and a little toward the viewer, never flat, never gone, never black
  assert.ok(l.lean >= HIGH_SUN.lean - 1e-9 && l.lean <= LOW_SUN.lean + 1e-9, `lean at ${m}`);
  assert.ok(l.reach >= HIGH_SUN.reach - 1e-9 && l.reach <= LOW_SUN.reach + 1e-9, `reach at ${m}`);
  assert.ok(l.alpha >= MOONLIGHT.alpha - 1e-9 && l.alpha <= LOW_SUN.alpha + 1e-9, `alpha at ${m}`);
  // and it never jumps from one minute to the next
  const n = lightAt(m + 1);
  assert.ok(Math.abs(n.lean - l.lean) < 0.02 && Math.abs(n.reach - l.reach) < 0.02 && Math.abs(n.alpha - l.alpha) < 0.02, `jump at ${m}`);
}));
// shadows shorten all morning and lengthen all afternoon
for (let m = SUNRISE; m < SUNSET; m++) {
  const a = lightAt(m), b = lightAt(m + 1), noon = (SUNRISE + SUNSET) / 2;
  if (m < noon) assert.ok(b.reach <= a.reach && b.lean <= a.lean); else assert.ok(b.reach >= a.reach && b.lean >= a.lean);
}

fc.assert(fc.property(fc.integer({ min: 0, max: 1500 }), fc.integer({ min: -500, max: 500 }), fc.integer({ min: 0, max: 600 }), fc.integer({ min: 0, max: 300 }), (m, x, footY, h) => {
  const l = lightAt(m);
  // a shadow is pinned where the thing meets the ground
  assert.deepEqual(shadowPoint(l, footY, x, footY), { x, y: footY });
  // and anything above the ground lands east of itself, on the viewer's side of the ground line, flatter than it stood
  const p = shadowPoint(l, footY, x, footY - h);
  assert.ok(p.x >= x && p.y >= footY && p.y - footY <= h);
  // taller things throw longer shadows
  const q = shadowPoint(l, footY, x, footY - h - 10);
  assert.ok(q.x > p.x && q.y > p.y);
}));

// flat props throw nothing; everything standing does. Every prop in every area is one or the other, and the
// sprites named as flat exist (a renamed file would quietly start throwing a shadow)
for (const flat of ['props/doormat.png', 'props/plot-dry.png', 'props/plot-wet.png', 'props/tower-room.png', 'props/cabbages.png', 'props/cabbages-beetles.png', 'props/cabbages-burnt.png']) {
  assert.ok(!throwsShadow(flat), flat);
  assert.ok(existsSync(new URL(`../assets/${flat}`, import.meta.url)), `${flat} exists`);
}
assert.ok(!throwsShadow(''));
const sprites = new Set(Object.values(AREAS).flatMap(a => a.props.flatMap(p => [p.sprite, ...(p.stages ?? [])])));
for (const s of ['props/tree.png', 'props/tower.png', 'props/inn.png', 'props/lamp.png', 'props/well.png']) {
  assert.ok(sprites.has(s), `${s} is on a map`);
  assert.ok(throwsShadow(s), s);
}

// the oval under a character is wider than its feet and flat
for (let halfW = 4; halfW <= 20; halfW++) {
  const o = ovalOf(halfW);
  assert.ok(o.rx > halfW && o.ry >= 2 && o.ry < o.rx);
}

console.log('shadows ok');
