// The store, the alchemy bench and eating: trading at the stall, mending the bench, brewing by the clock,
// eating and drinking from the bag and the quick slots, the tower room and its door, and the two screens.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { MANA_REGEN_STEPS, USE_STEPS, USE_WALK, WALK_SPEED } from '../src/game/mage';
import { BREWING, brewLeft, brewProgress, canBrew } from '../src/game/alchemy';
import { TILE } from '../src/game/area';
import { AREAS } from '../src/game/areas';
import { ROOM } from '../src/game/areas/room';
import { BENCH, FIREPLACE, WINDOWS, tower } from '../src/game/areas/tower';
import { faced, faces } from '../src/game/area';
import { readFileSync } from 'node:fs';
import { hill } from '../src/game/areas/hill';
import { countItem } from '../src/game/bag';
import { STEP_HZ } from '../src/game/clock';
import { ITEMS, itemRow } from '../src/game/data/items';
import { RECIPES } from '../src/game/data/recipes';
import { REPAIRS } from '../src/game/data/repairs';
import { eventsOf, type GameEvent } from '../src/game/events';
import { unlocked } from '../src/game/progress';
import { sellable, stock, storeOpen } from '../src/game/store';
import { gameMinutes } from '../src/game/clock';
import { HELD } from '../src/scenes/particles';
import { STEADY } from '../src/scenes/worldRecipes';
import { WINDOW_FRAMES, windowMix } from '../src/scenes/towerView';
import { newWorld, type World } from '../src/game/world';
import { NO_UI, type UiInput } from '../src/scenes/controls';
import { BenchOverlay } from '../src/scenes/overlays/bench';
import { BagOverlay, bagStacks } from '../src/scenes/overlays/bag';
import { StoreOverlay } from '../src/scenes/overlays/store';
import type { Act } from '../src/game/intent';
import { must } from '../src/must';
import { jsonCopy } from './helpers/json';

const AT_STALL = 'calm; tp 28.8 12.1; face n', AT_BENCH = 'area tower; tp 1.94 5; face n';
const refusals = (events: GameEvent[]): string[] => eventsOf(events, 'act-refused').map(e => `${e.act}:${e.reason}`);
/** What is on the bench (read through a call, so an earlier check that it was empty does not narrow it). */
const brewOf = (w: World): NonNullable<World['tower']['brew']> => must(w.tower.brew, 'a brew on the bench');
/** A game whose tower is one floor, the home, with the bench in it. */
const fresh = (script: string): World => { const w = newWorld(3); play(w, `floors 1; ${script}`); return w; };

// ---- the tables hang together
for (const r of RECIPES) {
  assert.ok(itemRow(r.makes)?.use, `${r.id} makes something to drink`);
  for (const i of r.ingredients) assert.ok(itemRow(i.item), `${r.id} needs a real item`);
  // every recipe needs something the store sells and something gathered, so both halves of the loop matter
  assert.ok(r.ingredients.some(i => must(itemRow(i.item), 'itemRow(i.item)').buy !== null) && r.ingredients.some(i => must(itemRow(i.item), 'itemRow(i.item)').buy === null));
}
for (const i of ITEMS) if (i.buy !== null) assert.ok(i.sell < i.buy, `${i.id} cannot be sold back for a profit`);
assert.equal(REPAIRS.length, 1);
assert.equal(must(REPAIRS[0], 'REPAIRS[0]').unlock, BREWING);
{
  const shelf = stock(newWorld(1));
  assert.ok(shelf.some(g => g.row.consume === 'eat') && shelf.filter(g => !g.row.use).length >= 2, 'the store sells food and a couple of ingredients');
  // (half as much again covers any skill that has the store pay more)
  for (const g of shelf) assert.ok(g.row.sell * 1.5 <= g.price || g.row.buy !== null, `${g.row.id} cannot be sold back for a profit`);
}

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
  assert.equal(must(started[0], 'started[0]').readyAt, t0 + 180);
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
  const copy = jsonCopy(w);
  assert.deepEqual(copy.tower, w.tower);
  // pressing interact at the bench takes the potion
  const got = play(w, 'interact');
  assert.deepEqual(eventsOf(got, 'brew-collected').map(e => e.item), ['potion-red']);
  assert.equal(countItem(w.bag, 'potion-red'), 1);
  assert.equal(w.tower.brew, null);
  assert.equal(eventsOf(play(w, 'interact'), 'brew-collected').length, 0);
  // a brew started at 11 PM runs over midnight: at 1 AM it has an hour left
  play(w, 'set time.minutes 1380; set time.tick 0; brew mana; day 1; set time.minutes 60; set time.tick 0; wait 1');
  assert.ok(!brewOf(w).ready);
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
  assert.equal(must(eventsOf(ev, 'use-start')[0], "eventsOf(ev, 'use-start')[0]").steps, USE_STEPS);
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
  const blue = must(must(must(must(itemRow('potion-blue'), "itemRow('potion-blue')").use, "itemRow('potion-blue').use")[0], "itemRow('potion-blue').use[0]").mana, "itemRow('potion-blue').use[0].mana");
  assert.ok(blue * MANA_REGEN_STEPS >= 20 * STEP_HZ, 'a mana potion is still worth carrying');
}

