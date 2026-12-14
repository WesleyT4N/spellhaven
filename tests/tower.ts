// The store, the alchemy bench and eating: trading at the stall, mending the bench, brewing by the clock,
// eating and drinking from the bag and the quick slots, the tower room and its door, and the two screens.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { MANA_REGEN_STEPS, WALK_SPEED } from '../src/game/mage';
import { BREWING, brewLeft, brewProgress, canBrew } from '../src/game/alchemy';
import { TILE } from '../src/game/area';
import { AREAS } from '../src/game/areas';
import { tower } from '../src/game/areas/tower';
import { hill } from '../src/game/areas/hill';
import { countItem } from '../src/game/bag';
import { STEP_HZ } from '../src/game/clock';
import { USE_STEPS, USE_WALK } from '../src/game/consume';
import { ITEMS, itemRow } from '../src/game/data/items';
import { RECIPES } from '../src/game/data/recipes';
import { REPAIRS } from '../src/game/data/repairs';
import { eventsOf, type GameEvent } from '../src/game/events';
import { unlocked } from '../src/game/progress';
import { sellable, stock, storeOpen } from '../src/game/store';
import { gameMinutes } from '../src/game/tower';
import { newWorld, type World } from '../src/game/world';
import { NO_UI } from '../src/scenes/controls';
import { BenchOverlay } from '../src/scenes/overlays/bench';
import { StoreOverlay } from '../src/scenes/overlays/store';

const AT_STALL = 'calm; tp 28.8 12.1; face n', AT_BENCH = 'area tower; tp 3.125 3.3; face n';
const refusals = (events: GameEvent[]): string[] => eventsOf(events, 'act-refused').map(e => `${e.act}:${e.reason}`);
const fresh = (script: string): World => { const w = newWorld(3); play(w, script); return w; };

// ---- the tables hang together
for (const r of RECIPES) {
  assert.ok(itemRow(r.makes)?.use, `${r.id} makes something to drink`);
  for (const i of r.ingredients) assert.ok(itemRow(i.item), `${r.id} needs a real item`);
  // every recipe needs something the store sells and something gathered, so both halves of the loop matter
  assert.ok(r.ingredients.some(i => itemRow(i.item)!.buy !== null) && r.ingredients.some(i => itemRow(i.item)!.buy === null));
}
for (const i of ITEMS) if (i.buy !== null) assert.ok(i.sell < i.buy, `${i.id} cannot be sold back for a profit`);
assert.equal(REPAIRS.length, 1);
assert.equal(REPAIRS[0].unlock, BREWING);
assert.ok(stock().some(i => i.consume === 'eat') && stock().filter(i => !i.use).length >= 2, 'the store sells food and a couple of ingredients');

// ---- the store
{
  const w = fresh(`${AT_STALL}; gold 20; give herb 2`);
  assert.ok(storeOpen(w));
  let ev = play(w, 'buy honey');
  assert.deepEqual(eventsOf(ev, 'bought').map(e => [e.item, e.gold]), [['honey', 6]]);
  assert.equal(w.progress.gold, 14);
  assert.equal(countItem(w.bag, 'honey'), 1);
  ev = play(w, 'sell herb');
  assert.deepEqual(eventsOf(ev, 'sold').map(e => [e.item, e.gold]), [['herb', 4]]);
  assert.equal(w.progress.gold, 18);
  assert.equal(countItem(w.bag, 'herb'), 1);
  // not enough gold, nothing to sell, an item the store does not stock
  assert.deepEqual(refusals(play(w, 'buy pie; buy pie')), ['buy:gold']);
  assert.deepEqual(refusals(play(w, 'sell ore')), ['sell:items']);
  assert.deepEqual(refusals(play(w, 'buy herb')), ['buy:unknown']);
  assert.equal(w.progress.gold, 0);
  assert.deepEqual(sellable(w).map(i => i.id).sort(), ['herb', 'honey', 'pie']);
  // shut for the night, and out of reach
  play(w, 'gold 50; set time.minutes 1200');
  assert.ok(!storeOpen(w));
  assert.deepEqual(refusals(play(w, 'buy honey')), ['buy:closed']);
  play(w, 'set time.minutes 600; tp 20 15');
  assert.deepEqual(refusals(play(w, 'buy honey')), ['buy:far']);
  assert.equal(w.progress.gold, 50);
}

