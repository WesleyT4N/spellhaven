// The town's memory: what is remembered and who saw it, how news walks from villager to villager and grows on the
// way, what villagers ask because of it, and what magic does to the town's own things.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { ASKED } from '../src/game/data/requests';
import { deedRow, DEEDS, sayNumber } from '../src/game/data/deeds';
import { MISCHIEF } from '../src/game/data/mischief';
import { VILLAGERS } from '../src/game/data/villagers';
import { areaOf } from '../src/game/areas';
import { eventsOf, type GameEvent } from '../src/game/events';
import { newsFor } from '../src/game/gossip';
import { stateIn } from '../src/game/here';
import { IDLE } from '../src/game/intent';
import { KEEP, knownBy, knowing, recent, remember, timesDone, toldCount } from '../src/game/memory';
import { propStage, setPropStage } from '../src/game/requests';
import { loadSave, saveText } from '../src/game/save';
import { lines } from '../src/game/script';
import { newWorld, stepWorld, WORLD_VERSION, type World } from '../src/game/world';
import { must } from '../src/must';

/** A town that gossips on the second morning, everyone met, with none of the small daily jobs in the way. */
function gossipTown(seed = 1): World {
  const w = newWorld(seed);
  w.memory.gossips = true;
  w.time.day = 2;
  w.time.minutes = 9 * 60;
  for (const v of VILLAGERS) must(w.villagers.byId[v.id], v.id).met = true;
  return w;
}
const wait = (w: World, steps: number): GameEvent[] => { const out: GameEvent[] = []; for (let i = 0; i < steps; i++) out.push(...stepWorld(w, IDLE)); return out; };
/** Step until something of a kind happens. */
function until<T extends GameEvent['type']>(w: World, type: T, most: number): Extract<GameEvent, { type: T }> {
  for (let i = 0; i < most; i++) { const e = eventsOf(stepWorld(w, IDLE), type)[0]; if (e) return e; }
  assert.fail(`no ${type} in ${most} steps`);
}
const FAR = { area: 'forest', x: 300, y: 300 };

// --- the table and its words -----------------------------------------------------------------------------------

for (const d of DEEDS) {
  if (d.finder) assert.ok(VILLAGERS.some(v => v.id === d.finder), `${d.id}: its finder lives here`);
  assert.ok(lines(`gossip.${d.id}`).length, `${d.id} can be passed on`);
}
assert.deepEqual([1, 6, 12, 16, 30, 60, 100].map(sayNumber), ['one', 'six', 'a dozen', 'fifteen', 'twenty', 'fifty', 'a hundred']);
// a mistake is only ever teased about: no ask waits for one, but for looking after somebody a lost night hurt
for (const r of ASKED) {
  const deed = must(r.because, r.id).deed;
  assert.ok(deedRow(deed).tone !== 'bad' || deed === 'hurt-night', `${r.id} does not come of a mistake`);
}

// --- keeping --------------------------------------------------------------------------------------------------

{
  const w = gossipTown();
  const events: GameEvent[] = [];
  const h = remember(w, events, 'beat', { ...FAR, about: 'capling' });
  assert.equal(remember(w, events, 'beat', { ...FAR, about: 'capling' }), h, 'the same thing on the same day is one happening');
  assert.equal(h.count, 2);
  remember(w, events, 'beat', { ...FAR, about: 'bramble-imp' });
  assert.deepEqual([timesDone(w, 'beat'), timesDone(w, 'beat', 'capling'), timesDone(w, 'beat', 'shell-crab'), recent(w).length], [3, 2, 0, 2]);
  assert.deepEqual(knownBy(w, h.id), [], 'nobody saw it');
  assert.equal(eventsOf(events, 'remembered').length, 2);
  for (let i = 0; i < KEEP * 2; i++) { w.time.day++; remember(w, events, 'felled', FAR); }
  assert.equal(w.memory.happened.length, KEEP, 'old news is forgotten');
  assert.equal(timesDone(w, 'beat'), 3, 'but its number is kept');
}

// whoever stands near sees it, and nobody else
{
  const w = gossipTown(), row = must(VILLAGERS.find(v => v.id === 'tobin'), 'tobin'), spot = must(row.route[0], 'his field');
  const h = remember(w, [], 'soaked', { area: 'town', x: spot.x, y: spot.y, about: 'tobin' });
  const saw = knownBy(w, h.id);
  assert.ok(saw.includes('tobin') && saw.length < VILLAGERS.length, `some saw it: ${saw.join(', ')}`);
  assert.equal(must(knowing(w, 'tobin', h.id), 'he knows').from, 'saw');
}

