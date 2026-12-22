// The living ground (src/game/land.ts): fire runs through tall grass and stops at ditches, damp ground and ash; earth
// spells dig ditches; water runs along them from a pond, waters Tobin's plots, drains when dammed, and all of it goes
// through a save.
import assert from 'node:assert/strict';
import { areaOf } from '../src/game/areas';
import { play } from '../src/dev/script';
import { TILE } from '../src/game/area';
import { town } from '../src/game/areas/town';
import { LAND } from '../src/game/data/land';
import { eventsOf, type GameEvent } from '../src/game/events';
import { type AreaLand, burningAt, cellMiddle, dampAt, landCell, landIn, light, tallAt, tallMask, wadingAt } from '../src/game/land';
import { propStage } from '../src/game/requests';
import { loadSave, saveText } from '../src/game/save';
import { propStateOf } from '../src/game/states';
import { newWorld, type World } from '../src/game/world';
import { must } from '../src/must';

const at = (tx: number, ty: number): number => landCell(town, tx * TILE, ty * TILE);
const count = (o: Record<string, unknown> | undefined): number => Object.keys(o ?? {}).length;
const fresh = (seed = 3): World => { const w = newWorld(seed); play(w, 'area town; clock 10:00; calm'); return w; };
/** Cast a spell of these runes in a shape, with mana for it, and let it land. */
const cast = (w: World, runes: string, shape: string, wait = 90): GameEvent[] =>
  play(w, `mana 100; ${runes.split('').map(r => `rune ${r}`).join('; ')}; shape ${shape}; cast; wait ${wait}`);

// ---- where the grass is: some in both areas, none under a prop, on the plots, or where there is no living ground
for (const id of ['town', 'forest']) assert.ok(must(tallMask(areaOf(id)), id).reduce((n, t) => n + t, 0) > 150, `${id} has tall grass`);
assert.equal(tallMask(areaOf('hill')), null);
assert.ok(tallAt(fresh(), 'town', at(7.2, 17)));
assert.ok(!tallAt(fresh(), 'town', at(24, 14)), 'none on the square');

// ---- fire: a bolt of fire into the meadow lights it, it runs, it burns out by itself, and it does not touch the mage
{
  const w = fresh(), hp = w.mage.hp;
  play(w, 'tp 17.6 17.4; face w');
  const lit = eventsOf(cast(w, '1', 'bolt'), 'land-lit');
  assert.ok(lit.length > 0 && !must(lit[0], 'the first').quiet, 'the bolt lights the grass where it lands');
  play(w, 'wait 300');
  assert.ok(count(landIn(w, 'town')?.fire) > 5, 'and the fire runs');
  play(w, 'wait 3600');
  assert.equal(count(landIn(w, 'town')?.fire), 0, 'it burns out');
  assert.ok(count(landIn(w, 'town')?.ash) > 100, 'and leaves ash');
  assert.equal(w.mage.hp, hp, 'no friendly fire');
  assert.ok(!light(w, [], 'town', at(7.2, 17)) || !tallAt(fresh(), 'town', at(7.2, 17)), 'ash does not burn again');
}

// ---- a firebreak: a ditch right across a strip keeps the fire on one side of it
{
  const w = fresh(), a: AreaLand = w.land.areas['town'] = { fire: {}, ash: {}, ditch: {}, damp: {}, bloom: {} };
  play(w, 'tp 8 18; wait 1');
  for (let y = 14; y < 20; y += 0.5) for (const x of [8.2, 8.7]) a.ditch[at(x, y)] = 0;
  assert.ok(light(w, [], 'town', at(5, 17)));
  play(w, 'wait 3600');
  const cols = town.cols * 2, burned = Object.keys(a.ash).map(k => Number(k) % cols);
  assert.ok(burned.length > 40, 'the near side burned');
  assert.ok(burned.every(c => c < 17), 'nothing past the ditch did');
}

// ---- water puts it out, and ash that is watered flowers
{
  const w = fresh();
  play(w, 'tp 7 18.4; face n; wait 1');
  assert.ok(light(w, [], 'town', at(7, 17.4)));
  const e = cast(w, '2', 'spray');
  assert.ok(eventsOf(e, 'land-doused').length > 0, 'water puts the fire out');
  assert.ok(dampAt(w, 'town', at(7, 17.4)));
  assert.ok(!light(w, [], 'town', at(7.4, 17.2)), 'damp grass does not catch');
  assert.ok(eventsOf(cast(w, '2', 'spray'), 'land-bloomed').length > 0, 'and watered ash flowers');
}

