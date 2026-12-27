// Requests: the table, how a request opens, is taken, solved in each of its ways, spoiled, runs out and pays.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { canStand, propAt, shotPropAt } from '../src/game/area';
import { AREAS, areaOf } from '../src/game/areas';
import { countItem } from '../src/game/bag';
import { ITEMS } from '../src/game/data/items';
import { MONSTERS } from '../src/game/data/monsters';
import { LESSONS } from '../src/game/data/story';
import { ALL_REQUESTS, ASKED, DAILIES, DAILY, REQUESTS, requestRow, type Goal } from '../src/game/data/requests';
import { SPELLS } from '../src/game/data/spells';
import { VILLAGERS } from '../src/game/data/villagers';
import { TAGS } from '../src/game/effects';
import { eventsOf, type GameEvent } from '../src/game/events';
import { handIn, leaves } from '../src/game/goals';
import {
  boardRequests, lastDay, noteDeed, openRequest, openRequests, requestProgress, stepRequests, takenRequests, trackedRequest, villagerMark,
} from '../src/game/requests';
import { propStage } from '../src/game/stages';
import { landEffect } from '../src/game/effects';
import { IDLE } from '../src/game/intent';
import { propStateOf, STATE_STEPS } from '../src/game/states';
import { hearts, HEART_POINTS } from '../src/game/villagers';
import { loadSave, saveText } from '../src/game/save';
import { newGame, newWorld, WORLD_VERSION, type World } from '../src/game/world';
import { areaIn, spellArea, stateIn } from '../src/game/here';
import { must } from '../src/must';
import { obj, parseObj } from './helpers/json';

const status = (w: World, id: string) => w.requests.byId[id]?.status;
/** A world on a given day with the monsters asleep and every rune unlocked, one step in so the day's requests are open. */
function worldOn(day: number, script = ''): World {
  const w = newWorld(5);
  play(w, `calm; xp 30; day ${day - 1}; wait 1; ${script}`);
  return w;
}
const has = <T extends GameEvent['type']>(events: GameEvent[], type: T, request: string): boolean =>
  eventsOf(events, type).some(e => 'request' in e && e.request === request);
/** Talk to a villager twice from just below their day spot: the first talk is hello, the second is about requests. */
const SPOT: Record<string, string> = { wick: 'tp 20.1 17.1', tobin: 'tp 7.5 23.1', maren: 'tp 21.3 13', fen: 'tp 25.4 13.8', isolde: 'tp 34.66 10.66' };
const meet = (who: string): string => `${SPOT[who]}; face n; interact; wait 2`;
const talk = (who: string): string => `${SPOT[who]}; face n; interact; wait 2`;

