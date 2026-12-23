// Raising the tower: a new game's is a ruin inside and out, each floor takes its materials and its jobs, the four rune
// stones wake and have to burn at once, a layer comes up and stays, each floor opens what stands on it, boss hearts and
// deepstone, the plans, the light on the spire and the stones charged for the shield over the inn, saves from before, and that a plain World has none of it.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { canStand } from '../src/game/area';
import { areaOf } from '../src/game/areas';
import { benchAt, floorOpen, FLOORS, floorsUp, HOME_FLOOR, roofShift, SPIRE_DOWN } from '../src/game/areas/floors';
import { FOOT_OF_STAIRS } from '../src/game/areas/room';
import { WORK_LANDING, WORKBENCH, WORKSHOP } from '../src/game/areas/workshop';
import { BENCH_USE } from '../src/game/alchemy';
import { RECIPES } from '../src/game/data/recipes';
import { objective } from '../src/game/story';
import { hill } from '../src/game/areas/hill';
import { TOWER_TOP } from '../src/game/areas/towerTop';
import { countItem } from '../src/game/bag';
import { spill } from '../src/game/drops';
import { ITEMS } from '../src/game/data/items';
import { MONSTERS } from '../src/game/data/monsters';
import { eventsOf, type GameEvent } from '../src/game/events';
import { areaIn } from '../src/game/here';
import { IDLE } from '../src/game/intent';
import { loadSave, saveText } from '../src/game/save';
import { newGame, newWorld, WORLD_VERSION, type World } from '../src/game/world';
import { orderBlock } from '../src/game/upgrades';
import { upgradeRow } from '../src/game/data/upgrades';
import { featuresAfter } from '../src/features/rules';
import { soundsForEvents } from '../src/scenes/sound';
import { NO_UI } from '../src/scenes/controls';
import { patchOf } from '../src/features/growing/rules/grown';
import { PlansOverlay } from '../src/features/raising/look/plans';
import { RaisingView } from '../src/features/raising/look/view';
import { ParticleFx } from '../src/scenes/particleFx';
import { canStock, needs } from '../src/features/raising/rules/needs';
import { line } from '../src/game/script';
import { asks, awake, isLit, lightLeft, lightReady, nextFloor } from '../src/features/raising/rules/reading';
import { stoneAt, stoneId } from '../src/features/raising/rules/stands';
import { ASKS, DEEPSTONE, FLOOR_ROWS, HEART, LIT_STEPS, PLANS_USE, RUBBLE, SEAL_MENDED, STONES, type Element } from '../src/features/raising/rules/tables';
import { must } from '../src/must';
import { obj, parseObj } from './helpers/json';
import { UPGRADES } from '../src/game/data/upgrades';
import { DEFENSE, innShield, shieldAhead, shieldHealth } from '../src/game/defense';
import { echoKey } from '../src/features/trail/rules/echoes';

const AT_PLANS = 'area hill; tp 12.25 12.6; face n';
/** A tower at some stage, with the hill's fallen rubble cleared and the mage on the hill. */
const raising = (script = ''): World => { const w = newWorld(3); play(w, `grow; ruin; calm; unwild fallen; area hill; ${script}`); return w; };
/** What the rules say when a spell of an element lands on a stone. */
function land(w: World, stone: number, tag: Element, times = 1): GameEvent[] {
  const events: GameEvent[] = Array.from({ length: times }, () => ({ type: 'effect-landed', effect: { tag, damage: 1 }, source: 'mage', target: { kind: 'prop', id: stoneId(stone) }, x: 0, y: 0 }));
  featuresAfter(w, IDLE, events);
  return events.slice(times);
}
const types = (es: readonly GameEvent[]): string[] => es.map(e => e.type);
/** Light every stone with what it asks for. */
const lightAll = (w: World): GameEvent[] => STONES.flatMap((_, i) => land(w, i, asks(w, i)));
const goods = (floor: number): string => must(FLOOR_ROWS[floor], 'a floor').items.map(i => `give ${i.item} ${i.count}`).join('; ');

