// The growing town: finished requests bring a load of stone, he picks whose home it goes to, earth raises the walls and
// wind sets the roof, two stone homes bring the travellers and both build, one after the other, what a finished building does when a spell lands
// on it, the hill's wild patches, the tower's looks, and that a plain World has none of it.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { roomNear, TILE, type Area } from '../src/game/area';
import { AREAS } from '../src/game/areas';
import { hillHere, LOAD, patchOf, SITES, stonesWait, towerLook, townHere } from '../src/features/growing/rules/grown';
import { hill } from '../src/game/areas/hill';
import { town } from '../src/game/areas/town';
import { BOON, COURSES, HOMES, JOBS_PER_LOAD, NEWCOMERS, WAYS, WILDS, type Element } from '../src/features/growing/rules/tables';
import { REQUESTS } from '../src/game/data/requests';
import { villagerRow } from '../src/game/data/villagers';
import { eventsOf, type GameEvent } from '../src/game/events';
import { boonOn, temperTimes, wardShare } from '../src/features/growing/rules/boons';
import { featuresAfter } from '../src/features/rules';
import { boonOf, layBlock, wants } from '../src/features/growing/rules/town';
import { areaIn, builtArea } from '../src/game/here';
import { IDLE } from '../src/game/intent';
import { cellMiddle, landCell, tallAt } from '../src/game/land';
import { knownBy, recent, stepMemory } from '../src/game/memory';
import { loadSave, saveText } from '../src/game/save';
import { newGame, newWorld, type World } from '../src/game/world';
import { must } from '../src/must';

const prop = (a: Area, id: string) => must(a.props.find(p => p.id === id), id);
/** A town whose growth is on, with the mage somewhere. */
const growing = (area = 'town'): World => { const w = newWorld(1); play(w, `grow; area ${area}`); return w; };
/** What the rules say when a spell of an element lands on a prop. */
function land(w: World, id: string, tag: Element, times = 1): GameEvent[] {
  const events: GameEvent[] = Array.from({ length: times }, () => ({ type: 'effect-landed', effect: { tag, damage: 1 }, source: 'mage', target: { kind: 'prop', id }, x: 0, y: 0 }));
  const n = events.length;
  featuresAfter(w, IDLE, events);
  return events.slice(n);
}
const types = (es: readonly GameEvent[]): string[] => es.map(e => e.type);

// ---- the tables hang together
for (const h of HOMES) {
  prop(town, h.id);
  assert.ok(villagerRow(h.owner), `${h.id} is somebody's`);
}
assert.ok(REQUESTS.length >= HOMES.length * JOBS_PER_LOAD, 'the first week asks for enough to earn every home');
assert.equal(new Set(WILDS.map(w => w.id)).size, WILDS.length);
for (const w of Object.values(WAYS)) {
  const a = must(AREAS[w.to], w.to), at = { x: w.x * TILE, y: w.y * TILE }, room = roomNear(a, at.x, at.y, newWorld(1).mage.feet, []);
  assert.deepEqual({ x: room.x, y: room.y }, at, `the gate comes out on open ground in ${w.to}`);
}

// ---- a plain World's town, tower and hill are the finished ones
{
  const w = newWorld(1);
  assert.equal(townHere(w), town);
  assert.equal(hillHere(w), hill);
  play(w, 'area town');
  for (const h of HOMES) assert.equal(wants(w, h.id), null);
  assert.deepEqual(land(w, 'inn', 'earth'), []);
}

// ---- a new game starts with huts, a ruin and a wild hill; the same state is the same Area object
{
  const w = newGame(1);
  assert.ok(w.town.growing);
  for (const h of HOMES) assert.equal(prop(townHere(w), h.id).sprite, `props/hut-${h.id}.png`);
  assert.equal(prop(hillHere(w), 'tower').sprite, 'props/tower-ruin.png');
  assert.equal(townHere(w), townHere(w));
  assert.equal(townHere(w), townHere(newGame(2)));
  const back = must(loadSave(saveText(w)), 'the save');
  assert.deepEqual(back.town, w.town);
}

