// The bag, the hotbar, the store, the bench, eating and drinking.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { WALKER_FEET } from '../../src/game/actors';
import { canStand } from '../../src/game/area';
import { areaOf } from '../../src/game/areas';
import { town } from '../../src/game/areas/town';
import { addItem, BAR_SLOTS, countItem, holdingStaff, newBag, removeItem } from '../../src/game/bag';
import { canHold } from '../../src/game/hotbar';
import { ITEMS, itemRow } from '../../src/game/data/items';
import { recipeRow, RECIPES } from '../../src/game/data/recipes';
import { repairRow } from '../../src/game/data/repairs';
import { BENCH_USE, canBrew } from '../../src/game/alchemy';
import { QUICK_SLOTS } from '../../src/game/consume';
import { stock, STORE_USE, storeOpen } from '../../src/game/store';
import { gameMinutes, STEP_HZ } from '../../src/game/clock';
import { eventsOf } from '../../src/game/events';
import { IDLE, type Act, type Intent } from '../../src/game/intent';
import { USE_WALK, WALK_SPEED } from '../../src/game/mage';
import { newWorld, stepWorld } from '../../src/game/world';
import { must } from '../../src/must';
import { axis, check, seed, session } from './kit';

check('the bag never holds less than nothing and keeps count',
  fc.array(fc.tuple(fc.boolean(), fc.constantFrom('herb', 'ore', 'bread'), fc.integer({ min: -2, max: 9 })), { maxLength: 60 }), ops => {
    const bag = newBag(), model: Record<string, number> = {};
    for (const [add, item, n] of ops) {
      if (add) { addItem(bag, item, n); if (n > 0) model[item] = (model[item] ?? 0) + n; }
      else {
        const ok = removeItem(bag, item, n);
        assert.equal(ok, n > 0 && (model[item] ?? 0) >= n);
        if (ok) model[item] = must(model[item], 'model[item]') - n;
      }
      for (const k of ['herb', 'ore', 'bread']) assert.equal(countItem(bag, k), model[k] ?? 0);
      assert.ok(Object.values(bag.items).every(c => c > 0), 'no empty stacks are kept');
    }
  });

const anyItem = fc.constantFrom(...ITEMS.map(i => i.id), 'nothing');
const towerAct: fc.Arbitrary<Act> = fc.oneof(
  fc.record({ kind: fc.constant('buy' as const), item: anyItem }),
  fc.record({ kind: fc.constant('sell' as const), item: anyItem }),
  fc.record({ kind: fc.constant('repair' as const), repair: fc.constantFrom('bench', 'roof') }),
  fc.record({ kind: fc.constant('brew' as const), recipe: fc.constantFrom(...RECIPES.map(r => r.id), 'soup') }),
  fc.record({ kind: fc.constant('collect' as const) }),
  fc.record({ kind: fc.constant('use' as const), item: anyItem }),
  fc.record({ kind: fc.constant('quick' as const), slot: fc.integer({ min: -1, max: 2 }), item: anyItem }),
);
const towerOp = fc.oneof(
  fc.record({ kind: fc.constant('act' as const), act: towerAct }),
  fc.record({ kind: fc.constant('press' as const), quick: fc.constantFrom(0, 1), dodge: fc.boolean(), interact: fc.boolean() }),
  fc.record({ kind: fc.constant('walk' as const), x: axis, y: axis, steps: fc.integer({ min: 1, max: 50 }) }),
  fc.record({ kind: fc.constant('pass' as const), minutes: fc.integer({ min: 0, max: 400 }) }),
  fc.record({ kind: fc.constant('go' as const), to: fc.constantFrom('stall', 'bench') }),
  fc.record({ kind: fc.constant('hurt' as const), hp: fc.integer({ min: 1, max: 100 }), mana: fc.integer({ min: 0, max: 100 }) }),
);

