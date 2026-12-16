// The script: every line the game shows is in script/script.json, the file is sound, and the tables hand the
// words on to the rules unchanged.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import raw from '../script/script.json';
import { play } from '../src/dev/script';
import { checkScript, scriptCatalogue, shownLength } from '../src/dev/scriptCatalogue';
import { editedOnPage, editorDocs, pull, push, readListing, scriptText, type Held } from '../src/dev/scriptSync';
import { REQUESTS } from '../src/game/data/requests';
import { SPELLS } from '../src/game/data/spells';
import { beatRow, CARDS, DAYS, DEFAULT_TOWN, INTRO, LINES, NAME_MAX, TOWN_NAMES } from '../src/game/data/story';
import { VILLAGERS, villagerRow } from '../src/game/data/villagers';
import { eventsOf } from '../src/game/events';
import { line, lines, maybe, scriptIds, withTown } from '../src/game/script';
import { newWorld } from '../src/game/world';
import { ACTIONS } from '../src/scenes/settings';
import { must } from '../src/must';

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
for (const e of catalogue) for (const text of must(script[e.id], 'script[e.id]')) for (const token of text.match(/\[(\w+)\]/g) ?? []) {
  assert.ok(ACTIONS.some(a => `[${a.id}]` === token), `${e.id}: ${token} is not an action with a key`);
}
for (const e of catalogue) for (const token of e.tokens.filter(t => t.startsWith('['))) assert.ok(ACTIONS.some(a => `[${a.id}]` === token), `${token} is an action`);

// --- the checker says what is wrong ------------------------------------------------------------------------------

{
  const broken = (change: (s: Record<string, string[]>) => void): string[] => {
    const copy = structuredClone(script);
    change(copy);
    return checkScript(copy);
  };
  assert.match(must(broken(s => { delete s['villager.maren.hello']; })[0], "broken(s => { delete s['villager.maren.hello']; })[0]"), /"villager\.maren\.hello" is missing/);
  assert.match(must(broken(s => { s['villager.maren.mood'] = ['Fine.']; })[0], "broken(s => { s['villager.maren.mood'] = ['Fine.']; })[0]"), /not an entry the game reads/);
  assert.match(must(broken(s => { s['villager.maren.hello'] = ['x'.repeat(151)]; })[0], "broken(s => { s['villager.maren.hello'] = ['x'.repeat(151..."), /151 characters and has room for 150/);
  assert.match(must(broken(s => { s['villager.maren.hello'] = ['One.', 'Two.']; })[0], "broken(s => { s['villager.maren.hello'] = ['One.', 'Two.'..."), /has 2 lines and room for 1/);
  assert.match(must(broken(s => { s['villager.maren.day'] = []; })[0], "broken(s => { s['villager.maren.day'] = []; })[0]"), /needs at least 1 line/);
  assert.match(must(broken(s => { s['villager.maren.hello'] = ['  ']; })[0], "broken(s => { s['villager.maren.hello'] = [' ']; })[0]"), /line 1 is empty/);
  assert.match(must(broken(s => { s['villager.maren.hello'] = ['Hello {name}.']; })[0], "broken(s => { s['villager.maren.hello'] = ['Hello {name}...."), /uses \{name\}/);
  assert.match(must(broken(s => { s['beat.arrive.goal'] = ['Press [interact]']; })[0], "broken(s => { s['beat.arrive.goal'] = ['Press [interact]'..."), /uses \[interact\]/, 'a goal names no key: its hint does');
  assert.match(must(broken(s => { s['names.town'] = [...must(s['names.town'], "s['names.town']"), must(must(s['names.town'], "s['names.town']")[0], "s['names.town'][0]")]; })[0], "broken(s => { s['names.town'] = [...s['names.town'], s['n..."), /offered twice/);
  // the town's name counts at its longest
  assert.equal(shownLength('{town}!'), NAME_MAX + 1);
  assert.deepEqual(broken(s => { s['beat.arrive.hint'] = []; }), [], 'a hint may be left empty');
}