// ---- finished requests, whoever asked, bring a load of stone to the square; he gives it to the home he picks
{
  const w = growing();
  const done = (villager: string): GameEvent[] => { const e: GameEvent[] = [{ type: 'request-done', request: 'x', villager, reward: {}, hearts: 0 }]; featuresAfter(w, IDLE, e); return e; };
  const load = (): boolean => townHere(w).props.some(p => p.id === 'stone-load');
  const lay = (home: string): GameEvent[] => play(w, `tp ${LOAD.x / TILE} ${LOAD.y / TILE + 0.8}; face n; lay ${home}`);
  assert.equal(eventsOf(lay('cottage'), 'act-refused')[0]?.reason, 'far', 'nothing to give');
  for (let i = 1; i < JOBS_PER_LOAD; i++) assert.deepEqual(types(done('fen')), ['request-done']);
  assert.ok(!load());
  assert.ok(types(done('isolde')).includes('stones-came'), 'jobs for different people count together');
  assert.ok(load());
  play(w, 'tp 5 9; lay cottage');
  assert.equal(w.town.homes['cottage']?.look, 'hut', 'only beside the stones');
  // a second load while the first one waits says nothing new, and is there once the first is spent
  for (let i = 0; i < JOBS_PER_LOAD; i++) assert.ok(!types(done('fen')).includes('stones-came'));
  assert.deepEqual(eventsOf(lay('cottage'), 'site-opened').map(e => [e.building, e.villager]), [['cottage', 'fen']]);
  assert.equal(w.town.homes['cottage']?.look, 'laid');
  assert.ok(load(), 'the second load');
  assert.equal(eventsOf(lay('cottage'), 'act-refused')[0]?.reason, 'done');
  play(w, 'stage town cat-roof 1');
  assert.equal(layBlock(w, 'inn'), 'busy', 'not under the cat');
  lay('smithy');
  assert.equal(w.town.homes['smithy']?.look, 'laid');
  assert.ok(!load());
  assert.equal(w.town.jobs, 0);
  assert.deepEqual(wants(w, 'cottage'), { element: 'earth', done: 0, of: COURSES });
  assert.deepEqual(land(w, 'cottage', 'wind'), [], 'no roof on bare stones');
  for (let i = 1; i <= COURSES; i++) {
    const [e] = eventsOf(land(w, 'cottage', 'earth', 3), 'course-raised');
    assert.equal(e?.course, i, 'one course a step, however many times it landed');
    assert.equal(prop(townHere(w), 'cottage').course, i);
  }
  assert.deepEqual(land(w, 'cottage', 'earth'), [], 'the walls are up');
  assert.deepEqual(types(land(w, 'cottage', 'wind')), ['building-raised']);
  assert.equal(prop(townHere(w), 'cottage').sprite, 'props/stone-cottage.png');
  // with no hut left there is nothing to bring stones for
  play(w, HOMES.map(h => `build ${h.id} stone`).join('; ') + '; jobs 9');
  assert.ok(!stonesWait(w.town) && !load());
}

// ---- real spells, cast by the mage, raise a wall
{
  const w = growing();
  play(w, 'build inn 0; tp 22 13; face n; rune 3; cast; wait 120');
  assert.equal(w.town.homes['inn']?.raised, 1, 'an earth spell raised a course');
}

// ---- two stone homes bring the travellers; the one he picks builds first, and the other once that building stands
for (const n of NEWCOMERS) {
  const w = growing('hill'), other = must(NEWCOMERS.find(m => m !== n), 'the other'), look = (id: string) => w.town.newcomers[id]?.look;
  play(w, 'build inn stone; wait 1');
  assert.equal(look(n.id), 'away');
  assert.deepEqual(types(play(w, 'build smithy stone; wait 1')).filter(e => e === 'travellers-came'), ['travellers-came']);
  for (const m of NEWCOMERS) { assert.equal(look(m.id), 'waiting'); prop(townHere(w), m.id); }
  assert.deepEqual(eventsOf(play(w, `welcome ${n.id}`), 'newcomer-settled'), [], 'only in town');
  assert.equal(eventsOf(play(w, `area town; welcome ${n.id}`), 'newcomer-settled').length, 1);
  assert.deepEqual([look(n.id), look(other.id)], ['laid', 'waiting']);
  assert.deepEqual(eventsOf(play(w, `welcome ${other.id}`), 'newcomer-settled'), [], 'asked once');
  for (const m of NEWCOMERS) prop(townHere(w), m.id);
  play(w, 'area hill; wait 2; area town');
  assert.equal(look(other.id), 'waiting', 'not before the first one is done');
  for (let i = 0; i < COURSES; i++) land(w, n.building, 'earth');
  land(w, n.building, 'wind');
  assert.equal(look(n.id), 'stone');
  assert.equal(prop(townHere(w), n.building).sprite, `props/${n.building}.png`);
  play(w, 'wait 2');
  assert.equal(look(other.id), 'waiting', 'not under his eyes');
  assert.deepEqual(eventsOf(play(w, 'area hill; wait 2'), 'site-opened').map(e => e.building), [other.building]);
  play(w, 'area town');
  for (let i = 0; i < COURSES; i++) land(w, other.building, 'earth');
  land(w, other.building, 'wind');
  for (const m of NEWCOMERS) { assert.equal(look(m.id), 'stone'); prop(townHere(w), m.building); prop(townHere(w), m.id); }
}

