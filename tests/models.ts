// The model files (assets/models/*.glb): each is what its source in art-src/models/ makes now, the glTF validator
// finds nothing wrong with it, and the game reads back exactly the model that was written.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import validator from 'gltf-validator';
import { readModel, type Face } from '../src/engine/modelFile';
import { mountain, MOUTH_AT, ROCK_AT } from '../src/features/mine/rules/mountain';
import { areaW, standable, terrainAtPx, TILE } from '../src/game/area';
import { MODELS_DIR, bake, bakedFiles, pngSize, SOURCES } from '../scripts/models';
import { must } from '../src/must';

const baked = bake(), onDisk = bakedFiles();

function same(a: Face[], b: Face[], what: string): void {
  assert.equal(a.length, b.length, `${what}: ${a.length} faces read, ${b.length} made`);
  a.forEach((f, i) => {
    const g = must(b[i], `${what} face ${i}`);
    for (const c of [0, 1, 2, 3] as const) {
      for (const k of [0, 1, 2] as const) assert.ok(Math.abs(f.p[c][k] - g.p[c][k]) < 1e-3, `${what} face ${i}: corner ${c} is at ${f.p[c]}, made at ${g.p[c]}`);
      for (const k of [0, 1] as const) assert.ok(Math.abs(f.uv[c][k] - g.uv[c][k]) < 1e-4, `${what} face ${i}: picture at ${f.uv[c]}, made at ${g.uv[c]}`);
      assert.ok(Math.abs((f.sway?.[c] ?? 0) - (g.sway?.[c] ?? 0)) < 1e-5, `${what} face ${i}: sway`);
    }
    assert.ok(Math.abs(f.shade - g.shade) < 1e-6, `${what} face ${i}: shade ${f.shade}, made ${g.shade}`);
    assert.equal(!!f.flat, !!g.flat, `${what} face ${i}: flat`);
    assert.equal(f.tex, g.tex, `${what} face ${i}: picture`);
  });
}

