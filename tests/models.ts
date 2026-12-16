// The model files (assets/models/*.glb): each is what its source in art-src/models/ makes now, the glTF validator
// finds nothing wrong with it, and the game reads back exactly the model that was written.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import validator from 'gltf-validator';
import { SOURCES } from '../art-src/models/models';
import { readModel, type Face } from '../src/engine/modelFile';
import { MODELS_DIR, bake, bakedFiles } from '../scripts/models';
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