// --- the table ------------------------------------------------------------------------------------------------
assert.equal(REQUESTS.length, 13, 'the requests of the first week');
assert.equal(new Set(REQUESTS.map(r => r.id)).size, REQUESTS.length, 'request ids are unique');
for (const v of VILLAGERS) assert.ok(REQUESTS.some(r => r.from === v.id), `${v.id} asks for something`);
for (const r of REQUESTS) {
  const town = AREAS[r.area];
  assert.ok(town, `${r.id}: its area exists`);
  assert.ok(VILLAGERS.some(v => v.id === r.from), `${r.id}: ${r.from} is a villager`);
  assert.ok(r.day >= 1 && r.day <= 7 && r.openDays >= 1, `${r.id}: opens in the first week`);
  for (const line of [r.ask, r.remind, r.thanks, r.spoil?.line ?? '']) assert.ok(line.length <= 150, `${r.id}: "${line}" fits the talk box`);
  assert.ok(r.title.length <= 24 && r.text.length <= 110, `${r.id}: the title and note fit the board`);
  assert.ok(r.hearts >= 1 && (r.reward.gold ?? 0) > 0 && (r.reward.xp ?? 0) > 0, `${r.id}: pays gold, XP and hearts`);
  for (const i of r.reward.items ?? []) assert.ok(ITEMS.some(x => x.id === i.item), `${r.id}: reward item ${i.item} exists`);
  if (r.hintSpell) assert.ok(SPELLS.some(s => s.id === r.hintSpell), `${r.id}: hints at a real spell`);
  // (what a job stands in the town itself is there once he has it)
  const own = newWorld(1);
  openRequest(own, [], r.id);
  must(own.requests.byId[r.id], r.id).taken = true;
  const propIds = new Set([...town.props, ...areaIn(own, r.area).props].map(p => p.id));
  const checkTarget = (t: Goal & { kind: 'tag' } | NonNullable<typeof r.spoil>): void => {
    // a request the sea spoils (a 'tide' goal) has no tag or target to its spoil
    const target = t.target;
    if (!target) { assert.ok(leaves(r.goal).some(g => g.kind === 'tide'), `${r.id}: a spoil with no target is the tide's`); return; }
    assert.ok(TAGS.some(tag => tag === t.tag));
    if (target.kind === 'prop') assert.ok(propIds.has(target.id), `${r.id}: prop ${target.id} is on the map`);
    else if (target.kind === 'actor') assert.ok(VILLAGERS.some(v => v.id === target.id) || r.spawn?.id === target.id, `${r.id}: actor ${target.id} exists`);
  };
  for (const g of leaves(r.goal)) {
    if (g.kind === 'tag') {
      checkTarget(g);
      // a spell must exist that lands the tag
      assert.ok(SPELLS.some(s => s.effects.some(e => e.tag === g.tag)), `${r.id}: some spell lands ${g.tag}`);
      if (g.stage !== undefined && g.target.kind === 'prop') {
        const id = g.target.id;
        const p = must(town.props.find(x => x.id === id), `the prop ${id}`);
        assert.ok(g.stage === 0 || p.stages?.[g.stage - 1] !== undefined, `${r.id}: ${p.id} has a look for stage ${g.stage}`);
      }
    } else if (g.kind === 'items') assert.ok(ITEMS.some(x => x.id === g.item), `${r.id}: item ${g.item} exists`);
    else if (g.kind === 'defeat') assert.ok(MONSTERS.some(m => m.id === g.monster) || r.spawn?.row === g.monster, `${r.id}: ${g.monster} can be defeated`);
    else if (g.kind === 'push') assert.equal(r.spawn?.id, g.actor, `${r.id}: what is shoved is what the request puts on the map`);
  }
  if (r.spoil) checkTarget(r.spoil);
  for (const s of [...r.opens ?? [], ...r.after ?? [], ...r.spoil?.after ?? []]) {
    const p = town.props.find(x => x.id === s.prop);
    assert.ok(p && (s.stage === 0 || p.stages?.[s.stage - 1] !== undefined), `${r.id}: ${s.prop} has a look for stage ${s.stage}`);
  }
  // an items goal can only be handed in from the top of a goal or under 'any'
  const nested = (g: Goal, underAll: boolean): boolean => g.kind === 'items' ? underAll : g.kind === 'any' || g.kind === 'all' ? g.of.some(x => nested(x, underAll || g.kind === 'all')) : false;
  assert.ok(!nested(r.goal, false), `${r.id}: no items goal under 'all'`);
  if (r.spawn) assert.ok(canStand(town, r.spawn.x, r.spawn.y, r.spawn.feet), `${r.id}: what it puts on the map has room`);
}
// every request but the lessons and the one that waits on the defense night has at least two ways to solve it, as the design asks
for (const r of REQUESTS) {
  if (r.id === 'isolde-thorns' || r.id === 'fen-wards' || LESSONS.some(l => l.request === r.id)) continue;
  assert.ok(r.goal.kind === 'any' && r.goal.of.length >= 2, `${r.id} can be solved more than one way`);
}
// the thorns Isolde wants drop from the monster her note names, and firewood grows in the forest
assert.ok(must(MONSTERS.find(m => m.id === 'bramble-imp'), "MONSTERS.find(m => m.id === 'bramble-imp')").drops.some(d => d.item === 'thorn'));
assert.ok(areaOf('forest').props.filter(p => p.plant === 'deadwood').length >= 3, 'enough fallen branches for three bundles');

// --- opening --------------------------------------------------------------------------------------------------
{
  const w = newWorld(1);
  assert.deepEqual(play(w, 'wait 1'), [], 'a new world has its first day\'s requests open already');
  assert.deepEqual(openRequests(w).map(r => r.id), ['wick-lantern', 'tobin-plots', 'isolde-boulder', 'maren-washing']);
  assert.equal(villagerMark(w, 'wick'), 'ask', 'Wick has something to ask');
  assert.equal(villagerMark(w, 'fen'), null);
  assert.deepEqual(boardRequests(w), [], 'the board is empty on day 1');
  // the next morning the board fills
  const morning = play(w, 'day 1; wait 1');
  assert.ok(has(morning, 'request-opened', 'fen-targets') && has(morning, 'request-opened', 'maren-hearth'));
  assert.deepEqual(boardRequests(w).map(r => r.id), ['maren-hearth']);
  assert.equal(propStage(w, 'town', 'hearth'), 1, 'the hearth is cold while Maren\'s request is open');
  assert.deepEqual(play(w, 'wait 30').filter(e => e.type.startsWith('request')), [], 'nothing more happens until something is done');
}

// --- request 1: Wick's lantern, asked in talk, solved by any fire ----------------------------------------------------
{
  const w = worldOn(1);
  const hello = play(w, meet('wick'));
  assert.equal(must(eventsOf(hello, 'talk')[0], "eventsOf(hello, 'talk')[0]").line, must(VILLAGERS.find(v => v.id === 'wick'), "VILLAGERS.find(v => v.id === 'wick')").talk.hello, 'the first talk is still hello');
  assert.equal(takenRequests(w).length, 0);
  const ask = play(w, talk('wick'));
  const row = must(requestRow('wick-lantern'), "requestRow('wick-lantern')");
  assert.deepEqual(eventsOf(ask, 'talk').map(e => [e.line, e.request, e.about]), [[row.ask, row.id, 'ask']]);
  assert.ok(has(ask, 'request-taken', row.id) && eventsOf(ask, 'spell-hinted').some(e => e.spell === 'fireball'), 'asking takes it and gives the hint');
  assert.equal(villagerMark(w, 'wick'), null);
  assert.equal(must(eventsOf(play(w, talk('wick')), 'talk')[0], "eventsOf(play(w, talk('wick')), 'talk')[0]").about, 'remind');
  const gold = w.progress.gold, xp = w.progress.xp;
  const lit = play(w, 'tp 18 15.15; face e; rune 1; cast; wait 80');
  assert.ok(has(lit, 'request-done', row.id), 'a fireball on the lantern lights it');
  assert.equal(propStage(w, 'town', 'lantern'), 1);
  // the dev scripts can put a prop in a stage straight away, as a request ending would
  play(w, 'stage town washing 1');
  assert.equal(propStage(w, 'town', 'washing'), 1, '`stage` puts a prop in a stage');
  assert.equal(w.progress.gold, gold + 10);
  assert.ok(w.progress.xp >= xp + 10);
  assert.equal(hearts(w, 'wick'), 1, 'a finished request is a heart');
  assert.equal(villagerMark(w, 'wick'), 'thanks');
  const thanks = play(w, talk('wick'));
  assert.deepEqual(eventsOf(thanks, 'talk').map(e => [e.line, e.about]), [[row.thanks, 'thanks']]);
  assert.equal(must(eventsOf(play(w, talk('wick')), 'talk')[0], "eventsOf(play(w, talk('wick')), 'talk')[0]").request, undefined, 'then he chats again');
  // it pays once: more fire on the lantern does nothing
  const again = play(w, 'tp 18 15.15; face e; cast; wait 80');
  assert.ok(!has(again, 'request-done', row.id) && w.progress.gold === gold + 10);
}