check('the hotbar follows the bag: six slots, no item twice, none that has run out, the staff and defenses always on it, and no rune or cast without the staff in hand',
  fc.tuple(seed, session, fc.array(fc.tuple(fc.constantFrom(...ITEMS.map(i => i.id)), fc.boolean()), { maxLength: 8 })), ([s, steps, gifts]) => {
    const w = newWorld(s);
    steps.forEach((intent, n) => {
      // now and then something turns up in the pack, and it is put on the bar or taken off, or put in a slot of its own choosing
      const gift = n % 9 === 0 ? gifts[n / 9] : undefined;
      if (gift) addItem(w.bag, gift[0], 2);
      const staff = holdingStaff(w), spot = Math.floor(n / 9) % BAR_SLOTS;
      const inHand = w.bag.bar[w.bag.held], placing = !!gift && !gift[1];
      const events = stepWorld(w, { ...intent, ...(gift ? { act: { kind: 'bar', item: gift[0], ...(placing ? { slot: (s + n) % (BAR_SLOTS + 1) } : {}) } } : n % 31 === 30 ? { hold: spot } : {}) });
      // putting an item in a slot never takes the staff or a defense out of his hand
      if (placing && inHand && (itemRow(inHand)?.hold === 'staff' || itemRow(inHand)?.hold === 'place') && countItem(w.bag, inHand) > 0 && !eventsOf(events, 'held').length) assert.equal(w.bag.bar[w.bag.held], inHand, 'his hand stays on what it held');
      const bar = w.bag.bar, on = bar.filter((id): id is string => id !== null);
      assert.equal(bar.length, BAR_SLOTS);
      assert.ok(Number.isInteger(w.bag.held) && w.bag.held >= 0 && w.bag.held < BAR_SLOTS);
      assert.equal(new Set(on).size, on.length, 'no item is on the bar twice');
      for (const id of on) assert.ok(countItem(w.bag, id) > 0 && canHold(itemRow(id)), `${id} is on the bar`);
      for (const row of ITEMS) if ((row.hold === 'staff' || row.hold === 'place') && countItem(w.bag, row.id) > 0) assert.ok(on.includes(row.id), `${row.id} is owned and so on the bar`);
      if (!staff) {
        assert.equal(eventsOf(events, 'rune-pressed').length, 0, 'no rune without the staff in hand');
        assert.equal(eventsOf(events, 'cast-start').filter(e => e.actor === w.mage.id).length, 0, 'no cast without the staff in hand');
        assert.equal(eventsOf(events, 'spell-fizzled').length, 0);
      }
    });
    assert.deepEqual(JSON.parse(JSON.stringify(w)), w, 'and it all saves');
  });

