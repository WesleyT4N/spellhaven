// The stage's camera (src/engine/stageCamera.ts): in the middle of the screen the stage shows the map where the flat game does,
// a point of the ground and its place on the screen lead back to each other, and the part of the map a frame is said to
// show holds every point of the ground that lands on the screen, however high it stands.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { StageCamera, type Cam } from '../src/engine/stageCamera';

const near = (a: number, b: number, by: number, what: string): void => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);
const eye = new StageCamera();
/** Any view the game has: a phone's to a wide screen's, drawn at any zoom. */
const cams: fc.Arbitrary<Cam> = fc.record({ x: fc.integer({ min: -200, max: 1200 }), y: fc.integer({ min: -200, max: 900 }), viewW: fc.integer({ min: 300, max: 900 }), viewH: fc.integer({ min: 200, max: 384 }) });

// one pixel is one pixel in the middle of the screen, along the ground and up
eye.begin({ x: 100, y: 50, viewW: 640, viewH: 384 });
const mid = eye.project(420, 242, 0), east = eye.project(421, 242, 0), north = eye.project(420, 241, 0), high = eye.project(420, 242, 1);
near(mid.x, 320, 1e-6, 'the middle, across'); near(mid.y, 192, 1e-6, 'the middle, down');
near(east.x - mid.x, 1, 0.01, 'a pixel east'); near(mid.y - north.y, 1, 0.01, 'a pixel north'); near(mid.y - high.y, 1, 0.01, 'a pixel up');

// from the screen to the ground and back
fc.assert(fc.property(cams, fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (cam, i, j) => {
  eye.begin(cam);
  const at = eye.ground(i * cam.viewW, j * cam.viewH);
  assert.ok(at, 'every point of the screen shows ground');
  const back = eye.project(at.x, at.y, 0);
  near(back.x, i * cam.viewW, 1e-3, 'back across'); near(back.y, j * cam.viewH, 1e-3, 'back down');
}));

// ground that lands on the screen is in the part of the map the frame is said to show
fc.assert(fc.property(cams, fc.integer({ min: 0, max: 120 }), fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: -0.5, max: 1.5, noNaN: true }), fc.double({ min: -0.5, max: 2.5, noNaN: true }), (cam, max, share, i, j) => {
  eye.begin(cam);
  const x = cam.x + i * cam.viewW, y = cam.y + j * cam.viewH, p = eye.project(x, y, max * share), part = eye.seen(max);
  if (p.x < 0 || p.y < 0 || p.x > cam.viewW || p.y > cam.viewH) return;
  assert.ok(x >= part.x0 && x <= part.x1 && y >= part.y0 && y <= part.y1, `${x},${y} shows and is not in ${JSON.stringify(part)}`);
}), { numRuns: 2000 });

// a shot of a cutscene may see any of it
eye.begin({ x: 0, y: 0, viewW: 640, viewH: 384, lens: { pitch: 24, turn: 20, gridW: 640, gridH: 384 } });
assert.deepEqual(eye.seen(40), { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity });
console.log('stage camera ok');