// --- the lantern is an easy target: a fireball lights it from spots and facings that miss its thin post ----------
{
  const lantern = must(areaOf('town').props.find(p => p.id === 'lantern'), "AREAS.town.props.find(p => p.id === 'lantern')");
  assert.ok(lantern.hit && lantern.solid && lantern.hit.halfW > lantern.solid.halfW, 'its hit box is wider than the post');
  assert.equal(propAt(areaOf('town'), lantern.x + lantern.hit.halfW - 1, lantern.y), null, 'the wider box blocks no walking');
  assert.equal(shotPropAt(areaOf('town'), lantern.x + lantern.hit.halfW - 1, lantern.y), lantern);
  assert.ok(canStand(areaOf('town'), lantern.x + 9, lantern.y - 6, { halfW: 4, halfD: 3 }), 'he can still stand close beside the post');
  // [where he stands in tiles, the way he faces]: off its row, off its column, from a corner, and from the far side
  const from: Array<[number, number, string]> = [
    [17, 14.6, 'e'], [17, 15.8, 'e'], [21, 14.7, 'w'], [19.5, 17.4, 'n'], [18.4, 13, 's'], [17.2, 13.8, 'se'], [20.5, 13.6, 'sw'], [16.5, 16.3, 'e'],
  ];
  for (const [tx, ty, dir] of from) {
    const w = worldOn(1, `${meet('wick')}; ${talk('wick')}`);
    const lit = play(w, `tp ${tx} ${ty}; face ${dir}; rune 1; cast; wait 90`);
    assert.ok(has(lit, 'request-done', 'wick-lantern'), `a fireball cast at ${tx}, ${ty} facing ${dir} lights the lantern`);
  }
  // but it is not a magnet: facing away, or with it outside the cone, the fireball flies the way he faces
  for (const [tx, ty, dir] of [[17, 15.15, 'w'], [17, 13, 'e'], [19, 17.5, 'e']] as const) {
    const w = worldOn(1, `${meet('wick')}; ${talk('wick')}`);
    const miss = play(w, `tp ${tx} ${ty}; face ${dir}; rune 1; cast; wait 90`);
    assert.ok(!has(miss, 'request-done', 'wick-lantern'), `a fireball cast at ${tx}, ${ty} facing ${dir} does not find the lantern`);
  }
}

// --- request 2: six plots, one at a time or all at once ---------------------------------------------------------
{
  const w = worldOn(2);
  // Sprinkle wets the plot in front of him
  const one = play(w, 'tp 3.8 21.5; face e; rune 2; cast; wait 60');
  assert.deepEqual(eventsOf(one, 'request-progress').map(e => [e.request, e.done, e.of]), [['tobin-plots', 1, 6]]);
  assert.ok(has(one, 'request-taken', 'tobin-plots'), 'making a start takes a request nobody has asked him for yet');
  assert.equal(propStage(w, 'town', 'plot-1'), 1);
  assert.equal(propStage(w, 'town', 'plot-2'), 0);
  assert.deepEqual(requestProgress(w, 'tobin-plots'), { done: 1, of: 6 });
  // Mist (water + wind) from the middle of the field reaches the rest
  const rest = play(w, 'tp 7.5 22.5; rune 2; rune 4; cast; wait 60');
  assert.ok(has(rest, 'request-done', 'tobin-plots'), 'one wide spell waters the rest');
  for (let n = 1; n <= 6; n++) assert.equal(propStage(w, 'town', `plot-${n}`), 1);
  assert.equal(countItem(w.bag, 'turnip'), 3, 'Tobin pays in turnips too');
  assert.equal(w.progress.gold, 20);
}