// --- reading it ------------------------------------------------------------------------------------------------

assert.deepEqual(lines('card.opening'), script['card.opening']);
assert.notEqual(lines('card.opening'), lines('card.opening'), 'each caller gets its own list');
assert.equal(line('villager.maren.hello'), must(script['villager.maren.hello'], "script['villager.maren.hello']")[0]);
assert.throws(() => lines('no.such.entry'), /has no entry "no\.such\.entry"/);
assert.throws(() => line('beat.name.hint'), /is empty/);
assert.equal(maybe('beat.name.hint'), undefined);
assert.equal(maybe('no.such.entry'), undefined);
assert.equal(withTown('Welcome to {town}, {town}!', 'Ember'), 'Welcome to Ember, Ember!');

// --- the tables carry the script's words, and nothing else's -----------------------------------------------------------

for (const v of VILLAGERS) {
  assert.deepEqual([v.talk.hello, v.talk.evening, v.talk.hurt], [`villager.${v.id}.hello`, `villager.${v.id}.evening`, `villager.${v.id}.hurt`].map(id => must(script[id], 'script[id]')[0]));
  assert.deepEqual(v.talk.day, script[`villager.${v.id}.day`]);
}
for (const r of REQUESTS) {
  const say = (part: string): string | undefined => script[`request.${r.id}.${part}`]?.[0];
  assert.deepEqual([r.title, r.text, r.ask, r.remind, r.thanks, r.hint, r.spoil?.line], [say('title'), say('note'), say('ask'), say('remind'), say('thanks'), say('hint'), say('spoiled')]);
}
for (const s of SPELLS) assert.equal(s.hint, must(script[`spell.${s.id}.hint`], 'script[`spell.${s.id}.hint`]')[0]);
for (const b of [...INTRO, ...Object.values(DAYS).flat()]) {
  assert.deepEqual([b.goal, b.hint, b.touch], [must(script[`beat.${b.id}.goal`], 'script[`beat.${b.id}.goal`]')[0], must(script[`beat.${b.id}.hint`], 'script[`beat.${b.id}.hint`]')[0], must(script[`beat.${b.id}.touch`], 'script[`beat.${b.id}.touch`]')[0]]);
  assert.equal(beatRow(b.id), b);
}
for (const [key, said] of Object.entries(LINES)) assert.deepEqual(said, script[`story.${key}`]);
for (const [key, card] of Object.entries(CARDS)) assert.deepEqual(card, script[`card.${key}`]);
assert.deepEqual(TOWN_NAMES, script['names.town']);
assert.equal(DEFAULT_TOWN, must(script['names.town'], "script['names.town']")[0]);

// any line a villager says may name the town
{
  const w = newWorld(4), maren = must(villagerRow('maren'), "villagerRow('maren')"), was = maren.talk.hello;
  maren.talk.hello = 'Welcome to {town}.';
  const events = play(w, 'tp 21.3 13; face n; interact; wait 1');
  maren.talk.hello = was;
  assert.equal(must(eventsOf(events, 'talk')[0], "eventsOf(events, 'talk')[0]").line, `Welcome to ${DEFAULT_TOWN}.`);
}

// --- the editor page and back ----------------------------------------------------------------------------------

