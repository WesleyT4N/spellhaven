// The growing town: finished requests and won nights are town XP, each level of it brings a load of stone, he picks whose
// home it goes to, earth raises the walls and wind sets the roof, the level after the last home brings the travellers and
// both build, one after the other, what a finished building does when a spell lands
// on it, the hill's wild patches, the tower's looks, and that a plain World has none of it.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { roomNear, terrainAtPx, TERRAINS, TILE, type Area } from '../src/game/area';
import { AREAS } from '../src/game/areas';
import { hillHere, LOAD, patchOf, SITES, stonesWait, towerLook, townHere } from '../src/features/growing/rules/grown';
import { hill } from '../src/game/areas/hill';
import { town } from '../src/game/areas/town';
import { buildingsDue, townLevel, townProgress, xpFor } from '../src/features/growing/rules/levels';
import { BOON, COURSES, GOODS, HOMES, LEVEL_XP, NEWCOMERS, TOP_LEVEL, TOWN_XP, WAYS, WILDS, type Element } from '../src/features/growing/rules/tables';
import { villagerRow, VILLAGERS } from '../src/game/data/villagers';
import { eventsOf, type GameEvent } from '../src/game/events';
import { boonOn, temperTimes, wardShare } from '../src/features/growing/rules/boons';
import { featuresAfter } from '../src/features/rules';
import { boonOf, layBlock, wants } from '../src/features/growing/rules/town';
import { areaIn, builtArea } from '../src/game/here';
import { IDLE } from '../src/game/intent';
import { cellMiddle, landCell, tallAt } from '../src/game/land';
import { stock } from '../src/game/store';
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

// ---- town XP makes levels: none for the first, more for the second than for the ones after it, and a last one that pays for the last building
{
  assert.equal(TOP_LEVEL - 1, HOMES.length + NEWCOMERS.length);
  assert.deepEqual([0, LEVEL_XP.first - 1, LEVEL_XP.first, LEVEL_XP.first + LEVEL_XP.next - 1, LEVEL_XP.first + LEVEL_XP.next, 9999].map(townLevel), [1, 1, 2, 2, 3, TOP_LEVEL]);
  for (let n = 1; n <= TOP_LEVEL; n++) assert.equal(townLevel(xpFor(n)), n);
  assert.deepEqual(townProgress(LEVEL_XP.first + 4), { done: 4, of: LEVEL_XP.next });
  const top = townProgress(9999);
  assert.equal(top.done, top.of);
  // one won night is not enough for the first home with a busy week's jobs before it (about 11 by the first night), and neither is any week without one
  assert.ok(xpFor(2) > 11 * TOWN_XP.job + TOWN_XP.night);
}

// ---- a job is town XP, a won night more, and a lost one none; the day's is kept for the page after it
{
  const w = growing(), say = (...es: GameEvent[]): string[] => { featuresAfter(w, IDLE, es); return types(es); };
  const night = (result: 'won' | 'lost'): GameEvent => ({ type: 'night-ended', day: 4, result, killed: 0, innHp: 0, reward: {}, lostGold: 0, hurt: [], died: [] });
  say({ type: 'request-done', request: 'x', villager: 'fen', reward: {}, hearts: 0 });
  assert.equal(w.town.xp, TOWN_XP.job);
  say(night('lost'));
  assert.equal(w.town.xp, TOWN_XP.job);
  say(night('won'));
  assert.equal(w.town.xp, TOWN_XP.job + TOWN_XP.night);
  assert.deepEqual([w.town.gained, w.town.yesterday], [TOWN_XP.job + TOWN_XP.night, 0]);
  w.town.xp = xpFor(2) - TOWN_XP.night;
  assert.ok(say(night('won'), { type: 'day-started', day: 5, late: false }).includes('town-level'));
  assert.deepEqual([w.town.gained, w.town.yesterday], [0, TOWN_XP.job + 2 * TOWN_XP.night], 'a night that ends the day is in that day');
  // a plain World counts nothing
  const plain = newWorld(1);
  featuresAfter(plain, IDLE, [night('won')]);
  assert.equal(plain.town.xp, 0);
}

