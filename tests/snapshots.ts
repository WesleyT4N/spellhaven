// The snapshots a preview page can open in (src/dev/snapshots.ts): every recipe plays on its jump point, loads
// as a save, is where it says, and can be played on from. A recipe that names a missing point or has a bad
// script line fails here, naming itself. And every part of the game has one: a system's page, a feature's folder, an
// area or a kind of monster that no snapshot shows fails here, so nothing new comes without a quick way to try it.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { grouped } from '../src/dev/devMenus';
import { makeJumps } from '../src/dev/jumps';
import { makeSnapshot, makeSnapshots, RECIPES, snapshotInLink, snapshotWorld } from '../src/dev/snapshots';
import { momentCode, momentFromCode, momentOf, momentsFrom, momentsText, MOMENTS_KEPT, withMoment, type Moment } from '../src/dev/moments';
import { TOPICS } from '../src/dev/topics';
import { AREAS } from '../src/game/areas';
import { MONSTERS } from '../src/game/data/monsters';
import { nightOn } from '../src/game/defense';
import { IDLE } from '../src/game/intent';
import { loadSave, saveText } from '../src/game/save';
import { stepWorld } from '../src/game/world';
import { must } from '../src/must';

const jumps = makeJumps();
const shots = makeSnapshots(jumps);
const ids = shots.map(s => s.id);
assert.equal(new Set(ids).size, ids.length, 'no snapshot twice');
assert.equal(shots.length, RECIPES.length);

