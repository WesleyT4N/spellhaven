// The asset pipeline's gate (src/scenes/shapes.ts, assets/props/shapes.json): every prop sprite says what shape it
// takes on the HD stage, and what it says can be built. New art fails here until it has an entry.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AREAS } from '../src/game/areas';
import { MODELS, modelFor } from '../src/scenes/hdModels';
import { depthOf, shapeEntry, shapes } from '../src/scenes/shapes';
import { throwsShadow } from '../src/scenes/shadows';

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
      for (const sprite of [p.sprite, ...Object.values(p.faces ?? {}).map(f => f!.sprite)]) if (sprite) assert.ok(shapeEntry(sprite), `${area.id}: ${sprite} has no entry in shapes.json`);
    }
  },
  'every entry names a real sprite and a known shape'() {
    for (const [key, s] of Object.entries(shapes())) {
      assert.ok(['flat', 'card', 'box', 'model', 'decal'].includes(s.shape), `${key}: unknown shape ${s.shape}`);
      assert.doesNotThrow(() => sizeOf(join(PROPS, '..', `${key}.png`)), `${key}: no such sprite`);
    }
  },
  'a model entry has a hand-made model, and only those do'() {
    for (const [key, s] of Object.entries(shapes())) assert.equal(`${key}.png` in MODELS, s.shape === 'model', `${key}: shapes.json and hdModels.ts disagree`);
  },
  'a box is shallower than its sprite is tall, turned any way, and can be built'() {
    for (const sprite of sprites) {
      if (shapeEntry(sprite)?.shape !== 'box') continue;
      const { w, h } = sizeOf(join(PROPS, '..', sprite)), depth = depthOf(sprite);
      assert.ok(depth > 0 && depth < h - 4, `${sprite}: depth ${depth} does not fit a sprite ${h} tall`);
      const m = modelFor(sprite, 'x', { w, h, foot: { x: w / 2, y: h - 2 } });
      assert.ok(m && m.faces.length >= 2, `${sprite}: no box`);
    }
  },
  'flat things and decals throw no shadow, the rest do'() {
    assert.equal(throwsShadow('props/rug.png'), false);
    assert.equal(throwsShadow('props/rug-e.png'), false);
    assert.equal(throwsShadow('props/upgrade-chimney.png'), false);
    assert.equal(throwsShadow('props/bed.png'), true);
    assert.equal(throwsShadow('props/lamp.png'), true);
  },
};

for (const [name, test] of Object.entries(tests)) { try { test(); } catch (e) { console.error(`FAILED: ${name}`); throw e; } }
console.log('shapes ok');