// ---- the tables hang together
assert.deepEqual(FLOOR_ROWS.map(f => f.id), [...FLOORS]);
for (const f of FLOOR_ROWS) for (const i of f.items) assert.ok(ITEMS.some(x => x.id === i.item), `${i.item} is an item`);
assert.equal(ASKS.length, FLOOR_ROWS.reduce((n, f) => n + f.layers, 0), 'every layer has its own way round');
ASKS.forEach((row, n) => {
  assert.equal(new Set(row).size, 4, `layer ${n} asks for all four elements`);
  const before = ASKS[n - 1];
  if (before) row.forEach((el, i) => assert.notEqual(el, before[i], `stone ${i} asks for something new on layer ${n}`));
});
// a raid's leader drops its heart every time, and deep rock is only in the deep of the mine
for (const id of [HEART, DEEPSTONE]) assert.ok(ITEMS.some(i => i.id === id));
const leaders = MONSTERS.filter(m => m.drops.some(d => d.item === HEART));
assert.ok(leaders.length >= 2 && leaders.every(m => m.drops.some(d => d.item === HEART && d.chance === 1)));

// ---- a plain World's tower is whole, and nothing stands round it
{
  const w = newWorld(1);
  assert.equal(nextFloor(w), null);
  assert.equal(floorsUp(w), 2, 'all but the top floor, which its five upgrades still open there');
  assert.equal(areaIn(w, 'hill').props.some(p => p.id === stoneId(0)), false);
  assert.deepEqual(land(w, 0, 'earth'), []);
}

// ---- a new game's is a ruin inside too: the bed and the bench, and no stairs, fire or bookshelf
{
  const w = newGame(1), room = areaIn(w, 'tower'), whole = areaOf('tower');
  assert.deepEqual([w.floors.ruined, w.floors.up, floorOpen(w, HOME_FLOOR)], [true, 0, false]);
  const has = (id: string): boolean => room.props.some(p => p.id === id);
  assert.ok(has('bed') && has('bench') && !has('fireplace') && !has('stairs-up'));
  assert.equal(room, areaIn(w, 'tower'), 'the same ruin is the same Area');
  // he can get from his bed to the door and the bench whatever has come down
  for (const e of whole.exits.filter(x => !x.floor)) assert.ok(canStand(room, (e.x0 + e.x1) / 2, e.y0 - 6, w.mage.feet), 'the door is clear');
  assert.ok(canStand(room, w.mage.x, w.mage.y, w.mage.feet) || w.mage.area !== 'tower');
  // every order waits for a floor
  for (const id of ['pot', 'crystal', 'still', 'stormglass']) { w.progress.gold = 999; assert.equal(orderBlock(w, must(upgradeRow(id), id)), 'locked'); }
}

// ---- the stones and the plans stand clear of everything on the hill, finished or wild
for (const script of ['floors 1', 'floors 1; unwild']) {
  const w = raising(script), a = areaIn(w, 'hill');
  const mine = a.props.filter(p => p.id === 'plans' || p.id.startsWith('tower-stone-'));
  assert.equal(mine.length, STONES.length + 1);
  for (const p of mine) {
    const s = must(p.solid, 'its solid');
    for (const q of hill.props) if (q.solid && !q.upgrade) {
      const apart = Math.abs(p.x - q.x) >= s.halfW + q.solid.halfW || p.y + s.down <= q.y - q.solid.up || q.y + q.solid.down <= p.y - s.up;
      assert.ok(apart, `${p.id} stands clear of ${q.id}`);
    }
    for (const [dx, dy] of [[0, 16], [0, -26], [34, 0], [-34, 0]] as const) assert.ok(canStand(a, p.x + dx, p.y + dy, w.mage.feet), `there is room to walk round ${p.id}`);
    assert.ok(!hill.exits.some(e => p.x > e.x0 - 20 && p.x < e.x1 + 20 && p.y > e.y0 - 20 && p.y < e.y1 + 20));
  }
}

