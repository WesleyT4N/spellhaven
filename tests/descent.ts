// The way down to the mage queen: when the light reaches the seal, opening it, the moment the dust takes to settle, what stands there and on
// the mountain from then on, the way straight into her hall and back, and older saves, one of them made in a room that is gone.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { DESCENT_BURSTS, descentLook } from '../src/features/descent/look/look';
import { isDescentEvent } from '../src/features/descent/rules/events';
import { newDescent, wayShines } from '../src/features/descent/rules/reading';
import { HATCH, sealAt } from '../src/features/descent/rules/stair';
import { SEAL, SEAL_MENDED, SETTLES } from '../src/features/descent/rules/tables';
import { mineFloor } from '../src/features/mine/rules/floor';
import { hallOpen, hallShut } from '../src/features/queen/rules/hall';
import { echoAt } from '../src/features/trail/rules/echoes';
import { ECHOES } from '../src/features/trail/rules/tables';
import { canStand, exitAt, TILE } from '../src/game/area';
import { areaHere } from '../src/game/here';
import type { GameEvent } from '../src/game/events';
import { loadSave, saveText } from '../src/game/save';
import { outdoors } from '../src/game/sky';
import { newWorld, type World } from '../src/game/world';
import { isRecord } from '../src/guards';
import { must } from '../src/must';

const FEET = { halfW: 5, halfD: 3 };
/** A mage whose tower's light reaches the mended seal. */
function lit(script = 'wait 1', seed = 1): World {
  const w = newWorld(seed);
  w.floors.light = true;
  w.story.done.push(SEAL_MENDED);
  play(w, `teach; mana 999; ${script}`);
  return w;
}
/** Put him at a place in map pixels, looking north. */
const stand = (w: World, x: number, y: number): void => { play(w, `tp ${x / TILE} ${y / TILE}; face n; wait 1`); };
const count = (es: readonly GameEvent[], type: GameEvent['type']): number => es.filter(e => e.type === type).length;
const has = (w: World, id: string): boolean => areaHere(w).props.some(p => p.id === id);

// ---- the light falls where the trail has her seal
{
  const seal = must(ECHOES.find(e => e.seal), 'the seal'), floor = mineFloor(SEAL.floor, 1).area;
  assert.equal(seal.floor, SEAL.floor);
  assert.deepEqual(sealAt(floor), echoAt(seal, floor));
  assert.equal(SEAL_MENDED, `echo:${seal.id}`);
  for (const id of ['hall', 'mine']) assert.ok(!outdoors(id), `no rain falls in the ${id}`);
}

// ---- it reaches the seal once the tower is finished and the seal is mended, and he is told once, away from the hill
{
  const w = newWorld(1);
  play(w, 'area hill; wait 2');
  assert.equal(wayShines(w), false);
  w.floors.light = true;
  assert.equal(count(play(w, 'area town; wait 5'), 'way-shines'), 0, 'not while the seal is still fading');
  w.story.done.push(SEAL_MENDED);
  assert.equal(count(play(w, 'area hill; wait 5'), 'way-shines'), 0, 'the hill has the light itself to look at');
  assert.equal(count(play(w, 'area town; wait 5'), 'way-shines'), 1);
  assert.equal(count(play(w, 'wait 5; area forest; wait 5'), 'way-shines'), 0, 'said once');
}

// ---- opening it: nothing to press before the light, the seal gone and a stair in its place after, on the mountain too
{
  const dark = lit('floor 5');
  dark.floors.light = false;
  assert.ok(!has(dark, 'old-way'));
  const w = lit('floor 5; calm'), at = sealAt(areaHere(w));
  assert.ok(has(w, 'old-way') && has(w, SEAL_MENDED));
  assert.equal(areaHere(w), areaHere(w), 'the same state gives the same area');
  assert.ok(has(lit('area mountain'), 'rock-4'), 'the boulder on the mountain');
  stand(w, at.x, at.y + 28);
  assert.equal(count(play(w, 'interact; wait 2'), 'way-opened'), 1);
  assert.ok(w.descent.open && !wayShines(w));
  assert.ok(!has(w, SEAL_MENDED), 'the seal is gone');
  // he cannot run down it before the last mage has had her say (features/trail/look/view.ts)
  play(w, `walk n ${SETTLES - 10}`);
  assert.equal(w.mage.area, 'mine', 'the dust has to settle first');
  play(w, 'walk n 60; wait 80');
  assert.equal(w.mage.area, 'hall', 'straight into her hall');
  assert.ok(Math.hypot(w.mage.x - hallShut.start.x, w.mage.y - hallShut.start.y) < 40, 'where her hall starts him');
  // out again, onto the mountain
  play(w, 'walk s 130; wait 80');
  assert.equal(w.mage.area, 'mountain');
  play(w, 'wait 60');
  assert.equal(w.mage.area, 'mountain', 'he does not come up on the stair itself');
  assert.ok(!has(w, 'rock-4') && has(w, 'old-hatch'));
  play(w, 'walk n 40; wait 80');
  assert.equal(w.mage.area, 'hall', 'and down again from there');
  const again = must(loadSave(saveText(w)), 'the save');
  assert.ok(again.descent.open);
}
{
  // the hall's way out comes up in front of the stair there, on open ground
  const out = must(hallOpen.exits[0], 'the way out'), w = lit('way 1; area mountain'), there = areaHere(w);
  assert.equal(out.to, there.id);
  assert.deepEqual(out.at, { x: HATCH.x, y: HATCH.y + 34 });
  assert.ok(canStand(there, out.at.x, out.at.y, FEET) && !exitAt(there, out.at.x, out.at.y));
}

// ---- a save made in one of the three rooms that used to lie between the stair and her hall comes back on the mountain
for (const room of ['camp', 'four-stones', 'gallery']) {
  const w = lit('way 1; area mountain; wait 1');
  const saved: unknown = JSON.parse(saveText(w).replace(/"version":\d+/g, '"version":28'));
  assert.ok(isRecord(saved) && isRecord(saved.world) && isRecord(saved.world.mage) && isRecord(saved.world.areas));
  Object.assign(saved.world, { descent: { told: true, open: true, solved: ['gap'], won: false, wave: 2, rest: 40 } });
  Object.assign(saved.world.mage, { area: room, x: 300, y: 300 });
  Object.assign(saved.world.areas, { [room]: { actors: [{ id: 'gallery:1:0', kind: 'monster', row: 'capling' }] } });
  delete saved.world.siege;
  const back = must(loadSave(JSON.stringify(saved)), `a save in the ${room}`);
  assert.equal(back.mage.area, 'mountain');
  assert.ok(canStand(areaHere(back), back.mage.x, back.mage.y, FEET) && !exitAt(areaHere(back), back.mage.x, back.mage.y));
  assert.ok(!(room in back.areas));
  assert.deepEqual(back.descent, { told: true, open: true, settles: 0 });
  assert.equal(back.siege.phase, 'before');
  play(back, 'walk n 40; wait 80');
  assert.equal(back.mage.area, 'hall', 'and the game goes on from there');
}

// ---- everything it reports is its own, and a new game has none of it
assert.deepEqual(newWorld().descent, newDescent());
assert.ok(isDescentEvent({ type: 'way-shines' }) && !isDescentEvent({ type: 'duel-began', x: 0, y: 0 }));
assert.ok(Object.keys(DESCENT_BURSTS).length > 0);
for (const e of [{ type: 'way-shines' }, { type: 'way-opened', x: 0, y: 0 }] as const) assert.ok(descentLook.sounds(e).length > 0, `${e.type} makes a sound`);
console.log('descent: ok');