// ---- each level brings the store something, at once: what is next stands last with its level, and cannot be bought yet
{
  const levels = Array.from({ length: TOP_LEVEL }, (_, i) => i + 1);
  for (const n of levels.slice(1)) assert.ok(GOODS.some(g => g.level === n), `the store has something new at level ${n}`);
  const w = growing();
  play(w, 'tp 28.8 12.6; face n; clock 10:00; gold 500');
  for (const n of levels) {
    play(w, `townlevel ${n}`);
    const shelf = stock(w), want = GOODS.filter(g => g.level <= n).map(g => g.item).sort();
    assert.deepEqual(shelf.filter(g => !g.from && g.row.buy === null).map(g => g.row.id).sort(), want);
    assert.deepEqual(shelf.filter(g => g.from).map(g => [g.row.id, g.from?.level]), GOODS.filter(g => g.level === n + 1).map(g => [g.item, n + 1]));
    assert.ok(shelf.slice(shelf.findIndex(g => g.from) + 1).every(g => g.from) || !shelf.some(g => g.from), 'what is to come is last');
  }
  play(w, 'townlevel 1');
  assert.equal(eventsOf(play(w, 'buy honey-cake'), 'act-refused')[0]?.reason, 'unknown');
  play(w, 'townlevel 2');
  assert.deepEqual(eventsOf(play(w, 'buy honey-cake'), 'bought').map(e => [e.item, e.gold]), [['honey-cake', must(GOODS.find(g => g.item === 'honey-cake'), 'the cake').price]]);
  // a plain World's town is finished, and so is its store
  assert.equal(stock(newWorld(1)).filter(g => g.row.buy === null && !g.from).length, GOODS.length);
}

// ---- the streets follow the morning after a level: nothing changes under his eyes
{
  const w = growing(), sprite = (id: string): string => prop(townHere(w), id).sprite;
  const cobbled = (): number => townHere(w).corners.filter(c => c === TERRAINS.indexOf('cobble')).length;
  assert.deepEqual([sprite('stall'), sprite('lamp-1'), sprite('lamp-4')], ['props/stall-poor.png', 'props/lamp.png', 'props/lamp-dark.png']);
  const bare = cobbled();
  assert.equal(townHere(w).corners, town.corners);
  w.town.xp = xpFor(2) - 1;
  featuresAfter(w, IDLE, [{ type: 'request-done', request: 'x', villager: 'fen', reward: {}, hearts: 0 }]);
  assert.equal(townLevel(w.town.xp), 2);
  assert.equal(sprite('stall'), 'props/stall-poor.png', 'not yet');
  featuresAfter(w, IDLE, [{ type: 'day-started', day: 5, late: false }]);
  assert.equal(sprite('stall'), 'props/stall.png', 'mended overnight');
  // each level is a better street than the one before: more cobbles, or something new or changed standing on it
  let was = '';
  for (let n = 1; n <= TOP_LEVEL; n++) {
    play(w, `townlevel ${n}`);
    const own = townHere(w), now = `${cobbled()} ${own.props.filter(p => /^props\/(stall|lamp|flowers)/.test(p.sprite)).map(p => p.sprite).join(' ')}`;
    assert.notEqual(now, was, `level ${n}`);
    was = now;
    // every road still has dirt before its gate, to dig a ditch across
    for (const [x, y] of [[43, 12], [24, 26.5], [5, 9]] as const) assert.equal(terrainAtPx(own, x * TILE, y * TILE), 'dirt', `the road's end at ${x}, ${y}`);
    // nobody's day is walked into a lamp
    for (const v of VILLAGERS) for (let i = 0; i < v.route.length; i++) {
      const a = must(v.route[i], 'a point of the route'), b = v.route[(i + 1) % v.route.length] ?? a, steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4);
      for (let k = 0; k <= steps; k++) {
        const x = a.x + (b.x - a.x) * k / Math.max(1, steps), y = a.y + (b.y - a.y) * k / Math.max(1, steps);
        const hit = own.props.find(p => p.id.startsWith('street-') && p.solid && Math.abs(x - p.x) < p.solid.halfW + 8 && y > p.y - p.solid.up - 4 && y < p.y + p.solid.down + 8);
        assert.ok(!hit, `${v.id} walks into ${hit?.id}`);
      }
    }
  }
  assert.ok(cobbled() > bare);
  assert.equal(sprite('stall'), 'props/stall-fine.png');
  // a ditch where cobbles are laid is gone the next morning
  play(w, 'townlevel 3');
  const cell = landCell(town, 14.5 * TILE, 14.3 * TILE);
  w.land.areas['town'] = { fire: {}, ash: {}, ditch: { [cell]: 100 }, damp: {}, bloom: {} };
  w.town.xp = xpFor(4); w.town.gained = LEVEL_XP.next;
  featuresAfter(w, IDLE, []);
  assert.equal(w.land.areas['town'].ditch[cell], 100);
  featuresAfter(w, IDLE, [{ type: 'day-started', day: 9, late: false }]);
  assert.equal(w.land.areas['town'].ditch[cell], undefined);
}