// ---- the home: its stones sleep until the rubble is cleared, then want all four elements at once
{
  const w = newWorld(3);
  play(w, 'grow; ruin; calm; area hill');
  assert.equal(awake(w), false);
  assert.deepEqual(land(w, 0, asks(w, 0)), [], 'a sleeping stone does nothing');
  assert.match(must(areaIn(w, 'hill').props.find(p => p.id === stoneId(0)), 'a stone').sprite, /tower-stone\.png$/);
  // the real spell on the real rubble wakes them
  w.town.cleared = [];
  const cleared: GameEvent[] = [{ type: 'effect-landed', effect: { tag: 'earth', damage: 1 }, source: 'mage', target: { kind: 'prop', id: must(areaIn(w, 'hill').props.find(p => patchOf(p.id) === RUBBLE), 'the rubble').id }, x: 0, y: 0 }];
  featuresAfter(w, IDLE, cleared);
  assert.ok(types(cleared).includes('stones-woke'), types(cleared).join());
  assert.ok(awake(w));
  // the wrong element does nothing, the right one lights it, once however often it lands
  const [first, second] = [asks(w, 0), asks(w, 1)];
  assert.deepEqual(land(w, 0, second), []);
  const lit = land(w, 0, first, 3);
  assert.deepEqual(eventsOf(lit, 'stone-lit').map(e => [e.stone, e.element, e.lit]), [[0, first, 1]]);
  assert.ok(soundsForEvents(lit).length > 0, 'it is heard');
  assert.ok(isLit(w, 0) && lightLeft(w, 0) === 1);
  assert.match(must(areaIn(w, 'hill').props.find(p => p.id === stoneId(0)), 'a stone').sprite, new RegExp(`${first}-lit\\.png$`));
  // it goes out by itself, and is lit again
  const out = play(w, `wait ${LIT_STEPS + 1}`);
  assert.deepEqual(eventsOf(out, 'stone-out').map(e => e.stone), [0]);
  assert.ok(!isLit(w, 0) && w.floors.up === 0);
  // a spell on one that burns keeps it burning
  land(w, 0, first); play(w, 'wait 300'); land(w, 0, first);
  assert.equal(lightLeft(w, 0), 1);
  const up = lightAll(w);
  assert.deepEqual(eventsOf(up, 'floor-raised').map(e => e.floor), [HOME_FLOOR]);
  assert.ok(floorOpen(w, HOME_FLOOR) && !floorOpen(w, WORKSHOP));
  assert.ok(areaIn(w, 'tower').props.some(p => p.id === 'fireplace'), 'the room is a home again');
  assert.equal(orderBlock(w, must(upgradeRow('pot'), 'pot')), 'gold', 'and the pot can be ordered');
  assert.equal(orderBlock(w, must(upgradeRow('stormglass'), 'stormglass')), 'locked');
  assert.equal(awake(w), false, 'the workshop has to be earned first');
}

// ---- the real spells do it too, one after the other round the tower, well inside a stone's burning
{
  const w = raising();
  const at = (i: number): string => { const p = stoneAt(i); return `tp ${p.x / 32} ${(p.y + 32) / 32}; face n`; };
  const rune = { fire: 1, water: 2, earth: 3, wind: 4 } as const;
  const events = STONES.flatMap((_, i) => play(w, `${at(i)}; mana 99; clear; rune ${rune[asks(w, i)]}; shape bolt; cast; wait 70`));
  assert.equal(eventsOf(events, 'stone-lit').length, 4);
  assert.equal(eventsOf(events, 'floor-raised').length, 1);
}

