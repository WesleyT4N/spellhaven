// Wood cutting: a wind spell bites into a forest tree, three cuts of the plain spell or one of the doubled one bring
// it down for wood, the stump grows back, and trees outside the forest stand whatever lands on them.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { canStand, TILE, type Prop } from '../src/game/area';
import { AREAS, areaOf } from '../src/game/areas';
import { forest } from '../src/game/areas/forest';
import { countItem } from '../src/game/bag';
import { itemRow } from '../src/game/data/items';
import { SPELLS, spellFor } from '../src/game/data/spells';
import { TREES, treeRow } from '../src/game/data/trees';
import { wardRow } from '../src/game/data/wards';
import { eventsOf } from '../src/game/events';
import { HIT_FEEL } from '../src/game/hitFeel';
import { loadSave, saveText } from '../src/game/save';
import { readFileSync } from 'node:fs';
import { STEP_HZ } from '../src/game/clock';
import { CRASH_FRAME, CRASH_X } from '../src/scenes/timberView';
import { num, obj, parseObj } from './helpers/json';
import { CUT_TIER, cutsIn, FALL_SPILL, FALL_STEPS, cuttable, felled, FELL_TIER, standsOn, TIMBER_AREAS } from '../src/game/timber';
import { newWorld, type World } from '../src/game/world';
import { must } from '../src/must';

// ---- the tables hang together
for (const t of TREES) {
  assert.ok(itemRow(t.item), `${t.id} gives a real item`);
  assert.ok(t.toughness >= 1 && t.min >= 1 && t.max >= t.min && t.regrowDays >= 1);
  assert.equal(treeRow(t.id), t);
}
for (const a of Object.values(AREAS)) for (const p of a.props) if (p.tree) {
  assert.ok(treeRow(p.tree), `${a.id}/${p.id} names a real tree`);
  assert.ok(p.solid, `${p.id} has a trunk to walk round`);
  assert.equal(cuttable(a.id, p), a.id === 'forest', 'only the forest is for cutting');
}
assert.deepEqual(TIMBER_AREAS, ['forest']);
assert.ok(forest.props.filter(p => p.tree).length > 100, 'the forest is full of trees to cut');
assert.equal(must(wardRow('barrier'), "wardRow('barrier')").cost.find(c => c.item === 'wood')?.count, 2, 'the barrier dome is built of wood');

// decided: the plain wind spell takes three casts, the same rune twice takes one; every spell with wind in it cuts
const cutOf = (runes: string[]): number => must(spellFor(runes), 'spellFor(runes)').effects.reduce((n, e) => n + (e.cut ?? 0), 0);
assert.equal(cutOf(['wind']), 1);
assert.equal(cutOf(['wind', 'wind']), must(TREES[0], 'TREES[0]').toughness);
for (const t of TREES) assert.equal(t.toughness, 3);
for (const s of SPELLS) assert.equal(cutOf(s.runes) > 0, s.runes.includes('wind'), `${s.id}: wind cuts, nothing else does`);

// ---- a tree with room to stand just west of it and no other tree in the spray
const feet = newWorld(1).mage.feet;
const lone = (a: typeof forest, kind: string): Prop => {
  const p = a.props.find(t => t.tree === kind && canStand(a, t.x - 26, t.y, feet)
    && a.props.every(o => o === t || !o.tree || Math.hypot(o.x - (t.x + 26), o.y - t.y) > 60));
  assert.ok(p, `a lone ${kind} in ${a.id}`);
  return must(p, 'p');
};
const WIND = 4;
const gust = `rune ${WIND}; cast; wait 60`, gale = `rune ${WIND}; rune ${WIND}; cast; wait 60`;
const beside = (p: Prop): string => `tp ${(p.x - 26) / TILE} ${p.y / TILE}; face e`;
const fresh = (area: string, p: Prop): World => { const w = newWorld(7); play(w, `calm; xp 30; wait 1; area ${area}; mana 99; ${beside(p)}`); return w; };

