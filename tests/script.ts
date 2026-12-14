// The script: every line the game shows is in script/script.json, the file is sound, and the tables hand the
// words on to the rules unchanged.
import assert from 'node:assert/strict';
import raw from '../script/script.json';
import { play } from '../src/dev/script';
import { checkScript, scriptCatalogue, shownLength } from '../src/dev/scriptCatalogue';
import { REQUESTS } from '../src/game/data/requests';
import { SPELLS } from '../src/game/data/spells';
import { beatRow, CARDS, DAYS, DEFAULT_TOWN, INTRO, LINES, NAME_MAX, TOWN_NAMES } from '../src/game/data/story';
import { VILLAGERS, villagerRow } from '../src/game/data/villagers';
import { eventsOf } from '../src/game/events';
import { line, lines, maybe, scriptIds, withTown } from '../src/game/script';
import { newWorld } from '../src/game/world';
import { ACTIONS } from '../src/scenes/settings';

const script: Record<string, string[]> = raw;

// --- the file is sound -----------------------------------------------------------------------------------------

assert.deepEqual(checkScript(script), [], 'script/script.json has no problems (npm run script:check lists them)');
const catalogue = scriptCatalogue();
assert.equal(new Set(catalogue.map(e => e.id)).size, catalogue.length, 'every entry has its own id');
assert.deepEqual(scriptIds().sort(), catalogue.map(e => e.id).sort(), 'the file holds exactly the entries the game reads');
for (const e of catalogue) {
  assert.ok(e.section && e.group && e.label && e.note, `${e.id} says what it is, for the editor`);
  assert.ok(e.min <= e.most && e.max > 0);
  // a doc id in the editor's store: letters, digits and a few marks
  assert.match(e.id, /^[A-Za-z0-9._-]+$/);
}
// a key named in square brackets is a real action
for (const e of catalogue) for (const text of script[e.id]) for (const token of text.match(/\[(\w+)\]/g) ?? []) {
  assert.ok(ACTIONS.some(a => `[${a.id}]` === token), `${e.id}: ${token} is not an action with a key`);
}
for (const e of catalogue) for (const token of e.tokens.filter(t => t.startsWith('['))) assert.ok(ACTIONS.some(a => `[${a.id}]` === token), `${token} is an action`);

// --- the checker says what is wrong ------------------------------------------------------------------------------

{
  const broken = (change: (s: Record<string, string[]>) => void): string[] => {
    const copy: Record<string, string[]> = JSON.parse(JSON.stringify(script));
    change(copy);
    return checkScript(copy);
  };
  assert.match(broken(s => { delete s['villager.maren.hello']; })[0], /"villager\.maren\.hello" is missing/);
  assert.match(broken(s => { s['villager.maren.mood'] = ['Fine.']; })[0], /not an entry the game reads/);
  assert.match(broken(s => { s['villager.maren.hello'] = ['x'.repeat(151)]; })[0], /151 characters and has room for 150/);
  assert.match(broken(s => { s['villager.maren.hello'] = ['One.', 'Two.']; })[0], /has 2 lines and room for 1/);
  assert.match(broken(s => { s['villager.maren.day'] = []; })[0], /needs at least 1 line/);
  assert.match(broken(s => { s['villager.maren.hello'] = ['  ']; })[0], /line 1 is empty/);
  assert.match(broken(s => { s['villager.maren.hello'] = ['Hello {name}.']; })[0], /uses \{name\}/);
  assert.match(broken(s => { s['beat.arrive.goal'] = ['Press [interact]']; })[0], /uses \[interact\]/, 'a goal names no key: its hint does');
  assert.match(broken(s => { s['names.town'] = [...s['names.town'], s['names.town'][0]]; })[0], /offered twice/);
  // the town's name counts at its longest
  assert.equal(shownLength('{town}!'), NAME_MAX + 1);
  assert.deepEqual(broken(s => { s['beat.arrive.hint'] = []; }), [], 'a hint may be left empty');
}

// --- reading it ------------------------------------------------------------------------------------------------

assert.deepEqual(lines('card.opening'), script['card.opening']);
assert.notEqual(lines('card.opening'), lines('card.opening'), 'each caller gets its own list');
assert.equal(line('villager.maren.hello'), script['villager.maren.hello'][0]);
assert.throws(() => lines('no.such.entry'), /has no entry "no\.such\.entry"/);
assert.throws(() => line('beat.name.hint'), /is empty/);
assert.equal(maybe('beat.name.hint'), undefined);
assert.equal(maybe('no.such.entry'), undefined);
assert.equal(withTown('Welcome to {town}, {town}!', 'Ember'), 'Welcome to Ember, Ember!');

// --- the tables carry the script's words, and nothing else's -----------------------------------------------------------

for (const v of VILLAGERS) {
  assert.deepEqual([v.talk.hello, v.talk.evening, v.talk.hurt], [`villager.${v.id}.hello`, `villager.${v.id}.evening`, `villager.${v.id}.hurt`].map(id => script[id][0]));
  assert.deepEqual(v.talk.day, script[`villager.${v.id}.day`]);
}
for (const r of REQUESTS) {
  const say = (part: string): string | undefined => script[`request.${r.id}.${part}`]?.[0];
  assert.deepEqual([r.title, r.text, r.ask, r.remind, r.thanks, r.hint, r.spoil?.line], [say('title'), say('note'), say('ask'), say('remind'), say('thanks'), say('hint'), say('spoiled')]);
}
for (const s of SPELLS) assert.equal(s.hint, script[`spell.${s.id}.hint`][0]);
for (const b of [...INTRO, ...Object.values(DAYS).flat()]) {
  assert.deepEqual([b.goal, b.hint, b.touch], [script[`beat.${b.id}.goal`][0], script[`beat.${b.id}.hint`][0], script[`beat.${b.id}.touch`][0]]);
  assert.equal(beatRow(b.id), b);
}
for (const [key, said] of Object.entries(LINES)) assert.deepEqual(said, script[`story.${key}`]);
for (const [key, card] of Object.entries(CARDS)) assert.deepEqual(card, script[`card.${key}`]);
assert.deepEqual(TOWN_NAMES, script['names.town']);
assert.equal(DEFAULT_TOWN, script['names.town'][0]);

// any line a villager says may name the town
{
  const w = newWorld(4), maren = villagerRow('maren')!, was = maren.talk.hello;
  maren.talk.hello = 'Welcome to {town}.';
  const events = play(w, 'tp 21.3 13; face n; interact; wait 1');
  maren.talk.hello = was;
  assert.equal(eventsOf(events, 'talk')[0].line, `Welcome to ${DEFAULT_TOWN}.`);
}

console.log('script ok');