// ---- the workshop: materials and jobs, given at the plans, and only there
{
  const w = raising('floors 1');
  assert.deepEqual(needs(w).map(n => n.have), [0, 0, 0, 0]);
  const refused = (script: string): string[] => eventsOf(play(w, script), 'act-refused').map(e => `${e.act}:${e.reason}`);
  assert.deepEqual(refused(`${AT_PLANS}; ${goods(1)}; stock`), ['stock:items'], 'the jobs are missing');
  play(w, `helped ${must(FLOOR_ROWS[1], 'the workshop').jobs}`);
  assert.ok(canStock(w));
  assert.deepEqual(refused('tp 20 15; stock'), ['stock:far']);
  // a finished request is a job
  const jobs = w.floors.jobs;
  featuresAfter(w, IDLE, [{ type: 'request-done', request: 'wick-lantern', villager: 'wick', reward: {}, hearts: 0 }]);
  assert.equal(w.floors.jobs, jobs + 1);
  const given = play(w, `${AT_PLANS}; stock`);
  assert.deepEqual(types(given).filter(t => t === 'floor-stocked' || t === 'stones-woke'), ['floor-stocked', 'stones-woke']);
  assert.deepEqual(['stone', 'ore', HEART].map(i => countItem(w.bag, i)), [0, 0, 0], 'all of it is given');
  assert.deepEqual(refused(`${goods(1)}; stock`), ['stock:far'], 'the plans are gone from there: it is a stack of stone now');
  // a layer up stays up, through a save and a night, and the next asks for the elements in other places
  const before = STONES.map((_, i) => asks(w, i));
  assert.deepEqual(types(lightAll(w)).filter(t => t.endsWith('raised')), ['layer-raised']);
  assert.equal(w.floors.layers, 1);
  assert.ok(STONES.every((_, i) => !isLit(w, i) && asks(w, i) !== before[i]));
  const back = must(loadSave(saveText(w)), 'the save');
  assert.deepEqual(back.floors, w.floors);
  play(w, 'day 1; wait 1; area hill');
  assert.equal(w.floors.layers, 1);
  assert.deepEqual(types(lightAll(w)).filter(t => t.endsWith('raised')), ['layer-raised', 'floor-raised']);
  assert.ok(floorOpen(w, WORKSHOP) && !floorOpen(w, TOWER_TOP));
  assert.ok(areaIn(w, HOME_FLOOR).exits.some(e => e.to === WORKSHOP), 'the stairs up come with it');
  // and the top floor, whose stairs come with it
  const stairs = (): boolean => areaIn(w, WORKSHOP).exits.some(e => e.to === TOWER_TOP);
  assert.ok(!stairs());
  play(w, `${AT_PLANS}; helped 14; ${goods(2)}; stock`);
  const layers = must(FLOOR_ROWS[2], 'the top floor').layers;
  for (let n = 0; n < layers; n++) lightAll(w);
  assert.ok(floorOpen(w, TOWER_TOP) && stairs());
  assert.equal(nextFloor(w), null);
  assert.deepEqual(land(w, 0, 'fire'), [], 'the stones sleep for good');
  assert.ok(!areaIn(w, 'hill').props.some(p => p.id === 'plans'));
}

// ---- the workshop: the bench goes up to it with the brew that is on it, and the story and the bot look for it there
{
  const w = raising();
  const benches = (): string[] => FLOORS.filter(f => floorOpen(w, f)).flatMap(f => areaIn(w, f).props.filter(p => p.use === BENCH_USE).map(p => `${f} ${p.id}`));
  play(w, 'floors 1; gold 100; give herb 9; give shroom 9; give honey 1; area tower; tp 3.125 3.3; face n; repair');
  const recipe = must(RECIPES.find(r => r.ingredients.every(i => countItem(w.bag, i.item) >= i.count)), 'a recipe he can brew');
  play(w, `brew ${recipe.id}`);
  assert.deepEqual([benches(), benchAt(w)], [['tower bench'], { area: HOME_FLOOR, prop: 'bench' }]);
  assert.ok(w.tower.brew);
  play(w, 'floors 2; wait 1');
  assert.deepEqual([benches(), benchAt(w)], [[`${WORKSHOP} ${WORKBENCH}`], { area: WORKSHOP, prop: WORKBENCH }]);
  // the marker of the story's fifth day points there
  w.story.guided = true; w.story.beat = 'brew';
  assert.deepEqual(must(objective(w), 'the goal').spots.map(s => s.area), [WORKSHOP]);
  // up the stairs on foot, to the bench, and the potion is his
  play(w, 'area tower; tp 1.5 3.8; walk n 40; wait 90');
  assert.equal(w.mage.area, WORKSHOP);
  assert.ok(w.mage.x === WORK_LANDING.x && Math.abs(w.mage.y - WORK_LANDING.y) < 8, 'he comes out at the far edge of the hole');
  w.tower.brew = { recipe: recipe.id, startedAt: 0, readyAt: 0, ready: true };
  assert.ok(types(play(w, 'tp 4.4 3.6; face n; wait 1; interact; wait 1')).includes('brew-collected'));
  // everything in it can be reached, and he can stand where each stair lets him out
  const room = areaIn(w, WORKSHOP);
  for (const at of [WORK_LANDING, FOOT_OF_STAIRS]) assert.ok(canStand(room, at.x, at.y, w.mage.feet));
}

// ---- outside, the roof follows the layers
assert.deepEqual([roofShift(0, 0), roofShift(1, 0), roofShift(2, 0), roofShift(3, 0)], [0, 0, 0, 0]);
assert.ok(roofShift(1, 1) > 0 && roofShift(2, 1) < roofShift(2, 2) && roofShift(2, 2) < 0 && roofShift(2, 1) > -SPIRE_DOWN);

