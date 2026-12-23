// The last mage's trail: each old spell stands where a mage can reach it and blocks the way, another spell is told
// apart from the same one, the same one undoes a lesson for good and mends the seal, which goes on standing, and
// none of it comes back after a save. Her seal stands on its one floor of the mine, on every layout.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { canStand, TILE, type Area } from '../src/game/area';
import { areaOf } from '../src/game/areas';
import { mineFloor } from '../src/features/mine/rules/floor';
import { echoAt, echoDone, echoesIn, echoKey } from '../src/features/trail/rules/echoes';
import { ECHOES, LESSON_XP } from '../src/features/trail/rules/tables';
import { RUNES } from '../src/game/data/runes';
import { shapeRow, SHAPE_IDS, spellFor, START_SHAPES } from '../src/game/data/spells';
import { eventsOf } from '../src/game/events';
import { areaHere } from '../src/game/here';
import { loadSave, saveText } from '../src/game/save';
import { matchOf, trailDone } from '../src/features/trail/rules/trail';
import { newWorld, type World } from '../src/game/world';
import { answerMark } from '../src/scenes/answerMark';
import { MARK_HALF } from '../src/scenes/requestView';
import { must } from '../src/must';

/** Is the point blocked for something with next to no feet? */
const solidAt = (a: Area, x: number, y: number): boolean => !canStand(a, x, y, { halfW: 1, halfD: 1 });
const runeNo = (id: string): number => RUNES.findIndex(r => r.id === id) + 1;
/** A plain world in the morning with the mage standing south of an old spell, facing it, as near as its shape needs. */
function before(id: string): World {
  const e = must(ECHOES.find(x => x.id === id), id), w = newWorld();
  play(w, `calm; wait 1; clock 7:00; ${e.floor === undefined ? `area ${e.area}` : `floor ${e.floor}`}; calm; mana 99`);
  const at = echoAt(e, areaHere(w)), foot = e.shape === 'bolt' ? 60 : e.box.down + 14;
  play(w, `tp ${at.x / TILE} ${(at.y + foot) / TILE}; face n; wait 1`);
  return w;
}
const castAt = (w: World, runes: readonly string[], shape: string): ReturnType<typeof play> =>
  play(w, `mana 99; ${runes.map(r => `rune ${runeNo(r)}`).join('; ')}; shape ${shape}; cast; wait 90`);

// ---- one for each element and each shape, and the first two need nothing a new game lacks; the one on the way down is over and above them
const TRAIL = ECHOES.filter(e => !e.half);
assert.deepEqual(TRAIL.map(e => e.runes.join()).sort(), RUNES.map(r => r.id).sort());
assert.deepEqual(TRAIL.map(e => e.shape).sort(), [...SHAPE_IDS].sort());
assert.ok(ECHOES.slice(0, 2).every(e => START_SHAPES.includes(e.shape)));