check('trading, mending, brewing and eating never make or lose anything: gold and the bag move only as the events say',
  fc.tuple(seed, fc.integer({ min: 0, max: 200 }), fc.array(towerOp, { maxLength: 60 })), ([s, gold, ops]) => {
    const w = newWorld(s);
    w.monsters.calm = true;
    w.progress.gold = gold;
    for (const i of ITEMS) if (s % 3 !== 0 || i.buy === null) addItem(w.bag, i.id, (s >> 3) % 5);
    let brewing: string | null = null, readySaid = false;
    const stepChecked = (intent: Intent): void => {
      const gold0 = w.progress.gold, bag0 = { ...w.bag.items }, hp0 = w.mage.hp, pos0 = { x: w.mage.x, y: w.mage.y }, state0 = w.mage.state, area0 = w.mage.area;
      const events = stepWorld(w, intent);
      // gold: in from sales, out for purchases and the repair, and nothing else
      let dGold = 0;
      const dBag: Record<string, number> = {};
      const bag = (item: string, n: number): void => { dBag[item] = (dBag[item] ?? 0) + n; };
      for (const e of events) {
        if (e.type === 'bought') { dGold -= e.gold; bag(e.item, 1); assert.equal(e.gold, stock(w).find(g => g.row.id === e.item && !g.from)?.price); assert.ok(storeOpen(w)); }
        if (e.type === 'sold') { dGold += e.gold; bag(e.item, -1); assert.equal(e.gold, must(itemRow(e.item), 'itemRow(e.item)').sell); }
        if (e.type === 'repaired') { const r = must(repairRow(e.repair), 'repairRow(e.repair)'); dGold -= r.gold; for (const i of r.items) bag(i.item, -i.count); }
        if (e.type === 'brew-started') {
          assert.equal(brewing, null, 'one brew at a time');
          assert.ok(canBrew(w), 'no brewing on a broken bench');
          brewing = e.recipe; readySaid = false;
          for (const i of must(recipeRow(e.recipe), 'recipeRow(e.recipe)').ingredients) bag(i.item, -i.count);
          assert.equal(e.readyAt, gameMinutes(w) + must(recipeRow(e.recipe), 'recipeRow(e.recipe)').brewMinutes);
        }
        if (e.type === 'brew-ready') { assert.equal(e.recipe, brewing); assert.ok(!readySaid, 'said once'); readySaid = true; assert.ok(gameMinutes(w) >= must(w.tower.brew, 'w.tower.brew').readyAt); }
        if (e.type === 'brew-collected') { assert.equal(e.recipe, brewing); assert.ok(readySaid, 'nothing is taken before it is ready'); bag(e.item, 1); assert.equal(e.item, must(recipeRow(e.recipe), 'recipeRow(e.recipe)').makes); brewing = null; }
        if (e.type === 'item-used') { bag(e.item, -1); assert.ok(must(itemRow(e.item), 'itemRow(e.item)').use); }
      }
      assert.equal(w.progress.gold, gold0 + dGold, 'gold moved without an event');
      assert.ok(w.progress.gold >= 0);
      for (const i of ITEMS) assert.equal(countItem(w.bag, i.id), (bag0[i.id] ?? 0) + (dBag[i.id] ?? 0), `${i.id} moved without an event`);
      assert.ok(Object.values(w.bag.items).every(c => c > 0));
      assert.equal(w.tower.brew?.recipe ?? null, brewing);
      if (w.tower.brew) assert.equal(w.tower.brew.ready, readySaid);
      // the bars: nothing eaten is wasted past the top, and nothing here hurts him
      assert.ok(w.mage.hp >= hp0 && w.mage.hp <= w.mage.maxHp && w.mage.mana >= 0 && w.mage.mana <= w.mage.maxMana);
      // eating: he is in the middle of exactly one thing he still has, and only ambles
      assert.equal(w.mage.state === 'use', w.mage.using !== null);
      if (w.mage.using) assert.ok(countItem(w.bag, w.mage.using) > 0, 'he is eating something he has');
      if (state0 === 'use' && w.mage.state === 'use' && w.mage.area === area0) {
        assert.ok(Math.hypot(w.mage.x - pos0.x, w.mage.y - pos0.y) <= WALK_SPEED * USE_WALK / STEP_HZ + 1e-9, 'no faster than an amble while eating');
      }
      assert.ok(w.tower.quick.length === QUICK_SLOTS && w.tower.quick.every(q => q === null || !!itemRow(q)?.use));
      assert.ok(w.tower.quick[0] === null || w.tower.quick[0] !== w.tower.quick[1], 'the two slots never hold the same thing');
    };
    for (const op of ops) {
      if (op.kind === 'act') stepChecked({ ...IDLE, act: op.act });
      else if (op.kind === 'press') stepChecked({ ...IDLE, quick: op.quick, dodge: op.dodge, interact: op.interact });
      else if (op.kind === 'walk') for (let i = 0; i < op.steps; i++) stepChecked({ ...IDLE, x: op.x, y: op.y });
      else if (op.kind === 'pass') { w.time.minutes += op.minutes; while (w.time.minutes >= 24 * 60) { w.time.minutes -= 24 * 60; w.time.day++; } stepChecked(IDLE); }
      else if (op.kind === 'hurt') { w.mage.hp = Math.min(w.mage.maxHp, op.hp); w.mage.mana = Math.min(w.mage.maxMana, op.mana); }
      else {
        const [area, use] = op.to === 'stall' ? ['town', STORE_USE] : ['tower', BENCH_USE];
        const p = must(areaOf(area).props.find(q => q.use === use), 'AREAS[area].props.find(q => q.use === use)');
        if (w.mage.state === 'use') continue;
        w.mage.area = area; w.mage.x = p.x; w.mage.y = p.y + 12; w.mage.vx = w.mage.vy = 0; w.mage.dir = 'north';
        assert.ok(canStand(areaOf(area), w.mage.x, w.mage.y, WALKER_FEET), `he can stand at the ${op.to}`);
      }
    }
    // and all of it survives a save
    assert.deepEqual(JSON.parse(JSON.stringify(w)), w);
  });

check('buying and selling back never turns a profit', fc.tuple(fc.integer({ min: 0, max: 300 }), fc.array(fc.tuple(fc.boolean(), fc.constantFrom(...stock(newWorld(1)).map(g => g.row.id))), { maxLength: 80 })), ([gold, trades]) => {
  const w = newWorld(1);
  w.monsters.calm = true;
  const stall = must(town.props.find(p => p.use === STORE_USE), 'town.props.find(p => p.use === STORE_USE)');
  w.mage.x = stall.x; w.mage.y = stall.y + 12; w.mage.dir = 'north';
  w.progress.gold = gold;
  for (const [buying, item] of trades) stepWorld(w, { ...IDLE, act: buying ? { kind: 'buy', item } : { kind: 'sell', item } });
  const worth = w.progress.gold + stock(w).reduce((n, g) => n + countItem(w.bag, g.row.id) * g.price, 0);
  assert.ok(w.progress.gold <= gold && worth <= gold, `${gold} gold became ${w.progress.gold} and goods worth ${worth}`);
});