// ---- the camera looks up while a layer rises and comes back to him, and it lands with a thud
{
  const w = raising(), v = new RaisingView(), fx = new ParticleFx();
  const events = lightAll(w);
  v.onEvents(events, fx, w);
  let most = 0, thuds = 0, steps = 0;
  for (let g = v.gaze(); g && steps < 600; g = v.gaze(), steps++) { most = Math.max(most, g.k); v.step(w, fx); if (v.takeThud()) thuds++; }
  assert.equal(most, 1);
  assert.equal(thuds, 1);
  assert.ok(steps > 60 && steps < 240, `it takes a moment, not long (${steps} steps)`);
}

// ---- the plans' screen only asks, and only once he has everything
{
  const w = raising('floors 1'), asked: unknown[] = [];
  const o = new PlansOverlay(w, a => asked.push(a));
  o.update({ ...NO_UI, confirm: true });
  assert.deepEqual(asked, []);
  // (pressed too early the button closes nothing; every need has its line, and its row can be picked)
  assert.equal(o.update({ ...NO_UI, confirm: true }), undefined);
  for (const up of [1, 2]) for (const n of needs(raising(`floors ${up}`))) assert.ok(line(`raise.how.${n.item ?? 'jobs'}`).length > 0);
  play(w, `helped 6; ${goods(1)}`);
  assert.equal(o.update({ ...NO_UI, confirm: true }), 'close');
  assert.deepEqual(asked, [{ kind: 'stock' }]);
  assert.equal(o.update({ ...NO_UI, cancel: true }), 'close');
  assert.ok(areaIn(w, 'hill').props.some(p => p.use === PLANS_USE));
}

// ---- a heart left on the ground is not lost with the day's other drops
{
  const w = raising('floors 1; area town');
  for (const item of [HEART, 'shroom']) spill(w, [], item, 1, w.mage.x + 300, w.mage.y);
  // (he stays out until he drops, and wakes to a new day)
  assert.ok(eventsOf(play(w, 'clock 0:59; wait 400'), 'day-started').length === 1);
  assert.deepEqual([countItem(w.bag, HEART), countItem(w.bag, 'shroom')], [1, 0]);
}

// ---- a game from version 24: a growing one gets the floors its upgrades had shown, any other keeps its whole tower
{
  const old = (built: string[], growing: boolean): World => {
    const w = newWorld(5);
    if (growing) play(w, 'grow');
    const save = parseObj(saveText(w));
    save['version'] = 24;
    const world = obj(save, 'world');
    world['version'] = 24;
    delete world['floors'];
    const tower = obj(save, 'world.tower');
    obj(tower, 'upgrades')['built'] = built;
    return must(loadSave(JSON.stringify(save)), 'the old save');
  };
  for (const [built, up] of [[[], 0], [['pot'], 1], [['pot', 'crystal', 'rack'], 2], [['pot', 'crystal', 'rack', 'still', 'door'], 3]] as const) {
    const w = old([...built], true);
    assert.deepEqual([w.version, w.floors.ruined, w.floors.up], [WORLD_VERSION, true, up], `${built.length} upgrades`);
  }
  assert.equal(old([], false).floors.ruined, false);
}
// ---- the light on the spire: it waits for the floors, every upgrade and the seal, and all four stones at once light it for good
const BUILT = UPGRADES.map(u => `upgrade ${u.id}; wait 2`).join('; ');
{
  assert.equal(SEAL_MENDED, echoKey('old-seal'), 'the trail marks the mended seal so');
  const w = raising(`floors 3; ${BUILT}`);
  assert.deepEqual([lightReady(w), awake(w), nextFloor(w)], [false, false, null], 'the seal is still broken');
  w.story.done.push(SEAL_MENDED);
  assert.ok(lightReady(w) && awake(w));
  const last = must(w.tower.upgrades.built.pop(), 'an upgrade');
  assert.equal(lightReady(w), false, 'every upgrade counts');
  w.tower.upgrades.built.push(last);
  // three stones are not enough, and they burn out as they do for a floor
  for (let i = 0; i < 3; i++) land(w, i, asks(w, i));
  assert.equal(w.floors.light, false);
  w.step += LIT_STEPS + 1;
  assert.deepEqual(STONES.map((_, i) => isLit(w, i)), [false, false, false, false]);
  const events = lightAll(w).filter(e => e.type !== 'stone-out');
  assert.deepEqual(types(events), ['stone-lit', 'stone-lit', 'stone-lit', 'stone-lit', 'spire-lit']);
  assert.deepEqual([w.floors.light, w.floors.charge, w.floors.up, w.floors.layers], [true, [true, true, true, true], 3, 0]);
  // every sound and note it calls for is there, and a camera that looks up comes back
  assert.ok(events.every(e => soundsForEvents([e]).length > 0));
  const v = new RaisingView(), fx = new ParticleFx();
  v.onEvents(events, fx, w);
  let most = 0, steps = 0, sounds: string[] = [];
  for (let g = v.gaze(); g && steps < 600; g = v.gaze(), steps++) { most = Math.max(most, g.k); v.step(w, fx); const t = v.takeThud(); if (t) sounds = [...sounds, t.sound]; }
  assert.deepEqual([most, sounds], [1, ['spire-catch']]);
  assert.ok(steps < 300, `not long (${steps} steps)`);
}

