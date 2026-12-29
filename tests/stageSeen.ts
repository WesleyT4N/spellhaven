// Which of the kept scenery and the tall grass a frame draws (src/engine/stageSeen.ts, StillList in stageLists.ts, tallGrass.ts): every quad that lands on the
// screen, or whose reflection or shadow does, wherever the view is and however it got there; in the order they were
// handed over; and not much of the rest.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { Group, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { must } from '../src/must';
import { StageCamera } from '../src/engine/stageCamera';
import { StillList } from '../src/engine/stageLists';
import { STANDING, thrown } from '../src/engine/stageSeen';
import { TallGrass } from '../src/engine/tallGrass';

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

/** The tufts a meadow draws now, by their place, none when it is not shown. */
function tufts(grass: TallGrass, root: Group): string[] {
  const mesh = root.children[0];
  assert.ok(mesh instanceof Mesh && mesh.geometry instanceof InstancedBufferGeometry);
  const at = must(mesh.geometry.getAttribute('iTuft'), 'the tufts'), own = must(mesh.geometry.getAttribute('iOwn'), 'their numbers');
  return grass.shown ? Array.from({ length: mesh.geometry.instanceCount }, (_, i) => [at.getX(i), at.getY(i), at.getZ(i), at.getW(i), own.getX(i), own.getY(i)].join(' ')) : [];
}
const meadow = fc.array(fc.record({ x: fc.integer({ min: 0, max: W }), y: fc.integer({ min: 0, max: D }), tall: fc.integer({ min: 3, max: 21 }), burnt: fc.constantFrom(-1, 0, 0.5, 2) }), { maxLength: 60 });
// the tall grass: every tuft that can show is drawn just as it was planted, in that order, and what is burned or grows back shows at once
fc.assert(fc.property(meadow, meadow, walk, fc.integer({ min: 0, max: 6 }), (first, later, way, when) => {
  const root = new Group(), lie = (x: number, y: number): number => (x + y) % MOST, grass = new TallGrass(root, { uAmb: { value: 0 }, uInk: { value: 0 } }, lie);
  let planted = first;
  const plant = (): void => { grass.clear(); planted.forEach((t, i) => { grass.plant(t.x, t.y, t.tall, t.burnt, i % 8 / 8); }); grass.done(); };
  plant();
  let x = 0, y = 0;
  way.forEach((v, step) => {
    if (step === when) { planted = later; plant(); }
    if (v.step) { x += 9; y -= 7; } else { x = v.x; y = v.y; }
    eye.begin({ x, y, viewW: 640, viewH: 384 });
    grass.shown = false;
    assert.deepEqual(tufts(grass, root), []);
    grass.show(step, { x, y }, { x: 1, y: 0, k: 0 });
    grass.within(eye.seen(MOST), STANDING);
    const seen = tufts(grass, root), all = planted.map((t, i) => [t.x, t.y, t.tall, t.burnt, i % 8 / 8, lie(t.x, t.y)].join(' '));
    let k = 0;
    planted.forEach((t, i) => {
      if (seen[k] === all[i]) { k++; return; }
      // left out: no part of it, leaning any way, is on the screen
      const up = lie(t.x, t.y) + t.tall;
      for (const dx of [-30, 0, 30]) for (const h of [0, up, -up]) assert.ok(!onScreen(t.x + dx, t.y, h), `a tuft at ${t.x},${t.y} shows from ${x},${y} and is not drawn`);
    });
    assert.equal(k, seen.length, 'in the order they were planted, and nothing else');
  });
}), { numRuns: 300 });
// of a wide meadow the view draws what is in it and few more
const wide = new Group(), all = new TallGrass(wide, { uAmb: { value: 0 }, uInk: { value: 0 } }, () => 0);
all.clear();
for (const t of field) all.plant(t.x, t.y, 10, 0, 0);
all.done();
eye.begin({ x: 480, y: 350, viewW: 640, viewH: 384 });
all.show(0, { x: 0, y: 0 }, { x: 0, y: 0, k: 0 }); all.within(eye.seen(0), STANDING);
const blades = tufts(all, wide).length;
assert.ok(blades >= inView && blades < inView * 2.4, `${blades} tufts of ${field.length}, ${inView} in view`);
console.log('stage seen ok');
