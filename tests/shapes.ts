// The asset pipeline's gate (src/scenes/shapes.ts, assets/props/shapes.json): every prop sprite says what shape it
// takes on the HD stage, and what it says can be built. New art fails here until it has an entry.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AREAS } from '../src/game/areas';
import { assetModel } from '../src/engine/assets';
import { modelFor } from '../src/scenes/hdModels';
import { loadBakedModels } from '../scripts/models';
import { depthOf, liesFlat, shapeEntry, shapes } from '../src/scenes/shapes';
import { must } from '../src/must';

loadBakedModels();
const PROPS = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'props');
const sizeOf = (file: string): { w: number; h: number } => { const b = readFileSync(file); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };
const sprites = [
  ...readdirSync(PROPS).filter(f => f.endsWith('.png')).map(f => `props/${f}`),
  ...readdirSync(join(PROPS, 'trees')).filter(f => f.endsWith('-stump.png')).map(f => `props/trees/${f}`),
];

const tests: Record<string, () => void> = {
  'every prop sprite has a shape entry'() {
    const missing = sprites.filter(s => !shapeEntry(s));
    assert.deepEqual(missing, [], `add these to assets/props/shapes.json: ${missing.join(', ')}`);
  },
  'every prop an area places has a shape entry'() {
    for (const area of Object.values(AREAS)) for (const p of area.props) {
      for (const sprite of [p.sprite, ...Object.values(p.faces ?? {}).map(f => must(f, 'f').sprite)]) if (sprite) assert.ok(shapeEntry(sprite), `${area.id}: ${sprite} has no entry in shapes.json`);
    }
  },
  'every entry names a real sprite and a known shape'() {
    for (const [key, s] of Object.entries(shapes())) {
      assert.ok(['flat', 'ground', 'card', 'box', 'model', 'decal'].includes(s.shape), `${key}: unknown shape ${s.shape}`);
      assert.doesNotThrow(() => sizeOf(join(PROPS, '..', `${key}.png`)), `${key}: no such sprite`);
    }
  },
  'a model entry has a model file, and only model and box entries do'() {
    for (const [key, s] of Object.entries(shapes())) {
      const file = assetModel(`${key}.png`);
      if (s.shape === 'model') assert.ok(file, `${key}: no assets/models/${key}.glb (add its model to art-src/models/models.ts and run \`npm run models\`)`);
      else if (s.shape !== 'box') assert.equal(file, undefined, `${key}: a ${s.shape} has no model file`);
    }
  },
  'every box prop an area places has a box fitted to its size'() {
    for (const area of Object.values(AREAS)) for (const p of area.props) {
      for (const f of [{ sprite: p.sprite, w: p.w, h: p.h, foot: p.foot }, ...Object.values(p.faces ?? {})]) {
        if (!f || !f.sprite || shapeEntry(f.sprite)?.shape !== 'box') continue;
        const s = assetModel(f.sprite)?.size;
        assert.deepEqual(s, { w: f.w, h: f.h, fx: f.foot.x, fy: f.foot.y }, `${area.id}: ${f.sprite} has no box of its size (run \`npm run models\`)`);
      }
    }
  },
  'a box is shallower than its sprite is tall, turned any way, and can be built'() {
    for (const sprite of sprites) {
      if (shapeEntry(sprite)?.shape !== 'box') continue;
      const { h } = sizeOf(join(PROPS, '..', sprite)), depth = depthOf(sprite);
      assert.ok(depth > 0 && depth < h - 4, `${sprite}: depth ${depth} does not fit a sprite ${h} tall`);
      if (!assetModel(sprite)) continue; // no area places it (an obstacle drawn as a card)
      const m = modelFor(sprite, 'x');
      assert.ok(m && m.faces.length >= 2, `${sprite}: no box`);
    }
  },
  'flat things, ground and decals throw no shadow, the rest do'() {
    assert.equal(liesFlat('props/rug.png'), true);
    assert.equal(liesFlat('props/rug-e.png'), true);
    assert.equal(liesFlat('props/upgrade-chimney.png'), true);
    assert.equal(liesFlat('props/plot-soil.png'), true, 'the soil of a plot is painted into the ground');
    assert.equal(liesFlat('props/bed.png'), false);
    assert.equal(liesFlat('props/lamp.png'), false);
  },
};

for (const [name, test] of Object.entries(tests)) { try { test(); } catch (e) { console.error(`FAILED: ${name}`); throw e; } }
console.log('shapes ok');