const tests: Record<string, () => Promise<void> | void> = {
  'every model file is what its source makes now (run `npm run models` after changing a model)'() {
    assert.deepEqual(onDisk, [...baked.keys()].sort(), 'the files under assets/models/ are not the ones `npm run models` writes');
    for (const [path, bytes] of baked) assert.ok(Buffer.from(bytes).equals(readFileSync(join(MODELS_DIR, path))), `models/${path} differs from its source: run \`npm run models\``);
  },
  'a file reads back as the model it was made from'() {
    for (const [sprite, shapes] of Object.entries(SOURCES)) {
      const file = readModel(new Uint8Array(readFileSync(join(MODELS_DIR, sprite.replace(/\.png$/, '.glb')))));
      assert.equal(file.sprite, sprite);
      assert.equal(file.shapes.length, shapes.length, `${sprite}: shapes`);
      file.shapes.forEach((m, i) => { const made = must(shapes[i], `${sprite} shape ${i}`); same(m.faces, made.faces, `${sprite} shape ${i}`); same(m.windows, made.windows, `${sprite} shape ${i} windows`); });
    }
  },
  'the mountain stands where its rock is: nowhere over ground he can stand on, and never far behind its edge'() {
    const [m] = SOURCES['props/mountain.png'] ?? [], free = standable(mountain, { halfW: 1, halfD: 1 }), w = areaW(mountain) + 1;
    // how far south the stone reaches at each column of the map, from the lowest edges of its faces
    const reach = new Array<number>(w).fill(-Infinity);
    for (const f of must(m, 'the mountain').faces) {
      if (f.tex) continue; // (what grows on its ledges)
      for (const [a, b] of [[f.p[2], f.p[3]], [f.p[0], f.p[2]], [f.p[1], f.p[3]]] as const) {
        const ax = a[0] + ROCK_AT.x, bx = b[0] + ROCK_AT.x, ay = ROCK_AT.y - a[1], by = ROCK_AT.y - b[1];
        for (let x = Math.max(0, Math.ceil(Math.min(ax, bx))); x <= Math.min(w - 1, Math.max(ax, bx)); x++) reach[x] = Math.max(reach[x] ?? -Infinity, ax === bx ? Math.max(ay, by) : ay + (by - ay) * (x - ax) / (bx - ax));
      }
    }
    for (let x = 1; x < w - 1; x++) {
      let edge = 0;
      while (!free[edge * w + x]) edge++;
      const stone = must(reach[x], 'a column');
      if (Math.abs(x - MOUTH_AT.x) < 42) continue; // (the mouth's own spur stands out round the way in, on what its posts block)
      assert.ok(stone <= edge, `at x ${x} the rock reaches y ${stone.toFixed(1)}, over ground free from ${edge}`);
      // (the lift and a boulder stand in front of it, so the edge is the rock's own)
      const rock = (Math.max(...Array.from({ length: 12 }, (_, r) => (terrainAtPx(mountain, x, r * TILE) === 'rock' ? r : 0))) + 0.5) * TILE;
      assert.ok(rock - stone <= 36, `at x ${x} the rock's foot is ${(rock - stone).toFixed(1)} px behind its edge`);
    }
  },
  'every piece of the mountain wears its picture from inside the sheet'() {
    const { w, h } = pngSize('props/mountain.png');
    for (const m of SOURCES['props/mountain.png'] ?? []) for (const f of m.faces) if (!f.tex) for (const [u, v] of f.uv) assert.ok(u >= 0 && u <= w && v >= 0 && v <= h, `(${u}, ${v}) on a sheet ${w} by ${h}`);
  },
  'a hut keeps its side walls under its roof: they show past it neither at the top nor at the back'() {
    const huts = Object.entries(SOURCES).filter(([sprite]) => sprite.startsWith('props/hut-'));
    assert.equal(huts.length, 4);
    for (const [sprite, shapes] of huts) for (const m of shapes) {
      const differ = (f: Face, k: 0 | 1): boolean => f.p.some(q => Math.abs(q[k] - f.p[0][k]) > 0.01);
      const roof = m.faces.filter(f => differ(f, 0) && differ(f, 1)).flatMap(f => f.p), sides = m.faces.filter(f => !differ(f, 0)).flatMap(f => f.p);
      assert.ok(roof.length > 0 && sides.length > 0, `${sprite}: a roof and side walls`);
      const half = Math.max(...roof.map(q => q[0])), ridge = Math.max(...roof.map(q => q[2])), eave = Math.min(...roof.map(q => q[2]));
      const back = Math.max(...roof.map(q => q[1]));
      for (const [x, y, h] of sides) {
        assert.ok(Math.abs(x) < half - 4, `${sprite}: a side wall at ${x} under a roof ${half} to each side`);
        assert.ok(h <= ridge + (eave - ridge) * Math.abs(x) / half, `${sprite}: a side wall ${h} high at ${x}, over its roof`);
        assert.ok(y <= back, `${sprite}: a side wall ${y} back, behind its roof's end at ${back}`);
      }
    }
  },
  async 'the glTF validator finds no error or warning in any file'() {
    for (const f of onDisk) {
      const at = join(MODELS_DIR, f);
      const r = await validator.validateBytes(new Uint8Array(readFileSync(at)), {
        uri: f,
        externalResourceFunction: (uri: string) => Promise.resolve(new Uint8Array(readFileSync(join(at, '..', decodeURIComponent(uri))))),
      });
      const bad = r.issues.messages.filter(m => m.severity <= 1).map(m => `${m.code}: ${m.message}`);
      assert.deepEqual(bad, [], `models/${f}`);
    }
  },
};

for (const [name, test] of Object.entries(tests)) { try { await test(); } catch (e) { console.error(`FAILED: ${name}`); throw e; } }
console.log('models ok');
