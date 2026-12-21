// The snapshots a preview page can open in (src/dev/snapshots.ts): every recipe plays on its jump point, loads
// as a save, is where it says, and can be played on from. A recipe that names a missing point or has a bad
// script line fails here, naming itself.
import assert from 'node:assert/strict';
import { makeJumps } from '../src/dev/jumps';
import { makeSnapshot, makeSnapshots, RECIPES, snapshotInLink, snapshotWorld } from '../src/dev/snapshots';
import { momentCode, momentFromCode, momentOf, momentsFrom, momentsText, MOMENTS_KEPT, withMoment, type Moment } from '../src/dev/moments';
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

// a recipe that cannot be made says which one
assert.throws(() => makeSnapshot({ id: 'lost', label: 'Lost', from: 'day-99', script: '' }, jumps), /snapshot lost .*day-99/);
assert.throws(() => makeSnapshot({ id: 'typo', label: 'Typo', from: 'day-2', script: 'aera town' }, jumps), /snapshot typo/);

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