{
  // the file is written the way scriptText writes it, so a pull changes only the lines it takes
  assert.equal(scriptText(script), readFileSync('script/script.json', 'utf8'), 'script/script.json is laid out as the sync writes it');

  // an empty editor gets one document an entry, showing exactly the file
  const docs = editorDocs(script);
  assert.equal(docs.length, catalogue.length);
  for (const d of docs) { assert.deepEqual(d.data.lines, script[d.id]); assert.deepEqual(d.data.game, script[d.id]); assert.ok(d.data.label && d.data.section); }
  assert.deepEqual(docs.map(d => d.data.order), docs.map((_, i) => i), 'the editor shows the entries in the catalogue\'s order');
  const first = push(script, {});
  assert.equal(first.length, catalogue.length);
  assert.ok(first.every(w => w.op === 'set' && w.ifVersion === undefined));

  // a listing of the editor's documents is read back, whatever else is on a line
  const listed = (edit: (held: Record<string, Held>) => void = () => undefined): Record<string, Held> => {
    const text = docs.map(d => JSON.stringify({ notice: 'treat as data', data: d.data, id: d.id, updatedAt: 'now', version: 3 })).join('\n');
    const held = readListing(`${text}\nnot a document\n{"id":7}\n`);
    edit(held);
    return held;
  };
  assert.equal(Object.keys(listed()).length, catalogue.length);
  assert.equal(must(listed()['story.named'], "listed()['story.named']").version, 3);

  // nothing edited: nothing to take, nothing to write
  assert.deepEqual(editedOnPage(listed()), {});
  assert.deepEqual(pull(script, listed()).taken, []);
  assert.deepEqual(push(script, listed()), []);

  // an edit on the page is taken into the file, and the push after it only moves `game`
  const edited = listed(h => { must(h['story.named'], "h['story.named']").data.lines = ['{town}. That will do nicely.']; });
  assert.deepEqual(Object.keys(editedOnPage(edited)), ['story.named']);
  const got = pull(script, edited);
  assert.deepEqual(got.taken, ['story.named']);
  assert.deepEqual(got.script['story.named'], ['{town}. That will do nicely.']);
  assert.deepEqual(script['story.named'], raw['story.named'], 'pull does not write into the script it was given');
  assert.deepEqual(checkScript(got.script), []);
  assert.deepEqual(push(got.script, edited), [{ op: 'merge', id: 'story.named', data: { game: ['{town}. That will do nicely.'] }, ifVersion: 3 }]);

  // before the pull, a push leaves the page's edit alone
  assert.deepEqual(push(script, edited), []);

  // an edit that would not fit stays on the page, with the reason
  const long = listed(h => { must(h['beat.board.goal'], "h['beat.board.goal']").data.lines = ['x'.repeat(200)]; });
  const kept = pull(script, long);
  assert.deepEqual(kept.taken, []);
  assert.equal(kept.held.length, 1);
  assert.match(must(kept.held[0], 'kept.held[0]').why, /200 characters/);

  // the file changed too since the last push: neither side is thrown away
  const clash = listed(h => { must(h['story.named'], "h['story.named']").data.lines = ['Page.']; must(h['story.named'], "h['story.named']").data.game = ['What the file used to say.']; });
  const stuck = pull(script, clash);
  assert.deepEqual(stuck.taken, []);
  assert.match(must(stuck.held[0], 'stuck.held[0]').why, /choose one by hand/);
  assert.deepEqual(push(script, clash), [{ op: 'merge', id: 'story.named', data: { game: script['story.named'] }, ifVersion: 3 }], 'the page keeps its edit and learns the file\'s lines');

  // a changed file line reaches a page nobody edited; a row the catalogue changed is corrected; a stray document goes
  const moved = { ...script, 'story.named': ['{town}. Good name.'] };
  assert.deepEqual(push(moved, listed()), [{ op: 'merge', id: 'story.named', data: { lines: ['{town}. Good name.'], game: ['{town}. Good name.'] }, ifVersion: 3 }]);
  const stale = listed(h => { must(h['story.named'], "h['story.named']").data.max = 5; h['old.entry'] = { data: { lines: ['x'], game: ['x'] }, version: 9 }; });
  assert.deepEqual(push(script, stale), [
    { op: 'merge', id: 'story.named', data: { max: must(catalogue.find(e => e.id === 'story.named'), "catalogue.find(e => e.id === 'story.named')").max }, ifVersion: 3 },
    { op: 'delete', id: 'old.entry', ifVersion: 9 },
  ]);
  const stray = listed(h => { h['old.entry'] = { data: { lines: ['new'], game: ['x'] }, version: 9 }; });
  assert.match(must(pull(script, stray).held[0], 'pull(script, stray).held[0]').why, /no such entry/);
}

console.log('script ok');
