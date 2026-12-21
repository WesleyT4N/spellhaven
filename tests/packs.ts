// The packs (packs/): what stands in for the files of assets/ while it is worn. The 3D figures read back as they were
// written and hold together, every clip a character's sprites have is a pose of its figure too, the pixel sheets fit
// their layouts, everything stands in for something, and no sound or track is missing from the sound pack.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import validator from 'gltf-validator';
import { readFigure, writeFigure, type Figure } from '../src/engine/figureFile';
import { isRecord } from '../src/guards';
import { boneRows, figurePose } from '../src/scenes/figurePose';
import { must } from '../src/must';

const root = join(import.meta.dirname, '..');
const under = (dir: string, end: string): string[] => readdirSync(join(root, dir), { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith(end)).map(f => f.replace(/\\/g, '/')).sort();
const json = (path: string): Record<string, unknown> => { const v: unknown = JSON.parse(readFileSync(join(root, path), 'utf8')); assert.ok(isRecord(v), `${path} is an object`); return v; };
const FOLDERS = ['packs/smooth/figures', 'packs/blocks/figures', 'packs/world/figures', 'packs/story/figures', 'packs/lean/figures', 'packs/pegs/figures', 'packs/beasts/figures', 'packs/anime/figures', 'packs/simple/figures', 'packs/dots/figures', 'packs/tiny/figures'];
const files = FOLDERS.flatMap(dir => under(dir, '.glb').map(f => ({ path: `${dir}/${f}`, name: f.slice(0, -4), bytes: new Uint8Array(readFileSync(join(root, dir, f))) })));
const figures: Array<{ path: string; name: string; bytes: Uint8Array; f: Figure }> = files.map(x => ({ ...x, f: readFigure(x.bytes) }));
const people = ['maren', 'tobin', 'isolde', 'wick', 'fen'], monsters = readdirSync(join(root, 'assets/monsters'), { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(join(root, 'assets/monsters', d.name, `${d.name}.json`))).map(d => d.name);
const layoutOf = (name: string): string => name === 'mage' ? 'characters/mage/mage.json' : people.includes(name) ? 'villagers/villagers.json' : `monsters/${name}/${name}.json`;
/** The clips a layout has: its entries that name a sheet. */
const clips = (path: string): Array<[string, Record<string, unknown>]> => Object.entries(json(path)).flatMap(([k, v]): Array<[string, Record<string, unknown>]> => isRecord(v) && typeof v.sheet === 'string' ? [[k, v]] : []);
const size = (path: string): [number, number] => { const b = readFileSync(join(root, path)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

const tests: Record<string, () => Promise<void> | void> = {
  'a figure is written back byte for byte as it was read'() {
    for (const { path, bytes, f } of figures) assert.deepEqual(Buffer.compare(writeFigure(f), bytes), 0, path);
  },
  // a normal is kept in three bytes, which rounds its length by up to a hundredth: the validator minds, the game does not
  async 'the glTF validator finds nothing wrong with a figure of each pack'() {
    for (const dir of FOLDERS) {
      const x = must(files.find(q => q.path.startsWith(dir)), `a figure in ${dir}`), r = await validator.validateBytes(x.bytes, { ignoredIssues: ['ACCESSOR_VECTOR3_NON_UNIT'] });
      assert.equal(r.issues.numErrors, 0, `${x.path}: ${JSON.stringify(r.issues.messages.slice(0, 5))}`);
    }
  },
  'every corner of a figure rides a bone, wears a paint and is used by a face'() {
    for (const { path, name, f } of figures) {
      const n = f.pos.length / 3;
      assert.equal(f.name, name, `${path}: its name is where it lies`);
      assert.ok(f.bones.length <= 20, `${path}: ${f.bones.length} bones, and the shader holds 20`);
      f.bones.forEach((b, i) => assert.ok(b.parent < i, `${path}: ${b.name} comes after the bone it hangs from`));
      assert.ok(f.index.every(i => i < n), `${path}: a face with a corner that is not there`);
      for (let i = 0; i < n; i++) {
        assert.ok((f.part[i * 3] ?? 99) < f.bones.length, `${path}: corner ${i}'s bone`);
        assert.ok((f.part[i * 3 + 1] ?? 99) < f.paints.length, `${path}: corner ${i}'s paint`);
      }
    }
  },
  'every character is there in both looks, and every clip of its sprites is a pose of its own'() {
    for (const name of ['mage', ...people, ...monsters]) {
      for (const look of ['smooth', 'blocks']) assert.ok(figures.some(x => x.path === `packs/${look}/figures/${name}.glb`), `${name} in ${look}`);
      const f = must(figures.find(x => x.name === name), name).f, out = new Float32Array(20 * 12);
      const all = clips(`assets/${layoutOf(name)}`).map(([c]) => c), still = JSON.stringify([0.2, 0.6].map(k => figurePose(name, 'idle', k)));
      for (const clip of all) {
        const poses = [0, 0.2, 0.6, 1].map(k => figurePose(name, clip, k));
        if (clip !== 'idle') assert.notEqual(JSON.stringify([poses[1], poses[2]]), still, `${name}: ${clip} is only its idle`);
        for (const p of poses) {
          boneRows(f.bones, p, 30, out);
          assert.ok(out.every(Number.isFinite), `${name}: ${clip} puts a bone nowhere`);
        }
      }
    }
  },
  'the pixel sheets are as big as their layouts say'() {
    for (const name of ['mage', ...monsters]) {
      const path = `packs/pixel/${layoutOf(name)}`, s = json(path), cell = Number(s.cell);
      for (const [clip, v] of clips(path)) {
        const [w] = size(`packs/pixel/${String(v.sheet)}`);
        if (typeof v.frames === 'number') assert.equal(w, v.frames * cell, `${name}: ${clip}`);
      }
    }
  },
  'every picture and figure of the world stands in for one the game has'() {
    for (const f of under('packs/world', '.png')) assert.ok(existsSync(join(root, 'assets', f)), `packs/world/${f}`);
    for (const { path, name } of figures) if (path.startsWith('packs/world')) assert.ok(existsSync(join(root, 'assets', `${name}.png`)), path);
  },
  'the sound pack has every sound, track and ambience, and nothing else'() {
    const audio = 'assets/audio';
    const own = under(audio, '.mp3').filter(f => !f.startsWith('sfx/voice/'));
    assert.deepEqual(under('packs/sound/audio', '.mp3'), own);
  },
};

for (const [name, fn] of Object.entries(tests)) { await fn(); console.log(`ok ${name}`); }