// magic in plain sight: a fireball at the washing scorches it, and somebody watching says so once
{
  const w = gossipTown();
  must(w.requests.byId['maren-washing'], 'her first job').status = 'closed'; // (it is on the line, wet)
  play(w, 'stage town washing 0; tp 17.2 11; face n');
  const events: GameEvent[] = [];
  for (let i = 0; i < 2; i++) events.push(...play(w, 'rune 1; cast; wait 90'));
  assert.equal(timesDone(w, 'burnt-washing'), 1, 'it burns once');
  const said = eventsOf(events, 'witnessed');
  // while it is Maren's first job, fire does nothing to it, and nobody has anything to say
  const first = gossipTown();
  play(first, 'tp 17.2 11; face n; rune 1; cast; wait 90');
  assert.deepEqual([propStage(first, 'town', 'washing'), timesDone(first, 'burnt-washing')], [1, 0]);
  assert.equal(said.length, 1);
  assert.equal(said[0]?.line, lines(`villager.${said[0]?.villager ?? ''}.saw.bad`)[0]);
}

// what happened outside is noticed as the mage comes home, by the one who would
{
  const w = gossipTown();
  play(w, 'area forest; wait 2; recall felled');
  const h = must(recent(w, 'felled')[0], 'the tree');
  assert.deepEqual(knownBy(w, h.id), []);
  play(w, 'area town; wait 2');
  assert.equal(must(knowing(w, 'wick', h.id), 'Wick knows').from, 'found');
}

// --- walking the news about -----------------------------------------------------------------------------------

{
  const w = gossipTown();
  remember(w, [], 'beat', { ...FAR, about: 'bramble-imp', count: 2 });
  play(w, 'area hill; wait 2; area town; wait 2');
  const h = must(recent(w, 'beat')[0], 'the fight');
  assert.deepEqual(knownBy(w, h.id), ['fen']);
  // Fen walks over to somebody, who then knows it from him and tells it on with a bigger number
  const told = until(w, 'gossip', 60 * 60);
  assert.equal(told.villager, 'fen');
  assert.ok(told.line.includes('two Bramble Imps'), told.line);
  const k = must(knowing(w, told.to, h.id), 'they know now');
  assert.deepEqual([k.from, k.hops], ['fen', 1]);
  const a = must(stateIn(w, 'town').actors.find(o => o.id === 'fen'), 'Fen'), b = must(stateIn(w, 'town').actors.find(o => o.id === told.to), told.to);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 50, 'he is standing beside them');
  assert.equal(until(w, 'gossip-reply', 60 * 10).villager, told.to);
  // by evening the whole town has it, and everyone out on a visit is back at work or on their way home
  const later = eventsOf(wait(w, 60 * 60 * 4), 'gossip');
  assert.ok(later.some(e => e.happening === h.id && e.villager !== 'fen' && /(six|ten|fifteen) Bramble Imps/.test(e.line)), later.map(e => `${e.villager}: ${e.line}`).join(' / '));
  assert.ok(knownBy(w, h.id).length >= 4, `the news got about: ${knownBy(w, h.id).join(', ')}`);
  assert.equal(h.count, 2, 'what really happened does not change');
  for (const v of VILLAGERS) { const of = knowing(w, v.id, h.id); if (of && of.from !== 'saw' && of.from !== 'found') assert.equal(of.hops, must(knowing(w, of.from, h.id), of.from).hops + 1); }
}
assert.deepEqual([0, 1, 2, 3].map(n => toldCount(2, n)), [2, 6, 10, 14], 'two become more than a dozen');

// the one it was done to tells it as their own, and is not told of it by others
{
  const w = gossipTown();
  const h = remember(w, [], 'helped', { ...FAR, about: 'maren' });
  w.memory.knows = { maren: [{ id: h.id, from: 'saw', hops: 0 }], wick: [{ id: h.id, from: 'saw', hops: 0 }] };
  assert.equal(newsFor(w, 'wick', 'maren'), null);
  const all = eventsOf(wait(w, 60 * 60), 'gossip');
  for (const v of ['maren', 'wick']) {
    const e = must(all.find(g => g.villager === v), `${v} tells it`);
    assert.equal(e.line.includes('Maren'), v !== 'maren', e.line);
  }
}

// it happens the same with the mage out of town, where nobody is drawn walking
{
  const w = gossipTown();
  w.time.minutes = 8 * 60;
  play(w, 'area hill');
  remember(w, [], 'lit-lantern', { area: 'town', x: 19 * 32, y: 15 * 32 });
  const before = knownBy(w, must(recent(w)[0], 'it').id).length;
  wait(w, 60 * 90);
  assert.ok(knownBy(w, must(recent(w)[0], 'it').id).length > before, 'news goes round without him');
}

