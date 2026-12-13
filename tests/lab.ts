// The asset lab's catalogue and file writing (src/dev/lab/catalogue.ts, scripts/labSave.ts), checked against
// the real files under assets/: everything shipped is listed, every frame the lab would draw is inside its
// sheet, and saving a file back changes nothing but the tweak.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fc from 'fast-check';
import { saveAsset } from '../scripts/labSave';
import {
  buildCatalogue, changes, clipFrame, effectProblems, fields, formatLike, getAt, restore, savePath, setAt, type Json, type JsonObject,
} from '../src/dev/lab/catalogue';
import { STEP_HZ } from '../src/game/clock';
import { EFFECTS } from '../src/game/fx';

const ASSETS = new URL('../assets/', import.meta.url).pathname;
const walk = (dir: string): string[] => readdirSync(join(ASSETS, dir), { withFileTypes: true })
  .flatMap(e => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const files = walk('');
const text = (path: string): string => readFileSync(join(ASSETS, path), 'utf8');
const jsonPaths = files.filter(f => f.endsWith('.json'));
const data: Record<string, unknown> = Object.fromEntries(jsonPaths.map(p => [p, JSON.parse(text(p))]));
/** A PNG's size, from its header. */
const pngSize = (path: string): { width: number; height: number } => {
  const b = readFileSync(join(ASSETS, path));
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
};

// ---- the catalogue lists what is under assets/ ----
const cat = buildCatalogue(files.filter(f => !f.endsWith('.json')), data);
const pngs = files.filter(f => f.endsWith('.png'));
assert.deepEqual(cat.sprites.map(s => s.path), [...pngs].sort(), 'every PNG is in the sprite list');
assert.ok(cat.sprites.every(s => s.path === (s.group ? `${s.group}/` : '') + `${s.name}.png`), 'group and name rebuild the path');
assert.deepEqual(cat.effects.map(e => e.name).sort(), Object.keys(EFFECTS).sort(), 'every effect the game knows is in the effect list');
assert.ok(cat.effects.every(e => e.json === 'fx/effects.json' && e.table === 'effects'));
const mageClips = cat.clips.filter(c => c.json === 'characters/mage/mage.json').map(c => c.clip);
for (const clip of ['cast', 'idle', 'walk']) assert.ok(mageClips.includes(clip), `the mage's ${clip} clip is listed`);
assert.ok(cat.clips.every(c => c.dirs.length === 8), 'the mage has all eight directions in every clip');

// every frame of every clip, in every direction, is inside its sheet
for (const c of cat.clips) {
  const sheet = data[c.json] as JsonObject;
  for (const dir of c.dirs) for (let t = 0; t < 240; t++) {
    const f = clipFrame(sheet, c.clip, dir, t, STEP_HZ);
    assert.ok(f, `${c.name} ${dir}`);
    const size = pngSize(f.sheet);
    assert.ok(f.sx >= 0 && f.sy >= 0 && f.sx + f.size <= size.width && f.sy + f.size <= size.height, `${c.name} ${dir} step ${t} is inside ${f.sheet}`);
    assert.ok(f.frame >= 0 && f.frame < f.frames);
  }
}
// the walk clip shows the frame the play scene shows (PlayScene.drawMage: floor(t * fps / STEP_HZ) % frames, row = direction)
const mage = data['characters/mage/mage.json'] as JsonObject & { rows: string[]; walk: { fps: number; frames: number } };
for (const t of [0, 5, 6, 17, 36, 359]) {
  const f = clipFrame(mage, 'walk', 'west', t, STEP_HZ)!;
  assert.equal(f.sx, (Math.floor(t * mage.walk.fps / STEP_HZ) % mage.walk.frames) * 64);
  assert.equal(f.sy, mage.rows.indexOf('west') * 64);
  assert.equal(f.pad, 0);
}
assert.deepEqual(clipFrame(mage, 'idle', 'east', 99, STEP_HZ), { sheet: 'characters/mage/idle.png', size: 48, pad: 8, sx: 96, sy: 0, frame: 0, frames: 1 });
assert.equal(clipFrame(mage, 'walk', 'up', 0, STEP_HZ), null, 'no art for a direction it does not have');
assert.equal(clipFrame(mage, 'swim', 'south', 0, STEP_HZ), null);

// effect layouts add up, and a bad tweak is called out
for (const [name, def] of Object.entries(EFFECTS)) assert.deepEqual(effectProblems(def as unknown as JsonObject, pngSize(def.file)), [], name);
const shot = EFFECTS['fireball-shot'] as unknown as JsonObject;
assert.equal(effectProblems({ ...shot, columns: 9 }, pngSize('fx/fireball-shot.png')).length, 1);
assert.equal(effectProblems({ ...shot, frames: 99 }, pngSize('fx/fireball-shot.png')).length, 1);
assert.deepEqual(effectProblems({ ...shot, fps: 0 }, null), ['fps must be more than 0']);

// sounds: a table's entries, and loose audio files no table names. New kinds of asset need no code.
const made = buildCatalogue(
  ['audio/sfx/cast.mp3', 'audio/sfx/step-1.ogg', 'audio/sfx/step-2.ogg', 'audio/music/town.mp3', 'villagers/maren.png', 'villagers/maren-walk.png'],
  {
    'audio/sounds.json': { note: 'x', sounds: { cast: { file: 'audio/sfx/cast.mp3', volume: 0.8 }, step: { files: ['audio/sfx/step-1.ogg', 'audio/sfx/step-2.ogg'], volume: 0.4 } } },
    'villagers/maren.json': { cell: 48, foot: { x: 24, y: 43 }, rows: ['south', 'north'], walk: { sheet: 'villagers/maren-walk.png', frames: 4, fps: 8 } },
    'ui/kit.json': data['ui/kit.json'],
  },
);
assert.deepEqual(made.sounds, [
  { name: 'cast', files: ['audio/sfx/cast.mp3'], json: 'audio/sounds.json', table: 'sounds', key: 'cast' },
  { name: 'step', files: ['audio/sfx/step-1.ogg', 'audio/sfx/step-2.ogg'], json: 'audio/sounds.json', table: 'sounds', key: 'step' },
  { name: 'audio/music/town', files: ['audio/music/town.mp3'] },
]);
assert.deepEqual(made.clips, [{ json: 'villagers/maren.json', name: 'maren: walk', clip: 'walk', dirs: ['south', 'north'] }]);
assert.deepEqual(made.sprites.map(s => s.group), ['villagers', 'villagers']);
assert.equal(made.effects.length, 0);

// ---- tweaks ----
const doc: Json = { a: 1, list: [1, 2, { on: true }], deep: { name: 'x', n: 2.5 } };
const before = structuredClone(doc), inner = (doc as JsonObject).deep;
assert.deepEqual(fields(doc).map(f => f.path.join('.')), ['a', 'list.0', 'list.1', 'list.2.on', 'deep.name', 'deep.n']);
setAt(doc, ['deep', 'n'], 3);
setAt(doc, ['list', 2, 'on'], false);
assert.equal((doc as JsonObject).deep, inner, 'an edit keeps the object the game holds');
assert.deepEqual(changes(doc, before), ['list.2.on', 'deep.n']);
restore(doc, before);
assert.deepEqual(doc, before);
assert.equal((doc as JsonObject).deep, inner);
assert.throws(() => setAt(doc, ['nope', 'n'], 1));
assert.equal(getAt(doc, ['list', 5, 'x']), undefined);

// ---- writing files back ----
// a file saved with no tweak comes back byte for byte, so a tweak is a one-line diff
// (a whole number a script wrote as "1.0" comes back as "1": JSON has one kind of number)
const plain = (t: string): string => t.replace(/(\d)\.0(?=[,\s])/g, '$1');
for (const p of jsonPaths) assert.equal(formatLike(text(p), data[p] as Json), plain(text(p)), `assets/${p} keeps its layout`);
const tweaked = structuredClone(data['characters/mage/mage.json']) as JsonObject;
setAt(tweaked, ['walk', 'fps'], 12);
const a = text('characters/mage/mage.json').split('\n'), b = formatLike(text('characters/mage/mage.json'), tweaked).split('\n');
assert.equal(a.length, b.length);
assert.equal(a.filter((line, i) => line !== b[i]).length, 1, 'one tweak changes one line');

for (const ok of ['fx/effects.json', 'characters/mage/mage.json', 'ui/kit.json', 'audio/sfx-2/sounds.v2.json']) assert.equal(savePath(ok), ok);
for (const bad of ['../package.json', 'fx/../../package.json', '/etc/passwd.json', 'fx/effects.png', 'fx/.hidden.json', 'fx\\effects.json', '', 7, null, 'fx//x.json']) assert.equal(savePath(bad), null, String(bad));

const root = mkdtempSync(join(tmpdir(), 'lab-'));
mkdirSync(join(root, 'assets/fx'), { recursive: true });
writeFileSync(join(root, 'assets/fx/effects.json'), text('fx/effects.json'));
writeFileSync(join(root, 'secret.json'), '{}');
const edited = structuredClone(data['fx/effects.json']) as JsonObject;
setAt(edited, ['effects', 'heal-ring', 'fps'], 9);
assert.equal(saveAsset(root, 'fx/effects.json', edited), 'assets/fx/effects.json');
assert.deepEqual(JSON.parse(readFileSync(join(root, 'assets/fx/effects.json'), 'utf8')), edited);
assert.throws(() => saveAsset(root, '../secret.json', {}), /only .json files/);
assert.throws(() => saveAsset(root, 'fx/new.json', {}), /does not exist/);
assert.throws(() => saveAsset(root, 'fx/effects.json', 'text'), /object or a list/);
assert.equal(readFileSync(join(root, 'secret.json'), 'utf8'), '{}');

// ---- properties ----
const runs = { numRuns: Number(process.env.FC_RUNS ?? 150) };
const anyJson = fc.jsonValue({ maxDepth: 4 }).filter(v => v !== null && typeof v === 'object').map(v => JSON.parse(JSON.stringify(v)) as Json);
// whatever layout a file had, what is written parses back to exactly the data, and writing it again changes nothing
fc.assert(fc.property(anyJson, fc.constantFrom('{\n  "a": 1\n}\n', '{\n "a": [\n  1\n ]\n}', '', '{"a":1}'), (v, old) => {
  const out = formatLike(old, v);
  assert.deepEqual(JSON.parse(out), v);
  assert.equal(formatLike(out, v), out);
}), runs);
// any run of tweaks can be undone, and `changes` lists exactly the fields that differ
fc.assert(fc.property(anyJson, fc.array(fc.tuple(fc.nat(), fc.oneof(fc.integer(), fc.boolean(), fc.string()))), (v, edits) => {
  const was = structuredClone(v), all = fields(v);
  const touched = new Set<string>();
  for (const [i, value] of edits) {
    if (!all.length) break;
    const f = all[i % all.length];
    setAt(v, f.path, value);
    touched.add(f.path.join('.'));
  }
  for (const c of changes(v, was)) assert.ok(touched.has(c));
  restore(v, was);
  assert.deepEqual(v, was);
  assert.deepEqual(changes(v, was), []);
}), runs);

console.log('lab: ok');
