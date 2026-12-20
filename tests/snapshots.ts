// The snapshots a preview page can open in (src/dev/snapshots.ts): every recipe plays on its jump point, loads
// as a save, is where it says, and can be played on from. A recipe that names a missing point or has a bad
// script line fails here, naming itself.
import assert from 'node:assert/strict';
import { makeJumps } from '../src/dev/jumps';
import { makeSnapshot, makeSnapshots, RECIPES, snapshotInLink, snapshotWorld } from '../src/dev/snapshots';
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

assert.equal(snapshotInLink('#snapshot=raid-eve'), 'raid-eve');
assert.equal(snapshotInLink('#lab&snapshot=mine'), 'mine');
assert.equal(snapshotInLink('#lab'), null);
assert.equal(snapshotInLink(''), null);
console.log('snapshots ok');
