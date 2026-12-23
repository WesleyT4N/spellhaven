// The way down to the mage queen: when the light reaches the seal, opening it and what stands there from then on, each trial of the
// four stones' room with the shape it gives way to and the ones it does not, the gallery's three waves, what is kept when he
// leaves or is knocked out, and the walk from the mountain to her door and back.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { echoAt } from '../src/features/trail/rules/echoes';
import { ECHOES } from '../src/features/trail/rules/tables';
import { hallShut } from '../src/features/queen/rules/hall';
import { DESCENT_BURSTS, descentLook } from '../src/features/descent/look/look';
import { isDescentEvent } from '../src/features/descent/rules/events';
import { newDescent, wayShines, waveShown } from '../src/features/descent/rules/reading';
import { CAMP, CAMP_AT, CAMP_START, CROWD_MIDDLE, FIGHT_LINE, GALLERY, GALLERY_STONES, sealAt, SMALL_STONES, STONES_ROOM, TRIAL_AT, trialOf, WAVE_SPOTS } from '../src/features/descent/rules/rooms';
import { CAMP_SPELL, REST, SEAL, SEAL_MENDED, TRIALS, WANTS, WAVES, type Trial } from '../src/features/descent/rules/tables';
import { mineFloor } from '../src/features/mine/rules/floor';
import { alive, type Actor } from '../src/game/actors';
import { canStand, TILE, type Area } from '../src/game/area';
import { areaOf } from '../src/game/areas';
import { monsterRow } from '../src/game/data/monsters';
import { RUNES } from '../src/game/data/runes';
import { SHAPE_IDS, type ShapeId } from '../src/game/data/spells';
import { eventsOf, type GameEvent } from '../src/game/events';
import { areaHere, stateIn } from '../src/game/here';
import { IDLE } from '../src/game/intent';
import { loadSave, saveText } from '../src/game/save';
import { outdoors } from '../src/game/sky';
import { newWorld, stepWorld, type World } from '../src/game/world';
import { must } from '../src/must';

const FEET = { halfW: 5, halfD: 3 };
/** A mage with every shape, all four runes and mana to spare, whose tower's light reaches the mended seal. */
function lit(script = 'wait 1', seed = 1): World {
  const w = newWorld(seed);
  w.floors.light = true;
  w.story.done.push(SEAL_MENDED);
  play(w, `teach; mana 999; ${script}`);
  return w;
}
/** The same with the seal open, standing somewhere below. */
function below(area: string, script = 'wait 1'): World {
  const w = lit();
  w.descent.open = true; w.descent.told = true;
  play(w, `area ${area}; mana 999; ${script}`);
  return w;
}
/** Cast in a shape from where he stands, and give back everything that came of it, a bolt's landing included. */
const castAt = (w: World, shape: ShapeId, runes: readonly string[] = ['fire']): GameEvent[] =>
  play(w, `mana 99; ${runes.map(r => `rune ${RUNES.findIndex(x => x.id === r) + 1}`).join('; ')}; shape ${shape}; cast; wait 90`);
/** Put him at a place in map pixels, and turn him. */
const stand = (w: World, x: number, y: number, dir = 'n'): void => { play(w, `tp ${x / TILE} ${y / TILE}; face ${dir}; wait 1`); };
const count = (es: readonly GameEvent[], type: GameEvent['type']): number => es.filter(e => e.type === type).length;
const foes = (w: World): Actor[] => stateIn(w, GALLERY).actors.filter(a => a.kind === 'monster' && alive(a));
const fits = (a: Area, x: number, y: number): boolean => canStand(a, x, y, FEET);
/** Can he walk from one place to another, on a grid of 8 pixels? */
function walks(a: Area, from: { x: number; y: number }, to: { x: number; y: number }): boolean {
  const seen = new Set<string>(), queue: Array<[number, number]> = [[from.x, from.y]];
  for (let next = queue.pop(); next; next = queue.pop()) {
    const [x, y] = next, key = `${x},${y}`;
    if (seen.has(key) || !fits(a, x, y)) continue;
    seen.add(key);
    if (Math.hypot(x - to.x, y - to.y) < 14) return true;
    queue.push([x + 8, y], [x - 8, y], [x, y + 8], [x, y - 8]);
  }
  return false;
}
const doorOf = (a: Area, id: string): { x: number; y: number } => { const e = must(a.exits.find(x => x.id === id), id); return { x: (e.x0 + e.x1) / 2, y: (e.y0 + e.y1) / 2 }; };