// ---- the tower room's furniture: everything stands on the square floor, the fireplace is in the middle of the
// back wall with a window either side, and the fire has its own looping sheet
{
  const prop = (id: string) => must(tower.props.find(p => p.id === id), 'tower.props.find(p => p.id === id)');
  for (const id of ['fireplace', 'rug', 'armchair', 'bench', 'shelf', 'bed', 'tea-table', 'plant', 'mat']) assert.ok(prop(id), `the room has its ${id}`);
  for (const p of tower.props.filter(p => p.solid && !p.id.startsWith('edge-'))) {
    assert.ok(p.x - must(p.solid, 'p.solid').halfW >= ROOM.x0 && p.x + must(p.solid, 'p.solid').halfW <= ROOM.x1 && p.y >= ROOM.y0 && p.y <= ROOM.y1, `${p.id} stands on the floor`);
  }
  assert.deepEqual([prop('fireplace').x, prop('fireplace').y], [FIREPLACE.x, FIREPLACE.y]);
  assert.deepEqual([prop('bench').x, prop('bench').y], [BENCH.x, BENCH.y]);
  assert.equal(FIREPLACE.x, (ROOM.x0 + ROOM.x1) / 2);
  assert.equal(WINDOWS.length, 2);
  assert.equal(must(WINDOWS[0], 'WINDOWS[0]').x + 32 + must(WINDOWS[1], 'WINDOWS[1]').x, ROOM.x0 + ROOM.x1, 'the windows mirror each other across the fireplace');
  assert.ok(STEADY['hearth-fire'].some(e => e.rate && e.dur === HELD), 'the fire burns for as long as it is held');
}