// ---- mending the bench, then brewing by the clock
{
  const w = fresh(AT_BENCH);
  assert.ok(!canBrew(w));
  assert.deepEqual(refusals(play(w, 'brew healing')), ['brew:locked']);
  assert.deepEqual(refusals(play(w, 'repair')), ['repair:gold']);
  play(w, 'gold 40; give herb 3');
  assert.deepEqual(refusals(play(w, 'repair')), ['repair:items']);
  play(w, 'give shroom 2');
  const ev = play(w, 'repair');
  assert.equal(eventsOf(ev, 'repaired').length, 1);
  assert.ok(canBrew(w) && unlocked(w, BREWING));
  assert.deepEqual([w.progress.gold, countItem(w.bag, 'herb'), countItem(w.bag, 'shroom')], [0, 0, 0]);
  assert.deepEqual(refusals(play(w, 'repair')), ['repair:done']);

  assert.deepEqual(refusals(play(w, 'brew healing')), ['brew:items']);
  play(w, 'give herb 4; give honey 2; give shroom 2; give salt 1');
  const t0 = gameMinutes(w);
  const started = eventsOf(play(w, 'brew healing'), 'brew-started');
  assert.equal(started[0].readyAt, t0 + 180);
  assert.deepEqual([countItem(w.bag, 'herb'), countItem(w.bag, 'honey')], [2, 1]);
  assert.equal(brewLeft(w), 180);
  // one brew at a time, and nothing to take until it is done
  assert.deepEqual(refusals(play(w, 'brew mana')), ['brew:brewing']);
  assert.deepEqual(refusals(play(w, 'collect')), ['collect:not-ready']);
  assert.equal(eventsOf(play(w, 'pass 179'), 'brew-ready').length, 0);
  assert.equal(brewLeft(w), 1);
  assert.ok(brewProgress(w) > 0.99 && brewProgress(w) < 1);
  // it is ready on the minute, says so once, and waits however long he is away (and over a night)
  assert.equal(eventsOf(play(w, 'pass 1; wait 2'), 'brew-ready').length, 1);
  assert.equal(eventsOf(play(w, 'day 1; set time.minutes 400; wait 5'), 'brew-ready').length, 0);
  assert.equal(brewLeft(w), 0);
  // a brew survives a save: the World is plain data
  const copy: World = JSON.parse(JSON.stringify(w));
  assert.deepEqual(copy.tower, w.tower);
  // pressing interact at the bench takes the potion
  const got = play(w, 'interact');
  assert.deepEqual(eventsOf(got, 'brew-collected').map(e => e.item), ['potion-red']);
  assert.equal(countItem(w.bag, 'potion-red'), 1);
  assert.equal(w.tower.brew, null);
  assert.equal(eventsOf(play(w, 'interact'), 'brew-collected').length, 0);
  // a brew started at 11 PM runs over midnight: at 1 AM it has an hour left
  play(w, 'set time.minutes 1380; brew mana; day 1; set time.minutes 60; wait 1');
  assert.ok(!w.tower.brew!.ready);
  assert.equal(brewLeft(w), 60);
  play(w, 'pass 60; collect');
  assert.equal(countItem(w.bag, 'potion-blue'), 1);
}

// ---- eating and drinking
{
  const w = fresh('calm; give bread 2; give potion-red 1; give potion-blue 1');
  // full of health and mana: nothing is wasted
  assert.deepEqual(refusals(play(w, 'use bread')), ['use:full']);
  assert.equal(countItem(w.bag, 'bread'), 2);
  w.mage.hp = 30; w.mage.mana = 10;
  let ev = play(w, 'use bread');
  assert.equal(eventsOf(ev, 'use-start')[0].steps, USE_STEPS);
  assert.equal(w.mage.state, 'use');
  assert.equal(countItem(w.bag, 'bread'), 2, 'the bread is not gone until he has eaten it');
  assert.deepEqual(refusals(play(w, 'use bread')), ['use:busy']);
  ev = play(w, `wait ${USE_STEPS}`);
  assert.deepEqual(eventsOf(ev, 'item-used').map(e => e.item), ['bread']);
  // (12 from the bread, and the trickle of the steps since: mana comes back by itself, slowly)
  assert.deepEqual([w.mage.hp, w.mage.mana, countItem(w.bag, 'bread'), w.mage.state], [42, 22 + Math.floor((USE_STEPS + 2) / MANA_REGEN_STEPS), 1, 'idle']);
  // potions: red is health, blue is mana, and neither goes over the top
  play(w, `use potion-red; wait ${USE_STEPS + 1}`);
  assert.equal(w.mage.hp, Math.min(w.mage.maxHp, 92));
  const manaWas = w.mage.mana;
  play(w, `use potion-blue; wait ${USE_STEPS + 1}`);
  assert.ok(w.mage.mana >= manaWas + 60 && w.mage.mana <= manaWas + 60 + Math.ceil((USE_STEPS + 2) / MANA_REGEN_STEPS), `the blue potion gave 60 mana (${manaWas} to ${w.mage.mana})`);
  assert.deepEqual(refusals(play(w, 'use potion-red')), ['use:items']);
  assert.deepEqual(refusals(play(w, 'use herb')), ['use:unknown']);
  // he can amble while he eats, but only slowly
  w.mage.hp = 10;
  const x0 = w.mage.x;
  play(w, `tp 20 15; use bread; walk e ${USE_STEPS - 2}`);
  assert.equal(w.mage.state, 'use');
  assert.ok(w.mage.x - 20 * TILE <= WALK_SPEED * USE_WALK * (USE_STEPS - 2) / STEP_HZ + 0.01 && w.mage.x > 20 * TILE + 2, `${x0}`);
  // a dodge breaks it off and the food is kept
  play(w, 'wait 60; give bread 1');
  const had = countItem(w.bag, 'bread'), hp = w.mage.hp;
  ev = play(w, 'use bread; wait 5; dodge; wait 60');
  assert.equal(eventsOf(ev, 'use-cancelled').length, 1);
  assert.equal(eventsOf(ev, 'item-used').length, 0);
  assert.deepEqual([countItem(w.bag, 'bread'), w.mage.hp, w.mage.using], [had, hp, null]);
  // a cast cannot start mid-bite
  w.mage.mana = 50;
  ev = play(w, 'use bread; wait 3; rune 1; cast; wait 3');
  assert.equal(eventsOf(ev, 'cast-start').length, 0);
}

