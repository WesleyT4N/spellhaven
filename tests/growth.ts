// The growing town: helping a home lays its stones while the mage is away, earth raises the walls and wind sets the
// roof, two stone homes bring the travellers and one of them stays, what a finished building does when a spell lands
// on it, the hill's wild patches, the tower's looks, and that a plain World has none of it.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { roomNear, TILE, type Area } from '../src/game/area';
import { AREAS } from '../src/game/areas';
import { hillHere, patchOf, PLOT, towerLook, townHere } from '../src/game/areas/grown';
import { hill } from '../src/game/areas/hill';
import { town } from '../src/game/areas/town';
import { BOON, COURSES, HELP_NEEDED, HOMES, NEWCOMERS, WAYS, WILDS, type Element } from '../src/game/data/growth';
import { REQUESTS } from '../src/game/data/requests';
import { eventsOf, type GameEvent } from '../src/game/events';
import { boonOf, boonOn, stepGrowth, temperTimes, wants, wardShare } from '../src/game/growth';
import { areaIn } from '../src/game/here';
import { IDLE } from '../src/game/intent';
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
  stepGrowth(w, IDLE, events);
  return events.slice(n);
}
const types = (es: readonly GameEvent[]): string[] => es.map(e => e.type);

// ---- the tables hang together
for (const h of HOMES) {
  prop(town, h.id);
  for (const v of h.people) assert.ok(REQUESTS.filter(r => r.from === v).length > 0, `${v} asks for something`);
  assert.ok(REQUESTS.filter(r => h.people.includes(r.from)).length >= HELP_NEEDED, `${h.id} can be earned`);
}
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

// ---- helping lays the stones, but only once he is out of town, and one site at a time in the order they were earned
{
  const w = growing();
  const done = (villager: string): GameEvent[] => { const e: GameEvent[] = [{ type: 'request-done', request: 'x', villager, reward: {}, hearts: 0 }]; stepGrowth(w, IDLE, e); return e; };
  for (let i = 0; i < HELP_NEEDED; i++) done('fen');
  for (let i = 0; i < HELP_NEEDED; i++) done('isolde');
  assert.deepEqual(w.town.due, ['cottage', 'smithy']);
  assert.equal(w.town.homes['cottage']?.look, 'hut', 'not under his eyes');
  assert.deepEqual(eventsOf(play(w, 'area hill; wait 1'), 'site-opened').map(e => e.building), ['cottage']);
  assert.equal(w.town.homes['cottage']?.look, 'laid');
  assert.equal(w.town.homes['smithy']?.look, 'hut', 'one at a time');
  assert.deepEqual(w.town.due, ['smithy']);
  play(w, 'area town');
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
  play(w, 'area hill; wait 1');
  assert.equal(w.town.homes['smithy']?.look, 'laid', 'the next one owed');
}

// ---- Maren and Wick live in the same inn, so either's requests count
{
  const w = growing('hill');
  play(w, 'helped maren 1; helped wick 1; wait 1');
  assert.ok(w.town.due.includes('inn') || w.town.homes['inn']?.look === 'laid');
}

// ---- real spells, cast by the mage, raise a wall
{
  const w = growing();
  play(w, 'build inn 0; tp 22 13; face n; rune 3; cast; wait 120');
  assert.equal(w.town.homes['inn']?.raised, 1, 'an earth spell raised a course');
}

// ---- two stone homes bring the travellers; one stays, and the plot is theirs
for (const n of NEWCOMERS) {
  const w = growing('hill');
  play(w, 'build inn stone; wait 1');
  assert.equal(w.town.plot.look, 'empty');
  play(w, 'build smithy stone; wait 1');
  assert.equal(w.town.plot.look, 'waiting');
  for (const m of NEWCOMERS) prop(townHere(w), m.id);
  assert.deepEqual(eventsOf(play(w, `welcome ${n.id}`), 'newcomer-settled'), [], 'only in town');
  assert.equal(eventsOf(play(w, `area town; welcome ${n.id}`), 'newcomer-settled').length, 1);
  assert.deepEqual(w.town.plot, { look: 'laid', raised: 0, who: n.id });
  const here = townHere(w);
  for (const m of NEWCOMERS) assert.equal(here.props.some(p => p.id === m.id), m.id === n.id, 'the other has gone');
  for (let i = 0; i < COURSES; i++) land(w, n.building, 'earth');
  land(w, n.building, 'wind');
  assert.equal(w.town.plot.look, 'stone');
  assert.equal(prop(townHere(w), n.building).sprite, `props/${n.building}.png`);
}

// ---- nobody is left standing in a wall when stones are laid under them
{
  const w = growing('hill');
  play(w, 'build inn stone; build smithy stone; wait 1; area town');
  w.mage.x = PLOT.x; w.mage.y = PLOT.y - 6;
  play(w, 'welcome sela');
  const at = roomNear(areaIn(w, 'town'), w.mage.x, w.mage.y, w.mage.feet, []);
  assert.deepEqual({ x: at.x, y: at.y }, { x: w.mage.x, y: w.mage.y });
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
  play(w, `tp ${PLOT.x / TILE} ${PLOT.y / TILE + 1.5}; walk n 60; wait 60`);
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
  // (all but the tower, which waits for its upgrades)
  assert.deepEqual(hillHere(w).props.filter(p => !p.id.startsWith('up-') && p.id !== 'tower'), hill.props.filter(p => !p.id.startsWith('up-') && p.id !== 'tower'));
}

// ---- the tower rises with its upgrades, from a ruin to the tower every other game has, on the same ground
{
  assert.equal(towerLook(0), 'tower-ruin');
  assert.equal(towerLook(5), 'tower');
  assert.equal(new Set([0, 1, 2, 3, 4, 5, 6].map(towerLook)).size, 4);
  const w = growing('hill'), t = prop(hillHere(w), 'tower'), own = prop(hill, 'tower');
  assert.deepEqual([t.x, t.y, t.solid, t.foot], [own.x, own.y, own.solid, own.foot]);
}
console.log('growth: ok');