// ---- both buildings, the load and the travellers stand clear of everything else in the town
for (const text of ['jobs 2; build inn stone; build smithy stone; area hill; wait 2; area town', 'build bathhouse stone; build waygate stone']) {
  const w = growing();
  play(w, text);
  const here = townHere(w), box = (p: (typeof here.props)[number]) => p.solid && { id: p.id, x0: p.x - p.solid.halfW, x1: p.x + p.solid.halfW, y0: p.y - p.solid.up, y1: p.y + p.solid.down };
  const own = here.props.filter(p => !town.props.some(q => q.id === p.id)).flatMap(p => box(p) ?? []);
  assert.ok(own.length >= 3);
  for (const a of own) for (const b of here.props.flatMap(p => box(p) ?? [])) {
    if (a.id !== b.id) assert.ok(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0, `${a.id} stands in ${b.id}`);
  }
}

// ---- nobody is left standing in a wall when stones are laid under them
{
  const w = growing('hill');
  play(w, 'build inn stone; build smithy stone; wait 1; area town');
  const at0 = must(SITES['bathhouse'], 'the baths'); w.mage.x = at0.x; w.mage.y = at0.y - 6;
  play(w, 'welcome sela');
  const at = roomNear(areaIn(w, 'town'), w.mage.x, w.mage.y, w.mage.feet, []);
  assert.deepEqual({ x: at.x, y: at.y }, { x: w.mage.x, y: w.mage.y });
}

// ---- a building takes the ground it stands on: tall grass and ditches under it go, dry furrows by its door are raked over, and water stays
{
  const w = growing('hill');
  play(w, 'build inn stone; build smithy stone; wait 1; area town');
  const at = must(SITES['waygate'], 'the gate'), a = builtArea(w, 'town'), under = landCell(a, at.x, at.y - 10), door = landCell(a, at.x, at.y + 40), wet = landCell(a, at.x + 16, at.y + 40), far = landCell(a, at.x - 400, at.y);
  const grass = Array.from({ length: 6 }, (_, i) => landCell(a, at.x - 40 + i * 16, at.y - 20)).filter(i => tallAt(w, 'town', i));
  assert.ok(grass.length > 0, 'the meadow by the road reaches the site');
  w.land.areas['town'] = { fire: {}, ash: {}, ditch: { [under]: 0, [door]: 0, [wet]: 20, [far]: 0 }, damp: {}, bloom: {} };
  const ditches = (): number[] => Object.keys(w.land.areas['town']?.ditch ?? {}).map(Number).sort((x, y) => x - y);
  play(w, 'welcome orrin');
  for (const i of grass) assert.ok(!tallAt(w, 'town', i), `grass still stands at ${JSON.stringify(cellMiddle(a, i))}`);
  assert.ok(!ditches().includes(under) && ditches().includes(door));
  for (let i = 0; i < COURSES; i++) land(w, 'waygate', 'earth');
  land(w, 'waygate', 'wind');
  assert.deepEqual(ditches(), [wet, far].sort((x, y) => x - y));
}

// ---- the town talks of it: a building finished, and somebody new
{
  const w = growing('hill');
  play(w, 'build inn stone; build smithy stone; build cottage 3; wait 1; area town');
  const es = play(w, 'welcome sela');
  assert.deepEqual(eventsOf(es, 'remembered').map(e => [e.deed, e.about]), [['newcomer-settled', 'sela']]);
  const roof = land(w, 'cottage', 'wind');
  stepMemory(w, roof);
  const news = must(recent(w, 'raised-building')[0], 'the news');
  assert.equal(news.about, 'fen');
  assert.ok(knownBy(w, news.id).includes('fen'), 'whose it is knows');
}