for (const e of ECHOES) {
  let w = before(e.id);
  const prop = (x: World): boolean => areaHere(x).props.some(p => p.id === echoKey(e.id));
  assert.ok(prop(w), `${e.id} stands in ${e.area}`);
  assert.equal(areaHere(w), areaHere(w), 'the same old spells give the same area, not a new one each time it is asked for');
  const at = echoAt(e, areaHere(w));
  assert.ok(solidAt(areaHere(w), at.x, at.y), `${e.id} blocks the way`);
  assert.ok(!solidAt(areaHere(w), w.mage.x, w.mage.y), `there is room to stand before ${e.id}`);

  // ---- the wrong element, and the right one in the wrong shape
  const other = must(RUNES.find(r => !e.runes.includes(r.id)), 'another rune').id;
  const wrongShape = e.shape === 'spray' ? 'ring' : 'spray';
  // near enough for a spray to reach
  play(w, `tp ${at.x / TILE} ${(at.y + e.box.down + 14) / TILE}; face n; wait 1`);
  for (const [runes, shape] of [[[other], e.shape], [e.runes, wrongShape]] as const) {
    const ev = castAt(w, runes, shape);
    assert.deepEqual(eventsOf(ev, 'echo-struck').map(x => x.echo), [e.id], `${runes.join()} ${shape} at ${e.id} is answered`);
    assert.equal(eventsOf(ev, 'echo-answered').length, 0);
    assert.ok(!echoDone(w, e.id) && prop(w));
  }

  // ---- the same spell
  w = before(e.id);
  const xp = w.progress.xp, ev = castAt(w, e.runes, e.shape);
  assert.deepEqual(eventsOf(ev, 'echo-answered').map(x => [x.echo, x.seal]), [[e.id, !!e.seal]], `the same spell answers ${e.id}`);
  assert.ok(w.progress.xp >= xp + LESSON_XP);
  assert.equal(prop(w), !!e.seal, 'a lesson is gone, a seal stands');
  assert.equal(solidAt(areaHere(w), at.x, at.y), !!e.seal);
  // answered once: the same spell again does nothing more
  assert.equal(eventsOf(castAt(w, e.runes, e.shape), 'echo-answered').length, 0);
  const again = must(loadSave(saveText(w)), 'the save');
  assert.ok(echoDone(again, e.id), 'it stays answered after a save');
  assert.equal(trailDone(again).done, 1);
}

// ---- how close a cast came
const fire = must(ECHOES.find(e => e.id === 'old-fire'), 'old-fire');
const spell = (runes: string[], shape: Parameters<typeof shapeRow>[0]): string => must(spellFor(runes, shape), 'a spell').id;
assert.deepEqual(matchOf(fire, spell(['fire'], 'bolt')), { runes: ['fire'], shape: true, whole: true });
assert.deepEqual(matchOf(fire, spell(['fire'], 'spray')), { runes: ['fire'], shape: false, whole: false });
assert.deepEqual(matchOf(fire, spell(['water'], 'bolt')), { runes: [], shape: true, whole: false });
assert.equal(matchOf(fire, spell(['fire', 'fire'], 'bolt')).whole, false, 'the greater spell is another spell');

// ---- the seal is on its own floor alone, and clear of everything on whatever layout the floor has
const seal = must(ECHOES.find(e => e.seal), 'the seal'), w = newWorld();
play(w, 'wait 1; floor 4');
assert.equal(echoesIn(w, 'mine').length, 0);
for (let seed = 1; seed <= 200; seed++) {
  const plan = mineFloor(must(seal.floor, 'its floor'), seed), at = echoAt(seal, plan.area);
  for (const [dx, dy] of [[-seal.box.halfW, 0], [seal.box.halfW, 0], [0, -seal.box.up], [0, seal.box.down], [0, seal.box.down + 14], [0, 0]] as const) {
    assert.ok(!solidAt(plan.area, at.x + dx, at.y + dy), `seed ${seed}: the seal's ground is clear at ${dx},${dy}`);
  }
}
// and the others stand on open ground, clear of the area's own props
for (const e of ECHOES.filter(x => x.floor === undefined)) {
  const area = areaOf(e.area), at = echoAt(e, area);
  for (const dx of [-e.box.halfW, 0, e.box.halfW]) for (const dy of [-e.box.up, 0, e.box.down, e.box.down + 14]) {
    assert.ok(!solidAt(area, at.x + dx, at.y + dy), `${e.id}'s ground is clear at ${dx},${dy}`);
  }
}
// ---- the answer to a wrong spell is shown whole: a spell of two runes has three parts, more than a mark's card holds unless it says so
for (const parts of [1, 2, 3]) {
  const mark = answerMark(newWorld(), Array.from({ length: parts }, () => ({ icon: 'shape_ring', right: true })), 20);
  assert.ok(Math.max(MARK_HALF, mark.half ?? 0) >= (parts - 1) * 15 + 14, `an answer of ${parts} parts is cut off`);
}

console.log('trail: ok');
