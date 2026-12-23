// The lab's Spell reach numbers (src/dev/lab/reach.ts): a change reaches the spell the rules cast and the ones that
// share its reach, or every spell of its shape, stays in its range, is told as text, and can be put back.
import assert from 'node:assert/strict';
import { SpellReach } from '../src/dev/lab/reach';
import { play } from '../src/dev/script';
import { everySpell, spellRow } from '../src/game/data/spells';
import { eventsOf } from '../src/game/events';
import { PILLAR_GAP } from '../src/game/spells';
import { newWorld } from '../src/game/world';
import { must } from '../src/must';

const before = structuredClone(everySpell().map(s => [s.id, s.shape]));
const now = (): unknown => everySpell().map(s => [s.id, s.shape]);
const reach = new SpellReach();
assert.equal(reach.text(), '', 'nothing changed yet');

const of = (spell: string, field: string): { value: number; was: number } => must(reach.knobs(spell).find(k => k.field === field), `${spell}'s ${field}`);
/** How wide a Sprinkle lands, as the rules report it. */
const lands = (): number => must(eventsOf(play(newWorld(), 'rune 2; cast; wait 40'), 'spell-cast')[0]?.at, 'where it lands').radius;

// one reach: every one-rune spray has it, and a spell with a reach of its own does not
const { was } = of('sprinkle', 'radius');
assert.equal(lands(), was);
assert.deepEqual([...reach.sharing('sprinkle')].sort(), ['Fire Spray', 'Sprinkle', 'Sprout']);
assert.deepEqual(reach.sharing('gust'), ['Gust']);
reach.set('sprinkle', 'radius', was + 8);
assert.equal(lands(), was + 8, 'the next cast lands that wide');
assert.deepEqual(of('sprout', 'radius'), { ...of('sprinkle', 'radius') });
assert.deepEqual([of('gust', 'radius').value, of('downpour', 'radius').value], [of('gust', 'radius').was, of('downpour', 'radius').was]);
assert.equal(reach.text(), `Spray, one rune: Area ${was + 8} (was ${was})`);

// every spray together, each by the same share of what it was, and no other shape
reach.every = true;
reach.set('sprinkle', 'radius', was * 1.5);
for (const id of ['gust', 'gale', 'downpour', 'flame-gust']) assert.equal(of(id, 'radius').value, Math.round(of(id, 'radius').was * 1.5 / 4) * 4, id);
assert.equal(of('steam', 'radius').value, of('steam', 'radius').was);
assert.equal(reach.text().split('\n').length, 5, reach.text());
reach.every = false;

// a number stays in its range, and a shape has only its own
reach.set('fireball', 'range', 9999);
assert.equal(of('fireball', 'range').value, 400);
assert.throws(() => reach.set('fireball', 'radius', 40), /no radius/);

reach.undo();
assert.deepEqual(now(), before, 'every number is back');
assert.equal(reach.text(), '');

// every spell has something to change, and starts inside its range
for (const s of everySpell()) for (const k of [...reach.knobs(s.id), must(reach.knobs(s.id)[0], `${s.id} has a number`)]) assert.ok(k.value >= k.min && k.value <= k.max, `${s.id}: ${k.name}`);
// a wall is a whole number of pillar gaps, as the table has it and at every step of its slider, so no gap in it is wide enough to see through
for (const s of everySpell()) if (s.shape.kind === 'wall') {
  const len = must(reach.knobs(s.id).find(k => k.field === 'len'), `${s.id}'s length`);
  assert.deepEqual([len.was, len.min, len.step].map(v => v % PILLAR_GAP), [0, 0, 0], s.id);
}
assert.ok(spellRow('sprinkle').shape.kind === 'spray');
console.log('reach ok');
