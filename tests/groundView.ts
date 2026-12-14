// The picture kept of an area's ground (src/scenes/groundView.ts): which part of it a camera window copies.
import assert from 'node:assert/strict';
import { windowOn } from '../src/scenes/groundView';

// a window inside the picture is copied whole
assert.deepEqual(windowOn(1536, 896, 100, 50, 640, 384), { x: 100, y: 50, w: 640, h: 384 });
// at the far corner it ends at the picture's edge
assert.deepEqual(windowOn(1536, 896, 896, 512, 640, 384), { x: 896, y: 512, w: 640, h: 384 });
// a picture smaller than the screen (the tower's room, centred): only the picture is copied
assert.deepEqual(windowOn(320, 256, -160, -64, 640, 384), { x: 0, y: 0, w: 320, h: 256 });
// a window hanging over an edge is cut to what is there
assert.deepEqual(windowOn(1536, 896, 1400, 800, 640, 384), { x: 1400, y: 800, w: 136, h: 96 });
// and one that misses the picture copies nothing
assert.equal(windowOn(320, 256, 400, 0, 100, 100), null);
assert.equal(windowOn(320, 256, -200, 0, 100, 100), null);
// the part copied never leaves the picture, wherever the window is
for (let x = -700; x <= 1700; x += 37) for (let y = -500; y <= 1000; y += 41) {
  const p = windowOn(1536, 896, x, y, 640, 384);
  if (p) assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= 1536 && p.y + p.h <= 896 && p.w > 0 && p.h > 0, `${x},${y}`);
}
console.log('groundView ok');