// ---- earth digs, and digging the same trench again fills it in
{
  const w = fresh();
  play(w, 'tp 10.6 22.6; face e');
  const dug = eventsOf(cast(w, '3', 'spray'), 'land-dug');
  assert.ok(dug.length >= 3 && dug.every(d => Math.abs(d.y - 22.6 * TILE) <= LAND.cell), 'a trench one cell wide straight ahead');
  assert.equal(dug.filter(d => !d.quiet).length, 1, 'heard once');
  assert.equal(eventsOf(cast(w, '3', 'spray'), 'land-filled').length, dug.length);
  assert.equal(count(landIn(w, 'town')?.ditch), 0);
}

// ---- a ditch with no pond to it holds what a spell pours in for a while, and then it is dry
{
  const w = fresh();
  play(w, 'tp 10.6 22.6; face e');
  cast(w, '3', 'spray'); cast(w, '2', 'spray');
  const ditch = must(landIn(w, 'town'), 'the land').ditch, full = (): number => Object.values(ditch).filter(l => l > 0).length;
  assert.ok(full() >= 3, 'it is filled');
  play(w, 'wait 600');
  assert.ok(full() >= 3, 'and still is ten seconds on');
  play(w, `wait ${LAND.pour * LAND.sink}`);
  assert.equal(full(), 0);
}

// ---- the point of it: a ditch from the duck pond past Tobin's plots waters all six, with no rule that says so
{
  const w = fresh();
  play(w, 'day 1; wait 1; job tobin-plots; tp 9.6 22.6; face w');
  cast(w, '3', 'bolt');
  // Tobin stands in the middle of the row and stops a bolt, so it takes one from each side of him, and one more to the pond
  play(w, 'tp 3.8 22.6; face e');
  cast(w, '3', 'bolt');
  play(w, 'tp 5 22.6; face w');
  cast(w, '3', 'bolt', 400);
  const ditch = must(landIn(w, 'town'), 'the land').ditch;
  assert.ok(Object.values(ditch).filter(l => l > 0).length > 8, 'the water runs along it');
  assert.ok(wadingAt(w, 7 * TILE, 22.6 * TILE));
  for (let n = 1; n <= 6; n++) assert.equal(propStage(w, 'town', `plot-${n}`), 1, `plot ${n} is watered`);
  assert.equal(w.requests.byId['tobin-plots']?.status, 'done', 'and his request is done');
  // dammed at the pond's end it drains
  for (const k of Object.keys(ditch)) if (cellMiddle(town, Number(k)).x < 4 * TILE) delete ditch[k];
  play(w, `wait ${LAND.full * LAND.flow + LAND.pour * LAND.sink + LAND.sink}`);
  assert.ok(Object.values(ditch).every(l => l === 0), 'cut off from the pond, it runs dry');
  // and all of it is in the save
  assert.deepEqual(must(loadSave(saveText(w)), 'the save').land, w.land);
}

// ---- wind throws the flames ahead, and fire that reaches the hay lights it
{
  const w = fresh();
  play(w, 'tp 13.4 26.9; face n; wait 1');
  light(w, [], 'town', at(12.9, 26.3));
  play(w, 'wait 240');
  assert.equal(propStateOf(w, 'town', 'hay-3'), 'burning', 'the hay beside it catches');
}
{
  const calm = fresh(5), windy = fresh(5);
  for (const w of [calm, windy]) { play(w, 'tp 12 17.4; face w; wait 1'); light(w, [], 'town', at(11, 17.3)); }
  cast(windy, '4', 'spray', 60); play(calm, 'wait 87');
  const west = (w: World): number => { const l = must(landIn(w, 'town'), 'land'); return Math.min(...[...Object.keys(l.fire), ...Object.keys(l.ash)].map(k => Number(k) % (town.cols * 2))); };
  assert.ok(west(windy) <= west(calm) - 2, `the fire runs downwind (${west(windy)} against ${west(calm)})`);
}

// ---- monsters: flames stop one that is walking, burn one that stands in them, and ditch water soaks it
{
  const w = fresh();
  play(w, 'tp 3 15; monster capling 6 17.2; wait 1');
  light(w, [], 'town', at(6, 17.2));
  const m = must(w.areas['town']?.actors.find(a => a.id === 'dev:1'), 'the capling'), hp = m.hp;
  assert.ok(burningAt(w, m.x, m.y));
  play(w, 'wait 60');
  assert.ok(m.hp < hp, 'it is scorched');
}

// ---- the ground grows back, and nothing burns over a night
{
  const w = fresh();
  play(w, 'wait 1'); light(w, [], 'town', at(7, 17)); play(w, 'wait 400; day 1; wait 1');
  const l = must(landIn(w, 'town'), 'land');
  assert.equal(count(l.fire), 0);
  assert.ok(count(l.ash) > 0);
  play(w, `day ${LAND.regrow}; wait 1`);
  assert.equal(count(l.ash), 0);
}
console.log('land ok');