// ---- the tables hang together
{
  const seal = must(ECHOES.find(e => e.seal), 'the seal'), floor = mineFloor(SEAL.floor, 1).area;
  assert.equal(seal.floor, SEAL.floor);
  assert.deepEqual(sealAt(floor), echoAt(seal, floor), 'the light falls where the trail has her seal');
  assert.equal(SEAL_MENDED, `echo:${seal.id}`);
  assert.equal(CAMP_SPELL, `echo:${must(ECHOES.find(e => e.half), 'her half-finished spell').id}`);
  assert.deepEqual(echoAt(must(ECHOES.find(e => e.half), 'her spell'), areaOf(CAMP)), CAMP_AT);
  for (const id of [CAMP, STONES_ROOM, GALLERY, 'hall', 'mine']) assert.ok(!outdoors(id), `no rain falls in the ${id}`);
  assert.deepEqual(TRIALS.map(t => WANTS[t]).sort(), [...SHAPE_IDS].sort(), 'one trial for each shape');
  assert.deepEqual([...new Set(WAVES.map(w => w.element))].length, WAVES.length);
  for (const w of WAVES) {
    for (const m of w.monsters) assert.equal(monsterRow(m).weak, w.element, `${m} is weak to the wave's ${w.element}`);
    assert.ok(w.monsters.length <= WAVE_SPOTS.length);
  }
  for (const s of WAVE_SPOTS) assert.ok(fits(areaOf(GALLERY), s.x, s.y), `a monster fits at ${s.x}, ${s.y}`);
}

// ---- the light reaches the seal once the tower is finished and the seal is mended, and he is told once, away from the hill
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
  assert.ok(areaHere(dark).props.every(p => p.id !== 'old-way'));
  const w = lit('floor 5; calm'), at = sealAt(areaHere(w));
  assert.ok(areaHere(w).props.some(p => p.id === 'old-way') && areaHere(w).props.some(p => p.id === SEAL_MENDED));
  assert.equal(areaHere(w), areaHere(w), 'the same state gives the same area');
  assert.ok(must(areaHere(lit('area mountain')).props.some(p => p.id === 'rock-4'), 'the boulder on the mountain'));
  stand(w, at.x, at.y + 28);
  assert.equal(count(play(w, 'interact; wait 2'), 'way-opened'), 1);
  assert.ok(w.descent.open && !wayShines(w));
  assert.ok(areaHere(w).props.every(p => p.id !== SEAL_MENDED), 'the seal is gone');
  // down it, and out onto the mountain
  play(w, 'walk n 40; wait 80');
  assert.equal(w.mage.area, CAMP);
  play(w, 'walk s 60; wait 80');
  assert.equal(w.mage.area, 'mountain');
  play(w, 'wait 60');
  assert.equal(w.mage.area, 'mountain', 'he does not come up on the stair itself');
  assert.ok(areaHere(w).props.every(p => p.id !== 'rock-4'));
  play(w, 'walk n 40; wait 80');
  assert.equal(w.mage.area, CAMP, 'and down again from there');
  const again = must(loadSave(saveText(w)), 'the save');
  assert.ok(again.descent.open);
}

// ---- the camp: the door waits for her spell, and the slate teaches a Wall to whoever has not learned it
{
  const w = below(CAMP), north = doorOf(areaOf(CAMP), 'camp-on');
  assert.ok(!walks(areaHere(w), CAMP_START, north), 'the slab is down');
  const old = must(areaHere(w).props.find(p => p.id === CAMP_SPELL), 'her spell');
  assert.ok(walks(areaHere(w), CAMP_START, { x: old.x, y: old.y + 26 }));
  stand(w, old.x, old.y + 26);
  assert.equal(count(castAt(w, 'spray', ['earth']), 'slab-opened'), 0);
  const ev = castAt(w, 'ring', ['earth']);
  assert.equal(count(ev, 'slab-opened'), 1);
  assert.ok(walks(areaHere(w), CAMP_START, north), 'the slab is up');
  assert.ok(areaHere(w).props.every(p => p.use === undefined), 'he knows how a Wall is drawn');

  const raw = below(CAMP);
  raw.spells.shapes = raw.spells.shapes.filter(s => s !== 'wall');
  const slate = must(areaHere(raw).props.find(p => p.id === 'slate'), 'the slate');
  stand(raw, slate.x, slate.y + 16);
  play(raw, 'interact; wait 2');
  assert.ok(raw.spells.shapes.includes('wall'));
}

