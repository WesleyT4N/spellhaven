// Tower upgrades: the table, ordering one at the smith's book, the night it takes, what each gives, what shows on
// the tower and in its room, a save, and the order screen.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { canStand } from '../src/game/area';
import { AREAS, areaOf } from '../src/game/areas';
import { WORKSHOP } from '../src/game/areas/floors';
import { countItem } from '../src/game/bag';
import { ITEMS } from '../src/game/data/items';
import { RECIPES } from '../src/game/data/recipes';
import { UPGRADE, UPGRADES, upgradeRow } from '../src/game/data/upgrades';
import { eventsOf, type GameEvent } from '../src/game/events';
import { MAGE_HP, MAGE_MANA, MANA_REGEN_STEPS } from '../src/game/mage';
import { loadSave, saveText } from '../src/game/save';
import { brewTime, gatherBonus, hasUpgrade, ORDERS_USE, ordersOpen, regenSteps, smithGone } from '../src/game/upgrades';
import { STORMGLASS } from '../src/game/weather';
import { newWorld, type World } from '../src/game/world';
import { stateIn } from '../src/game/here';
import { NO_UI } from '../src/scenes/controls';
import { OrdersOverlay } from '../src/scenes/overlays/orders';
import { useHint } from '../src/game/useHint';
import { liesFlat } from '../src/scenes/shapes';
import { must } from '../src/must';
import { obj, parseObj } from './helpers/json';

const AT_BOOK = 'calm; tp 33.7 10.9; face n';
const refusals = (events: GameEvent[]): string[] => eventsOf(events, 'act-refused').map(e => `${e.act}:${e.reason}`);
const fresh = (script = ''): World => { const w = newWorld(4); play(w, `${AT_BOOK}; ${script}`); return w; };
const pay = (id: string): string => { const r = must(upgradeRow(id), 'upgradeRow(id)'); return `gold ${r.gold}; ${r.items.map(i => `give ${i.item} ${i.count}`).join('; ')}`; };

// ---- the table: a mix of both kinds, each paid for in gold and materials, each with a look inside and outside
assert.ok(UPGRADES.length >= 4 && new Set(UPGRADES.map(u => u.id)).size === UPGRADES.length);
assert.ok(UPGRADES.some(u => u.kind === 'mage') && UPGRADES.some(u => u.kind === 'tools'), 'a mix of a stronger mage and better tools');
for (const u of UPGRADES) {
  assert.ok(u.gold > 0 && u.items.length > 0, `${u.id} costs gold and materials`);
  for (const i of u.items) assert.ok(ITEMS.some(x => x.id === i.item) && i.count > 0, `${u.id}: ${i.item} is an item`);
  assert.ok(u.name.length <= 16 && u.about.length <= 80, `${u.id}: its words fit the order book`);
  // every one changes the tower inside and out (the workshop's stand in the home for now, since it has no room yet). The stormglass stands on the top floor, and is the only one that blocks the ground
  for (const area of [!u.floor || u.floor === WORKSHOP ? 'tower' : u.floor, 'hill']) {
    const looks = areaOf(area).props.filter(p => p.upgrade === u.id);
    assert.equal(looks.length, 1, `${u.id} changes the look of the ${area}`);
    if (u.id !== STORMGLASS || area === 'hill') assert.ok(!must(looks[0], 'looks[0]').solid && !must(looks[0], 'looks[0]').use, `${u.id}: its look blocks nothing`);
  }
}
for (const area of Object.values(AREAS)) for (const p of area.props) if (p.upgrade) assert.ok(upgradeRow(p.upgrade), `${p.id} belongs to a real upgrade`);
// what stands on the tower itself or lies on the floor throws no shadow of its own
for (const p of areaOf('hill').props) if (p.upgrade && ['crystal', 'pot', 'door'].includes(p.upgrade)) assert.ok(liesFlat(p.sprite));
// the book is at the smithy and can be walked up to
{
  const book = must(areaOf('town').props.find(p => p.use === ORDERS_USE), 'AREAS.town.props.find(p => p.use === ORDERS_USE)');
  assert.ok(book && canStand(areaOf('town'), book.x, book.y + 14, { halfW: 9, halfD: 4 }));
}

