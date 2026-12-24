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
  buildCatalogue, changes, clipFrame, effectProblems, fields, formatLike, getAt, restore, savePath, setAt, type Json,
} from '../src/dev/lab/catalogue';
import { mergeControls, newRange, RESPAWN_STEPS, spellPresses, tendRange } from '../src/dev/lab/playground';
import { hurt, mend, type Actor } from '../src/game/actors';
import { canStand } from '../src/game/area';
import { areaOf } from '../src/game/areas';
import { STEP_HZ } from '../src/game/clock';
import { RUNES } from '../src/game/data/runes';
import { everySpell } from '../src/game/data/spells';
import { eventsOf, type GameEvent } from '../src/game/events';
import { IDLE, type Intent } from '../src/game/intent';
import { runeKnown } from '../src/game/runes';
import { MANA_REGEN_STEPS } from '../src/game/mage';
import { stepWorld } from '../src/game/world';
import { stateIn } from '../src/game/here';
import { liveSteps } from '../src/game/hitFeel';
import { EFFECTS } from '../src/game/fx';
import { must } from '../src/must';
import { jsonObject, list, num, parseJson } from './helpers/json';

const ASSETS = new URL('../assets/', import.meta.url).pathname;
const walk = (dir: string): string[] => readdirSync(join(ASSETS, dir), { withFileTypes: true })
  .flatMap(e => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const files = walk('');
const text = (path: string): string => readFileSync(join(ASSETS, path), 'utf8');
const jsonPaths = files.filter(f => f.endsWith('.json'));
const data: Record<string, Json> = Object.fromEntries(jsonPaths.map(p => [p, parseJson(text(p))]));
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
assert.ok(cat.clips.filter(c => c.json === 'characters/mage/mage.json').every(c => c.dirs.length === 8), 'the mage has all eight directions in every clip');
// the monsters' sheets have the same shape, so they are listed too, facing south only
const impClips = cat.clips.filter(c => c.json === 'monsters/bramble-imp/bramble-imp.json');
assert.deepEqual(impClips.map(c => c.clip).sort(), ['attack', 'death', 'hurt', 'idle', 'walk', 'windup']);
assert.ok(impClips.every(c => c.dirs.length === 1 && c.dirs[0] === 'south'));

// every frame of every clip, in every direction, is inside its sheet
for (const c of cat.clips) {
  const sheet = jsonObject(data[c.json]);
  for (const dir of c.dirs) for (let t = 0; t < 240; t++) {
    const f = clipFrame(sheet, c.clip, dir, t, STEP_HZ);
    assert.ok(f, `${c.name} ${dir}`);
    const size = pngSize(f.sheet);
    assert.ok(f.sx >= 0 && f.sy >= 0 && f.sx + f.size <= size.width && f.sy + f.size <= size.height, `${c.name} ${dir} step ${t} is inside ${f.sheet}`);
    assert.ok(f.frame >= 0 && f.frame < f.frames);
  }
}
// the walk clip shows the frame the play scene shows (drawMage in scenes/characterView.ts: floor(t * fps / STEP_HZ) % frames, row = direction)
const mage = jsonObject(data['characters/mage/mage.json']);
for (const t of [0, 5, 6, 17, 36, 359]) {
  const f = must(clipFrame(mage, 'walk', 'west', t, STEP_HZ), "clipFrame(mage, 'walk', 'west', t, STEP_HZ)");
  assert.equal(f.sx, (Math.floor(t * num(mage, 'walk.fps') / STEP_HZ) % num(mage, 'walk.frames')) * 72);
  assert.equal(f.sy, list(mage, 'rows').indexOf('west') * 72);
  assert.equal(f.pad, 0);
}
assert.deepEqual(clipFrame(mage, 'idle', 'east', 99, STEP_HZ), { sheet: 'characters/mage/idle.png', size: 54, pad: 9, sx: 108, sy: 0, frame: 0, frames: 1 });
assert.equal(clipFrame(mage, 'walk', 'up', 0, STEP_HZ), null, 'no art for a direction it does not have');
assert.equal(clipFrame(mage, 'swim', 'south', 0, STEP_HZ), null);

// effect layouts add up, and a bad tweak is called out
for (const [name, def] of Object.entries(EFFECTS)) assert.deepEqual(effectProblems(jsonObject(def), pngSize(def.file)), [], name);
const shot = jsonObject(EFFECTS['notice-mark']);
assert.equal(effectProblems({ ...shot, columns: 9 }, pngSize('fx/notice-mark.png')).length, 1);
assert.equal(effectProblems({ ...shot, frames: 99 }, pngSize('fx/notice-mark.png')).length, 1);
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
const before = structuredClone(doc), inner = jsonObject(doc).deep;
assert.deepEqual(fields(doc).map(f => f.path.join('.')), ['a', 'list.0', 'list.1', 'list.2.on', 'deep.name', 'deep.n']);
setAt(doc, ['deep', 'n'], 3);
setAt(doc, ['list', 2, 'on'], false);
assert.equal(jsonObject(doc).deep, inner, 'an edit keeps the object the game holds');
assert.deepEqual(changes(doc, before), ['list.2.on', 'deep.n']);
restore(doc, before);
assert.deepEqual(doc, before);
assert.equal(jsonObject(doc).deep, inner);
assert.throws(() => setAt(doc, ['nope', 'n'], 1));
assert.equal(getAt(doc, ['list', 5, 'x']), undefined);

// ---- writing files back ----
// a file saved with no tweak comes back byte for byte, so a tweak is a one-line diff
// (a whole number a script wrote as "1.0" comes back as "1": JSON has one kind of number)
const plain = (t: string): string => t.replace(/(\d)\.0(?=[,\s])/g, '$1');
for (const p of jsonPaths) assert.equal(formatLike(text(p), must(data[p], p)), plain(text(p)), `assets/${p} keeps its layout`);
const tweaked = jsonObject(structuredClone(data['characters/mage/mage.json']));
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
const edited = jsonObject(structuredClone(data['fx/effects.json']));
setAt(edited, ['effects', 'lock-on', 'fps'], 9);
assert.equal(saveAsset(root, 'fx/effects.json', edited), 'assets/fx/effects.json');
assert.deepEqual(JSON.parse(readFileSync(join(root, 'assets/fx/effects.json'), 'utf8')), edited);
assert.throws(() => saveAsset(root, '../secret.json', {}), /only .json files/);
assert.throws(() => saveAsset(root, 'fx/new.json', {}), /does not exist/);
assert.throws(() => saveAsset(root, 'fx/effects.json', 'text'), /object or a list/);
assert.equal(readFileSync(join(root, 'secret.json'), 'utf8'), '{}');

// ---- properties ----
const runs = { numRuns: Number(process.env.FC_RUNS ?? 150) };
const anyJson = fc.jsonValue({ maxDepth: 4 }).filter(v => v !== null && typeof v === 'object').map(v => parseJson(JSON.stringify(v)));
// whatever layout a file had, what is written parses back to exactly the data, and writing it again changes nothing
fc.assert(fc.property(anyJson, fc.constantFrom('{\n  "a": 1\n}\n', '{\n "a": [\n  1\n ]\n}', '', '{"a":1}'), (v, old) => {
  const out = formatLike(old, v);
  assert.deepEqual(JSON.parse(out), v);
  assert.equal(formatLike(out, v), out);
}), runs);
// a string that reads like such a number is left alone
for (const t of ['0.0 ', 'a "1.0, b', '\\']) { const out = formatLike('{\n  "a": 1\n}\n', [[t]]); assert.equal(formatLike(out, [[t]]), out); }
// any run of tweaks can be undone, and `changes` lists exactly the fields that differ
fc.assert(fc.property(anyJson, fc.array(fc.tuple(fc.nat(), fc.oneof(fc.integer(), fc.boolean(), fc.string()))), (v, edits) => {
  const was = structuredClone(v), all = fields(v);
  const touched = new Set<string>();
  for (const [i, value] of edits) {
    if (!all.length) break;
    const f = must(all[i % all.length], 'all[i % all.length]');
    setAt(v, f.path, value);
    touched.add(f.path.join('.'));
  }
  for (const c of changes(v, was)) assert.ok(touched.has(c));
  restore(v, was);
  assert.deepEqual(v, was);
  assert.deepEqual(changes(v, was), []);
}), runs);

// ---- the test ground ----
{
  const { world, range } = newRange(3);
  const here = stateIn(world, world.mage.area).actors;
  assert.deepEqual(here.map(a => a.id), ['lab:dummy-0', 'lab:dummy-1', 'lab:dummy-2', 'lab:patient'], 'only the targets stand in the test ground');
  for (const rune of RUNES) assert.ok(runeKnown(world, rune), `${rune.id} can be pressed`);
  for (const a of here) {
    assert.ok(canStand(areaOf(world.mage.area), a.x, a.y, a.feet, [world.mage, ...here], a), `${a.id} stands somewhere free`);
    assert.ok(Math.hypot(a.x - world.mage.x, a.y - world.mage.y) < 120, `${a.id} is near the mage`);
  }
  const patient = must(here.find(a => a.id === 'lab:patient'), "here.find(a => a.id === 'lab:patient')");
  assert.ok(patient.hp < patient.maxHp, 'the villager starts hurt, so a heal shows');

  // every spell, each combination in each shape, can be cast from its button, back to back, with mana that never runs out
  // one step really played: a hit pause freezes the world for a few steps, and a press made meanwhile is kept
  const step = (intent: Intent): GameEvent[] => {
    for (let press = intent; ; press = { ...IDLE }) {
      const live = liveSteps(world), ev = stepWorld(world, press);
      tendRange(world, range, { mana: true, respawn: true });
      if (liveSteps(world) > live) return ev;
    }
  };
  for (const row of everySpell()) {
    const events = [...spellPresses(row).flatMap(step), ...Array.from({ length: row.castSteps + 2 }, () => step({ ...IDLE })).flat()];
    assert.equal(eventsOf(events, 'spell-fizzled').length, 0, `${row.id} does not fizzle`);
    assert.deepEqual(eventsOf(events, 'spell-cast').map(e => e.spell), [row.id], `${row.id} goes off once`);
    assert.equal(world.mage.mana, world.mage.maxMana);
  }

  // a dummy that dies stands up again after a moment, and a healed villager is hurt again
  const fresh = newRange(3), w = fresh.world, actors = (): Actor[] => stateIn(w, w.mage.area).actors;
  const tick = (n: number): void => { for (let i = 0; i < n; i++) { stepWorld(w, { ...IDLE }); tendRange(w, fresh.range, { mana: true, respawn: true }); } };
  hurt(must(actors().find(a => a.id === 'lab:dummy-0'), "actors().find(a => a.id === 'lab:dummy-0')"), 999);
  mend(must(actors().find(a => a.id === 'lab:patient'), "actors().find(a => a.id === 'lab:patient')"), 999);
  tick(2);
  assert.ok(!actors().some(a => a.id === 'lab:dummy-0'), 'the dead dummy is gone');
  tick(RESPAWN_STEPS - 5);
  assert.ok(!actors().some(a => a.id === 'lab:dummy-0'), 'and stays gone for a moment');
  tick(10);
  const back = must(actors().find(a => a.id === 'lab:dummy-0'), "actors().find(a => a.id === 'lab:dummy-0')");
  assert.equal(back.hp, back.maxHp, 'then it is back at full health');
  const again = must(actors().find(a => a.id === 'lab:patient'), "actors().find(a => a.id === 'lab:patient')");
  assert.ok(again.hp < again.maxHp, 'and the villager is hurt again');
  // with the switches off nothing is touched
  const plain = newRange(3);
  hurt(must(stateIn(plain.world, 'town').actors[0], "stateIn(plain.world, 'town').actors[0]"), 999);
  plain.world.mage.mana = 1;
  for (let i = 0; i < RESPAWN_STEPS * 2; i++) { stepWorld(plain.world, { ...IDLE }); tendRange(plain.world, plain.range, { mana: false, respawn: false }); }
  assert.equal(stateIn(plain.world, 'town').actors.length, 3);
  assert.ok(plain.world.mage.mana <= 1 + Math.ceil(RESPAWN_STEPS * 2 / MANA_REGEN_STEPS), 'the lab did not refill his mana: only the slow trickle came back');
  // the test ground's World is still a plain save
  assert.deepEqual(JSON.parse(JSON.stringify(w)), w);
}

// slow motion: presses read between two game steps are not lost, and held directions are the latest
{
  const none: { intent: Intent; ui: { confirm: boolean; tap: { x: number; y: number } | null }; pause: boolean } = { intent: { ...IDLE }, ui: { confirm: false, tap: null }, pause: false };
  const a = { ...none, intent: { ...IDLE, x: 1, rune: 2 }, pause: true };
  const b = { ...none, intent: { ...IDLE, x: -1, cast: true, rune: 0 }, ui: { confirm: true, tap: { x: 5, y: 6 } } };
  assert.deepEqual(mergeControls(a, b), { intent: { ...IDLE, x: -1, cast: true, rune: 2 }, ui: { confirm: true, tap: { x: 5, y: 6 } }, pause: true });
  assert.deepEqual(mergeControls(none, none), none);
  const unset: { grimoire?: boolean } = { grimoire: undefined };
  assert.deepEqual(mergeControls(unset, { grimoire: true }), { grimoire: true });
}

console.log('lab: ok');
