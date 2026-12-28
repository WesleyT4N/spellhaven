// Which of the kept scenery a frame draws (src/engine/stageSeen.ts and StillList in stageLists.ts): every quad that lands on the
// screen, or whose reflection or shadow does, wherever the view is and however it got there; in the order they were
// handed over; and not much of the rest.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { ShaderMaterial } from 'three';
import { must } from '../src/must';
import { StageCamera } from '../src/engine/stageCamera';
import { StillList } from '../src/engine/stageLists';
import { STANDING, thrown } from '../src/engine/stageSeen';

/** An upright quad: its foot from (x, y) to (x + w, y), `h` high, on ground `base` high. */
interface Stood { x: number; y: number; w: number; h: number; base: number }
const W = 1600, D = 1100;
const things: fc.Arbitrary<Stood[]> = fc.array(fc.record({
  x: fc.integer({ min: -200, max: W }), y: fc.integer({ min: -200, max: D + 200 }), w: fc.integer({ min: 1, max: 120 }), h: fc.integer({ min: 0, max: 180 }), base: fc.integer({ min: 0, max: 40 }),
}), { minLength: 1, maxLength: 60 });
/** Where he walks: a few views one after another, some a step apart and some far. */
const walk = fc.array(fc.record({ x: fc.integer({ min: -100, max: W - 500 }), y: fc.integer({ min: -100, max: D - 300 }), step: fc.boolean() }), { minLength: 1, maxLength: 6 });

const eye = new StageCamera(), MOST = 40;
/** The quads a mesh draws now, by their place on the list. */
function drawn(list: StillList, mesh = 0): number[] {
  const g = must(list.meshes[mesh], 'its mesh').geometry, index = must(g.getIndex(), 'its index');
  return Array.from({ length: g.drawRange.count / 6 }, (_, i) => { const c = index.getX(i * 6); assert.deepEqual([1, 2, 3, 4, 5].map(k => index.getX(i * 6 + k) - c), [1, 2, 2, 1, 3]); return c / 4; });
}
function record(list: StillList, all: readonly Stood[], base: boolean): void {
  list.length = 0;
  for (const t of all) {
    list.base = base ? t.base : 0;
    list.quad(t.x, t.y, t.h, t.x + t.w, t.y, t.h, t.x, t.y, 0, t.x + t.w, t.y, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  }
  list.recorded();
}
const onScreen = (x: number, y: number, up: number): boolean => { const p = eye.project(x, y, up); return p.x >= 0 && p.y >= 0 && p.x <= eye.cam.viewW && p.y <= eye.cam.viewH; };

fc.assert(fc.property(things, walk, fc.double({ min: -3, max: 3, noNaN: true }), fc.double({ min: 0, max: 4, noNaN: true }), (all, way, lean, reach) => {
  // small, so it has to grow as it is filled
  const stand = new StillList(80, [new ShaderMaterial()]), cast = new StillList(80, [new ShaderMaterial(), new ShaderMaterial()], [0, 1]);
  record(stand, all, true); record(cast, all, false);
  let x = 0, y = 0;
  for (const v of way) {
    if (v.step) { x += 9; y -= 7; } else { x = v.x; y = v.y; }
    eye.begin({ x, y, viewW: 640, viewH: 384 });
    const part = eye.seen(MOST);
    stand.show(part, STANDING); cast.show(part, thrown(lean, reach));
    const seen = drawn(stand), shade = drawn(cast);
    assert.deepEqual(seen, [...seen].sort((a, b) => a - b), 'in the order they were handed over');
    all.forEach((t, i) => {
      // up its middle and both its sides
      for (const px of [t.x, t.x + t.w / 2, t.x + t.w]) for (const k of [0, 0.25, 0.5, 0.75, 1]) {
        const h = t.h * k;
        if (onScreen(px, t.y, h + t.base) || onScreen(px, t.y, t.base - h)) assert.ok(seen.includes(i), `${JSON.stringify(t)} shows from ${x},${y} and is not drawn`);
        if (onScreen(px + lean * h, t.y + reach * h, 0)) assert.ok(shade.includes(i), `the shadow of ${JSON.stringify(t)} shows from ${x},${y} and is not drawn`);
      }
    });
    // what the other way draws is its own
    assert.equal(drawn(cast, 1).length, 0);
  }
}), { numRuns: 300 });

// a map full of low things: the view draws those in it and few more, and a cutscene's shot all of them
const field: Stood[] = [];
for (let y = 0; y < D; y += 20) for (let x = 0; x < W; x += 20) field.push({ x, y, w: 10, h: 10, base: 0 });
const list = new StillList(80, [new ShaderMaterial()]);
record(list, field, true);
eye.begin({ x: 480, y: 350, viewW: 640, viewH: 384 });
list.show(eye.seen(0), STANDING);
const n = drawn(list).length, inView = field.filter(t => onScreen(t.x, t.y, 0)).length;
assert.ok(n >= inView && n < inView * 1.8, `${n} drawn of ${field.length}, ${inView} in view`);
eye.begin({ x: 480, y: 350, viewW: 640, viewH: 384, lens: { pitch: 30, turn: 10, gridW: 640, gridH: 384 } });
list.show(eye.seen(0), STANDING);
assert.equal(drawn(list).length, field.length);
// and once something else is recorded, that is what is drawn
record(list, field.slice(0, 5), true);
list.show(eye.seen(0), STANDING);
assert.deepEqual(drawn(list), [0, 1, 2, 3, 4]);
console.log('stage seen ok');