// --- request 3: the hearth, by fire or by firewood --------------------------------------------------------------
{
  const w = worldOn(2);
  assert.equal(propStage(w, 'town', 'hearth'), 1);
  const done = play(w, 'tp 18.6 12.7; face n; rune 1; cast; wait 80');
  assert.ok(has(done, 'request-done', 'maren-hearth'));
  assert.equal(propStage(w, 'town', 'hearth'), 0, 'the hearth burns again');
  assert.equal(countItem(w.bag, 'stew'), 1);
}
{
  const w = worldOn(2, `${meet('maren')}; ${talk('maren')}`); // (the second talk is about her washing)
  play(w, 'give firewood 2');
  assert.equal(villagerMark(w, 'maren'), null, 'two bundles are not enough');
  assert.deepEqual(requestProgress(w, 'maren-hearth'), { done: 2, of: 3 }, 'the log counts what is in the bag');
  play(w, 'give firewood 2');
  assert.equal(villagerMark(w, 'maren'), 'give');
  const gave = play(w, talk('maren'));
  assert.ok(has(gave, 'request-done', 'maren-hearth'), 'handing over three bundles settles it');
  assert.equal(must(eventsOf(gave, 'talk')[0], "eventsOf(gave, 'talk')[0]").about, 'thanks');
  assert.equal(countItem(w.bag, 'firewood'), 1, 'she takes three and leaves the rest');
  assert.equal(propStage(w, 'town', 'hearth'), 0);
  assert.equal(villagerMark(w, 'maren'), null, 'thanks were said as she took them');
}

// --- request 4: beetles, by wind or water; fire spoils it ----------------------------------------------------------
for (const [name, runes] of [['wind', 'rune 4'], ['water', 'rune 2']] as const) {
  const w = worldOn(3, `${meet('tobin')}; ${talk('tobin')}`);
  assert.equal(propStage(w, 'town', 'cabbages'), 1, 'beetles on the cabbages');
  const done = play(w, `tp 10 25.1; face n; ${runes}; cast; wait 60`);
  assert.ok(has(done, 'request-done', 'tobin-beetles'), `${name} clears the beetles`);
  assert.equal(propStage(w, 'town', 'cabbages'), 0);
}
{
  const w = worldOn(3, `${meet('tobin')}; ${talk('tobin')}`);
  const burnt = play(w, 'tp 10 25.2; face n; rune 1; cast; wait 80');
  assert.deepEqual(eventsOf(burnt, 'request-failed').map(e => [e.request, e.reason]), [['tobin-beetles', 'spoiled']]);
  assert.equal(status(w, 'tobin-beetles'), 'failed');
  assert.equal(propStage(w, 'town', 'cabbages'), 2, 'burnt cabbages');
  assert.equal(w.progress.gold, 0);
  assert.equal(hearts(w, 'tobin'), 0);
  assert.equal(villagerMark(w, 'tobin'), 'thanks');
  assert.deepEqual(eventsOf(play(w, talk('tobin')), 'talk').map(e => [e.line, e.about]), [[must(must(requestRow('tobin-beetles'), "requestRow('tobin-beetles')").spoil, "requestRow('tobin-beetles').spoil").line, 'sorry']]);
  // a failed request stays failed
  play(w, 'tp 10 25.1; face n; rune 4; cast; wait 60');
  assert.equal(status(w, 'tobin-beetles'), 'failed');
}

// --- request 5: thorns handed in ------------------------------------------------------------------------------
{
  const w = worldOn(3, `${meet('isolde')}; ${talk('isolde')}`); // (the second talk is about her boulder)
  assert.deepEqual(handIn(must(requestRow('isolde-thorns'), "requestRow('isolde-thorns')").goal), { kind: 'items', item: 'thorn', count: 3 });
  play(w, 'take isolde-thorns; give thorn 3');
  assert.equal(villagerMark(w, 'isolde'), 'give');
  assert.ok(has(play(w, talk('isolde')), 'request-done', 'isolde-thorns'));
  assert.equal(countItem(w.bag, 'thorn'), 0);
  assert.equal(w.progress.gold, 30);
}

// --- request 6: the forge, by fire and wind (in one spell or two) or by three fires -----------------------------
const FORGE = 'tp 32.2 11.5; face n';
{
  const w = worldOn(4);
  assert.ok(has(play(w, `${FORGE}; rune 1; rune 4; cast; wait 60`), 'request-done', 'isolde-forge'), 'Flame Gust heats the forge');
  assert.equal(propStage(w, 'town', 'forge'), 1);
}
{
  const w = worldOn(4);
  const fire = play(w, `${FORGE}; rune 1; cast; wait 80`);
  assert.deepEqual(eventsOf(fire, 'request-progress').map(e => [e.done, e.of]), [[1, 2]], 'a fireball is half of fire and air');
  assert.ok(has(play(w, `${FORGE}; rune 4; cast; wait 60`), 'request-done', 'isolde-forge'), 'then a gust finishes it');
}
{
  const w = worldOn(4);
  play(w, `${FORGE}; rune 1; cast; wait 80; cast; wait 80`);
  assert.equal(status(w, 'isolde-forge'), 'open');
  assert.ok(has(play(w, 'cast; wait 80'), 'request-done', 'isolde-forge'), 'three plain fire casts do it too');
}