// ---- charging: one spell of the element a stone asks for, which it keeps until a raid takes it
{
  const w = raising(`floors 3; ${BUILT}; light 0`);
  assert.equal(shieldAhead(w), 0);
  const wrong = must((['fire', 'water', 'earth', 'wind'] as const).find(e => e !== asks(w, 1)), 'another element');
  assert.deepEqual(land(w, 1, wrong), []);
  assert.deepEqual(types(land(w, 1, asks(w, 1), 2)), ['stone-charged']);
  assert.deepEqual(land(w, 1, asks(w, 1)), [], 'one that is charged takes no more');
  assert.equal(shieldAhead(w), DEFENSE.shieldPerStone);
  w.step += LIT_STEPS * 10;
  assert.ok(isLit(w, 1) && !isLit(w, 0), 'it does not burn out');
  const saved = must(loadSave(saveText(w)), 'the save');
  assert.deepEqual(saved.floors.charge, [false, true, false, false]);
  // the morning of a raid says so while a stone is dark, and says nothing once all burn or on another day
  const morning = (day: number): string[] => { w.time.day = day; const es: GameEvent[] = [{ type: 'day-started', day, late: false }]; featuresAfter(w, IDLE, es); return types(es).slice(1); };
  assert.deepEqual([morning(7), morning(8)], [['shield-low'], []]);
  lightAll(w);
  assert.deepEqual([shieldAhead(w), morning(7)], [4 * DEFENSE.shieldPerStone, []]);
}

// ---- the raid takes what the stones hold, and the stones ask for something else after it
{
  const w = raising(`floors 3; ${BUILT}; light 2; area town; calm off; day 6; clock 20:59`), before = STONES.map((_, i) => asks(w, i));
  const events = play(w, 'wait 70');
  assert.equal(eventsOf(events, 'night-started').length, 1);
  assert.deepEqual(eventsOf(events, 'shield-raised').map(e => e.hp), [2 * DEFENSE.shieldPerStone]);
  assert.deepEqual([shieldHealth(w), innShield(w)?.hp], [{ hp: 250, max: 250 }, 250]);
  assert.deepEqual(w.floors.charge, [false, false, false, false]);
  assert.ok(w.floors.light, 'the light stays');
  w.defense.doneDay = 7;
  STONES.forEach((_, i) => assert.notEqual(asks(w, i), before[i], `stone ${i} asks for something new after the raid`));
}

// ---- an older game, whose tower never was a ruin, gets the stones for the light alone
{
  const w = newWorld(2);
  play(w, `area hill; ${BUILT}`);
  assert.equal(areaIn(w, 'hill').props.some(p => p.id === stoneId(0)), false);
  w.story.done.push(SEAL_MENDED);
  assert.ok(lightReady(w) && areaIn(w, 'hill').props.some(p => p.id === stoneId(0)));
  assert.equal(types(lightAll(w)).at(-1), 'spire-lit');
  // and a save from version 25 has no light yet
  const save = parseObj(saveText(w)), world = obj(save, 'world');
  save['version'] = 25; world['version'] = 25;
  const floors = obj(world, 'floors');
  delete floors['light']; delete floors['charge'];
  const old = must(loadSave(JSON.stringify(save)), 'the old save');
  assert.deepEqual([old.version, old.floors.light, old.floors.charge], [WORLD_VERSION, false, [false, false, false, false]]);
}
console.log('raising ok');