// ---- a level brings a load of stone to the square, where the plans stood; he gives it to the home he picks
{
  const w = growing();
  const done = (villager: string): GameEvent[] => { const e: GameEvent[] = [{ type: 'request-done', request: 'x', villager, reward: {}, hearts: 0 }]; featuresAfter(w, IDLE, e); return e; };
  const load = (): boolean => townHere(w).props.some(p => p.id === 'stone-load'), plans = (): boolean => townHere(w).props.some(p => p.id === 'town-plans');
  const lay = (home: string): GameEvent[] => play(w, `tp ${LOAD.x / TILE} ${LOAD.y / TILE + 0.8}; face n; lay ${home}`);
  assert.equal(eventsOf(lay('cottage'), 'act-refused')[0]?.reason, 'far', 'nothing to give');
  for (let i = 1; i < xpFor(2); i++) assert.deepEqual(types(done('fen')), ['request-done']);
  assert.ok(!load() && plans());
  assert.deepEqual(types(done('isolde')), ['request-done', 'town-level', 'stones-came'], 'jobs for different people count together');
  assert.ok(load() && !plans());
  play(w, 'tp 5 9; lay cottage');
  assert.equal(w.town.homes['cottage']?.look, 'hut', 'only beside the stones');
  // a second load while the first one waits says nothing new, and is there once the first is spent
  for (let i = 0; i < LEVEL_XP.next; i++) assert.ok(!types(done('fen')).includes('stones-came'));
  assert.deepEqual(eventsOf(lay('cottage'), 'site-opened').map(e => [e.building, e.villager]), [['cottage', 'fen']]);
  assert.equal(w.town.homes['cottage']?.look, 'laid');
  assert.ok(load(), 'the second load');
  assert.equal(eventsOf(lay('cottage'), 'act-refused')[0]?.reason, 'done');
  play(w, 'stage town cat-roof 1');
  assert.equal(layBlock(w, 'inn'), 'busy', 'not under the cat');
  lay('smithy');
  assert.equal(w.town.homes['smithy']?.look, 'laid');
  assert.ok(!load() && plans());
  assert.equal(buildingsDue(w.town), 0);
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
  play(w, HOMES.map(h => `build ${h.id} stone`).join('; ') + '; townlevel 6');
  assert.ok(!stonesWait(w.town) && !load());
}

// ---- real spells, cast by the mage, raise a wall
{
  const w = growing();
  play(w, 'build inn 0; tp 22 13; face n; rune 3; cast; wait 120');
  assert.equal(w.town.homes['inn']?.raised, 1, 'an earth spell raised a course');
}

// ---- the level after the last home brings the travellers; the one he picks builds first, and the other at the next level, once that building stands
for (const n of NEWCOMERS) {
  const w = growing('hill'), other = must(NEWCOMERS.find(m => m !== n), 'the other'), look = (id: string) => w.town.newcomers[id]?.look;
  play(w, 'build inn stone; build smithy stone; build farmhouse stone; townlevel 6; wait 1');
  assert.equal(look(n.id), 'away', 'not before every home is stone');
  play(w, 'townlevel 5; build cottage stone; wait 1');
  assert.equal(look(n.id), 'away', 'not before the town has a level for them');
  assert.deepEqual(types(play(w, 'townlevel 6; wait 1')).filter(e => e === 'travellers-came'), ['travellers-came']);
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
  play(w, 'area hill; wait 2; area town');
  assert.equal(look(other.id), 'waiting', 'not before the next level');
  play(w, 'townlevel 7');
  assert.deepEqual(eventsOf(play(w, 'area hill; wait 2'), 'site-opened').map(e => e.building), [other.building]);
  play(w, 'area town');
  for (let i = 0; i < COURSES; i++) land(w, other.building, 'earth');
  land(w, other.building, 'wind');
  for (const m of NEWCOMERS) { assert.equal(look(m.id), 'stone'); prop(townHere(w), m.building); prop(townHere(w), m.id); }
  assert.ok(!townHere(w).props.some(p => p.id === 'town-plans'), 'nothing left to plan');
}