for (const s of shots) {
  assert.match(s.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${s.id} can stand in a link`);
  assert.ok(s.label.length > 0 && s.label.length <= 30, `"${s.label}" fits its button`);
  const w = snapshotWorld(s);
  assert.notEqual(snapshotWorld(s), w, 'each call gives a World of its own');
  assert.ok(w.mage.hp > 0, `${s.id}: he is on his feet`);
  for (let i = 0; i < 600; i++) stepWorld(w, { ...IDLE });
  assert.ok(loadSave(saveText(w)), `${s.id} still saves after playing on`);
}

const at = (id: string) => snapshotWorld(must(shots.find(s => s.id === id), `the snapshot ${id}`));
assert.equal(at('forest').mage.area, 'forest');
assert.equal(at('beach').mage.area, 'beach');
assert.equal(at('mine').mine.floor, 1);
assert.equal(at('mine-deep').mine.floor, 6);
assert.equal(at('raid-eve').mage.area, 'town');
assert.ok(!nightOn(at('raid-eve')), 'the evening before: the night is still to come');
const night = at('raid-night');
for (let i = 0; i < 60 * 30 && !nightOn(night); i++) stepWorld(night, { ...IDLE });
assert.ok(nightOn(night), 'the bell rings within half a minute');

// Every part of the game can be tried at once. A failure here means: add a recipe that shows the new thing
// (RECIPES in src/dev/snapshots.ts, or `recipes` of the feature's dev tools), under a topic of src/dev/topics.ts.
const ROOT = resolve(import.meta.dirname, '..');
/** Pages about how the game is built, how it is drawn or worked, or its tools: there is no moment of play to show for them. */
const NOTHING_TO_PLAY = [
  'areas', 'asset-lab', 'assets', 'build', 'content-tables', 'events', 'explainers', 'features', 'folders', 'input', 'loop', 'not-here-yet',
  'playtest-tools', 'plugging-in', 'releases', 'saves', 'script', 'settings', 'sound', 'testing', 'verification-tools', 'world',
];
const pages = readdirSync(join(ROOT, 'docs/architecture')).map(f => f.replace(/\.md$/, '')), shown = TOPICS.flatMap(t => t.pages);
assert.deepEqual(pages.filter(p => !shown.includes(p) && !NOTHING_TO_PLAY.includes(p)), [], 'every page about something to play is named by a topic of src/dev/topics.ts, with a snapshot to try it from');
assert.deepEqual([...shown, ...NOTHING_TO_PLAY].filter(p => !pages.includes(p)), [], 'the topics and the list above name no page that is gone');
assert.equal(new Set([...shown, ...NOTHING_TO_PLAY]).size, shown.length + NOTHING_TO_PLAY.length, 'no page twice');
for (const g of grouped(shots, jumps)) {
  assert.ok(g.entries.length > 0, `there is nothing to start from under "${g.label}"`);
  assert.ok(g.entries.length <= 20, `the moments under "${g.label}" fit one screen`);
  assert.ok(g.label.length <= 24, `"${g.label}" fits its button beside its icon`);
  assert.ok(existsSync(join(ROOT, `assets/ui/kit/${g.icon}.png`)), `"${g.label}" has an icon`);
}
// a feature with no recipe does not compile (FeatureTools.recipes); a folder whose dev tools are not in the list is caught here
const tools = readFileSync(join(ROOT, 'src/features/tools.ts'), 'utf8');
const folders = readdirSync(join(ROOT, 'src/features'), { withFileTypes: true }).filter(f => f.isDirectory()).map(f => f.name);
assert.deepEqual(folders.filter(f => !tools.includes(`from './${f}/dev`)), [], 'src/features/tools.ts lists the dev tools of every feature folder');
const starts = shots.map(s => { const w = snapshotWorld(s); stepWorld(w, { ...IDLE }); return w; });
assert.deepEqual(Object.keys(AREAS).filter(a => !starts.some(w => w.mage.area === a)), [], 'some snapshot starts in every area');
assert.deepEqual(MONSTERS.map(m => m.id).filter(id => !starts.some(w => w.areas[w.mage.area]?.actors.some(a => a.row === id))), [], 'some snapshot starts by every kind of monster');

// a recipe that cannot be made says which one
assert.throws(() => makeSnapshot({ id: 'lost', topic: 'week', label: 'Lost', from: 'day-99', script: '' }, jumps), /snapshot lost .*day-99/);
assert.throws(() => makeSnapshot({ id: 'typo', topic: 'week', label: 'Typo', from: 'day-2', script: 'aera town' }, jumps), /snapshot typo/);

assert.equal(snapshotInLink('#snapshot-raid-eve'), 'raid-eve');
assert.equal(snapshotInLink('#snapshot=raid-eve'), 'raid-eve');
assert.equal(snapshotInLink('#x&snapshot=mine'), 'mine');
assert.equal(snapshotInLink('#lab'), null);
assert.equal(snapshotInLink(''), null);

// moments (src/dev/moments.ts): a World frozen under a name, the list a page keeps, and the code it travels as
async function moments(): Promise<void> {
  const world = at('forest');
  const m = momentOf(world);
  assert.match(m.name, /^Day 3 .* forest$/);
  assert.ok(m.name.length <= 30, `"${m.name}" fits its button`);
  const code = await momentCode(m);
  assert.match(code, /^SPELLHAVEN-MOMENT-1:[A-Za-z0-9+/=]+$/);
  assert.ok(code.length < m.save.length, 'the code is smaller than the save');
  // it comes back the same, also with the line breaks and spaces a chat or a mail adds
  assert.deepEqual(await momentFromCode(code), m);
  assert.deepEqual(await momentFromCode(` ${code.slice(0, 40)}\n${code.slice(40)} \n`), m);
  assert.equal(await momentFromCode('hello'), null);
  assert.equal(await momentFromCode(code.slice(0, -20)), null, 'a cut code is refused');
  assert.equal(await momentFromCode(await momentCode({ name: 'x', save: 'not a save' })), null, 'a code with no save in it is refused');
  // the kept list: newest first, no more than MOMENTS_KEPT, and safe to read from any text
  let list: Moment[] = [];
  for (let i = 0; i < MOMENTS_KEPT + 2; i++) list = withMoment(list, { ...m, name: `m${i}` });
  assert.equal(list.length, MOMENTS_KEPT);
  assert.equal(must(list[0], 'the newest').name, `m${MOMENTS_KEPT + 1}`);
  assert.deepEqual(momentsFrom(momentsText(list)), list);
  assert.deepEqual(momentsFrom(null), []);
  assert.deepEqual(momentsFrom('{"a":1}'), []);
  assert.deepEqual(momentsFrom('[{"name":1},{"name":"ok","save":"s"}]'), [{ name: 'ok', save: 's' }]);
  console.log('snapshots ok');
}
void moments();