// --- request 7: the fallen tree, burned, shifted or shoved -------------------------------------------------------
const tree = (w: World) => stateIn(w, 'town').actors.find(a => a.id === 'fallen-tree');
const TREE = 'tp 36 14.6; face n';
{
  const w = worldOn(4);
  const t = must(tree(w), 'tree(w)');
  assert.ok(t && t.kind === 'obstacle' && t.team === 'wild', 'the tree lies on the road');
  assert.ok(!canStand(areaOf('town'), t.x, t.y, w.mage.feet, stateIn(w, 'town').actors), 'and blocks it');
  const burn = play(w, `${TREE}; rune 1; cast; wait 80; cast; wait 80`);
  assert.ok(has(burn, 'request-done', 'maren-tree'), 'two fireballs burn it away');
  assert.equal(tree(w), undefined);
  assert.ok(!has(burn, 'request-cleared', 'maren-tree'), 'it died by fire, so nothing else has to clear it');
}
{
  const w = worldOn(4);
  const once = play(w, `${TREE}; rune 3; cast; wait 60`);
  assert.deepEqual(eventsOf(once, 'request-progress').map(e => [e.done, e.of]), [[1, 2]]);
  const twice = play(w, 'cast; wait 60');
  assert.ok(has(twice, 'request-done', 'maren-tree') && has(twice, 'request-cleared', 'maren-tree'), 'earth twice shifts it');
  assert.equal(tree(w), undefined, 'and it is gone from the road');
}
{
  const w = worldOn(4);
  const y0 = must(tree(w), 'tree(w)').y;
  const shove = play(w, `${TREE}; rune 4; rune 4; cast; wait 60`);
  assert.ok(eventsOf(shove, 'actor-pushed').some(e => e.actor === 'fallen-tree'), 'a gale moves it');
  assert.ok(has(shove, 'request-done', 'maren-tree'), 'far enough to open the road');
  assert.ok(y0 > 0 && tree(w) === undefined);
}

// --- request 8: the cat ------------------------------------------------------------------------------------------
for (const [name, runes] of [['earth', 'rune 3'], ['wind', 'rune 4']] as const) {
  const w = worldOn(5, `${meet('wick')}; ${talk('wick')}; ${talk('wick')}`);
  assert.equal(status(w, 'wick-cat'), 'open');
  assert.ok(must(w.requests.byId['wick-cat'], "w.requests.byId['wick-cat']").taken, 'he asked about the cat once the lantern was asked');
  assert.deepEqual([propStage(w, 'town', 'cat-roof'), propStage(w, 'town', 'cat-ground')], [1, 1], 'the cat is on the roof');
  assert.ok(has(play(w, `tp 24.1 11.9; face n; ${runes}; cast; wait 60`), 'request-done', 'wick-cat'), `${name} gets her down`);
  assert.deepEqual([propStage(w, 'town', 'cat-roof'), propStage(w, 'town', 'cat-ground')], [0, 0], 'and she is back by the door');
  assert.equal(hearts(w, 'wick'), 2, 'the cat is worth two hearts');
}
{
  const w = worldOn(5, `${meet('wick')}; give fish 1; ${talk('wick')}`);
  assert.equal(status(w, 'wick-cat'), 'done', 'a fish settles it, even before he has asked');
}

// --- request 9: Fen's wound, by the heal spell or a potion ------------------------------------------------------
{
  const w = worldOn(5, `${meet('fen')}; ${talk('fen')}`);
  assert.ok(w.spells.hinted.includes('heal'), 'his ask hints at the healing combination');
  assert.ok(has(play(w, 'rune 2; rune 3; cast; wait 60'), 'request-done', 'fen-wound'), 'Heal cast beside him eases it');
}
{
  const w = worldOn(5, `${meet('fen')}; ${talk('fen')}; give potion-red 1`);
  assert.ok(has(play(w, talk('fen')), 'request-done', 'fen-wound'));
  assert.equal(countItem(w.bag, 'potion-red'), 0);
}

// --- request 10: wards, through deeds another system reports ------------------------------------------------------
{
  const w = worldOn(6);
  assert.deepEqual(boardRequests(w).map(r => r.id).includes('fen-wards'), true);
  noteDeed(w, 'ward-east-gate');
  play(w, 'wait 1');
  assert.deepEqual(requestProgress(w, 'fen-wards'), { done: 1, of: 2 });
  noteDeed(w, 'ward-south-gate');
  assert.ok(has(play(w, 'wait 1'), 'request-done', 'fen-wards'));
}

