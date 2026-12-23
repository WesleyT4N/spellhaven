// The meadow (src/engine/meadow.ts): grass is read off the picture of the ground, so a tuft only ever stands where
// its foot is painted as grass, planting the same ground twice gives the same meadow, and the rows picked for a view
// hold every tuft that stands in it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { between, grassAt, plant, TUFT_BYTES, TUFT_FLOATS, TUFT_H, TUFT_KINDS, TUFT_W } from '../src/engine/meadow';
import * as shaders from '../src/engine/stageShaders';
import { must } from '../src/must';

type Rgb = readonly [number, number, number];
const LAWN: Rgb = [48, 140, 52], FLOOR: Rgb = [24, 70, 40], SAND: Rgb = [226, 208, 160], SEA: Rgb = [48, 114, 194], PAVING: Rgb = [170, 140, 150];
/** A ground w by h whose colour at each pixel is what `at` says. */
const ground = (w: number, h: number, at: (x: number, y: number) => Rgb): Uint8ClampedArray => {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set([...at(x, y), 255], (y * w + x) * 4);
  return px;
};
const kindOf = (c: Rgb): number => grassAt(new Uint8ClampedArray([...c, 255]), 0);

// what counts as grass
assert.deepEqual([LAWN, FLOOR, SAND, SEA, PAVING].map(kindOf), [2, 1, 0, 0, 0]);

// nothing grows on sand, and a lawn is well covered
assert.equal(plant(ground(128, 128, () => SAND), 128, 128).count, 0);
const lawn = plant(ground(256, 256, () => LAWN), 256, 256);
assert.ok(lawn.count > 1000, `${lawn.count} tufts on a lawn`);

// the same ground gives the same meadow, every time it is planted
assert.deepEqual(plant(ground(256, 256, () => LAWN), 256, 256), lawn);

/** Where each tuft stands, the pixel its colour comes from, which picture it is and how tall. */
const tufts = (m: typeof lawn): Array<{ x: number; y: number; h: number; fx: number; fy: number; kind: number; tall: number }> => Array.from({ length: m.count }, (_, i) => {
  const p = i * 4 * TUFT_FLOATS, b = i * 4 * TUFT_BYTES, f = (n: number): number => must(m.places[p + n], 'a place');
  return { x: f(0), y: f(1), h: f(2), fx: f(3), fy: f(4), kind: must(m.tufts[b + 2], 'a kind'), tall: must(m.tufts[b + 3], 'a height') / 16 };
});

// on any patch of grass in any ground, on the map and beyond its edge: each tuft's foot is on grass, its colour is
// taken from a pixel of the map, and its picture is one there is
fc.assert(fc.property(fc.integer({ min: 0, max: 96 }), fc.integer({ min: 0, max: 96 }), fc.integer({ min: 8, max: 96 }), fc.integer({ min: 8, max: 96 }), fc.constantFrom(LAWN, FLOOR), (x0, y0, w, h, grass) => {
  const px = ground(128, 128, (x, y) => (x >= x0 && x < x0 + w && y >= y0 && y < y0 + h ? grass : SAND));
  for (const t of tufts(plant(px, 128, 128))) {
    assert.ok(t.fx >= 0 && t.fx < 128 && t.fy >= 0 && t.fy < 128, `colour from ${t.fx},${t.fy}`);
    assert.ok(grassAt(px, (t.fy * 128 + t.fx) * 4) > 0, `a tuft at ${t.x},${t.y} is not on grass`);
    if (t.x >= 0 && t.x < 128 && t.y >= 0 && t.y < 128) assert.deepEqual([t.fx, t.fy], [t.x, t.y]);
    assert.ok(t.kind < TUFT_KINDS && t.tall > 0 && t.tall <= TUFT_H);
  }
}), { numRuns: 40 });

// on raised ground every tuft knows how high it stands, and none grows on the face of a ledge; flat ground is all at 0
assert.ok(tufts(lawn).every(t => t.h === 0));
const bank = tufts(plant(ground(256, 256, () => LAWN), 256, 256, { at: (x, y) => x + 2 * y, steep: (_x, y) => y >= 96 && y < 112 }));
assert.ok(bank.length > 900 && bank.every(t => t.h === t.x + 2 * t.y && !(t.y >= 96 && t.y < 112)));

// the rows picked for a view hold every tuft standing in it, wherever the view is
const all = tufts(lawn);
fc.assert(fc.property(fc.integer({ min: -400, max: 700 }), fc.integer({ min: 1, max: 500 }), (y0, h) => {
  const { from, count } = between(lawn, y0, y0 + h);
  assert.ok(from >= 0 && from + count <= lawn.count);
  all.forEach((t, i) => { if (t.y >= y0 && t.y <= y0 + h) assert.ok(i >= from && i < from + count, `the tuft at ${t.y} is missing from ${y0} to ${y0 + h}`); });
}));

// the picture of the tufts is the size the planting counts on (a PNG's size is in its header)
const png = readFileSync(new URL('../assets/stage/tufts.png', import.meta.url));
assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [TUFT_W * TUFT_KINDS, TUFT_H]);

// no shader that places corners reads a picture: the grass's once did, and a phone's graphics stopped soon after play
// began (see "Shaders a phone can take" in docs/architecture/hd-stage.md)
const placing = Object.entries(shaders).filter(([name]) => name.startsWith('VERT_'));
assert.ok(placing.length > 5);
for (const [name, glsl] of placing) assert.doesNotMatch(String(glsl), /sampler|texture|texelFetch/, `${name} reads a picture`);

// and nothing on the stage reads or makes a shadow map: that chip's driver loses the graphics, or the whole app, over them
for (const [name, glsl] of Object.entries(shaders)) assert.doesNotMatch(String(glsl), /shadowmap|ShadowCoord|getShadow|getPointShadow/i, `${name} reads a shadow map`);
for (const name of ['diorama', 'stageLists', 'stageMaterials', 'stageGround']) assert.doesNotMatch(readFileSync(new URL(`../src/engine/${name}.ts`, import.meta.url), 'utf8'), /shadowMap|castShadow/, `${name}.ts makes a shadow map`);
console.log('meadow ok');