// ---- the four trials: each shuts the way on, gives way to its own shape and no other, of any element, and stays that way
/** Where he stands to cast at a trial, and which way he looks. */
const BEFORE: Record<Trial, { x: number; y: number; dir: string }> = {
  gap: { x: TRIAL_AT.gap.x, y: 36.2 * TILE, dir: 'n' }, crowd: { ...CROWD_MIDDLE, dir: 'e' },
  roots: { x: TRIAL_AT.roots.x, y: TRIAL_AT.roots.y + 26, dir: 'n' }, stream: { x: TRIAL_AT.stream.x, y: 7.5 * TILE, dir: 'n' },
};
/** A place just past each. */
const PAST: Record<Trial, { x: number; y: number }> = { gap: { x: 11 * TILE, y: 30 * TILE }, crowd: { x: 11 * TILE, y: 20 * TILE }, roots: { x: 11 * TILE, y: 11.4 * TILE }, stream: { x: 11 * TILE, y: 3 * TILE } };
TRIALS.forEach((trial, i) => {
  const w = below(STONES_ROOM), from = BEFORE[trial];
  w.descent.solved = TRIALS.slice(0, i);
  assert.ok(walks(areaHere(w), areaHere(w).start, from), `he can walk to the ${trial}`);
  assert.ok(!walks(areaHere(w), areaHere(w).start, PAST[trial]), `the ${trial} is in the way`);
  stand(w, from.x, from.y, from.dir);
  for (const shape of SHAPE_IDS.filter(s => s !== WANTS[trial])) for (const runes of [['fire'], ['earth', 'earth']]) {
    stand(w, from.x, from.y, from.dir);
    const ev = castAt(w, shape, runes);
    assert.ok(!w.descent.solved.includes(trial), `a ${shape} does not do for the ${trial}`);
    assert.ok(eventsOf(ev, 'trial-solved').length === 0);
    // out of reach of the orb there is nothing to say; anything that lands is answered
    if (trial !== 'gap') assert.deepEqual(eventsOf(ev, 'trial-struck').map(e => e.trial), [trial], `a ${shape} at the ${trial} is answered`);
  }
  for (const rune of RUNES) {
    const v = below(STONES_ROOM);
    v.descent.solved = TRIALS.slice(0, i);
    stand(v, from.x, from.y, from.dir);
    const xp = v.progress.xp, ev = castAt(v, WANTS[trial], [rune.id]);
    assert.deepEqual(eventsOf(ev, 'trial-solved').map(e => e.trial), [trial], `${rune.id} ${WANTS[trial]} at the ${trial}`);
    assert.ok(v.progress.xp > xp);
    assert.ok(walks(areaHere(v), areaHere(v).start, PAST[trial]), `the way past the ${trial} is open`);
    assert.equal(count(castAt(v, WANTS[trial], [rune.id]), 'trial-solved'), 0, 'once');
    assert.deepEqual(must(loadSave(saveText(v)), 'the save').descent.solved, TRIALS.slice(0, i + 1));
  }
});
// a Ring from a little off the middle still reaches every small stone, and one from beside them rings only some
{
  for (const [dx, dy] of [[0, 0], [7, 0], [-7, 0], [0, 6], [0, -6]] as const) {
    const w = below(STONES_ROOM); w.descent.solved = ['gap'];
    stand(w, CROWD_MIDDLE.x + dx, CROWD_MIDDLE.y + dy);
    assert.equal(count(castAt(w, 'ring'), 'trial-solved'), 1, `a Ring from ${dx}, ${dy}`);
  }
  const w = below(STONES_ROOM); w.descent.solved = ['gap'];
  stand(w, CROWD_MIDDLE.x, CROWD_MIDDLE.y + 62);
  const ev = castAt(w, 'ring'), rang = eventsOf(ev, 'stones-rang');
  assert.equal(count(ev, 'trial-solved'), 0);
  assert.ok(rang.length === 1 && must(rang[0], 'the ring').at.length < SMALL_STONES.length);
}
assert.equal(trialOf('roots:1'), 'roots');
assert.equal(trialOf('roots'), null, 'a picture is not a target');