// --- taking from the board, running out, and a villager dying ---------------------------------------------------
{
  const w = worldOn(2);
  const took = play(w, 'take maren-hearth');
  assert.ok(has(took, 'request-taken', 'maren-hearth'));
  assert.deepEqual(takenRequests(w).map(r => r.id), ['maren-hearth']);
  assert.ok(!has(play(w, 'take maren-hearth'), 'request-taken', 'maren-hearth'), 'taking it twice does nothing');
  assert.ok(!has(play(w, 'take fen-wards'), 'request-taken', 'fen-wards'), 'a request that is not open cannot be taken');
  // the board is reached with the interact key (the scene opens the board screen on this)
  assert.ok(eventsOf(play(w, 'tp 26.7 12.7; face n; interact'), 'interact').some(e => e.use === 'board'));
  // the hearth request is open on days 2 and 3 and runs out on the morning of day 4
  const row = must(requestRow('maren-hearth'), "requestRow('maren-hearth')");
  assert.equal(lastDay(row, must(w.requests.byId[row.id], 'w.requests.byId[row.id]')), 3);
  assert.ok(!has(play(w, 'day 1; wait 1'), 'request-failed', row.id));
  const late = play(w, 'day 1; wait 1');
  assert.deepEqual(eventsOf(late, 'request-failed').filter(e => e.request === row.id).map(e => e.reason), ['expired']);
  assert.equal(propStage(w, 'town', 'hearth'), 0, 'someone else lit it');
  assert.equal(villagerMark(w, 'maren'), null);
  // the tree that opened today goes when its request runs out
  assert.ok(tree(w));
  const gone = play(w, 'day 3; wait 2');
  assert.ok(has(gone, 'request-failed', 'maren-tree') && has(gone, 'request-cleared', 'maren-tree'));
  assert.equal(tree(w), undefined);
}
{
  const w = worldOn(2);
  must(stateIn(w, 'town').actors.find(a => a.id === 'tobin'), "stateIn(w, 'town').actors.find(a => a.id === 'tobin')").hp = 0;
  const died = play(w, 'wait 2');
  assert.deepEqual(eventsOf(died, 'request-failed').map(e => [e.request, e.reason]), [['tobin-plots', 'closed']], 'his open request closes with him');
  play(w, 'day 1; wait 1');
  assert.equal(status(w, 'tobin-beetles'), undefined, 'and his later ones never open');
}
// effects only count where the request is: a spell in the forest does nothing for the town
{
  const w = worldOn(2);
  play(w, 'area forest; rune 1; cast; wait 80');
  assert.equal(status(w, 'maren-hearth'), 'open');
}
// a world with requests in every state is still plain data
{
  const w = worldOn(4, 'take maren-tree; tp 36 14.6; face n; rune 3; cast; wait 60');
  assert.deepEqual(JSON.parse(JSON.stringify(w)), w);
  assert.equal(w.version, WORLD_VERSION);
}

// --- the small daily jobs ------------------------------------------------------------------------------------------
{
  // the table: three kinds, from the board and from villagers, each paying a little gold, a little XP and part of a heart
  assert.equal(new Set(ALL_REQUESTS.map(r => r.id)).size, REQUESTS.length + DAILIES.length + ASKED.length, 'ids are unique across the tables');
  const kinds = new Set(DAILIES.flatMap(r => leaves(r.goal).map(g => g.kind)));
  assert.ok(kinds.has('items') && kinds.has('defeat') && kinds.has('tag'), 'fetching, hunting and spell chores');
  for (const source of ['board', 'talk'] as const) assert.ok(DAILIES.some(r => r.source === source), `some come from ${source}`);
  for (const r of DAILIES) {
    assert.ok(r.daily && r.id.startsWith('daily-') && r.openDays === 1, `${r.id}: a job for one day`);
    assert.ok(VILLAGERS.some(v => v.id === r.from) && AREAS[r.area]);
    const gold = r.reward.gold ?? 0;
    assert.ok(gold >= 8 && gold <= 15 && r.reward.xp === DAILY.xp && r.hearts > 0 && r.hearts < 1, `${r.id}: pays a little gold and part of a heart`);
    assert.ok(r.title.length <= 24 && r.text.length <= 110, `${r.id}: the title and note fit the board`);
    for (const line of [r.ask, r.remind, r.thanks]) assert.ok(line.length <= 150, `${r.id}: "${line}" fits the talk box`);
    if (r.waitsFor) assert.ok(REQUESTS.some(q => q.id === r.waitsFor), `${r.id}: waits for a request of the week`);
    for (const g of leaves(r.goal)) {
      if (g.kind === 'items') assert.ok(ITEMS.some(i => i.id === g.item));
      if (g.kind === 'defeat') assert.ok(MONSTERS.some(m => m.id === g.monster) && areaOf(r.area).spawns.filter(sp => sp.monster === g.monster).length >= (g.count ?? 1), `${r.id}: enough ${g.monster}s live there`);
      if (g.kind === 'tag' && g.target.kind === 'prop') { const id = g.target.id; assert.ok(areaOf(r.area).props.some(p => p.id === id), `${r.id}: its prop is on the map`); }
    }
  }
}
const openDailies = (w: World): string[] => openRequests(w).filter(r => r.daily).map(r => r.id);
{
  // a plain world has none; a new game has one on the board and one a villager asks for, each morning from day 2
  const plain = newWorld(3);
  play(plain, 'day 3; wait 1');
  assert.deepEqual(openDailies(plain), [], 'no daily jobs unless the world has them');
  const w = newGame(3);
  assert.equal(w.requests.dailyJobs, true);
  w.story.guided = false; // the story holds nothing here: this is about the mornings
  play(w, 'calm; wait 1');
  assert.deepEqual(openDailies(w), [], 'none on the day of arrival');
  const seen = new Set<string>();
  let last: string[] = [];
  for (let day = 2; day <= 7; day++) {
    const morning = play(w, 'day 1; wait 1');
    const jobs = openDailies(w).map(id => must(requestRow(id), 'requestRow(id)'));
    assert.equal(jobs.filter(r => r.source === 'board').length, 1, `day ${day}: one on the board`);
    assert.equal(jobs.filter(r => r.source === 'talk').length, 1, `day ${day}: one a villager asks for`);
    for (const r of jobs) {
      assert.ok(has(morning, 'request-opened', r.id));
      assert.ok(!last.includes(r.id), `day ${day}: ${r.id} was not also yesterday's`);
      if (r.waitsFor) assert.notEqual(status(w, r.waitsFor), 'open', `${r.id} waits for ${r.waitsFor}`);
      if (r.waitsFor) assert.notEqual(status(w, r.waitsFor), undefined);
      seen.add(r.id);
    }
    assert.ok(boardRequests(w).some(r => r.daily), 'the board shows its job');
    // yesterday's untaken jobs came off without a word
    for (const id of last) { assert.equal(status(w, id), 'expired'); assert.ok(!has(morning, 'request-failed', id)); }
    last = jobs.map(r => r.id);
  }
  assert.ok(seen.size >= 5, `the jobs vary over a week (${[...seen]})`);
}
{
  // a spell chore with its own prop: Tobin's trough is empty while he asks, and water fills it
  const w = worldOn(2);
  w.requests.dailyJobs = true;
  const row = must(requestRow('daily-trough'), "requestRow('daily-trough')");
  assert.equal(propStage(w, 'town', 'trough'), 0, 'full on an ordinary day');
  // open it by hand: which jobs come up is the morning's pick
  w.requests.byId[row.id] = { status: 'open', opened: w.time.day, ended: 0, taken: false, thanked: false, counts: leaves(row.goal).map(() => 0) };
  stateIn(w, 'town').props.trough = { stage: 1 };
  const gold = w.progress.gold, xp = w.progress.xp, friends = must(w.villagers.byId.tobin, 'w.villagers.byId.tobin').friendship;
  const done = play(w, 'tp 20.2 23.7; face n; rune 2; cast; wait 80');
  assert.ok(has(done, 'request-done', row.id), 'water on the trough fills it');
  assert.equal(propStage(w, 'town', 'trough'), 0);
  assert.equal(w.progress.gold, gold + must(row.reward.gold, 'row.reward.gold'));
  assert.ok(w.progress.xp >= xp + DAILY.xp);
  assert.equal(must(w.villagers.byId.tobin, 'w.villagers.byId.tobin').friendship, friends + DAILY.hearts * HEART_POINTS, 'part of a heart');
  assert.equal(hearts(w, 'tobin'), 0);
  // and the washing line by the inn dries in a wind
  const wash = must(requestRow('daily-washing'), "requestRow('daily-washing')");
  w.requests.byId[wash.id] = { status: 'open', opened: w.time.day, ended: 0, taken: false, thanked: false, counts: [0] };
  stateIn(w, 'town').props.washing = { stage: 1 };
  assert.ok(has(play(w, 'tp 17.6 10.4; face n; rune 4; cast; wait 80'), 'request-done', wash.id), 'wind dries the washing');
  assert.equal(propStage(w, 'town', 'washing'), 0);
  // a taken job that is not done by morning runs out like any request; the save keeps all of it
  const fish = must(requestRow('daily-fish'), "requestRow('daily-fish')");
  w.requests.byId[fish.id] = { status: 'open', opened: w.time.day, ended: 0, taken: true, thanked: false, counts: [0] };
  const back = must(loadSave(saveText(w)), 'loadSave(saveText(w))');
  assert.deepEqual(back.requests, w.requests);
  assert.ok(has(play(w, 'day 1; wait 1'), 'request-failed', fish.id));
}
{
  // a save from before the daily jobs gets them only if it is a guided game
  const before = (w: World): string => {
    const save = parseObj(saveText(w));
    save.version = obj(save, 'world').version = 9; delete obj(save, 'world.requests').dailyJobs;
    return JSON.stringify(save);
  };
  assert.equal(must(loadSave(before(newGame(2))), 'loadSave(before(newGame(2)))').requests.dailyJobs, true);
  assert.equal(must(loadSave(before(newWorld(2))), 'loadSave(before(newWorld(2)))').requests.dailyJobs, false);
}