// ---- both buildings, the load and the travellers stand clear of everything else in the town
const HOMES_UP = HOMES.map(h => `build ${h.id} stone`).join('; ');
for (const text of ['townlevel 2', `${HOMES_UP}; townlevel 6; area hill; wait 2; area town`, 'build bathhouse stone; build waygate stone', `${HOMES_UP}; build bathhouse stone; build waygate stone; townlevel 7`]) {
  const w = growing();
  play(w, text);
  const here = townHere(w), box = (p: (typeof here.props)[number]) => p.solid && { id: p.id, x0: p.x - p.solid.halfW, x1: p.x + p.solid.halfW, y0: p.y - p.solid.up, y1: p.y + p.solid.down };
  const own = here.props.filter(p => !town.props.some(q => q.id === p.id)).flatMap(p => box(p) ?? []);
  assert.ok(own.length >= (text === 'townlevel 2' ? 1 : 3));
  for (const a of own) for (const b of here.props.flatMap(p => box(p) ?? [])) {
    if (a.id !== b.id) assert.ok(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0, `${a.id} stands in ${b.id}`);
  }
}

// ---- nobody is left standing in a wall when stones are laid under them
{
  const w = growing('hill');
  play(w, `${HOMES_UP}; townlevel 6; wait 1; area town`);
  const at0 = must(SITES['bathhouse'], 'the baths'); w.mage.x = at0.x; w.mage.y = at0.y - 6;
  play(w, 'welcome sela');
  const at = roomNear(areaIn(w, 'town'), w.mage.x, w.mage.y, w.mage.feet, []);
  assert.deepEqual({ x: at.x, y: at.y }, { x: w.mage.x, y: w.mage.y });
}

// ---- a building takes the ground it stands on: tall grass and ditches under it go, dry furrows by its door are raked over, and water stays
{
  const w = growing('hill');
  play(w, `${HOMES_UP}; townlevel 6; wait 1; area town`);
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
  play(w, `${HOMES_UP}; townlevel 6; wait 1; area town; build cottage 3; townlevel 7`);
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
// ---- a game from version 30: its jobs and won nights so far are town XP, and what it had built, and its travellers, are paid for
{
  const old = (script: string, floors: number, nights: number): World => {
    const w = newWorld(1);
    play(w, `grow; ${script}`);
    w.floors.jobs = floors;
    w.memory.tally['held-night'] = nights;
    const { xp: _xp, gained: _gained, yesterday: _yesterday, ...town } = w.town;
    const text = JSON.stringify({ game: 'spellhaven', version: 30, world: { ...w, version: 30, town: { ...town, jobs: 2 } } });
    return must(loadSave(text), 'an older save');
  };
  assert.deepEqual([old('', 7, 0).town.xp, old('', 19, 2).town.xp], [7, 19 + 2 * TOWN_XP.night]);
  const two = old('build inn stone; build smithy 1', 4, 0);
  assert.deepEqual([townLevel(two.town.xp), buildingsDue(two.town), two.town.gained], [3, 0, 0]);
  const w = newWorld(1);
  play(w, 'grow; build inn stone; build smithy stone');
  for (const n of NEWCOMERS) w.town.newcomers[n.id] = { look: 'waiting', raised: 0 };
  const { xp: _xp, ...town } = w.town;
  const back = must(loadSave(JSON.stringify({ game: 'spellhaven', version: 30, world: { ...w, version: 30, town } })), 'an older save');
  assert.equal(buildingsDue(back.town), 1, 'the travellers can still be let in');
}
console.log('growth: ok');