// Maren and Wick share a table, so what one knows at night the other knows in the morning
{
  const w = gossipTown();
  const h = remember(w, [], 'dug-deep', { area: 'mine', x: 1, y: 1, mark: 5 });
  w.memory.knows.wick = [{ id: h.id, from: 'found', hops: 0 }];
  assert.ok(newsFor(w, 'wick', 'maren'));
  w.time.minutes = 20 * 60;
  play(w, 'area tower; tp 6.3 5.9; face e; sleep');
  for (let i = 0; i < 60 * 30 && w.time.day === 2; i++) stepWorld(w, IDLE);
  assert.equal(must(knowing(w, 'maren', h.id), 'she heard at supper').from, 'wick');
}

// nobody walks about with news in a plain World, nor during the arrival
{
  const w = newWorld();
  remember(w, [], 'lit-lantern', { area: 'town', x: 600, y: 500 });
  assert.equal(eventsOf(wait(w, 60 * 60), 'gossip').length, 0);
}

// --- talk and asks -----------------------------------------------------------------------------------------------

// each piece of news is talked over once: with the name of who told it, and before a reminder of a job
{
  const w = gossipTown();
  wait(w, 2);
  const h = remember(w, [], 'burnt-crop', { ...FAR });
  w.memory.knows.tobin = [{ id: h.id, from: 'wick', hops: 1 }];
  const tobin = must(stateIn(w, 'town').actors.find(a => a.id === 'tobin'), 'Tobin');
  const talkTo = (): string => {
    play(w, `tp ${tobin.x / 32} ${(tobin.y + 26) / 32}; face n; wait 1`);
    return must(eventsOf(stepWorld(w, { ...IDLE, interact: true }), 'talk')[0], 'he answers').line;
  };
  const said: string[] = [];
  for (let i = 0; i < 4; i++) { said.push(talkTo()); wait(w, 5); }
  const news = must(lines('news.burnt-crop.tobin')[1] ?? lines('news.burnt-crop.tobin')[0], 'his line').replace('{teller}', 'Wick');
  assert.equal(said.filter(l => l === news).length, 1, said.join(' / '));
}

// Isolde hears of felled trees and asks for handles, naming who told her
{
  const w = gossipTown();
  // the day's own requests first
  wait(w, 2);
  const h = remember(w, [], 'felled', { ...FAR, count: 3 });
  w.memory.knows.isolde = [{ id: h.id, from: 'wick', hops: 1 }];
  const open = until(w, 'request-opened', 120);
  assert.equal(open.request, 'asked-handles');
  const st = must(w.requests.byId['asked-handles'], 'the ask');
  assert.equal(st.because, h.id);
  assert.equal(st.status, 'open');
  // the same news asks once
  wait(w, 600);
  assert.equal(Object.values(w.requests.byId).filter(r => r.because).length, 1);
  // and more of the same waits some days
  st.status = 'expired';
  w.time.day++;
  const more = remember(w, [], 'felled', FAR);
  w.memory.knows.isolde?.push({ id: more.id, from: 'wick', hops: 1 });
  wait(w, 600);
  assert.equal(st.status, 'expired', 'not the same ask again so soon');
}

// --- magic on the town's things ---------------------------------------------------------------------------------

{
  const town = areaOf('town');
  for (const r of MISCHIEF) {
    const p = must(town.props.find(q => q.id === r.prop), `the prop ${r.prop}`);
    for (const s of [...r.from, r.to, r.mended ?? 0]) assert.ok(s <= (p.stages?.length ?? 0), `${r.prop} has a stage ${s}`);
  }
  // scorched washing is clean on the line again the next morning
  const w = gossipTown();
  must(w.requests.byId['maren-washing'], 'her first job').status = 'closed';
  setPropStage(w, 'town', 'washing', 2);
  w.time.minutes = 20 * 60;
  play(w, 'area tower; tp 6.3 5.9; face e; sleep');
  for (let i = 0; i < 60 * 30 && w.time.day === 2; i++) stepWorld(w, IDLE);
  wait(w, 2);
  assert.equal(propStage(w, 'town', 'washing'), 0);
}

// --- saves -------------------------------------------------------------------------------------------------------

{
  const w = gossipTown();
  remember(w, [], 'beat', { ...FAR, about: 'capling' });
  play(w, 'area hill; wait 2; area town; wait 400');
  assert.deepEqual(must(loadSave(saveText(w)), 'the save').memory, w.memory, 'the town still knows after a load');
  // a game from before villagers remembered starts with nothing to tell, and gossips if it is a story game
  const older = newWorld();
  older.story.guided = true;
  const text = saveText(older).replaceAll(`"version":${WORLD_VERSION}`, '"version":21').replace(/"memory":\{.*?"asked":\{\}\},/, '');
  assert.ok(!text.includes('"memory"'));
  const old = must(loadSave(text), 'the old save');
  assert.deepEqual([old.memory.gossips, old.memory.happened, old.memory.next], [true, [], 1]);
}
console.log('memory ok');