// ---- ordering: paid at once, one at a time, built by the next morning
{
  const w = fresh();
  assert.deepEqual(w.tower.upgrades, { built: [], order: null });
  assert.deepEqual(refusals(play(w, 'order nothing')), ['order:unknown']);
  assert.deepEqual(refusals(play(w, 'order crystal')), ['order:gold']);
  play(w, 'gold 500');
  assert.deepEqual(refusals(play(w, 'order crystal')), ['order:items']);
  assert.deepEqual(refusals(play(w, 'order still')), ['order:locked'], 'the still wants the bench mended first');
  play(w, 'give ore 2; tp 20 16');
  assert.deepEqual(refusals(play(w, 'order crystal')), ['order:far']);
  play(w, AT_BOOK);
  const gold = w.progress.gold;
  const ordered = play(w, 'order crystal');
  assert.deepEqual(eventsOf(ordered, 'upgrade-ordered').map(e => [e.upgrade, e.gold]), [['crystal', 80]]);
  assert.equal(w.progress.gold, gold - 80);
  assert.equal(countItem(w.bag, 'ore'), 0);
  assert.deepEqual(w.tower.upgrades.order, { id: 'crystal', day: w.time.day });
  assert.ok(!hasUpgrade(w, 'crystal') && w.mage.maxMana === MAGE_MANA, 'not his until it is built');
  play(w, `${pay('pot')}`);
  assert.deepEqual(refusals(play(w, 'order pot')), ['order:busy'], 'one order at a time');
  assert.deepEqual(eventsOf(play(w, 'wait 200'), 'upgrade-built'), [], 'nothing is built the same day');
  // the order rides through a save
  const back = must(loadSave(saveText(w)), 'loadSave(saveText(w))');
  assert.deepEqual(back.tower.upgrades, w.tower.upgrades);
  const morning = play(w, 'day 1; wait 1');
  assert.deepEqual(eventsOf(morning, 'upgrade-built').map(e => e.upgrade), ['crystal']);
  assert.ok(hasUpgrade(w, 'crystal') && w.tower.upgrades.order === null);
  assert.equal(w.mage.maxMana, MAGE_MANA + UPGRADE.mana);
  assert.deepEqual(eventsOf(play(w, 'wait 5'), 'upgrade-built'), [], 'built once');
  assert.deepEqual(refusals(play(w, `${AT_BOOK}; ${pay('crystal')}; order crystal`)), ['order:done']);
  // and the next one can be ordered
  assert.equal(eventsOf(play(w, 'order pot'), 'upgrade-ordered').length, 1);
  play(w, 'day 1; wait 1');
  assert.equal(w.mage.maxHp, MAGE_HP + UPGRADE.hp);
  assert.equal(w.mage.hp, w.mage.maxHp);
  assert.deepEqual(w.tower.upgrades.built, ['crystal', 'pot']);
  // sleeping fills the bigger bars
  const kept = must(loadSave(saveText(w)), 'loadSave(saveText(w))');
  assert.equal(kept.mage.maxMana, MAGE_MANA + UPGRADE.mana);
  assert.deepEqual(JSON.parse(JSON.stringify(w.tower)), w.tower);
}
// she takes no orders in the evening, and none once she is gone
{
  const w = fresh(`${pay('pot')}`);
  assert.equal(useHint(w), 'orders', 'on touch the big button offers the order book');
  assert.ok(!smithGone(w));
  play(w, 'clock 19:00');
  assert.ok(!ordersOpen(w));
  assert.deepEqual(refusals(play(w, 'order pot')), ['order:closed']);
  play(w, 'clock 9:00');
  must(stateIn(w, 'town').actors.find(a => a.id === 'isolde'), "stateIn(w, 'town').actors.find(a => a.id === 'isolde')").hp = 0;
  play(w, 'wait 2');
  assert.deepEqual(refusals(play(w, 'order pot')), ['order:closed']);
}
// a save from before the upgrades gets an empty slot
{
  const save = parseObj(saveText(newWorld(2)));
  delete obj(save, 'world.tower').upgrades;
  assert.deepEqual(must(loadSave(JSON.stringify(save)), 'loadSave(JSON.stringify(save))').tower.upgrades, { built: [], order: null });
}

// ---- what each one gives
{
  const w = fresh();
  assert.equal(regenSteps(w, MANA_REGEN_STEPS), MANA_REGEN_STEPS);
  assert.equal(brewTime(w, 180), 180);
  assert.equal(gatherBonus(w), 0);
  play(w, 'upgrade door; wait 1; upgrade still; wait 1; upgrade rack; wait 1');
  assert.deepEqual(w.tower.upgrades.built, ['door', 'still', 'rack']);
  assert.equal(regenSteps(w, MANA_REGEN_STEPS), UPGRADE.regenSteps);
  assert.ok(UPGRADE.regenSteps < MANA_REGEN_STEPS);
  assert.equal(brewTime(w, 180), 90);
  assert.equal(gatherBonus(w), 1);
  // mana really does come back faster
  w.mage.mana = 0; w.mage.regen = 0;
  play(w, `wait ${UPGRADE.regenSteps * 10}`);
  assert.equal(w.mage.mana, 10);
  // a brew really is quicker
  const recipe = must(RECIPES[0], 'RECIPES[0]');
  play(w, `area tower; tp 3.125 3.3; face n; gold 100; ${recipe.ingredients.map(i => `give ${i.item} ${i.count}`).join('; ')}; give herb 3; give shroom 2; repair; brew ${recipe.id}`);
  assert.equal(must(w.tower.brew, 'w.tower.brew').readyAt - must(w.tower.brew, 'w.tower.brew').startedAt, Math.ceil(recipe.brewMinutes * UPGRADE.brew));
  // and a gathering spot gives one more
  const plain = newWorld(9), racked = newWorld(9);
  const pick = (x: World): number => eventsOf(play(x, 'calm; area forest; tp 7 10.5; face n; interact; wait 2'), 'gathered').reduce((n, e) => n + e.count, 0);
  play(racked, 'upgrade rack; wait 1');
  const a = pick(plain), b = pick(racked);
  assert.ok(a > 0, 'the spot was picked');
  assert.equal(b, a + 1, 'one more from the same spot with the same luck');
}

// ---- the order book's screen only asks
{
  const w = fresh(`${pay('pot')}`);
  const asked: unknown[] = [];
  const o = new OrdersOverlay(w, a => asked.push(a));
  o.update({ ...NO_UI, confirm: true });
  assert.deepEqual(asked, [{ kind: 'order', upgrade: must(UPGRADES[0], 'UPGRADES[0]').id }]);
  o.update({ ...NO_UI, down: true });
  o.update({ ...NO_UI, confirm: true });
  assert.deepEqual(asked[1], { kind: 'order', upgrade: must(UPGRADES[1], 'UPGRADES[1]').id });
  o.onEvents([{ type: 'act-refused', act: 'order', reason: 'gold' }]);
  assert.match(o.message, /gold/);
  assert.equal(o.update({ ...NO_UI, cancel: true }), 'close');
}

console.log('upgrades ok');