// --- following a request in the quest tracker -----------------------------------------------------------------
{
  const w = worldOn(2, 'take maren-hearth');
  assert.equal(trackedRequest(w), null, 'taking a request does not follow it');
  play(w, 'track fen-wards');
  assert.equal(w.requests.tracked, null, 'a request not taken cannot be followed');
  const on = play(w, 'track maren-hearth');
  assert.equal(trackedRequest(w)?.id, 'maren-hearth');
  assert.deepEqual(eventsOf(on, 'quest-tracked').map(e => e.request), ['maren-hearth']);
  play(w, 'track maren-hearth');
  assert.equal(w.requests.tracked, null, 'choosing the one followed goes back to the story');
  play(w, 'track maren-hearth; track');
  assert.equal(w.requests.tracked, null, 'no request is the story');
  // the choice is saved, and goes back to the story when the request ends
  play(w, 'track maren-hearth');
  assert.equal(must(loadSave(saveText(w)), 'loadSave(saveText(w))').requests.tracked, 'maren-hearth');
  play(w, 'day 3; wait 1');
  assert.equal(w.requests.tracked, null, 'a request that ran out is no longer followed');
  assert.equal(trackedRequest(w), null);
}
{
  // a save from before the quest tracker follows the story's goal
  const save = parseObj(saveText(worldOn(2)));
  save.version = obj(save, 'world').version = 14; delete obj(save, 'world.requests').tracked;
  assert.equal(must(loadSave(JSON.stringify(save)), 'loadSave(old save)').requests.tracked, null);
}

console.log('requests: ok');