// ---- what the finished homes do, each until the next morning
{
  const w = growing();
  play(w, HOMES.map(h => `build ${h.id} stone`).join('; '));
  assert.equal(temperTimes(w, 'fire'), 1);
  assert.deepEqual(types(land(w, 'smithy', 'fire')), ['building-woke']);
  assert.equal(temperTimes(w, 'fire'), BOON.temper);
  assert.equal(temperTimes(w, 'water'), 1, 'only the element it was tempered in');
  assert.deepEqual(land(w, 'smithy', 'water'), [], 'once a day');
  assert.equal(wardShare(w), 1);
  assert.deepEqual(land(w, 'cottage', 'fire'), [], 'the ward stone answers earth alone');
  land(w, 'cottage', 'earth');
  assert.equal(wardShare(w), BOON.wardstone);
  const before = structuredClone(w.villagers.byId);
  w.mage.hp = 10;
  assert.ok(types(land(w, 'inn', 'fire')).includes('building-woke'));
  assert.equal(w.mage.hp, w.mage.maxHp);
  assert.notDeepEqual(w.villagers.byId, before, 'everyone in town is a little fonder of him');
  land(w, 'farmhouse', 'water');
  assert.ok(boonOn(w, 'channels'));
  w.time.day++;
  for (const h of HOMES) assert.ok(!boonOn(w, h.boon.id), `${h.boon.id} is over in the morning`);
}

// ---- the bath: water, then fire, then in he gets
{
  const w = growing();
  play(w, 'build bathhouse stone');
  assert.equal(boonOf(w, 'bathhouse'), null);
  assert.equal(boonOf(w, 'pool')?.id, 'bath');
  assert.deepEqual(land(w, 'pool', 'fire'), [], 'nothing to heat');
  land(w, 'pool', 'water');
  assert.equal(prop(townHere(w), 'pool').use, undefined);
  land(w, 'pool', 'fire');
  assert.equal(w.town.pool, 'hot');
  assert.ok(prop(townHere(w), 'pool').use);
  w.mage.hp = 5; w.mage.mana = 0;
  const pool = prop(townHere(w), 'pool');
  play(w, `tp ${(pool.x - 60) / TILE} ${pool.y / TILE}; face e; interact; wait 2`);
  assert.equal(w.mage.hp, w.mage.maxHp);
  assert.ok(boonOn(w, 'bath'));
}

// ---- the gate: each element opens it on a different place, and walking in takes him there
for (const el of ['fire', 'water', 'earth', 'wind'] as const) {
  const w = growing();
  play(w, 'build waygate stone');
  assert.ok(!townHere(w).exits.some(e => e.id === 'way'), 'shut until it is lit');
  assert.deepEqual(types(land(w, 'waygate', el)), ['building-woke']);
  const gate = must(SITES['waygate'], 'the gate');
  play(w, `tp ${gate.x / TILE} ${gate.y / TILE + 1.5}; walk n 60; wait 60`);
  assert.equal(w.mage.area, WAYS[el].to, `${el} leads to ${WAYS[el].to}`);
}

// ---- the hill: each patch goes to its own element, all at once and for good; the pond fills
{
  const w = growing('hill');
  for (const row of WILDS) {
    const id = `wild:${row.id}:0`, wrong = row.clears === 'fire' ? 'water' : 'fire';
    assert.equal(wants(w, id)?.element, row.clears);
    assert.deepEqual(land(w, id, wrong), []);
    const [e] = eventsOf(land(w, id, row.clears), 'patch-cleared');
    assert.equal(e?.pieces.length, row.pieces.length);
    assert.ok(!hillHere(w).props.some(p => patchOf(p.id) === row.id));
  }
  assert.equal(w.town.cleared.length, WILDS.length);
  assert.deepEqual(hillHere(w).corners, hill.corners, 'the ground is the finished hill again');
  // (all but the tower, which waits for its floors)
  assert.deepEqual(hillHere(w).props.filter(p => !p.id.startsWith('up-') && p.id !== 'tower'), hill.props.filter(p => !p.id.startsWith('up-') && p.id !== 'tower'));
}

// ---- the tower rises floor by floor (features/raising/), from a ruin to the tower every other game has, on the same ground
{
  assert.equal(towerLook(0), 'tower-ruin');
  assert.equal(towerLook(3), 'tower');
  assert.equal(new Set([0, 1, 2, 3].map(towerLook)).size, 4);
  const w = growing('hill'), t = prop(hillHere(w), 'tower'), own = prop(hill, 'tower');
  assert.deepEqual([t.x, t.y, t.solid, t.foot], [own.x, own.y, own.solid, own.foot]);
}
console.log('growth: ok');