for (const kind of ['oak', 'pine']) {
  const tree = lone(forest, kind), row = treeRow(kind);
  const w = fresh('forest', tree);
  assert.equal(cutsIn(w, 'forest', tree), 0);
  // fire, water and earth leave it alone
  play(w, 'rune 1; cast; wait 60; rune 2; cast; wait 60; rune 3; cast; wait 60; mana 99');
  assert.equal(cutsIn(w, 'forest', tree), 0);
  assert.ok(!felled(w, 'forest', tree));

  // two gusts: two cuts, each a hit that holds the world a moment, the tree still up
  let events = play(w, gust);
  let cut = eventsOf(events, 'tree-cut').filter(e => e.prop === tree.id);
  assert.deepEqual(cut.map(e => [e.cuts, e.of, e.away, e.tree]), [[1, 3, 1, kind]], 'it leans away from him');
  assert.equal(must(cut[0], 'cut[0]').pause, HIT_FEEL.stop[CUT_TIER]);
  play(w, gust);
  assert.equal(cutsIn(w, 'forest', tree), 2);
  assert.ok(!felled(w, 'forest', tree));
  assert.equal(countItem(w.bag, 'wood'), 0);

  // the third brings it down for wood
  events = play(w, gust);
  const fell = eventsOf(events, 'tree-felled').filter(e => e.prop === tree.id);
  assert.equal(fell.length, 1);
  assert.equal(must(fell[0], 'fell[0]').item, 'wood');
  assert.ok(must(fell[0], 'fell[0]').count >= row.min && must(fell[0], 'fell[0]').count <= row.max);
  assert.equal(must(fell[0], 'fell[0]').pause, HIT_FEEL.stop[FELL_TIER]);
  // the wood pops out where the crown comes down, as it lands, and comes to him once he walks over
  assert.equal(countItem(w.bag, 'wood'), 0);
  const spilt = (): number => w.drops.list.filter(d => d.item === 'wood').reduce((n, d) => n + d.count, 0);
  assert.equal(spilt(), must(fell[0], 'fell[0]').count);
  const fall = obj(parseObj(readFileSync(`assets/props/trees/${kind}.json`, 'utf8')), 'fall');
  assert.equal(FALL_STEPS, Math.round(CRASH_FRAME * STEP_HZ / num(fall, 'fps')), 'the wood waits for the crown to land in the fall clip');
  assert.ok(FALL_SPILL > 24 && FALL_SPILL < CRASH_X, 'under the crown, clear of the stump');
  assert.ok(w.drops.list.every(d => Math.sign(d.x - tree.x) === must(fell[0], 'fell[0]').away || Math.abs(d.x - tree.x) < 8), 'on the side it fell to');
  play(w, `tp ${(tree.x + must(fell[0], 'fell[0]').away * FALL_SPILL) / TILE} ${(tree.y + 12) / TILE}; wait 120`);
  assert.equal(spilt(), 0);
  assert.equal(countItem(w.bag, 'wood'), must(fell[0], 'fell[0]').count);
  assert.equal(w.bag.trip.wood, must(fell[0], 'fell[0]').count, 'it counts as gathered on this trip');
  assert.ok(felled(w, 'forest', tree));
  assert.equal(cutsIn(w, 'forest', tree), 0);
  assert.equal(standsOn(w, 'forest', tree), w.time.day + row.regrowDays);

  // a stump gives nothing more, and still blocks the ground the trunk did
  events = play(w, `mana 99; ${gale}`);
  assert.deepEqual(eventsOf(events, 'tree-felled').filter(e => e.prop === tree.id), []);
  assert.deepEqual(eventsOf(events, 'tree-cut').filter(e => e.prop === tree.id), []);
  assert.ok(!canStand(forest, tree.x, tree.y, feet));

  // it survives a save, and stands again, whole, after its days
  const back = must(loadSave(saveText(w)), 'loadSave(saveText(w))');
  assert.ok(felled(back, 'forest', tree));
  play(w, `day ${row.regrowDays - 1}; wait 1`);
  assert.ok(felled(w, 'forest', tree));
  play(w, `day 1; wait 1`);
  assert.ok(!felled(w, 'forest', tree));
  assert.equal(standsOn(w, 'forest', tree), null);
  assert.equal(cutsIn(w, 'forest', tree), 0);

  // the doubled wind fells a whole tree at a stroke
  const had = countItem(w.bag, 'wood');
  events = play(w, `calm; ${beside(tree)}; mana 99; ${gale}`);
  assert.equal(eventsOf(events, 'tree-felled').filter(e => e.prop === tree.id).length, 1);
  play(w, 'pickup');
  assert.ok(countItem(w.bag, 'wood') >= had + row.min);
}

{
  // from the east it falls west
  const tree = lone(forest, 'oak'), w = newWorld(3);
  const east = must(forest.props.find(t => t.tree && canStand(forest, t.x + 26, t.y, feet)), 'forest.props.find(t => t.tree && canStand(forest, t.x + 2...');
  play(w, `calm; xp 30; wait 1; area forest; mana 99; tp ${(east.x + 26) / TILE} ${east.y / TILE}; face w; ${gust}`);
  assert.equal(eventsOf(play(w, gust), 'tree-cut').find(e => e.prop === east.id)?.away ?? -1, -1);
  assert.ok(tree);
}

// ---- the trees of the town and the hill stand whatever the wind does
for (const id of ['town', 'hill']) {
  const a = areaOf(id);
  const tree = must(a.props.find(t => t.tree && canStand(a, t.x - 26, t.y, feet)), 'a.props.find(t => t.tree && canStand(a, t.x - 26, t.y, fe...');
  assert.ok(tree, `${id} has a tree to try`);
  const w = fresh(id, tree);
  const events = play(w, `${gale}; mana 99; ${gust}`);
  assert.ok(eventsOf(events, 'effect-landed').some(e => e.target.kind === 'prop' && e.target.id === tree.id), 'the wind reached it');
  assert.deepEqual([...eventsOf(events, 'tree-cut'), ...eventsOf(events, 'tree-felled')], []);
  assert.ok(!felled(w, id, tree));
  assert.equal(countItem(w.bag, 'wood'), 0);
}

console.log('timber: ok');