// --- chores made for lasting states (states.ts: props that catch fire) ------------------------------------------
{
  const MAGE = { id: 'mage', team: 'town' as const };
  /** Land one element on a prop of the mage's area from the mage, and let the requests count it. */
  const onProp = (w: World, id: string, tag: 'fire' | 'water' | 'earth' | 'wind'): GameEvent[] => {
    const p = must(areaOf(w.mage.area).props.find(o => o.id === id), id), events: GameEvent[] = [];
    landEffect(w, events, { tag }, MAGE, { kind: 'prop', id }, p.x, p.y);
    stepRequests(w, IDLE, events);
    return events;
  };
  // Tobin's hay: the job opens with two bales burning, and hay feeds the fire, so it burns until it is put out
  const w = worldOn(2, 'area town; job daily-hay; wait 1');
  const hay = (n: number): string | null => propStateOf(w, 'town', `hay-${n}`);
  assert.deepEqual([hay(1), hay(2), hay(3)], ['burning', 'burning', null], 'two bales alight');
  play(w, 'wait 600');
  assert.deepEqual([hay(1), hay(2)], ['burning', 'burning'], 'a fed fire does not burn out');
  assert.deepEqual(requestProgress(w, 'daily-hay'), { done: 0, of: 2 });
  // wind fans it onto the third bale, which adds to the job
  onProp(w, 'hay-2', 'wind');
  assert.equal(hay(3), 'burning', 'fanned onto the next bale');
  assert.deepEqual(requestProgress(w, 'daily-hay'), { done: 0, of: 3 });
  // water douses one (it is left Wet), earth smothers another
  onProp(w, 'hay-1', 'water');
  assert.equal(hay(1), 'wet');
  onProp(w, 'hay-2', 'earth');
  assert.equal(hay(2), null);
  assert.deepEqual(requestProgress(w, 'daily-hay'), { done: 2, of: 3 });
  assert.equal(status(w, 'daily-hay'), 'open', 'not while one still burns');
  assert.ok(has(onProp(w, 'hay-3', 'water'), 'request-done', 'daily-hay'), 'every fire out: done');
  assert.equal(hay(1), null, 'the job ends with the hay put right');
  // hay the mage sets alight himself burns until it is put out, and never into the next morning
  onProp(w, 'hay-1', 'fire');
  assert.equal(hay(1), 'burning');
  play(w, 'day 1; wait 1');
  assert.equal(hay(1), null, 'nothing burns overnight');
}
{
  // Fen's brambles on the forest path: fire burns a patch away when its fire burns out; wind on a burning patch
  // spreads the fire to the next, so fire then wind clears the path
  const w = worldOn(2, 'area forest; job daily-brambles; wait 1');
  const stage = (n: number): number => propStage(w, 'forest', `brambles-${n}`);
  const BURN = STATE_STEPS.burning;
  assert.deepEqual([1, 2, 3, 4].map(stage), [0, 0, 0, 0], 'grown over');
  const p1 = must(areaOf('forest').props.find(p => p.id === 'brambles-1'), 'brambles-1');
  const events: GameEvent[] = [];
  landEffect(w, events, { tag: 'fire' }, { id: 'mage', team: 'town' }, { kind: 'prop', id: 'brambles-1' }, p1.x, p1.y);
  assert.equal(propStateOf(w, 'forest', 'brambles-1'), 'burning');
  // three gusts, each on the patch the last one lit: the fire runs down the path
  for (const n of [1, 2, 3]) {
    const p = must(areaOf('forest').props.find(o => o.id === `brambles-${n}`), `brambles-${n}`);
    landEffect(w, events, { tag: 'wind' }, { id: 'mage', team: 'town' }, { kind: 'prop', id: p.id }, p.x, p.y);
    assert.equal(propStateOf(w, 'forest', `brambles-${n + 1}`), 'burning', `fanned onto patch ${n + 1}`);
  }
  const burned = play(w, `wait ${BURN + 2}`);
  assert.deepEqual([1, 2, 3, 4].map(stage), [1, 1, 1, 1], 'all burned away');
  assert.equal(eventsOf(burned, 'brambles-burned').length, 4, 'each heard and seen burning away');
  assert.ok(has(burned, 'request-done', 'daily-brambles'), 'the path is clear');
  // a patch that has burned away is gone for spells: a shot flies over it
  assert.equal(shotPropAt(spellArea(w), p1.x, p1.y - 4), null);
  assert.ok(shotPropAt(areaOf('forest'), p1.x, p1.y - 4), 'it was a target before');
}
{
  // Maren's washing: wind dries it, fire scorches it and spoils the job
  const w = worldOn(2, 'area town; job daily-washing; wait 1');
  assert.equal(propStage(w, 'town', 'washing'), 1);
  const failed = play(w, 'tp 17.6 10.4; face n; rune 1; cast; wait 80');
  assert.ok(has(failed, 'request-failed', 'daily-washing'), 'fire spoils it');
  assert.equal(status(w, 'daily-washing'), 'failed');
  assert.equal(propStage(w, 'town', 'washing'), 2, 'the washing is scorched');
}

// nothing asked of him needs a spell of two runes, which his staff holds only from the middle of the game (data/skills.ts)
{
  const oneRune = new Set<string>(SPELLS.filter(s => s.runes.length === 1).flatMap(s => s.effects.map(e => e.tag)));
  const within = (g: Goal): boolean =>
    g.kind === 'tag' ? oneRune.has(g.tag) : g.kind === 'any' ? g.of.some(within) : g.kind === 'all' ? g.of.every(within) : true;
  for (const r of ALL_REQUESTS) assert.ok(within(r.goal), `${r.id} can be done with one rune`);
}