// ---- quick slots
{
  const w = fresh('calm; give herb 1');
  play(w, 'wait 1');
  assert.deepEqual(w.tower.quick, [null, null], 'a herb is not something to eat');
  play(w, 'give bread 1; give potion-red 2; wait 1');
  assert.deepEqual(w.tower.quick, ['bread', 'potion-red'], 'empty slots fill themselves with the first things he can use');
  w.mage.hp = 20;
  const ev = play(w, `quick 2; wait ${USE_STEPS + 1}`);
  assert.deepEqual(eventsOf(ev, 'item-used').map(e => e.item), ['potion-red']);
  // putting an item that sits in the other slot swaps the two
  play(w, 'quickset 1 potion-red');
  assert.deepEqual(w.tower.quick, ['potion-red', 'bread']);
  assert.deepEqual(refusals(play(w, 'quickset 1 herb')), ['quick:unknown']);
  // a slot keeps its item when he runs out, and pressing it then says so
  w.mage.hp = 20;
  play(w, `quick 1; wait ${USE_STEPS + 1}`);
  w.mage.hp = 20;
  assert.deepEqual(refusals(play(w, 'quick 1')), ['use:items']);
  assert.equal(w.tower.quick[0], 'potion-red');
}

// ---- mana comes back by itself, but slowly: a potion gives in one gulp what waiting gives in half a minute
{
  const w = fresh('calm; mana 5; wait 1200');
  assert.equal(w.mage.mana, 5 + 1200 / MANA_REGEN_STEPS);
  const blue = itemRow('potion-blue')!.use![0].mana!;
  assert.ok(blue * MANA_REGEN_STEPS >= 20 * STEP_HZ, 'a mana potion is still worth carrying');
}

// ---- the tower room and its door
{
  assert.equal(AREAS.tower, tower);
  assert.ok(tower.props.some(p => p.use === 'bench') && tower.props.some(p => p.use === 'bed'));
  const door = hill.exits.find(e => e.to === 'tower')!, out = tower.exits.find(e => e.to === 'hill')!;
  const w = fresh(`calm; area hill; tp ${door.x0 / TILE + 0.28} ${door.y1 / TILE + 0.5}; walk n 60`);
  assert.equal(w.mage.area, 'tower');
  play(w, 'walk s 90');
  assert.equal(w.mage.area, 'hill');
  // he comes out below the door strip and does not walk straight back in
  assert.ok(w.mage.y > door.y1, 'out of the door');
  play(w, 'wait 30');
  assert.equal(w.mage.area, 'hill');
  assert.ok(out.at.y > door.y1);
}

// ---- the screens ask the rules, and show what came back
{
  const w = fresh(`${AT_STALL}; gold 30`);
  let asked: unknown = null;
  const store = new StoreOverlay(w, a => { asked = a; });
  store.update({ ...NO_UI, confirm: true });
  assert.deepEqual(asked, { kind: 'buy', item: stock()[0].id });
  assert.equal(store.update({ ...NO_UI, cancel: true }), 'close');

  const t = fresh(`${AT_BENCH}; gold 40; give herb 3; give shroom 2`);
  asked = null;
  const bench = new BenchOverlay(t, a => { asked = a; });
  bench.update({ ...NO_UI, confirm: true });
  assert.deepEqual(asked, { kind: 'repair', repair: 'bench' });
  play(t, 'repair; give herb 2; give honey 1');
  asked = null;
  bench.update({ ...NO_UI, confirm: true });
  assert.deepEqual(asked, { kind: 'brew', recipe: 'healing' });
}

console.log('tower ok');