// ---- every piece of furniture can face four ways: each facing has its own picture of the size the prop says, a
// base point inside it, and blocked ground; turning keeps the spot, and turning back gives the south view again
{
  const size = (path: string): number[] => { const b = readFileSync(new URL(`../assets/${path}`, import.meta.url)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  const furniture = ['rug', 'armchair', 'bench', 'shelf', 'bed', 'tea-table', 'plant', 'mat'].map(id => must(tower.props.find(p => p.id === id), 'tower.props.find(p => p.id === id)'));
  for (const p of furniture) {
    assert.deepEqual(faces(p), ['s', 'e', 'n', 'w'], `${p.id} faces four ways`);
    const sprites = new Set<string>();
    for (const f of faces(p)) {
      const t = faced(p, f);
      assert.equal(t.face ?? 's', f);
      assert.deepEqual([t.x, t.y, t.id, t.use], [p.x, p.y, p.id, p.use], `${p.id} turned ${f} stands where it stood`);
      assert.deepEqual(size(t.sprite), [t.w, t.h], `${t.sprite} is the size the prop says`);
      assert.ok(t.foot.x > 0 && t.foot.x < t.w && t.foot.y >= 0 && t.foot.y <= t.h, `${t.sprite}: the base point is on the picture`);
      assert.equal(t.solid === undefined, p.solid === undefined, `${p.id} blocks ground facing ${f} if it does facing south`);
      if (t.solid) assert.ok(t.solid.halfW * 2 <= t.w, `${p.id} facing ${f} blocks no more than its width`);
      sprites.add(t.sprite);
      const look = (q: typeof t) => [q.sprite, q.w, q.h, q.foot, q.solid, q.face ?? 's'];
      for (const back of faces(t)) assert.deepEqual(look(faced(faced(t, back), f)), look(t), `${p.id}: ${f} to ${back} and back`);
      const south = faced(t, 's');
      assert.deepEqual([south.sprite, south.w, south.h, south.foot, south.solid], [p.sprite, p.w, p.h, p.foot, p.solid], `${p.id} turns back to its south view`);
    }
    assert.equal(sprites.size, 4, `${p.id} has a picture of its own for each facing`);
  }
  const fire = must(tower.props.find(p => p.id === 'fireplace'), "tower.props.find(p => p.id === 'fireplace')");
  assert.deepEqual(faces(fire), ['s'], 'the fireplace is built into the wall and does not turn');
  assert.equal(faced(fire, 'e'), fire, 'a facing with no art gives the prop back');
  const side = must(faced(must(tower.props.find(p => p.id === 'bed'), "tower.props.find(p => p.id === 'bed')"), 'e').solid, "faced(tower.props.find(p => p.id === 'bed'), 'e').solid"), long = must(must(tower.props.find(p => p.id === 'bed'), "tower.props.find(p => p.id === 'bed')").solid, "tower.props.find(p => p.id === 'bed').solid");
  assert.ok(side.halfW > long.halfW && side.up < long.up, 'a bed turned sideways blocks a wide, shallow strip');
}

// ---- the windows show the hour: dawn at 6, day from 7:30 to 5, dusk at 7, night from 9, fading in between
{
  const at = (h: number) => windowMix(h * 60);
  const shows = (h: number) => { const m = at(h); return m.k < 0.5 ? WINDOW_FRAMES[m.from] : WINDOW_FRAMES[m.to]; };
  assert.equal(shows(6), 'dawn');
  assert.equal(shows(12), 'day');
  assert.equal(at(12).k, 0);
  assert.equal(shows(19), 'dusk');
  assert.equal(shows(23), 'night');
  assert.equal(shows(24.5), 'night', 'and after midnight');
  const half = at(18);
  assert.deepEqual([WINDOW_FRAMES[half.from], WINDOW_FRAMES[half.to], half.k], ['day', 'dusk', 0.5]);
  for (let m = 6 * 60; m <= 25 * 60; m += 7) { const x = windowMix(m); assert.ok(x.k >= 0 && x.k <= 1 && WINDOW_FRAMES[x.from] && WINDOW_FRAMES[x.to]); }
}

// ---- the tower room and its door
{
  assert.equal(AREAS.tower, tower);
  assert.ok(tower.props.some(p => p.use === 'bench') && tower.props.some(p => p.use === 'bed'));
  const door = must(hill.exits.find(e => e.to === 'tower'), "hill.exits.find(e => e.to === 'tower')"), out = must(tower.exits.find(e => e.to === 'hill'), "tower.exits.find(e => e.to === 'hill')");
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
  assert.deepEqual(asked, { kind: 'buy', item: must(stock(w)[0], 'the first thing on the shelf').row.id });
  // more on the shelf than the list holds: the keys, the wheel and a finger all bring the rest up, and a slide picks nothing
  const n = stock(w).length, { list } = store, keys = (ui: Partial<UiInput>): void => { store.update({ ...NO_UI, ...ui }); };
  assert.ok(n > list.rows);
  for (let i = 0; i < n + 3; i++) keys({ down: true });
  assert.deepEqual([list.selected, list.top], [n - 1, n - list.rows], 'the last thing is chosen, and in sight');
  keys({ wheel: -1 });
  assert.deepEqual([list.selected, list.top], [n - 1, n - list.rows - 1], 'the wheel moves the list and not the choice');
  const at = list.row(list.top, n), from = { x: at.x + 40, y: at.y + 12 }, to = { x: from.x, y: from.y + 60 };
  const top = list.top;
  keys({ tap: from, point: from }); keys({ point: to }); keys({ drop: to });
  assert.ok(list.top < top && list.selected === n - 1, 'a finger slid down brings back what is above');
  keys({ tap: from, drop: from });
  assert.equal(list.selected, list.top, 'a tap picks the thing under it');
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

// ---- a slot of the hotbar: anything that can be held goes where it is put, and what was there gives way
{
  const w = fresh('give bread 2; give pie 1; give herb 3');
  const bar = (script: string): Array<string | null> => { play(w, script); return [...w.bag.bar]; };
  assert.deepEqual(bar('bar bread 4'), ['staff', null, null, 'bread', null, null], 'food goes in the slot asked for');
  assert.deepEqual(bar('bar bread 2'), ['staff', 'bread', null, null, null, null], 'and moves to another');
  assert.deepEqual(bar('bar pie 2'), ['staff', 'pie', null, null, null, null], 'new food takes the place of food, which comes off the bar');
  assert.deepEqual([bar('bar pie 1'), w.bag.held], [['pie', 'staff', null, null, null, null], 1], 'two items on the bar change places, and his hand stays on the staff');
  assert.deepEqual([bar('bar bread 2'), w.bag.held], [['pie', 'bread', 'staff', null, null, null], 2], 'the staff makes room for a new item and stays in hand');
  assert.deepEqual(bar('bar staff 1'), ['staff', 'bread', 'pie', null, null, null], 'the staff can be moved too');
  const refused = (script: string): string[] => refusals(play(w, script));
  assert.deepEqual(refused('bar herb 3'), ['bar:unknown'], 'a herb cannot be held');
  assert.deepEqual(refused('bar bread 7'), ['bar:unknown']);
  assert.deepEqual(refused('bar stew 3'), ['bar:items'], 'nor can food he has none of');
  assert.deepEqual(bar('wait 1'), ['staff', 'bread', 'pie', null, null, null], 'a refusal changes nothing');
  // with every slot taken the staff has nowhere to go, so its slot is refused; food's slot is not
  play(w, 'give trap 1; give ward 1; give barrier 1; give fish 1; wait 1; bar fish 6');
  assert.equal(w.bag.bar.filter(Boolean).length, 6, 'the bar is full');
  assert.deepEqual(refused('bar stew 1'), ['bar:items']);
  play(w, 'give stew 1');
  assert.deepEqual(refused('bar stew 1'), ['bar:full'], 'the staff keeps its slot when the bar is full');
  assert.equal(w.bag.bar[0], 'staff');
}

// ---- the bag screen: an item is dragged onto a slot, moved along the bar, and dragged off it
{
  const w = fresh('give bread 2; give herb 3; give potion-blue 1');
  const asked: Act[] = [];
  const bag = new BagOverlay(w, a => { asked.push(a); });
  const mid = (r: { x: number; y: number; w: number; h: number }): { x: number; y: number } => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
  const packSlot = (id: string): { x: number; y: number } => mid(bag.slot(bagStacks(w).findIndex(s => s.row.id === id)));
  const drag = (from: { x: number; y: number }, to: { x: number; y: number }): void => {
    bag.update({ ...NO_UI, tap: from, point: from });
    bag.update({ ...NO_UI, point: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 } });
    assert.ok(bag.dragged(), 'it is in the air');
    bag.update({ ...NO_UI, drop: to });
    assert.equal(bag.dragged(), null);
  };
  const last = (): Act | undefined => asked.splice(0).pop();
  drag(packSlot('bread'), mid(bag.barSlot(3)));
  assert.deepEqual(last(), { kind: 'bar', item: 'bread', slot: 3 }, 'dropped on a hotbar slot, it is put there');
  play(w, 'bar bread 4');
  drag(mid(bag.barSlot(3)), mid(bag.barSlot(1)));
  assert.deepEqual(last(), { kind: 'bar', item: 'bread', slot: 1 }, 'dragged along the bar, it moves');
  drag(mid(bag.barSlot(3)), packSlot('herb'));
  assert.deepEqual(last(), { kind: 'bar', item: 'bread' }, 'dragged off the bar, it comes off');
  drag(mid(bag.barSlot(0)), packSlot('herb'));
  assert.equal(last(), undefined, 'the staff cannot be dragged off the bar');
  drag(packSlot('herb'), mid(bag.barSlot(2)));
  assert.equal(last(), undefined, 'a herb cannot be held, so it drops back');
  drag(packSlot('potion-blue'), mid(bag.quickSlot(1)));
  assert.deepEqual(last(), { kind: 'quick', slot: 1, item: 'potion-blue' }, 'food and potions drop on a quick slot');
  drag(packSlot('staff'), mid(bag.quickSlot(0)));
  assert.equal(last(), undefined, 'the staff does not');
  // a press that does not move only chooses; a tap on an empty slot puts the chosen item there; and the slots' keys do the same
  const at = packSlot('potion-blue');
  bag.update({ ...NO_UI, tap: at, point: at });
  bag.update({ ...NO_UI, drop: at });
  assert.deepEqual([last(), must(bagStacks(w)[bag.selected], 'bagStacks(w)[bag.selected]').row.id], [undefined, 'potion-blue']);
  bag.update({ ...NO_UI, tap: mid(bag.barSlot(4)) });
  assert.deepEqual(last(), { kind: 'bar', item: 'potion-blue', slot: 4 });
  bag.update({ ...NO_UI, tap: mid(bag.barSlot(3)) });
  assert.deepEqual([last(), must(bagStacks(w)[bag.selected], 'bagStacks(w)[bag.selected]').row.id], [undefined, 'bread'], 'a tap on a filled slot chooses what is in it');
  bag.update({ ...NO_UI, slot: 5 });
  assert.deepEqual(last(), { kind: 'bar', item: 'bread', slot: 5 }, 'a number key puts the chosen item in its slot');
  bag.update({ ...NO_UI, quick: 0 });
  assert.deepEqual(last(), { kind: 'quick', slot: 0, item: 'bread' });
  assert.equal(bag.update({ ...NO_UI, confirm: true }), 'close');
  assert.deepEqual(last(), { kind: 'use', item: 'bread' });
}

console.log('tower ok');
