// Ground shadows, the part that is plain arithmetic: the light at each time of day, where a point of a sprite
// lands in its shadow, and which props throw one. The drawing itself is checked in the browser with `npm run drive`.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import fc from 'fast-check';
import { AREAS } from '../src/game/areas';
import { HIGH_SUN, INDOORS, MOON, MOONLIGHT, SUNRISE, SUNRISE_LIGHT, SUNSET, SUNSET_LIGHT, isIndoors, lightAt } from '../src/scenes/shadows';
import { liesFlat } from '../src/scenes/shapes';

// the named moments
const close = (a: { lean: number; reach: number; alpha: number }, b: typeof a, what: string): void =>
  assert.ok(Math.abs(a.lean - b.lean) < 1e-9 && Math.abs(a.reach - b.reach) < 1e-9 && Math.abs(a.alpha - b.alpha) < 1e-9, what);
close(lightAt(SUNRISE), SUNRISE_LIGHT, 'sunrise');
close(lightAt(SUNSET), SUNSET_LIGHT, 'sunset');
close(lightAt((SUNRISE + SUNSET) / 2), HIGH_SUN, 'midday');
assert.deepEqual(lightAt(MOON), MOONLIGHT);
assert.deepEqual(lightAt(2 * 60), MOONLIGHT);
// the clock runs past midnight without starting a new day: 1 AM is 1500
assert.deepEqual(lightAt(25 * 60), lightAt(60));
assert.deepEqual(lightAt(13 * 60, true), INDOORS);
assert.ok(isIndoors('tower') && !isIndoors('town'));

fc.assert(fc.property(fc.integer({ min: 0, max: 25 * 60 }), m => {
  const l = lightAt(m);
  // always toward the viewer, never flat, never gone, never black, never leaning further than at sunrise and sunset
  assert.ok(Math.abs(l.lean) <= SUNSET_LIGHT.lean + 1e-9, `lean at ${m}`);
  assert.ok(l.reach >= HIGH_SUN.reach - 1e-9 && l.reach <= SUNSET_LIGHT.reach + 1e-9, `reach at ${m}`);
  assert.ok(l.alpha >= MOONLIGHT.alpha - 1e-9 && l.alpha <= SUNSET_LIGHT.alpha + 1e-9, `alpha at ${m}`);
  // and it never jumps from one minute to the next
  const n = lightAt(m + 1);
  assert.ok(Math.abs(n.lean - l.lean) < 0.02 && Math.abs(n.reach - l.reach) < 0.02 && Math.abs(n.alpha - l.alpha) < 0.02, `jump at ${m}`);
}));
// through the day the shadow swings steadily from west to east; it shortens all morning and lengthens all afternoon
for (let m = SUNRISE; m < SUNSET; m++) {
  const a = lightAt(m), b = lightAt(m + 1), noon = (SUNRISE + SUNSET) / 2;
  assert.ok(b.lean > a.lean, `swing at ${m}`);
  assert.ok(m < noon ? a.lean < 0 : a.lean >= -1e-9, `side at ${m}`);
  if (m < noon) assert.ok(b.reach <= a.reach); else assert.ok(b.reach >= a.reach);
}

// flat props lie on the ground and throw nothing; everything standing does. The sprites named as flat exist
// (a renamed file would quietly start throwing a shadow)
for (const flat of ['props/doormat.png', 'props/plot-soil.png', 'props/plot-soil-wet.png', 'props/tower-room.png', 'props/cabbages.png', 'props/cabbages-beetles.png', 'props/cabbages-burnt.png']) {
  assert.ok(liesFlat(flat), flat);
  assert.ok(existsSync(new URL(`../assets/${flat}`, import.meta.url)), `${flat} exists`);
}
const sprites = new Set(Object.values(AREAS).flatMap(a => a.props.flatMap(p => [p.sprite, ...(p.stages ?? [])])));
for (const s of ['props/tree.png', 'props/tower.png', 'props/inn.png', 'props/lamp.png', 'props/well.png']) {
  assert.ok(sprites.has(s), `${s} is on a map`);
  assert.ok(!liesFlat(s), s);
}

console.log('shadows ok');