// ---- the gallery: nothing until he is well in, three waves, the stones showing what each is weak to, and the door at the end
{
  const w = below(GALLERY), north = doorOf(areaOf(GALLERY), 'gallery-on');
  play(w, 'wait 200');
  assert.equal(w.descent.wave, 0);
  assert.ok(!walks(areaHere(w), areaHere(w).start, north));
  stand(w, areaHere(w).start.x, FIGHT_LINE - 4);
  WAVES.forEach((wave, i) => {
    assert.equal(w.descent.wave, i + 1);
    assert.equal(waveShown(w), wave);
    const signs = (): string[] => areaHere(w).props.filter(p => p.id.startsWith('wave-stone')).map(p => p.sprite);
    assert.deepEqual(signs(), GALLERY_STONES.map(() => `props/tower-stone-${wave.element}-lit.png`), 'both stones show it before it comes');
    const came = eventsOf(play(w, `wait ${REST}`), 'wave-came');
    assert.deepEqual(came.map(e => [e.wave, e.element, e.at.length]), [[i + 1, wave.element, wave.monsters.length]]);
    assert.deepEqual(foes(w).map(a => a.row).sort(), [...wave.monsters].sort());
    const minutes = w.time.minutes;
    w.mage.hp = w.mage.maxHp;
    play(w, 'wait 30');
    assert.equal(w.time.minutes, minutes, 'the clock stands still for the fight');
    for (const a of foes(w)) a.hp = 0;
    w.mage.hp = w.mage.maxHp;
    const end = play(w, 'wait 2');
    assert.equal(count(end, 'slab-opened'), i === WAVES.length - 1 ? 1 : 0);
  });
  assert.ok(w.descent.won && waveShown(w) === null);
  assert.ok(walks(areaHere(w), areaHere(w).start, north));
  assert.ok(areaHere(w).props.filter(p => p.id.startsWith('wave-stone')).every(p => p.sprite === 'props/tower-stone.png'));
  // it stays won, and the way on goes to the queen's hall, whose way out leads back in here
  play(w, 'wait 300');
  assert.equal(foes(w).length, 0);
  assert.equal(must(loadSave(saveText(w)), 'the save').descent.won, true);
  stand(w, north.x, 2 * TILE);
  play(w, 'walk n 40; wait 80');
  assert.equal(w.mage.area, 'hall');
  { const at = must(areaOf(GALLERY).exits.find(e => e.to === 'hall'), 'the way on').at; assert.ok(Math.hypot(at.x - hallShut.start.x, at.y - hallShut.start.y) < 1, 'where her hall starts him'); }
  play(w, 'walk s 130; wait 80');
  assert.equal(w.mage.area, GALLERY);
  assert.ok(fits(areaHere(w), w.mage.x, w.mage.y));
}

// ---- leaving the fight, or being knocked out of it, starts it over; what is open stays open
{
  const w = below(GALLERY);
  stand(w, areaHere(w).start.x, FIGHT_LINE - 4);
  play(w, `wait ${REST + 1}`);
  assert.ok(foes(w).length > 0);
  play(w, 'area four-stones; wait 2');
  assert.deepEqual([w.descent.wave, foes(w).length], [0, 0]);
  play(w, 'area gallery; wait 1');
  stand(w, areaHere(w).start.x, FIGHT_LINE - 4);
  play(w, `wait ${REST + 1}`);
  assert.equal(w.descent.wave, 1);
  w.mage.hp = 1;
  for (let n = 0; w.descent.wave > 0 && n < 1200; n++) stepWorld(w, IDLE);
  play(w, 'wait 200');
  assert.ok(w.mage.hp > 1 && Math.abs(w.mage.y - areaHere(w).start.y) < 2, 'the monsters come to him, and he wakes at the way in');
  assert.deepEqual([w.descent.wave, w.descent.won, w.descent.open, foes(w).length], [0, false, true, 0]);
}

// ---- every room can be walked end to end once it is solved, and arriving never puts him on an exit or in a wall
{
  const w = below(CAMP);
  w.story.done.push(CAMP_SPELL); w.descent.solved = [...TRIALS]; w.descent.won = true;
  for (const [id, south, north] of [[CAMP, 'camp-out', 'camp-on'], [STONES_ROOM, 'stones-out', 'stones-on'], [GALLERY, 'gallery-out', 'gallery-on']] as const) {
    play(w, `area ${id}; wait 1`);
    const a = areaHere(w);
    assert.ok(walks(a, doorOf(a, south), doorOf(a, north)), `${id} is open from end to end`);
    for (const e of a.exits) {
      play(w, `area ${e.to}; wait 1`);
      const there = areaHere(w);
      assert.ok(fits(there, e.at.x, e.at.y), `${e.id} leads to open ground`);
      assert.ok(there.exits.every(x => e.at.x < x.x0 || e.at.x > x.x1 || e.at.y < x.y0 || e.at.y > x.y1), `${e.id} does not come out on an exit`);
    }
  }
}

// ---- everything it reports is its own, and a new game has none of it
assert.deepEqual(newWorld().descent, newDescent());
assert.ok(isDescentEvent({ type: 'way-shines' }) && !isDescentEvent({ type: 'duel-began', x: 0, y: 0 }));
assert.ok(Object.keys(DESCENT_BURSTS).length > 0);
const reports: readonly GameEvent[] = [
  { type: 'way-shines' }, { type: 'way-opened', x: 0, y: 0 }, { type: 'slab-opened', x: 0, y: 0 }, { type: 'wave-came', wave: 1, element: 'fire', at: [] },
  ...TRIALS.map((trial): GameEvent => ({ type: 'trial-solved', trial, x: 0, y: 0 })), ...WAVES.map(({ element }): GameEvent => ({ type: 'wave-near', wave: 1, element })),
];
for (const e of reports) assert.ok(isDescentEvent(e) && descentLook.sounds(e).length > 0, `${e.type} makes a sound`);
console.log('descent: ok');
