// Property tests for the core rules: instead of a few hand-picked cases, fast-check plays thousands of random
// games and checks that the things that must always be true stay true. When one fails it prints the smallest
// input that breaks it and a seed to replay it.
//
// A new core rule should come with the property it must keep (see docs/architecture/testing.md).
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { UPGRADE, UPGRADES } from '../src/game/data/upgrades';
import { describe } from '../src/dev/ascii';
import { alive, DIRS, isPillar, dirOf, dirToward, hurt, mend, MONSTER_BODY, newActor, vecOf, WALKER_FEET, type Actor, type Dir } from '../src/game/actors';
import { type Face, areaH, areaW, canStand, exitAt, HEAD_ROOM, moveActor, newArea, PERSONAL_SPACE, propAt, roomNear, shotPropAt, terrainAtPx, TERRAINS, TILE } from '../src/game/area';
import { groundLayers, LAYER_ORDER } from '../src/game/ground';
import { heightAt, STEEP, steepAt } from '../src/game/height';
import { AREAS, areaOf } from '../src/game/areas';
import { ROOM } from '../src/game/areas/room';
import { GRID, furniture, groundOf, roomFault } from '../src/game/furniture';
import { areaIn } from '../src/game/here';
import { DOORS, town } from '../src/game/areas/town';
import { addItem, BAR_SLOTS, countItem, holdingStaff, HOME, newBag, removeItem } from '../src/game/bag';
import { ripe } from '../src/game/gather';
import { canHold } from '../src/game/hotbar';
import { ITEMS, itemRow } from '../src/game/data/items';
import { recipeRow, RECIPES } from '../src/game/data/recipes';
import { repairRow } from '../src/game/data/repairs';
import { BENCH_USE, BREWING, canBrew } from '../src/game/alchemy';
import { QUICK_SLOTS } from '../src/game/consume';
import { stock, STORE_USE, storeOpen } from '../src/game/store';
import { gameMinutes } from '../src/game/clock';
import { plantRow } from '../src/game/data/plants';
import { STEP_HZ } from '../src/game/clock';
import { ALL_REQUESTS, requestRow, type Goal } from '../src/game/data/requests';
import { RUNES } from '../src/game/data/runes';
import { SKILLS, TWIN_RUNES } from '../src/game/data/skills';
import { skillRow } from '../src/game/skills';
import { MAX_RUNES, SHAPE_IDS, spellFor, spellRow, SPELLS } from '../src/game/data/spells';
import { baseDamage, landEffect, shelled, TAGS, type Tag } from '../src/game/effects';
import { eventsOf, type GameEvent } from '../src/game/events';
import { LAND } from '../src/game/data/land';
import { openWater, tallMask } from '../src/game/land';
import { isSoaked, VILLAGERS } from '../src/game/data/villagers';
import { EFFECTS, fxFrame } from '../src/game/fx';
import { IDLE, type Act, type Intent } from '../src/game/intent';
import { cropRow } from '../src/game/data/crops';
import { canPlot, MAX_PLOTS, plotKey } from '../src/game/garden';
import { treeRow } from '../src/features/timber/rules/tables';
import { cutsIn, felled, standsOn } from '../src/features/timber/rules/timber';
import { HIT_FEEL, liveSteps, stepHitPause, tierOf } from '../src/game/hitFeel';
import { ACCEL_STEPS, CAST_WALK, MAX_STEP_DIST, DODGE_INVULN, DODGE_STEPS, dodgeSpeed, LOCK_RANGE, MANA_REGEN_STEPS, USE_WALK, WALK_SPEED } from '../src/game/mage';
import { MAGE_HP, MAGE_MANA } from '../src/game/mage';
import { isBoss, monsterRow, MONSTERS, RESIST_DAMAGE, WEAK_DAMAGE } from '../src/game/data/monsters';
import { MONSTER, spawnMonster } from '../src/game/monsters';
import { AIM_CONE, aimShot, SHOT_PAD, WALL_STEPS } from '../src/game/spells';
import { grant, levelOf, skillPoints, unlocked } from '../src/game/progress';
import { leaves } from '../src/game/goals';
import { noteDeed, requestProgress, type RequestStatus } from '../src/game/requests';
import { propStage } from '../src/game/stages';
import { DISCOVERY_XP, SHAPE_XP, FIZZLE_MANA, runeKnown, runeSlots } from '../src/game/runes';
import { newRng, pick, rand, randInt } from '../src/game/rng';
import { loadSave, saveText } from '../src/game/save';
import { DAY_END, DAY_START, isDefenseDay, LATE_WAKE } from '../src/game/calendar';
import { HOME_AREA, nearBed, NIGHT_STEPS_PER_MINUTE, STEPS_PER_MINUTE } from '../src/game/time';
import { DEFENSE, feetOf, DEFENSES_UNLOCK, distToInn, innHealth, nightAhead, nightOn, placeRefusal, wayToInn } from '../src/game/defense';
import { WARDS, wardRow } from '../src/game/data/wards';
import { GATES } from '../src/game/data/waves';
import { addFriendship, HEART_POINTS, hearts, injured, isEvening, leading as storyLeading, MAX_HEARTS, VILLAGER_SPEED } from '../src/game/villagers';
import { beatRow, DEFAULT_TOWN } from '../src/game/data/story';
import { cleanName, inIntro, objective, wayTo } from '../src/game/story';
import { CROSS_STEPS, crossSteps } from '../src/game/crossing';
import { newGame, newWorld, stepWorld, WORLD_VERSION, type World } from '../src/game/world';
import { actorsHere, areaHere, stateHere, stateIn } from '../src/game/here';
import { REACH, REACH_RADIUS } from '../src/game/reach';
import { useHint } from '../src/game/useHint';
import { must } from '../src/must';
import { RUNS } from './helpers/depth';
import { jsonCopy } from './helpers/json';
import { dropsIn, PIECE_FEET, PULL, SETTLE, spill } from '../src/game/drops';
import { keysOf } from '../src/guards';
import { HIGH_LEVEL, holdsWater, lowestAt, tideFalling, tideLevel } from '../src/game/tide';
import { BANKED } from '../src/game/actors';
import { beach, CREEK_NECK } from '../src/game/areas/beach';
import { LONGEST, propStateOf, pushShare, STATE_IDS, STATE_STEPS, stateOf, stepStates, type StateId } from '../src/game/states';

/** `PROPS_PART=2/4` checks only every fourth property, from the third on: tests/run.ts splits this file over the cores that way. */
const partMatch = /^(\d+)\/(\d+)$/.exec(process.env.PROPS_PART ?? '');
const PART = Number(partMatch?.[1] ?? 0), PARTS = Number(partMatch?.[2] ?? 1);
let checks = 0;
/** What the mage has of an item: in the bag, and spilled on the ground (or flying to him) waiting to go in. */
const owned = (w: World, item: string): number => countItem(w.bag, item) + w.drops.list.reduce((n, d) => n + (d.item === item ? d.count : 0), 0);

const check = <T>(name: string, arb: fc.Arbitrary<T>, prop: (v: T) => void, runs = RUNS): void => {
  if (checks++ % PARTS !== PART || (process.env.FC_ONLY && !name.includes(process.env.FC_ONLY))) return;
  const t0 = Date.now();
  try {
    fc.assert(fc.property(arb, prop), { numRuns: runs, ...(process.env.FC_SEED ? { seed: Number(process.env.FC_SEED), path: process.env.FC_PATH } : {}) });
    if (process.env.FC_TIMES) console.log(`${Date.now() - t0} ms  ${name}`);
  } catch (e) {
    console.error(`property failed: ${name}`);
    throw e;
  }
};

// --- generators ---------------------------------------------------------------------------------------------
const axis = fc.constantFrom(-1, 0, 1);
/** A stretch of play: one intent held for a while, sometimes with a press on its first step. */
const stretch = fc.record({
  hold: fc.integer({ min: 1, max: 45 }),
  x: axis, y: axis,
  press: fc.constantFrom('none', 'none', 'none', 'cast', 'cast', 'dodge', 'dodge', 'rune0', 'rune1', 'rune2', 'rune3', 'interact', 'quick', 'saved', 'lock', 'next', 'last', 'clear', 'wall', 'ring', 'bolt'),
});
/** A whole session as one intent per step. */
const session: fc.Arbitrary<Intent[]> = fc.array(stretch, { minLength: 1, maxLength: 40 }).map(parts => parts.flatMap(p => {
  const held: Intent = { ...IDLE, x: p.x, y: p.y };
  const first: Intent = { ...held, cast: p.press === 'cast', dodge: p.press === 'dodge', interact: p.press === 'interact', saved: p.press === 'saved', lock: p.press === 'lock',
    rune: p.press.startsWith('rune') ? Number(p.press.slice(4)) : null, quick: p.press === 'quick' ? 0 : null,
    ...(p.press === 'clear' ? { clear: true } : {}),
    ...(p.press === 'wall' || p.press === 'ring' || p.press === 'bolt' ? { shape: p.press } : {}),
    ...(p.press === 'next' ? { cycle: 1 as const } : p.press === 'last' ? { cycle: -1 as const } : {}) };
  return [first, ...Array.from({ length: p.hold - 1 }, () => held)];
}));
const seed = fc.integer({ min: 0, max: 0xffffffff });
const dir = fc.constantFrom<Dir>(...DIRS);
/** The town as it stands in a World of day 1: with what a job has put there (the boulder at the smithy). */
const townNow = areaIn(newWorld(1), 'town');
/** A point somewhere in the town where a walker can stand. */
const standableIn = (x0: number, y0: number, x1: number, y1: number): fc.Arbitrary<{ x: number; y: number }> =>
  fc.record({ x: fc.integer({ min: x0 * 8, max: x1 * 8 }).map(v => v / 8), y: fc.integer({ min: y0 * 8, max: y1 * 8 }).map(v => v / 8) })
    .filter(p => canStand(townNow, p.x, p.y, WALKER_FEET));
const standable = standableIn(0, 0, areaW(town), areaH(town));

const playAll = (w: World, steps: Intent[]): GameEvent[] => steps.flatMap(i => stepWorld(w, i));
const STEP_DIST = WALK_SPEED / STEP_HZ;

// --- the world as a whole -----------------------------------------------------------------------------------
/** Play a session on a world, checking after every step that nothing has gone somewhere it cannot be. */
function playSound(w: World, steps: Intent[]): void {
  const warned: Record<string, number[]> = {};
  for (const i of steps) {
    const before = { x: w.mage.x, y: w.mage.y, vx: w.mage.vx, vy: w.mage.vy, step: w.step, area: w.mage.area, dir: w.mage.dir, state: w.mage.state, lock: w.mage.lock, live: liveSteps(w) };
    const was = new Map(stateHere(w).actors.map(a => [a.id, { x: a.x, y: a.y }]));
    const snap = JSON.stringify({ ...w, step: 0, monsters: { ...w.monsters, feel: 0 } });
    const crossing = w.crossing;
    const events = stepWorld(w, i);
    const where = (): string => describe(w);
    assert.equal(w.step, before.step + 1);
    // on his way through an exit the world stands still: the count runs down and nothing else changes, until the last step puts him in the other area
    if (crossing > 0) {
      assert.equal(liveSteps(w), before.live, 'a step of a crossing is a frozen one');
      assert.equal(w.crossing, crossing - 1);
      if (crossing > 1) {
        assert.deepEqual(events.map(e => e.type), w.crossing === CROSS_STEPS ? ['area-leaving'] : [], 'the screen starts to close once any stairs are behind him');
        assert.equal(JSON.stringify({ ...w, step: 0, crossing, monsters: { ...w.monsters, feel: 0 } }), snap, 'a step of a crossing moved something');
      } else assert.equal(eventsOf(events, 'area-changed').length, 1, 'the crossing ends in the other area');
      continue;
    }
    // a step frozen by a hit pause changes nothing but the pause itself
    if (liveSteps(w) === before.live) {
      assert.deepEqual(events, []);
      assert.equal(JSON.stringify({ ...w, step: 0, monsters: { ...w.monsters, feel: 0 } }), snap, 'a frozen step moved something');
    }
    const f = w.monsters.feel;
    assert.ok(f.stop >= 0 && f.stop <= HIT_FEEL.stop[3] && f.slow >= 0 && f.slow <= HIT_FEEL.slowKnockout && f.down >= 0 && f.down <= HIT_FEEL.down, `bad pause: ${where()}`);
    // the mage never ends a step somewhere he could not stand (knocked out he blocks nobody, so a monster may walk over
    // him); he never moves faster than a dodge, and never faster than a walk unless he is dodging (being knocked out
    // and waking aside: both stop him dead, and waking moves him)
    const m = w.mage, went = Math.hypot(m.x - before.x, m.y - before.y);
    const jolt = events.some(e => e.type === 'mage-down' || e.type === 'mage-woke');
    if (alive(m)) assert.ok(canStand(areaHere(w), m.x, m.y, m.feet, actorsHere(w), m), `standing in something: ${where()}`);
    const sameArea = m.area === before.area && !jolt;
    assert.ok(!sameArea || went <= (m.state === 'dodge' ? MAX_STEP_DIST : STEP_DIST) + 1e-9, `moved too far: ${where()}`);
    // his velocity is what moved him (or less, where something was in the way), and walking never snaps it:
    // outside a dodge and a cast it changes by at most one step of acceleration
    assert.ok(Number.isFinite(m.vx) && Number.isFinite(m.vy) && (!sameArea || went <= Math.hypot(before.vx, before.vy) + STEP_DIST / ACCEL_STEPS + MAX_STEP_DIST * Number(m.state === 'dodge') + 1e-9));
    if (m.state !== 'dodge' && m.state !== 'cast' && before.state !== 'cast' && !jolt) {
      // a wall may also take an axis's speed away entirely
      const dvx = m.vx === 0 ? 0 : m.vx - before.vx, dvy = m.vy === 0 ? 0 : m.vy - before.vy;
      assert.ok(Math.hypot(dvx, dvy) <= STEP_DIST / ACCEL_STEPS + 1e-9, `velocity snapped: ${where()}`);
    }
    // a dodge runs its full length in one direction, and the counters never go negative
    assert.ok(m.invuln >= 0 && m.dodgeCd >= 0 && Number.isInteger(m.invuln) && Number.isInteger(m.dodgeCd));
    const ran = liveSteps(w) !== before.live; // (a step frozen by a hit pause leaves a dodge where it was)
    if (ran && before.state === 'dodge' && m.state === 'dodge') assert.ok(m.t > 0 && m.t < DODGE_STEPS);
    assert.equal(eventsOf(events, 'dodge-start').length, Number(ran && m.state === 'dodge' && m.t === 0));
    // through a cast he only shuffles, and keeps facing the way he aimed, unless a dodge has just cut the cast short
    if (before.state === 'cast' && m.state !== 'dodge' && sameArea) { // (the road out may carry him off mid-cast, and faces him its way)
      assert.ok(went <= STEP_DIST * CAST_WALK + 1e-9, `too fast for a cast: ${where()}`);
      // (locked onto a foe he turns with it instead: that has its own property below; and on the step the cast goes
      // off he is free again, so a press of Use in that step may turn him to what he reaches)
      const freed = m.state !== 'cast' && eventsOf(events, 'interact').length > 0;
      if (m.lock === null && before.lock === null && !freed) assert.equal(m.dir, before.dir, 'he does not turn while casting');
    }
    // aim lock: while a lock holds he faces his target (as it stood when the step began) whatever is held or pressed,
    // except through a dodge; a lock is only ever on a living foe, taken within reach, and a knocked-out mage holds none
    const target = m.lock === null ? undefined : was.get(m.lock);
    if (liveSteps(w) !== before.live && m.lock !== null && m.lock === before.lock && target && sameArea && m.state !== 'dodge' && before.state !== 'dodge')
      assert.equal(m.dir, dirToward(target.x - before.x, target.y - before.y, before.dir), `not facing his target: ${where()}`);
    if (m.lock !== null) assert.ok(m.hp > 0 && m.lock !== m.id && !stateHere(w).actors.some(a => a.id === m.lock && a.team === m.team), `a bad lock: ${where()}`);
    for (const e of eventsOf(events, 'lock-on')) assert.ok(Math.hypot(e.x - before.x, e.y - before.y) <= LOCK_RANGE + 1e-9 && was.has(e.target), 'a lock is taken on a foe within reach');
    assert.ok(eventsOf(events, 'lock-on').length <= 1 && eventsOf(events, 'lock-off').length <= 1);
    assert.equal(w.mage.hp <= 0, f.down > 0, 'at zero HP he is knocked out, and only then');
    // HP and mana stay inside their bars, and nobody dead is left standing
    for (const a of actorsHere(w)) assert.ok(a.hp >= 0 && a.hp <= a.maxHp && Number.isFinite(a.x) && Number.isFinite(a.y), `bad actor ${a.id}: ${where()}`);
    assert.ok(Object.values(w.areas).every(st => st.actors.every(alive)));
    assert.ok(w.mage.mana >= 0 && w.mage.mana <= w.mage.maxMana);
    // a wall spell's pillars stand clear of everyone, on ground they can stand on, and none outlasts its time
    for (const st of Object.values(w.areas)) for (const a of st.actors) if (isPillar(a)) assert.ok(a.t < WALL_STEPS, `${a.id} has stood too long: ${where()}`);
    for (const a of stateHere(w).actors) if (isPillar(a)) assert.ok(canStand(areaHere(w), a.x, a.y, a.feet, actorsHere(w), a), `${a.id} stands in something: ${where()}`);
    // monsters stay on ground they can stand on, clear of everyone, and never move faster than a lunge plus a shove
    for (const a of stateHere(w).actors) {
      if (a.kind !== 'monster') continue;
      const row = monsterRow(a.row), from = w.mage.area === before.area ? must(was.get(a.id), 'was.get(a.id)') : a;
      assert.ok(canStand(areaHere(w), a.x, a.y, a.feet, actorsHere(w), a), `${a.id} is standing in something: ${where()}`);
      // (plus a spell's own shove on the step one lands)
      const pushed = eventsOf(events, 'actor-pushed').filter(e => e.actor === a.id).reduce((far, e) => far + Math.hypot(e.dx, e.dy), 0);
      const reach = Math.max(row.speed, MONSTER.lunge) / STEP_HZ + MONSTER.shove[3] * row.shove + pushed + 1e-9;
      assert.ok(Math.abs(a.x - from.x) <= reach && Math.abs(a.y - from.y) <= reach, `${a.id} moved too far: ${where()}`);
      assert.ok(['idle', 'notice', 'approach', 'windup', 'strike', 'recover', 'stagger'].includes(a.state) && w.monsters.brains[a.id], `${a.id}: ${a.state}`);
    }
    for (const p of w.monsters.spits) assert.ok(p.t >= 0 && p.t < p.steps && p.area === w.mage.area);
    // no monster's hit lands without its warning: a wind-up of the full length came first
    for (const e of eventsOf(events, 'monster-windup')) (warned[e.actor] ??= []).push(liveSteps(w));
    for (const e of eventsOf(events, 'actor-hurt')) {
      const row = rowOf(w, e.source);
      // (a glob can land after its Capling has begun the next wind-up, so any earlier warning counts)
      if (row) assert.ok((warned[e.source] ?? []).some(at => liveSteps(w) - at >= row.windup), `${e.source} hit without warning: ${where()}`);
    }
    // every hurt is reported as a hit with a tier that fits it, and only the mage's hits pause the world
    const hits = eventsOf(events, 'hit');
    assert.equal(hits.length, eventsOf(events, 'actor-hurt').length);
    for (const h of hits) {
      assert.ok(h.tier >= tierOf(h.amount, false, false) && Math.abs(Math.hypot(h.dx, h.dy) - 1) < 1e-9 || (h.dx === 0 && h.dy === 0));
      if (h.actor !== 'mage' && h.source !== 'mage') assert.equal(h.pause, 0);
      if (h.pause) assert.equal(h.pause, HIT_FEEL.stop[h.tier]);
    }
    // a lasting state is held only by a living mage, monster or villager here, never for longer than its cap, and
    // a villager is only ever Wet or Muddy (no friendly fire)
    for (const [id, held] of Object.entries(w.states.actors)) {
      const a = actorsHere(w).find(o => o.id === id);
      assert.ok(a && alive(a) && (a.kind === 'mage' || a.kind === 'monster' || a.kind === 'villager'), `${id} holds ${held.id} but is not here: ${where()}`);
      if (a.kind === 'villager') assert.ok(isSoaked(held.id), `${id} holds ${held.id}`);
      assert.ok(held.left > 0 && held.left <= LONGEST * STATE_STEPS[held.id] && Number.isInteger(held.left), `${id}: ${held.id} ${held.left}`);
    }
    // shots are on the map with range left
    for (const shot of w.spells.shots) assert.ok(shot.left > 0 && shot.x >= 0 && shot.y >= 0 && shot.x <= areaW(areaHere(w)) && shot.y <= areaH(areaHere(w)), `stray shot: ${where()}`);
    // the combination holds no more runes than he has slots, all of them runes he has; the grimoire lists real spells once each
    assert.ok(w.spells.combo.length <= runeSlots(w) && runeSlots(w) <= MAX_RUNES);
    for (const id of w.spells.combo) assert.ok(runeKnown(w, must(RUNES.find(r => r.id === id), 'RUNES.find(r => r.id === id)')), `a locked rune in the combination: ${where()}`);
    assert.equal(new Set(w.spells.known).size, w.spells.known.length);
    for (const id of [...w.spells.known, ...w.spells.hinted]) spellRow(id);
    // every cast that starts ends, in order: never two starts without an end between
    assert.ok(eventsOf(events, 'cast-start').length + eventsOf(events, 'cast-end').length <= 1);
    assert.equal(w.mage.state === 'cast', w.mage.casting !== null);
    // a cancelled cast is always cut by a dodge starting on the same step, and a cast only waits during a dodge
    assert.equal(eventsOf(events, 'cast-cancelled').length <= eventsOf(events, 'dodge-start').length, true);
    if (w.mage.castQueued) assert.equal(w.mage.state, 'dodge');
  }
}
/** The table row of a living monster by actor id, if it is one. */
const rowOf = (w: World, id: string) => { const a = stateHere(w).actors.find(o => o.id === id && o.kind === 'monster'); return a ? monsterRow(a.row) : undefined; };

/** Where the fight worlds stand one of each monster: open ground by the town's east road. (Put there by the tests: no monster lives in the town.) */
const FIGHT_SPOTS = [{ row: 'capling', x: 43 * 32, y: 6 * 32 }, { row: 'bramble-imp', x: 45.5 * 32, y: 6.8 * 32 }, { row: 'lantern-shade', x: 46.5 * 32, y: 9.5 * 32 }];
/** A new world with three monsters by the east road and the mage moved next to them, so a random session is a fight. */
function fightWorld(s: number, near: { x: number; y: number }): World {
  const w = newWorld(s);
  FIGHT_SPOTS.forEach((f, i) => spawnMonster(w, 'town', f.row, `fight:${i + 1}`, f.x, f.y));
  w.mage.x = near.x; w.mage.y = near.y;
  return w;
}
/** A standable point within reach of the fight worlds' monsters, and not on top of one. */
const nearMonsters = standableIn(36 * 32, 2 * 32, 47 * 32, 14 * 32).filter(p => canStand(town, p.x, p.y, WALKER_FEET, must(fightWorld(1, { x: 0, y: 0 }).areas.town, 'fightWorld(1, { x: 0, y: 0 }).areas.town').actors));

check('whatever the player presses, the world stays sound', fc.tuple(seed, session), ([s, steps]) => playSound(newWorld(s), steps));

check('a fight stays sound: monsters keep to the ground, every hit is warned and tiered, a pause freezes everything',
  fc.tuple(seed, session, nearMonsters, fc.integer({ min: 1, max: 100 })), ([s, steps, near, hp]) => {
    const w = fightWorld(s, near);
    w.mage.hp = hp;
    playSound(w, steps);
  });

check('a fight replays from its seed and survives a save at any moment', fc.tuple(seed, session, nearMonsters, fc.nat()), ([s, steps, near, cut]) => {
  const at = cut % (steps.length + 1);
  const a = fightWorld(s, near), c = fightWorld(s, near);
  assert.deepEqual(playAll(a, steps.slice(0, at)), playAll(c, steps.slice(0, at)));
  const b = jsonCopy(a);
  assert.deepEqual(playAll(b, steps.slice(at)), playAll(a, steps.slice(at)));
  assert.deepEqual(b, a);
});

check('every hit pause and knockout ends: left alone, the world is running and the mage is up within a few seconds',
  fc.tuple(seed, session, nearMonsters), ([s, steps, near]) => {
    const w = fightWorld(s, near);
    w.mage.hp = 10;
    playAll(w, steps);
    w.monsters.calm = true;
    const live = liveSteps(w);
    playAll(w, Array.from({ length: 400 }, () => IDLE));
    assert.deepEqual([w.monsters.feel.stop, w.monsters.feel.slow, w.monsters.feel.down], [0, 0, 0]);
    assert.ok(w.mage.hp > 0 && liveSteps(w) - live >= 400 - HIT_FEEL.stop[3] * 4 - HIT_FEEL.slowKnockout);
  });

check('a harder hit never gets a lower tier', fc.tuple(fc.integer({ min: 0, max: 200 }), fc.integer({ min: 0, max: 200 }), fc.boolean(), fc.boolean()), ([a, b, died, fin]) => {
  assert.ok(tierOf(Math.max(a, b), died, fin) >= tierOf(Math.min(a, b), died, fin));
  assert.ok(tierOf(a, true, fin) >= tierOf(a, false, fin) && tierOf(a, died, true) >= tierOf(a, died, false));
  assert.equal(tierOf(a, died, fin) === 3, died && fin);
});

check('the same seed and the same presses always give the same game', fc.tuple(seed, session), ([s, steps]) => {
  const a = newWorld(s), b = newWorld(s);
  assert.deepEqual(playAll(a, steps), playAll(b, steps));
  assert.deepEqual(a, b);
});

check('a world survives being saved and loaded at any moment', fc.tuple(seed, session, fc.nat()), ([s, steps, cut]) => {
  const at = cut % (steps.length + 1);
  const a = newWorld(s);
  playAll(a, steps.slice(0, at));
  // a save is the World as JSON, so it must hold nothing JSON cannot (no Infinity, NaN, undefined, classes)
  const b = jsonCopy(a);
  assert.deepEqual(playAll(b, steps.slice(at)), playAll(a, steps.slice(at)));
  assert.deepEqual(b, a);
});

check('every cast that starts ends exactly once: it goes off a cast time later, or a dodge cancels it and it never goes off', fc.tuple(seed, session), ([s, steps]) => {
  const w = newWorld(s);
  let open: { spell: string; at: number; steps: number } | null = null;
  let cancelled = 0, started = 0, fired = 0;
  for (const i of [...steps, ...Array.from({ length: 200 }, () => IDLE)]) {
    for (const e of stepWorld(w, i)) {
      // cast time is counted in steps the world really played: a hit pause holds the cast too
      if (e.type === 'cast-start') { assert.equal(open, null); open = { spell: e.spell, at: liveSteps(w), steps: e.steps }; started++; }
      if (e.type === 'cast-end') { assert.ok(open && open.spell === e.spell && liveSteps(w) === open.at + open.steps); open = null; }
      if (e.type === 'cast-cancelled') { assert.ok(open && open.spell === e.spell && liveSteps(w) <= open.at + open.steps && w.mage.state === 'dodge'); open = null; cancelled++; }
      // besides a dodge, a knockout is the one thing that drops a cast
      if (e.type === 'mage-down' && open) { open = null; cancelled++; }
      if (e.type === 'spell-cast') { assert.equal(open, null, 'the spell goes off as the cast ends'); fired++; }
    }
  }
  assert.equal(open, null, 'no cast is left hanging');
  assert.equal(fired, started - cancelled, 'exactly the casts that were not cancelled went off');
});

// --- the day loop and saves ---------------------------------------------------------------------------------
/** A time of day and how far into its minute the clock is. */
const clock = fc.record({ minutes: fc.integer({ min: DAY_START, max: DAY_END - 1 }), tick: fc.integer({ min: 0, max: STEPS_PER_MINUTE - 1 }) });
/** A session that also tries to sleep now and then, sometimes standing at the bed. */
const nights: fc.Arbitrary<Array<{ intent: Intent; toBed: boolean }>> = fc.array(fc.record({
  hold: fc.integer({ min: 1, max: 90 }), x: axis, y: axis, cast: fc.boolean(),
  sleep: fc.constantFrom(false, false, true), toBed: fc.boolean(),
}), { minLength: 1, maxLength: 30 }).map(parts => parts.flatMap(p => {
  const held: Intent = { ...IDLE, x: p.x, y: p.y };
  return [{ intent: { ...held, rune: p.cast ? 0 : null }, toBed: false }, { intent: { ...held, cast: p.cast && !p.sleep, sleep: p.sleep }, toBed: p.sleep && p.toBed }, ...Array.from({ length: p.hold - 1 }, () => ({ intent: held, toBed: false }))];
}));
/** A world at a random time of day, part way through casting and spending. */
const worldAt = (s: number, c: { minutes: number; tick: number }): World => {
  const w = newWorld(s);
  w.time.minutes = c.minutes; w.time.tick = c.tick;
  return w;
};

check('time only runs forward, a day never passes 1 AM, and every morning finds the mage home and whole',
  fc.tuple(seed, clock, nights), ([s, c, steps]) => {
    const w = worldAt(s, c);
    for (const { intent, toBed } of steps) {
      if (isDefenseDay(w.time.day)) break; // that day ends its own way: see the defense night's properties
      if (toBed) { w.mage.area = HOME_AREA; w.mage.x = 5.6 * 32; w.mage.y = 5.4 * 32; w.mage.state = 'idle'; w.mage.casting = null; }
      w.mage.mana = Math.max(0, w.mage.mana - 3); w.mage.hp = Math.max(1, w.mage.hp - 2); // spent before bed
      const before = { ...w.time }, atBed = nearBed(w), held = w.crossing > 0;
      const events = stepWorld(w, intent);
      // on his way through an exit the clock stands still with everything else
      if (held) { assert.deepEqual(w.time, before); continue; }
      const ended = eventsOf(events, 'day-ended'), started = eventsOf(events, 'day-started');
      const t = w.time;
      assert.ok(Number.isInteger(t.minutes) && t.minutes >= DAY_START && t.minutes < DAY_END, `clock out of the day: ${describe(w)}`);
      assert.ok(Number.isInteger(t.tick) && t.tick >= 0 && t.tick < STEPS_PER_MINUTE);
      assert.equal(ended.length, started.length);
      assert.ok(ended.length <= 1);
      if (!ended.length) {
        // an ordinary step: the same day, exactly one step later
        assert.equal(t.day, before.day);
        assert.equal(t.minutes * STEPS_PER_MINUTE + t.tick, before.minutes * STEPS_PER_MINUTE + before.tick + 1);
        continue;
      }
      // a day ended only because he slept at a bed or the clock reached 1 AM, and the next one is set up whole
      const slept = must(ended[0], 'ended[0]').reason === 'slept';
      assert.ok(slept ? !!intent.sleep && atBed : before.minutes === DAY_END - 1 && before.tick === STEPS_PER_MINUTE - 1);
      assert.deepEqual([must(ended[0], 'ended[0]').day, must(started[0], 'started[0]').day, t.day], [before.day, before.day + 1, before.day + 1]);
      assert.deepEqual([t.minutes, t.late, must(started[0], 'started[0]').late], slept ? [DAY_START, false, false] : [LATE_WAKE, true, true]);
      // (the rest of the waking step still runs: a cast pressed on it has already cost its mana, and the slow
      // regeneration may have ticked once)
      const woke = slept ? w.mage.maxMana : Math.floor(w.mage.maxMana / 2);
      assert.equal(w.mage.hp, w.mage.maxHp);
      assert.ok(eventsOf(events, 'cast-start').length ? w.mage.mana <= woke : w.mage.mana >= woke && w.mage.mana <= Math.min(w.mage.maxMana, woke + 1), `mana ${w.mage.mana} on waking`);
      assert.equal(w.mage.area, HOME_AREA);
      assert.ok(canStand(town, w.mage.x, w.mage.y, w.mage.feet, actorsHere(w), w.mage), `woke inside something: ${describe(w)}`);
      assert.equal(w.spells.shots.length, 0);
      assert.equal(w.mage.state === 'cast', w.mage.casting !== null);
    }
  });

check('left alone, a day ends at 1 AM to the step, however far in it began', fc.tuple(seed, clock), ([s, c]) => {
  const w = worldAt(s, c);
  const left = (DAY_END - c.minutes) * STEPS_PER_MINUTE - c.tick;
  for (let i = 1; i < left; i++) assert.equal(stepWorld(w, IDLE).length, 0);
  // the morning's own events may follow (requests opening), but the day turns first and exactly once
  assert.deepEqual(stepWorld(w, IDLE).map(e => e.type).filter(t => t.startsWith('day-')), ['day-ended', 'day-started']);
}, Math.min(RUNS, 30));

check('save text loads back as the same game at any moment, and plays on identically through a night',
  fc.tuple(seed, clock, nights, fc.nat()), ([s, c, steps, cut]) => {
    const at = cut % (steps.length + 1);
    const a = worldAt(s, c);
    const go = (w: World, part: typeof steps): GameEvent[] => part.flatMap(({ intent, toBed }) => {
      if (toBed) { w.mage.area = HOME_AREA; w.mage.x = 5.6 * 32; w.mage.y = 5.4 * 32; w.mage.state = 'idle'; w.mage.casting = null; }
      return stepWorld(w, intent);
    });
    go(a, steps.slice(0, at));
    const b = loadSave(saveText(a));
    assert.ok(b, 'the save loads');
    assert.deepEqual(b, a);
    assert.deepEqual(go(b, steps.slice(at)), go(a, steps.slice(at)));
    assert.deepEqual(b, a);
  });

// (a damaged save that is still well-formed can load with a bad value inside it: loadSave checks the envelope,
// the version and the few fields the game cannot start without, not every field)
check('reading a save never throws, whatever the text, and gives a World of this version or nothing',
  fc.oneof(fc.string(), fc.json(), fc.tuple(seed, fc.nat(), fc.string({ maxLength: 8 })).map(([s, at, junk]) => {
    // a real save with a piece overwritten
    const text = saveText(newWorld(s)), i = at % text.length;
    return text.slice(0, i) + junk + text.slice(i + junk.length);
  })), text => {
    const w = loadSave(text);
    if (w) assert.ok(w.version === WORLD_VERSION && Number.isFinite(w.mage.x) && stateIn(w, w.mage.area).actors.length >= 0 && w.time.day >= 1);
  });

// --- areas and movement -------------------------------------------------------------------------------------
check('anywhere a walker can stand is on the map, out of the water and clear of every solid prop', standable, p => {
  assert.ok(p.x >= 0 && p.y >= 0 && p.x <= areaW(town) && p.y <= areaH(town));
  assert.notEqual(terrainAtPx(town, p.x, p.y), 'water');
  assert.equal(propAt(town, p.x, p.y), null);
});

check('standing looks only at the props near a point, and says the same as checking every solid prop of the area',
  fc.tuple(fc.constantFrom(...Object.values(AREAS)), fc.nat(), fc.double({ min: -1, max: 1, noNaN: true }), fc.double({ min: -1, max: 1, noNaN: true }),
    fc.record({ halfW: fc.integer({ min: 1, max: 24 }), halfD: fc.integer({ min: 1, max: 16 }) })), ([a, pick, fx, fy, feet]) => {
    // a row of points across a solid prop's blocked ground and just past its sides, where the feet may straddle two strips
    const solids = a.props.filter(p => p.solid), p = must(solids[pick % solids.length], 'a solid prop');
    const s = must(p.solid, 'its box');
    const y = p.y + (fy < 0 ? fy * (s.up + feet.halfD + 2) : fy * (s.down + feet.halfD + 2)), reach = s.halfW + feet.halfW + 2;
    for (let x = p.x - reach + fx; x <= p.x + reach; x++) {
      const plain = !(x < feet.halfW || y < HEAD_ROOM || x > areaW(a) - feet.halfW || y > areaH(a) - feet.halfD) && !['water', 'rock'].includes(terrainAtPx(a, x, y)) && !steepAt(a, x, y) &&
        a.props.every(q => !q.solid || !(Math.abs(x - q.x) < q.solid.halfW + feet.halfW && y + feet.halfD > q.y - q.solid.up && y - feet.halfD < q.y + q.solid.down));
      assert.equal(canStand(a, x, y, feet), plain, `${a.id} at (${x}, ${y}) by ${p.id}`);
    }
  });

check('a spell lands on a prop wherever its ground is blocked, and a hit box never blocks walking',
  fc.record({ x: fc.double({ min: 0, max: areaW(town), noNaN: true }), y: fc.double({ min: 0, max: areaH(town), noNaN: true }) }), p => {
    const solid = propAt(town, p.x, p.y), hit = shotPropAt(town, p.x, p.y);
    if (solid) assert.ok(hit, 'a shot stops at least where a walker does');
    // over ground no prop blocks, only a prop given a `hit` box catches a shot
    if (hit && !solid) assert.ok(hit.hit, `${hit.id} catches a shot there through its hit box`);
  });

check('a move never goes further than asked, and never ends somewhere unstandable',
  fc.tuple(standable, fc.double({ min: -8, max: 8, noNaN: true }), fc.double({ min: -8, max: 8, noNaN: true })), ([p, dx, dy]) => {
    const a = newActor({ id: 'a', kind: 'villager', team: 'town', x: p.x, y: p.y, maxHp: 1 });
    const moved = moveActor(town, [a], a, dx, dy);
    assert.ok(canStand(town, a.x, a.y, a.feet));
    assert.ok((a.x === p.x || a.x === p.x + dx) && (a.y === p.y || a.y === p.y + dy), 'each axis moves all the way or not at all');
    // compared field by field: fast-check sometimes hands over an object with no prototype, which deepEqual tells apart
    if (!moved) assert.deepEqual([a.x, a.y], [p.x, p.y]);
  });

const hillPoint = fc.record({ x: fc.integer({ min: 0, max: areaW(areaOf('hill')) }), y: fc.integer({ min: 0, max: areaH(areaOf('hill')) }) }).filter(p => canStand(areaOf('hill'), p.x, p.y, WALKER_FEET));
check('nobody gets over the face of a ledge, however fast he goes', fc.tuple(hillPoint, fc.array(fc.tuple(axis, axis, fc.integer({ min: 1, max: 40 }), fc.constantFrom(WALK_SPEED / STEP_HZ, MAX_STEP_DIST)), { maxLength: 30 })), ([p, legs]) => {
  const hill = areaOf('hill'), a = newActor({ id: 'a', kind: 'villager', team: 'town', x: p.x, y: p.y, maxHp: 1 });
  for (const [dx, dy, steps, speed] of legs) for (let i = 0; i < steps; i++) {
    const was = { x: a.x, y: a.y }, high = heightAt(hill, a.x, a.y);
    moveActor(hill, [a], a, dx * speed, dy * speed);
    for (let t = 0; t <= 1; t += 0.25) assert.ok(!steepAt(hill, a.x, was.y + (a.y - was.y) * t) && !steepAt(hill, was.x + (a.x - was.x) * t, was.y), `over a ledge at ${a.x},${a.y}`);
    assert.ok(Math.abs(heightAt(hill, a.x, a.y) - high) <= 2.2 * STEEP * (Math.abs(a.x - was.x) + Math.abs(a.y - was.y)), 'and his height goes on without a jump');
  }
});

check('two actors never end up standing in each other', fc.tuple(standable, standable, fc.array(fc.tuple(axis, axis), { maxLength: 200 })), ([p, q, steps]) => {
  const a = newActor({ id: 'a', kind: 'villager', team: 'town', x: p.x, y: p.y, maxHp: 1 });
  const b = newActor({ id: 'b', kind: 'villager', team: 'town', x: q.x, y: q.y, maxHp: 1 });
  fc.pre(canStand(town, a.x, a.y, a.feet, [b]));
  // a walks toward b with some random steps mixed in
  for (const [rx, ry] of steps) {
    moveActor(town, [a, b], a, (Math.sign(b.x - a.x) + rx) * 1.6, (Math.sign(b.y - a.y) + ry) * 1.6);
    assert.ok(Math.abs(a.x - b.x) >= a.feet.halfW + b.feet.halfW || Math.abs(a.y - b.y) >= a.feet.halfD + b.feet.halfD);
  }
});

check('a facing and its vector agree', fc.tuple(axis, axis), ([x, y]) => {
  const d = dirOf(x, y);
  if (!x && !y) { assert.equal(d, null); return; }
  const v = vecOf(must(d, 'd'));
  assert.ok(Math.abs(Math.hypot(v.x, v.y) - 1) < 1e-12, 'unit length');
  assert.deepEqual([Math.sign(v.x), Math.sign(v.y)], [x, y]);
});

// --- villagers ----------------------------------------------------------------------------------------------
/** A stretch of play with things happening to the town around it: the clock jumps, a night passes, someone is hit. */
const townStretch = fc.record({
  play: stretch,
  clock: fc.option(fc.integer({ min: 0, max: 24 * 60 - 1 }), { nil: undefined }),
  night: fc.boolean(),
  knock: fc.option(fc.record({ who: fc.nat(VILLAGERS.length - 1), damage: fc.integer({ min: 1, max: 20 }), heal: fc.boolean() }), { nil: undefined }),
});
const intentsOf = (p: { hold: number; x: number; y: number; press: string }): Intent[] => {
  const held: Intent = { ...IDLE, x: p.x, y: p.y };
  const first: Intent = { ...held, cast: p.press === 'cast', interact: p.press === 'interact', rune: p.press.startsWith('rune') ? Number(p.press[4]) : null };
  return [first, ...Array.from({ length: p.hold - 1 }, () => held)];
};
const segmentGap = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number => {
  const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len2)) : 0;
  return Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y)));
};
const villagerOf = (w: World, id: string) => stateIn(w, 'town').actors.find(a => a.id === id);

check('villagers keep to their routes, never walk into the mage, keep their room from him, never run, and the dead stay dead',
  fc.tuple(seed, fc.array(townStretch, { minLength: 1, maxLength: 25 })), ([s, parts]) => {
    const w = newWorld(s);
    const gone = new Set<string>();
    for (const part of parts) {
      if (part.clock !== undefined) w.time.minutes = part.clock;
      if (part.night) w.time.day++;
      // the defense night takes the villagers off their routes and into the inn: its own properties are further down
      if (isDefenseDay(w.time.day)) w.time.day++;
      if (part.knock) {
        const id = must(VILLAGERS[part.knock.who], 'VILLAGERS[part.knock.who]').id, target = villagerOf(w, id);
        if (target) landEffect(w, [], part.knock.heal ? { tag: 'heal', heal: part.knock.damage } : { tag: 'force', damage: part.knock.damage },
          { id: 'x', team: part.knock.heal ? 'town' : 'wild' }, { kind: 'actor', id }, target.x, target.y);
      }
      let morning = part.night;
      for (const intent of intentsOf(part.play)) {
        const before = new Map(VILLAGERS.map((v): [string, { x: number; y: number } | null] => { const a = villagerOf(w, v.id); return [v.id, a ? { x: a.x, y: a.y } : null]; }));
        const mageWas = { x: w.mage.x, y: w.mage.y, area: w.mage.area };
        stepWorld(w, intent);
        for (const v of VILLAGERS) {
          const rec = must(w.villagers.byId[v.id], 'w.villagers.byId[v.id]'), a = villagerOf(w, v.id);
          assert.equal(rec.dead, !a, 'a record is dead exactly when its actor is gone');
          if (gone.has(v.id)) assert.ok(rec.dead, 'the dead stay dead');
          if (rec.dead) { gone.add(v.id); continue; }
          assert.ok(must(a, 'a').hp > 0 && must(a, 'a').hp <= must(a, 'a').maxHp);
          assert.ok(Math.abs(rec.to - rec.from) <= 1 && rec.from >= 0 && rec.to >= 0 && rec.from < v.route.length && rec.to < v.route.length);
          assert.ok(segmentGap(must(a, 'a'), must(v.route[rec.from], 'v.route[rec.from]'), must(v.route[rec.to], 'v.route[rec.to]')) < 1e-6, 'on the leg of the route they are walking');
          if (rec.from === rec.to) assert.deepEqual({ x: must(a, 'a').x, y: must(a, 'a').y }, v.route[rec.from]);
          // (while the mage is indoors or away, a villager is simply put where the hour says, so neither check applies)
          const away = w.mage.area !== v.area;
          assert.ok(away || Math.abs(must(a, 'a').x - w.mage.x) >= must(a, 'a').feet.halfW + w.mage.feet.halfW || Math.abs(must(a, 'a').y - w.mage.y) >= must(a, 'a').feet.halfD + w.mage.feet.halfD, 'not standing in the mage');
          const was = before.get(v.id);
          // the mage and a villager keep PERSONAL_SPACE between them: neither walks into it (only a jump, a morning or an arrival can put them there)
          const close = (p: { x: number; y: number }, q: { x: number; y: number }): boolean =>
            Math.abs(p.x - q.x) < must(a, 'a').feet.halfW + w.mage.feet.halfW + PERSONAL_SPACE.halfW && Math.abs(p.y - q.y) < must(a, 'a').feet.halfD + w.mage.feet.halfD + PERSONAL_SPACE.halfD;
          if (was && !morning && !away && mageWas.area === w.mage.area && close(must(a, 'a'), w.mage)) {
            assert.ok(close(was, mageWas), 'no step brings them inside the room they keep');
            assert.ok(Math.hypot(must(a, 'a').x - w.mage.x, must(a, 'a').y - w.mage.y) >= Math.hypot(was.x - mageWas.x, was.y - mageWas.y) - VILLAGER_SPEED / STEP_HZ - 1e-9, 'and once inside, the mage only steps away');
          }
          if (was && !morning && !away) assert.ok(Math.hypot(must(a, 'a').x - was.x, must(a, 'a').y - was.y) <= VILLAGER_SPEED / STEP_HZ + 1e-9, 'never faster than a villager walks');
          assert.ok(rec.friendship >= 0 && rec.friendship <= MAX_HEARTS * HEART_POINTS && hearts(w, v.id) === Math.floor(rec.friendship / HEART_POINTS));
        }
        morning = false;
      }
    }
    assert.deepEqual(JSON.parse(JSON.stringify(w)), w, 'and it all saves');
  });

check('left alone, every living villager ends up where the hour and their health say', fc.tuple(seed, fc.array(townStretch, { maxLength: 12 }), fc.integer({ min: 0, max: 24 * 60 - 1 })), ([s, parts, minutes]) => {
  const w = newWorld(s);
  for (const part of parts) {
    if (part.clock !== undefined) w.time.minutes = part.clock;
    if (part.knock && !part.knock.heal) { const a = villagerOf(w, must(VILLAGERS[part.knock.who], 'VILLAGERS[part.knock.who]').id); if (a) a.hp = Math.max(1, a.hp - part.knock.damage); }
    playAll(w, intentsOf(part.play));
  }
  // the mage steps out of everyone's way, to the middle of the square
  w.mage.x = town.start.x; w.mage.y = town.start.y; w.mage.state = 'idle'; w.mage.casting = null;
  w.time.minutes = minutes;
  const longest = Math.max(...VILLAGERS.map(v => v.route.reduce((n, p, i, r) => i ? n + Math.hypot(p.x - must(r[i - 1], 'r[i - 1]').x, p.y - must(r[i - 1], 'r[i - 1]').y) : 0, 0)));
  fc.pre(!nightAhead(w) && w.defense.sheltered.length === 0); // not on the defense night, which has its own properties
  const evening = isEvening(w);
  playAll(w, Array.from({ length: Math.ceil(longest / (VILLAGER_SPEED / STEP_HZ)) + 5 }, () => IDLE));
  fc.pre(isEvening(w) === evening); // the clock runs: a walk that 6 AM or 6 PM cut across is turning round, not done
  for (const v of VILLAGERS) {
    const a = must(villagerOf(w, v.id), 'villagerOf(w, v.id)');
    const spot = injured(a) || isEvening(w) ? v.route[v.route.length - 1] : v.route[0];
    assert.deepEqual({ x: a.x, y: a.y, state: a.state }, { ...spot, state: 'idle' }, `${v.id} at ${minutes} minutes`);
  }
});

check('hearts follow the points, which never leave zero to five hearts', fc.array(fc.tuple(fc.nat(VILLAGERS.length - 1), fc.integer({ min: -300, max: 300 })), { maxLength: 40 }), ops => {
  const w = newWorld(), model: Record<string, number> = {}, events: GameEvent[] = [];
  for (const [who, points] of ops) {
    const id = must(VILLAGERS[who], 'VILLAGERS[who]').id, before = model[id] ?? 0, n = events.length;
    model[id] = Math.max(0, Math.min(MAX_HEARTS * HEART_POINTS, before + points));
    addFriendship(w, events, id, points);
    assert.equal(must(w.villagers.byId[id], 'w.villagers.byId[id]').friendship, model[id]);
    assert.equal(events.length, n + (model[id] === before ? 0 : 1), 'reported exactly when it changed');
    assert.equal(hearts(w, id), Math.floor(model[id] / HEART_POINTS));
  }
});

check('a dodge from anywhere, any way, with anything held, never ends a step inside something or goes further than its curve',
  fc.tuple(standable, dir, fc.array(fc.tuple(axis, axis), { minLength: DODGE_STEPS + 12, maxLength: DODGE_STEPS + 12 }), fc.integer({ min: 0, max: 30 })), ([p, d, held, runUp]) => {
    const w = newWorld();
    w.monsters.calm = true; // this is about the dodge alone: a hit would pause it
    fc.pre(canStand(town, p.x, p.y, WALKER_FEET, actorsHere(w), w.mage));
    w.mage.x = p.x; w.mage.y = p.y;
    // a run-up first, so he goes into the dodge at any speed
    const v = vecOf(d);
    for (let i = 0; i < runUp; i++) stepWorld(w, { ...IDLE, x: Math.sign(v.x), y: Math.sign(v.y) });
    fc.pre(w.mage.area === 'town');
    const from = { x: w.mage.x, y: w.mage.y };
    let far = 0, left = false;
    held.forEach(([x, y], i) => {
      if (left) return;
      const before = { x: w.mage.x, y: w.mage.y };
      stepWorld(w, { ...IDLE, x, y, dodge: i === 0 });
      const m = w.mage;
      assert.ok(canStand(areaHere(w), m.x, m.y, m.feet, actorsHere(w), m), `standing in something: ${describe(w)}`);
      // the road out of town may carry him to another area mid-dodge: distances mean nothing across that
      if (m.area !== 'town' || w.crossing > 0) { left = true; return; }
      if (i < DODGE_STEPS) {
        assert.equal(m.state, 'dodge');
        far += dodgeSpeed(i);
        // each step is no longer than the curve allows, and never backwards along the dodge
        assert.ok(Math.hypot(m.x - before.x, m.y - before.y) <= dodgeSpeed(i) + 1e-9);
        if (i > 0) assert.ok((m.x - before.x) * m.vx >= 0 && (m.y - before.y) * m.vy >= 0);
      } else assert.notEqual(m.state, 'dodge');
    });
    if (!left) assert.ok(Math.hypot(w.mage.x - from.x, w.mage.y - from.y) <= far + 12 * STEP_DIST + 1e-6);
  });

check('a dodge cannot be used to get somewhere walking cannot: he stays on the same side of every wall',
  fc.tuple(standable, dir), ([p, d]) => {
    // dodge, then walk straight back the other way for long enough: with nothing in between he passes his start,
    // and a wall he hit on the way out cannot now be behind him
    const w = newWorld();
    stateIn(w, 'town').actors = [];
    w.mage.x = p.x; w.mage.y = p.y; w.mage.dir = d;
    const path: Array<{ x: number; y: number }> = [{ ...p }];
    stepWorld(w, { ...IDLE, dodge: true });
    // the path stops if the road out of town carries him to another area
    if (w.mage.area === 'town') path.push({ x: w.mage.x, y: w.mage.y });
    for (let i = 1; i < DODGE_STEPS && w.mage.area === 'town'; i++) { stepWorld(w, IDLE); if (w.mage.area === 'town') path.push({ x: w.mage.x, y: w.mage.y }); }
    // every point between two steps of the dodge is ground he could have stood on, checked every half pixel
    for (let i = 1; i < path.length; i++) {
      const a = must(path[i - 1], 'path[i - 1]'), b = must(path[i], 'path[i]'), n = Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 2);
      for (let k = 1; k < n; k++) {
        const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n;
        // one axis moves first inside a piece, so allow the corner of either order
        assert.ok(canStand(town, x, y, WALKER_FEET) || canStand(town, x, a.y, WALKER_FEET) || canStand(town, a.x, y, WALKER_FEET)
          || canStand(town, x, b.y, WALKER_FEET) || canStand(town, b.x, y, WALKER_FEET), `dodged through something at ${x},${y}`);
      }
    }
  });

check('nothing hurts the mage in the first part of a dodge, whenever it lands',
  fc.tuple(fc.integer({ min: 0, max: DODGE_INVULN - 1 }), fc.integer({ min: 1, max: 500 }), fc.constantFrom(...TAGS)), ([at, damage, tag]) => {
    const w = newWorld();
    w.monsters.calm = true;
    const events: GameEvent[] = [];
    stepWorld(w, { ...IDLE, dodge: true });
    for (let i = 0; i < at; i++) stepWorld(w, IDLE);
    landEffect(w, events, { tag, damage }, { id: 'x', team: 'wild' }, { kind: 'actor', id: 'mage' }, w.mage.x, w.mage.y);
    assert.equal(w.mage.hp, w.mage.maxHp);
    assert.equal(eventsOf(events, 'actor-hurt').length, 0);
    // and once the window has passed, the same hit lands
    for (let i = at; i < DODGE_INVULN; i++) stepWorld(w, IDLE);
    landEffect(w, events, { tag, damage }, { id: 'x', team: 'wild' }, { kind: 'actor', id: 'mage' }, w.mage.x, w.mage.y);
    assert.ok(w.mage.hp < w.mage.maxHp);
  });

// --- spells and the effect pipeline -------------------------------------------------------------------------
check('a shot fired from anywhere lands or bursts within its range and its time', fc.tuple(standable, dir), ([p, d]) => {
  fc.pre(!exitAt(town, p.x, p.y)); // standing on the road out, he would cast from the next area
  const w = newWorld();
  stateIn(w, 'town').actors = []; // an empty town, so only props and the edge can stop it
  // with its tall grass burned off: a fire the shot lit in it could go on to land effects of its own
  w.land.areas['town'] = { fire: {}, ash: Object.fromEntries([...must(tallMask(areaOf('town')), 'the meadow')].flatMap((t, i) => (t ? [[i, w.time.day]] : []))), ditch: {}, damp: {}, bloom: {} };
  fc.pre(!exitAt(town, p.x, p.y)); // standing on the road out of town would carry him to the forest first
  w.mage.x = p.x; w.mage.y = p.y; w.mage.dir = d;
  const row = must(SPELLS[0], 'SPELLS[0]');
  if (row.shape.kind !== 'bolt') throw new Error('the first spell is a bolt');
  stepWorld(w, { ...IDLE, rune: RUNES.findIndex(r => r.id === row.runes[0]) });
  stepWorld(w, { ...IDLE, cast: true });
  fc.pre(w.mage.area === 'town'); // standing on the road out, the step takes him to the forest instead
  // a spot on an exit strip takes the mage to the next area as he starts the cast, so measure from where he stands now
  const from = { x: w.mage.x, y: w.mage.y };
  const flight = Math.ceil(row.shape.range / (row.shape.speed / STEP_HZ));
  const events = playAll(w, Array.from({ length: row.castSteps + flight }, () => IDLE));
  const bursts = eventsOf(events, 'shot-burst');
  assert.equal(bursts.length, 1, 'exactly one burst');
  assert.equal(w.spells.shots.length, 0);
  assert.ok(Math.hypot(must(bursts[0], 'bursts[0]').x - from.x, must(bursts[0], 'bursts[0]').y - from.y) <= row.shape.range + row.shape.speed / STEP_HZ + 1e-6);
  // it lands an effect exactly when it hit something
  assert.equal(eventsOf(events, 'effect-landed').length, must(bursts[0], 'bursts[0]').target ? row.effects.length : 0);
});

/** A town with nobody in it but the mage on the open grass along its north side and one still monster by him. */
function lone(row: string, dx: number, dy: number): { w: World; foe: Actor } {
  const w = newWorld();
  stateIn(w, 'town').actors = [];
  w.monsters.brains = {};
  w.monsters.calm = true;
  w.mage.x = 16 * 32; w.mage.y = 4 * 32;
  return { w, foe: spawnMonster(w, 'town', row, 'foe', w.mage.x + dx, w.mage.y + dy) };
}
/** (A foe its feature steps itself, the queen, plays by its own rules: tests/queen.ts.) */
const anyMonster = fc.constantFrom(...MONSTERS.filter(m => !m.own).map(m => m.id));

const ELEMENT_TAGS = ['fire', 'water', 'earth', 'wind'] as const;
/** The longest any state can be held: every state's cap. */
const LONGEST_HELD = Math.max(...STATE_IDS.map(id => LONGEST * STATE_STEPS[id]));
check('lasting states: water always ends Burning, nothing reacts with Baked, and no state lasts forever',
  fc.tuple(anyMonster, fc.boolean(), fc.array(fc.record({ tag: fc.constantFrom(...ELEMENT_TAGS), wait: fc.integer({ min: 0, max: 400 }) }), { minLength: 1, maxLength: 12 })),
  ([row, onMage, hits]) => {
    const { w, foe } = lone(row, 60, 0);
    foe.hp = foe.maxHp = 9999; // (it must live through every burn to be watched)
    w.mage.maxHp = w.mage.hp = 9999;
    const who = onMage ? w.mage : foe, by = onMage ? { id: foe.id, team: foe.team } : { id: 'mage', team: w.mage.team };
    for (const h of hits) {
      const was: StateId | null = stateOf(w, who.id);
      const events: GameEvent[] = [];
      landEffect(w, events, { tag: h.tag }, by, { kind: 'actor', id: who.id }, who.x, who.y);
      const now = stateOf(w, who.id);
      if (h.tag === 'water' && was === 'burning') assert.notEqual(now, 'burning', 'water ends Burning');
      if (was === 'baked') assert.equal(now, 'baked', 'nothing reacts with Baked');
      if (now !== null && now !== was) assert.equal(eventsOf(events, 'state-changed').length >= 1, true, 'a change is reported');
      for (let i = 0; i < h.wait; i++) stepStates(w, []);
    }
    for (let i = 0; i < LONGEST_HELD; i++) stepStates(w, []);
    assert.equal(stateOf(w, who.id), null, 'every state wears off');
    assert.deepEqual(w.states.actors, {});
  });

check('a shot that crosses any part of a monster\'s body lands on it, and one that stays clear of it does not',
  fc.tuple(anyMonster, fc.double({ min: -40, max: 40, noNaN: true }), fc.boolean()), ([row, dy, east]) => {
    const { w, foe } = lone(row, 120, 0);
    const x0 = foe.x; // where it stood when hit (a big hit knocks it back afterwards)
    const reach = MONSTER_BODY.halfD + SHOT_PAD;
    fc.pre(Math.abs(Math.abs(dy) - reach) > 1e-6);
    w.spells.shots.push({ spell: 'fireball', source: { id: 'mage', team: 'town' }, x: foe.x + (east ? -60 : 60), y: foe.y + dy, vx: east ? 4 : -4, vy: 0, left: 120, t: 0 });
    const events = playAll(w, Array.from({ length: 40 }, () => IDLE));
    const burst = must(eventsOf(events, 'shot-burst')[0], "eventsOf(events, 'shot-burst')[0]");
    fc.pre(burst.target?.kind !== 'prop'); // something solid in the way took it
    assert.equal(burst.target !== null && (foe.hp < foe.maxHp || eventsOf(events, 'hit-blocked').length > 0), Math.abs(dy) < reach, `${dy}px off its feet`);
    // it bursts on the near side of the body, never past the middle
    if (burst.target) assert.ok(east ? burst.x <= x0 : burst.x >= x0);
  });

/** How many times its damage a hit of this element does to this monster: double on its weak element, half on one it resists. */
const elementTimes = (row: string, tag: Tag): number => (tag === monsterRow(row).weak ? WEAK_DAMAGE : monsterRow(row).resists.includes(tag) ? RESIST_DAMAGE : 1);

check('a monster takes double from its weak element, half from one it resists and the plain damage from the rest, and the hit says which',
  fc.tuple(anyMonster, fc.constantFrom<Tag>('fire', 'water', 'earth', 'wind', 'force'), fc.option(fc.integer({ min: 1, max: 40 }), { nil: undefined }), fc.option(fc.integer({ min: 1, max: 40 }), { nil: undefined })), ([row, tag, damage, bite]) => {
    const { w, foe } = lone(row, 60, 0);
    foe.state = 'recover'; // (a shell is open)
    foe.hp = foe.maxHp = 1000;
    const r = monsterRow(row), weak = tag === r.weak, resisted = r.resists.includes(tag);
    assert.equal(weak && resisted, false, 'never both');
    const out: GameEvent[] = [];
    landEffect(w, out, { tag, ...(damage === undefined ? {} : { damage }), ...(bite === undefined ? {} : { bite }) }, { id: 'mage', team: 'town' }, { kind: 'actor', id: foe.id }, foe.x, foe.y);
    // a spell with little or no damage of its own still bites a monster that is weak to its element, and nothing else
    const base = Math.max(damage ?? 0, weak ? bite ?? 0 : 0);
    const want = base * (weak ? WEAK_DAMAGE : resisted ? RESIST_DAMAGE : 1);
    assert.equal(1000 - foe.hp, want);
    const hurt = eventsOf(out, 'actor-hurt');
    assert.equal(hurt.length, want > 0 ? 1 : 0);
    for (const h of hurt) assert.deepEqual([h.amount, h.weak === true, h.resisted === true], [want, weak, resisted]);
    // a boss is never shoved
    if (isBoss(row)) {
      const at = [foe.x, foe.y];
      landEffect(w, [], { tag: 'force', push: 40 }, { id: 'mage', team: 'town' }, { kind: 'actor', id: foe.id }, foe.x, foe.y);
      assert.deepEqual([foe.x, foe.y], at);
    }
  });

check('a shell turns away every hit and shove while its owner is tucked in, and none once it has opened to attack',
  fc.tuple(anyMonster, fc.constantFrom('idle', 'notice', 'approach', 'windup', 'strike', 'recover', 'stagger'), fc.constantFrom<Tag>('fire', 'water', 'earth', 'wind', 'force'),
    fc.integer({ min: 0, max: 60 }), fc.integer({ min: 0, max: 60 }), fc.boolean()), ([row, state, tag, damage, push, foeSide]) => {
    const { w, foe } = lone(row, 60, 0);
    foe.state = state;
    const shut = monsterRow(row).shell === true && ['idle', 'notice', 'approach'].includes(state);
    assert.equal(shelled(foe), shut);
    const at = { x: foe.x, y: foe.y }, out: GameEvent[] = [];
    landEffect(w, out, { tag, damage, push }, { id: 'mage', team: foeSide ? 'town' : foe.team }, { kind: 'actor', id: foe.id }, foe.x, foe.y);
    const blocked = eventsOf(out, 'hit-blocked').length;
    if (shut || !foeSide) assert.deepEqual([foe.hp, foe.x, foe.y], [foe.maxHp, at.x, at.y], 'untouched');
    else assert.equal(foe.hp, Math.max(0, foe.maxHp - baseDamage({ tag, damage }, tag === monsterRow(row).weak) * elementTimes(row, tag)));
    // it says so exactly when there was something to turn away, and never together with being hurt
    assert.equal(blocked, shut && foeSide && (damage > 0 || push > 0) ? 1 : 0);
    if (blocked) assert.equal(eventsOf(out, 'actor-hurt').length, 0);
  });

check('a shot leaves along the facing or within the aim cone of it, and at a foe exactly when one is in the cone and in range',
  fc.tuple(anyMonster, dir, fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }), fc.double({ min: 12, max: 260, noNaN: true })), ([row, d, turn, far]) => {
    const range = 176, v = vecOf(d), base = Math.atan2(v.y, v.x);
    fc.pre(Math.abs(Math.abs(turn) - AIM_CONE) > 1e-3 && Math.abs(far - range) > 1e-3);
    const { w, foe } = lone(row, 0, 0);
    foe.x = w.mage.x + Math.cos(base + turn) * far; foe.y = w.mage.y + Math.sin(base + turn) * far;
    w.mage.dir = d;
    const aim = aimShot(w, w.mage, range);
    assert.ok(Math.abs(Math.hypot(aim.x, aim.y) - 1) < 1e-9, 'a unit vector');
    assert.ok(aim.x * v.x + aim.y * v.y >= Math.cos(AIM_CONE) - 1e-9, 'inside the cone');
    const atFoe = Math.abs(turn) < AIM_CONE && far < range;
    const want = atFoe ? { x: (foe.x - w.mage.x) / far, y: (foe.y - w.mage.y) / far } : v;
    assert.ok(Math.hypot(aim.x - want.x, aim.y - want.y) < 1e-9, atFoe ? 'at the foe' : 'the way he faces');
    // a dead foe, or one of his own side, is never aimed at
    foe.team = 'town';
    assert.deepEqual(aimShot(w, w.mage, range), v);
  });

check('a fireball thrown at a lone monster inside the aim cone and in range hits it',
  fc.tuple(anyMonster, fc.boolean(), fc.double({ min: -AIM_CONE + 0.02, max: AIM_CONE - 0.02, noNaN: true }), fc.double({ min: 40, max: 170, noNaN: true })), ([row, east, turn, far]) => {
    const { w, foe } = lone(row, (east ? 1 : -1) * Math.cos(turn) * far, Math.sin(turn) * far);
    fc.pre(propAt(town, foe.x, foe.y) === null);
    w.mage.dir = east ? 'east' : 'west';
    w.spells.combo = ['fire'];
    stepWorld(w, { ...IDLE, cast: true });
    const events = playAll(w, Array.from({ length: 120 }, () => IDLE));
    const burst = must(eventsOf(events, 'shot-burst')[0], "eventsOf(events, 'shot-burst')[0]");
    // only something solid standing in the way can take the shot instead
    if (burst.target?.kind !== 'prop') assert.ok(foe.hp < foe.maxHp || eventsOf(events, 'hit-blocked').some(e => e.actor === foe.id), `missed a foe ${far}px away, ${turn} rad off`);
  });

check('a shot flies over what its caster\'s side has built, and lands on what the other side has',
  fc.tuple(anyMonster, fc.boolean(), fc.boolean(), fc.double({ min: 40, max: 90, noNaN: true }), fc.double({ min: -24, max: 24, noNaN: true })), ([row, east, own, at, dy]) => {
    const side = east ? 1 : -1;
    const { w, foe } = lone(row, side * 150, 0);
    fc.pre(propAt(town, foe.x, foe.y) === null);
    // a barrier's dome (or a fallen tree, when it is not his) across the line between them
    const wall = newActor({ id: 'wall', kind: 'obstacle', team: own ? 'town' : 'wild', row: 'barrier', x: w.mage.x + side * at, y: w.mage.y + dy, maxHp: 90, feet: { halfW: 30, halfD: 30 } });
    stateIn(w, 'town').actors.push(wall);
    w.spells.shots.push({ spell: 'fireball', source: { id: 'mage', team: 'town' }, x: w.mage.x, y: w.mage.y, vx: side * 4, vy: 0, left: 176, t: 0 });
    const events = playAll(w, Array.from({ length: 60 }, () => IDLE));
    const burst = must(eventsOf(events, 'shot-burst')[0], "eventsOf(events, 'shot-burst')[0]");
    fc.pre(burst.target?.kind !== 'prop'); // something solid in the way took it
    if (own) {
      assert.deepEqual(burst.target, { kind: 'actor', id: foe.id }, 'over his own wall and onto the monster');
      assert.equal(wall.hp, wall.maxHp, 'which takes nothing');
    } else {
      assert.deepEqual(burst.target, { kind: 'actor', id: 'wall' }, 'stopped by the other side\'s');
      assert.equal(foe.hp, foe.maxHp);
    }
  });

// --- runes ---------------------------------------------------------------------------------------------------
/** A session that starts with one rune slot on some seeds, as a new game does. */
const headStart = (w: World, s: number): void => { if (s % 2) w.progress.skills = w.progress.skills.filter(u => u !== TWIN_RUNES); };

check('clear drops the runes and the shape pressed and touches nothing else, and a cast after it has nothing to cast', fc.tuple(seed, session), ([s, steps]) => {
  const w = newWorld(s);
  headStart(w, s);
  playAll(w, steps);
  const live = liveSteps(w);
  const plain = jsonCopy(w);
  const events = stepWorld(w, { ...IDLE, clear: true });
  const plainEvents = stepWorld(plain, { ...IDLE });
  fc.pre(liveSteps(w) === live + 1); // (a hit pause keeps the press for later)
  fc.pre(eventsOf(plainEvents, 'cast-start').length === 0); // (a cast held back until now would start from the runes clear drops)
  assert.deepEqual([w.spells.combo, w.spells.shape], [[], null]);
  assert.equal(eventsOf(events, 'combo-cleared').length, Number(plain.spells.combo.length > 0 || plain.spells.shape !== null));
  // but for the runes and the shape, it is the game that an idle step would have left
  const rest = (v: World): World => ({ ...v, spells: { ...v.spells, combo: [], shape: null, spent: false, reshaped: false } });
  assert.deepEqual(rest(w), rest(plain));
  const next = stepWorld(w, { ...IDLE, cast: true });
  if (liveSteps(w) === live + 2 && w.mage.hp > 0 && w.bag.bar[w.bag.held] === 'staff' && eventsOf(next, 'cast-start').length + eventsOf(next, 'spell-fizzled').length)
    assert.deepEqual(eventsOf(next, 'spell-fizzled').map(e => e.reason), ['empty']);
});

const hintsSeen: Record<string, number> = {};
check('what the use hint promises is what the interact key does: it talks, picks or takes exactly when the hint says so',
  fc.tuple(seed, fc.constantFrom('town', 'forest', 'beach'), fc.nat(), fc.integer({ min: -34, max: 34 }), fc.integer({ min: -34, max: 34 }), dir, fc.integer({ min: 0, max: 600 })), ([s, areaId, pick, dx, dy, d, wait]) => {
    const w = newWorld(s);
    playAll(w, Array.from({ length: wait }, () => ({ ...IDLE })));
    const area = areaOf(areaId);
    // stand somewhere near a villager, a monster or something usable, so the hint has something to say about
    const things = [...stateIn(w, areaId).actors, ...area.props.filter(t => t.use)];
    const near = must(things[pick % things.length], 'things[pick % things.length]');
    const x = near.x + dx, y = near.y + dy;
    w.mage.area = areaId;
    fc.pre(canStand(areaIn(w, areaId), x, y, w.mage.feet, stateIn(w, areaId).actors));
    fc.pre(!exitAt(area, x, y));
    w.mage.x = x; w.mage.y = y; w.mage.dir = d; w.mage.vx = w.mage.vy = 0;
    const hint = useHint(w);
    const was = JSON.stringify(stateHere(w).actors.map(a => [a.id, a.x, a.y]));
    const live = liveSteps(w);
    const events = stepWorld(w, { ...IDLE, interact: true });
    // (somebody walking through the edge of his reach during the step could change the answer: not this property)
    fc.pre(liveSteps(w) === live + 1 && was === JSON.stringify(stateHere(w).actors.map(a => [a.id, a.x, a.y])) && w.mage.x === x && w.mage.y === y);
    if (process.env.FC_TIMES) hintsSeen[hint ?? 'none'] = (hintsSeen[hint ?? 'none'] ?? 0) + 1;
    assert.equal(eventsOf(events, 'talk').length > 0, hint === 'talk', `talk, hint ${hint}`);
    assert.equal(eventsOf(events, 'gathered').length > 0, hint === 'gather', `gather, hint ${hint}`);
    assert.equal(eventsOf(events, 'defense-lifted').length > 0, hint === 'lift', `lift, hint ${hint}`);
    const used = eventsOf(events, 'interact').filter(e => e.target.kind === 'prop' && ['bed', 'board', 'store', 'bench', 'orders'].includes(e.use));
    assert.equal(used.length > 0, hint !== null && !['talk', 'gather', 'lift'].includes(hint), `use, hint ${hint}`);
  });

if (process.env.FC_TIMES) console.log('use hints tried', hintsSeen);
check('mana only goes where the rules say: a cast costs its spell, a fizzle a little, food and potions give it back, and it trickles back one point at a time', fc.tuple(seed, session), ([s, steps]) => {
  const w = newWorld(s);
  headStart(w, s);
  let since = MANA_REGEN_STEPS;
  for (const i of steps) {
    const before = w.mage.mana, wasCasting = w.mage.state === 'cast';
    const events = stepWorld(w, i);
    const starts = eventsOf(events, 'cast-start'), fizzles = eventsOf(events, 'spell-fizzled');
    let spent = 0;
    for (const e of starts) { spent += spellRow(e.spell).mana; assert.ok(before >= spellRow(e.spell).mana, 'a cast never starts on too little mana'); }
    for (const e of fizzles) {
      assert.equal(starts.length, 0, 'a fizzle is not a cast');
      if (e.reason === 'unknown') { spent += Math.min(FIZZLE_MANA, before); assert.equal(spellFor(e.combo), undefined); }
      if (e.reason === 'mana') assert.ok(before < must(spellFor(e.combo, w.spells.shape ?? undefined), 'the spell of the runes and the shape').mana);
      if (e.reason === 'empty') assert.equal(e.combo.length, 0);
    }
    const restored = eventsOf(events, 'mana-restored').reduce((n, e) => n + e.amount, 0);
    // what is left over is the trickle: a point at most, never during a cast, never sooner than MANA_REGEN_STEPS after the last
    const trickle = w.mage.mana - (before - spent + restored);
    assert.ok(trickle === 0 || trickle === 1, `mana moved by ${w.mage.mana - before} with ${spent} spent and ${restored} restored`);
    since++;
    if (trickle) {
      assert.ok(!wasCasting, 'no mana comes back during a cast');
      assert.ok(since >= MANA_REGEN_STEPS, `two points of mana came back ${since} steps apart`);
      since = 0;
    }
    assert.ok(Number.isInteger(w.mage.mana) && w.mage.mana >= 0 && w.mage.mana <= w.mage.maxMana);
  }
});

check('what the mage learns is kept: each spell is discovered once, pays once, and a locked rune is never pressed', fc.tuple(seed, session), ([s, steps]) => {
  const w = newWorld(s);
  headStart(w, s);
  const xp0 = w.progress.xp, slots0 = runeSlots(w);
  const found: string[] = [];
  let requestXp = 0;
  for (const i of steps) {
    for (const e of stepWorld(w, i)) {
      if (e.type === 'spell-discovered') { assert.ok(!found.includes(e.spell)); found.push(e.spell); }
      // a spell cast in the right place can finish a request (Steam on Wick's lantern), which pays XP too
      if (e.type === 'request-done') requestXp += e.reward.xp ?? 0;
      if (e.type === 'spell-cast') assert.ok(w.spells.known.includes(e.spell), 'a spell that has gone off is in the grimoire');
      if (e.type === 'rune-pressed') {
        assert.ok(runeKnown(w, must(RUNES.find(r => r.id === e.rune), 'RUNES.find(r => r.id === e.rune)')));
        assert.deepEqual(e.combo, w.spells.combo);
        assert.equal(e.combo[e.combo.length - 1], e.rune);
      }
      if (e.type === 'cast-start') assert.equal(spellFor(w.spells.combo, w.spells.shape ?? undefined)?.id, e.spell, 'the cast is the spell the runes and the shape make');
    }
  }
  assert.deepEqual(w.spells.known, found);
  // the first cast of a set of runes pays more than its first cast in another shape
  const mixes = new Set(found.map(id => spellRow(id).runes.join())).size;
  assert.equal(w.progress.xp, xp0 + mixes * DISCOVERY_XP + (found.length - mixes) * SHAPE_XP + requestXp);
  // a rune with an XP total is unlocked exactly when the total has been reached (checked at the start of a step)
  playAll(w, [IDLE]);
  for (const r of RUNES) if (r.unlock && r.unlockXp !== undefined) assert.equal(unlocked(w, r.unlock), w.progress.xp >= r.unlockXp);
  // XP alone opens no rune slot: that takes a skill (tests/skills.ts), and nothing here learns one
  assert.equal(runeSlots(w), slots0);
});

check('the skill tree keeps its books: a point per level, each skill learned once and paid in full, after one that opens it, and a level-up only when the level rises',
  fc.tuple(seed, fc.array(fc.oneof(fc.integer({ min: 0, max: 60 }), fc.constantFrom(...SKILLS.map(sk => sk.id), 'nothing')), { maxLength: 40 })), ([s, ops]) => {
    const w = newGame(s);
    playAll(w, Array.from({ length: 90 }, () => IDLE)); // he walks in first
    const maxHp = w.mage.maxHp, maxMana = w.mage.maxMana;
    for (const op of ops) {
      const before = levelOf(w.progress.xp), had = [...w.progress.skills];
      const events: GameEvent[] = [];
      if (typeof op === 'number') grant(w, events, { xp: op });
      else events.push(...stepWorld(w, { ...IDLE, act: { kind: 'learn', skill: op } }));
      const after = levelOf(w.progress.xp);
      assert.equal(eventsOf(events, 'level-up').length, after > before ? 1 : 0);
      for (const e of eventsOf(events, 'skill-learned')) {
        assert.ok(!had.includes(e.skill), 'a skill is learned once');
        const row = must(skillRow(e.skill), 'a skill in the table');
        assert.ok(!row.needs.length || row.needs.some(id => had.includes(id)), 'after a skill that opens it');
      }
      assert.equal(new Set(w.progress.skills).size, w.progress.skills.length);
      assert.equal(w.progress.spent, w.progress.skills.reduce((n, id) => n + (skillRow(id)?.cost ?? 0), 0), 'a new game pays every skill in full');
      assert.ok(w.progress.spent <= levelOf(w.progress.xp) - 1 && skillPoints(w.progress) >= 0);
      assert.equal(skillPoints(w.progress), levelOf(w.progress.xp) - 1 - w.progress.spent);
    }
    const sum = (key: 'maxHp' | 'maxMana'): number => w.progress.skills.reduce((n, id) => n + (skillRow(id)?.effect[key] ?? 0), 0);
    assert.deepEqual([w.mage.maxHp, w.mage.maxMana], [maxHp + sum('maxHp'), maxMana + sum('maxMana')]);
    assert.equal(runeSlots(w), w.progress.skills.includes(TWIN_RUNES) ? MAX_RUNES : 1);
  });

const runeIndex = fc.integer({ min: 0, max: RUNES.length - 1 });
check('the order the runes are pressed in never matters', fc.tuple(seed, runeIndex, runeIndex, dir), ([s, a, b, d]) => {
  const run = (first: number, second: number): { events: GameEvent[]; w: World } => {
    const w = newWorld(s);
    w.progress.xp = 999;
    w.mage.dir = d;
    const events = playAll(w, [IDLE, { ...IDLE, rune: first }, { ...IDLE, rune: second }, { ...IDLE, cast: true }, ...Array.from({ length: 200 }, () => IDLE)]);
    return { events: events.filter(e => e.type !== 'rune-pressed' && e.type !== 'spell-fizzled'), w };
  };
  const ab = run(a, b), ba = run(b, a);
  assert.deepEqual(ab.events, ba.events);
  ab.w.spells.combo.sort(); ba.w.spells.combo.sort();
  assert.deepEqual(ab.w, ba.w);
  // and it is the spell the table gives for the pair, or a fizzle if the pair means nothing
  const row = spellFor([must(RUNES[a], 'RUNES[a]').id, must(RUNES[b], 'RUNES[b]').id]);
  assert.deepEqual(eventsOf(ab.events, 'spell-cast').map(e => e.spell), row ? [row.id] : []);
});

const amount = fc.oneof(fc.integer({ min: -5, max: 300 }), fc.double({ min: 0, max: 300, noNaN: true }));
check('HP never leaves its bar, and hurt and mend report exactly what changed',
  fc.tuple(fc.integer({ min: 1, max: 200 }), fc.array(fc.tuple(fc.boolean(), amount), { maxLength: 30 })), ([max, ops]) => {
    const a = newActor({ id: 'a', kind: 'monster', team: 'wild', x: 0, y: 0, maxHp: max });
    for (const [isHurt, n] of ops) {
      const before = a.hp, wasAlive = alive(a);
      const changed = isHurt ? hurt(a, n) : mend(a, n);
      assert.ok(changed >= 0 && changed <= Math.max(0, n));
      assert.ok(Math.abs(a.hp - (before + (isHurt ? -changed : changed))) < 1e-9);
      assert.ok(a.hp >= 0 && a.hp <= a.maxHp);
      if (!wasAlive) assert.equal(a.hp, 0, 'the dead stay dead');
    }
  });

check('damage only crosses sides, healing only stays on one, and a death is reported once',
  fc.array(fc.record({ tag: fc.constantFrom(...TAGS), damage: fc.option(fc.integer({ min: 0, max: 40 }), { nil: undefined }),
    heal: fc.option(fc.integer({ min: 0, max: 40 }), { nil: undefined }), push: fc.option(fc.integer({ min: 0, max: 80 }), { nil: undefined }),
    fromTown: fc.boolean(), target: fc.nat() }), { maxLength: 40 }), hits => {
    const w = newWorld();
    const all = actorsHere(w);
    const events: GameEvent[] = [];
    for (const h of hits) {
      const target = must(all[h.target % all.length], 'all[h.target % all.length]'), before = target.hp, at = { x: target.x, y: target.y };
      // (a Wet actor slides farther: the state it held as the push landed, since what the effect leaves comes after)
      const share = pushShare(w, target.id);
      const team = h.fromTown ? 'town' : 'wild';
      // town effects come from the mage and wild ones from the first monster, so a push has somewhere to push from
      const from = must(all.find(a => a.team === team && a !== target) ?? all[0], 'a source for the effect');
      landEffect(w, events, { tag: h.tag, damage: h.damage, heal: h.heal, push: h.push }, { id: from.id, team }, { kind: 'actor', id: target.id }, target.x, target.y);
      if (target.team === team) { assert.ok(target.hp >= before, 'no friendly fire'); assert.deepEqual({ x: target.x, y: target.y }, at, 'a push does not move a friend'); }
      else assert.ok(target.hp <= before, 'no healing the other side');
      // a push never goes further than it says, never away at an angle, and never leaves anyone inside anything
      const moved = Math.hypot(target.x - at.x, target.y - at.y);
      assert.ok(moved <= (h.push ?? 0) * share + 1e-9);
      if (moved > 0) assert.ok(Math.hypot(target.x - from.x, target.y - from.y) > Math.hypot(at.x - from.x, at.y - from.y), 'pushed away from the source');
      if (alive(target)) assert.ok(canStand(town, target.x, target.y, target.feet, all, target), `${target.id} was pushed into something`);
    }
    // (a fire on something Wet also scalds those around it in steam: those are effects of their own, marked to make no state)
    assert.equal(eventsOf(events, 'effect-landed').filter(e => e.effect.react !== false).length, hits.length, 'every effect is reported, whatever it did');
    const died = eventsOf(events, 'actor-died').map(e => e.actor);
    assert.equal(new Set(died).size, died.length);
    assert.deepEqual(died.sort(), all.filter(a => !alive(a)).map(a => a.id).sort());
    const lost = (id: string): number => eventsOf(events, 'actor-hurt').filter(e => e.actor === id).reduce((n, e) => n + e.amount, 0);
    const gained = (id: string): number => eventsOf(events, 'actor-healed').filter(e => e.actor === id).reduce((n, e) => n + e.amount, 0);
    for (const a of all) assert.equal(a.hp, a.maxHp - lost(a.id) + gained(a.id), 'the events add up to the HP');
  });

check('an effect always shows a frame its sheet has', fc.tuple(fc.constantFrom(...keysOf(EFFECTS)), fc.nat(100000)), ([name, t]) => {
  const f = fxFrame({ name, t });
  assert.ok(Number.isInteger(f) && f >= 0 && f < EFFECTS[name].frames);
});

// --- the forest and gathering -------------------------------------------------------------------------------
/** Every way into an area: the spot each exit arrives at, and where the area starts him. */
const doorways = Object.values(AREAS).flatMap(a => [{ area: a.id, ...a.start }, ...a.exits.map(e => ({ area: e.to, x: e.at.x, y: e.at.y }))]);
check('walking between areas, he always arrives somewhere he can stand and nothing follows him',
  fc.tuple(seed, fc.constantFrom(...doorways), session), ([s, door, steps]) => {
    const w = newWorld(s);
    w.mage.area = door.area; w.mage.x = door.x; w.mage.y = door.y;
    for (const i of steps) {
      const from = w.mage.area, crossing = w.crossing;
      const events = stepWorld(w, i);
      const moved = eventsOf(events, 'area-changed');
      // he only ever changes area on the last step of a crossing, CROSS_STEPS steps after stepping onto the exit or off the last of its stairs
      const exit = exitAt(areaHere(w), w.mage.x, w.mage.y);
      assert.ok(w.crossing >= 0 && w.crossing <= (exit ? crossSteps(exit) : 0));
      assert.equal(moved.length, crossing === 1 ? 1 : 0, 'he arrives as the crossing ends, and only then');
      assert.equal(eventsOf(events, 'area-leaving').length, crossing !== CROSS_STEPS && w.crossing === CROSS_STEPS ? 1 : 0, 'the closing of the screen starts with its event');
      assert.ok(AREAS[w.mage.area], 'he is in an area that exists');
      assert.ok(canStand(areaHere(w), w.mage.x, w.mage.y, w.mage.feet, actorsHere(w), w.mage), `standing in something: ${describe(w)}`);
      if (w.mage.area === from) assert.equal(moved.length, 0);
      else {
        assert.deepEqual(moved, [{ type: 'area-changed', from, to: w.mage.area }], 'one change, reported once');
        assert.equal(w.spells.shots.length, 0, 'shots do not follow');
        assert.equal(exitAt(areaHere(w), w.mage.x, w.mage.y), null, 'he does not arrive on an exit');
      }
      // what the bag remembers of the trip is never more than it holds
      for (const [item, n] of Object.entries(w.bag.trip)) assert.ok(n > 0 && n <= countItem(w.bag, item));
    }
  });

/** Every gathering spot in the game. */
const spots = Object.values(AREAS).flatMap(a => a.props.filter(p => p.plant).map(p => ({ area: a.id, prop: p })));
const gatherOp = fc.oneof(
  { weight: 5, arbitrary: fc.record({ kind: fc.constant('pick' as const), spot: fc.nat(spots.length - 1), face: fc.constantFrom(...DIRS) }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('night' as const), days: fc.integer({ min: 1, max: 3 }) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('save' as const) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('sell' as const), item: fc.constantFrom('herb', 'shroom'), n: fc.integer({ min: 1, max: 3 }) }) },
);
check('a gathering spot pays out exactly when it is ripe, whichever way he faces beside it, grows back on its day, and the bag holds what the events say',
  fc.tuple(seed, fc.array(gatherOp, { maxLength: 60 })), ([s, ops]) => {
    let w = newWorld(s);
    for (const a of Object.keys(w.areas)) stateIn(w, a).actors = []; // nobody standing on a spot
    // (the staff is in the bag from the start)
    const pickedDay = new Map<string, number>(), have: Record<string, number> = { staff: 1 };
    for (const op of ops) {
      if (op.kind === 'night') { w.time.day += op.days; continue; }
      if (op.kind === 'save') { w = jsonCopy(w); continue; }
      if (op.kind === 'sell') {
        const inBag = countItem(w.bag, op.item), ok = removeItem(w.bag, op.item, op.n);
        assert.equal(ok, inBag >= op.n);
        if (ok) have[op.item] = must(have[op.item], 'have[op.item]') - op.n;
        continue;
      }
      // stand just south of the spot, facing any way, and press interact: he gets it, and ends up facing it
      const { area, prop } = must(spots[op.spot], 'a plant spot'), row = plantRow(must(prop.plant, 'prop.plant')), id = `${area}:${prop.id}`;
      w.mage.area = area; w.mage.x = prop.x; w.mage.y = prop.y + REACH; w.mage.dir = op.face;
      const last = pickedDay.get(id);
      const shouldBeRipe = last === undefined || w.time.day >= last + row.regrowDays;
      assert.equal(ripe(w, area, prop), shouldBeRipe);
      const events = stepWorld(w, { ...IDLE, interact: true });
      const v = vecOf(w.mage.dir);
      assert.ok(Math.hypot(w.mage.x + v.x * REACH - prop.x, w.mage.y + v.y * REACH - prop.y) < REACH_RADIUS, `he ends up facing the spot, not ${w.mage.dir}`);
      const got = eventsOf(events, 'gathered');
      assert.equal(got.length, shouldBeRipe ? 1 : 0, shouldBeRipe ? 'a ripe spot pays out' : 'a picked spot gives nothing');
      if (shouldBeRipe) {
        assert.ok(must(got[0], 'got[0]').prop === prop.id && must(got[0], 'got[0]').item === row.item && Number.isInteger(must(got[0], 'got[0]').count) && must(got[0], 'got[0]').count >= row.min && must(got[0], 'got[0]').count <= row.max);
        assert.deepEqual(eventsOf(events, 'dropped').map(e => [e.item, e.count, e.x, e.y]), [[row.item, must(got[0], 'got[0]').count, prop.x, prop.y]], 'it spills where it grew');
        have[row.item] = (have[row.item] ?? 0) + must(got[0], 'got[0]').count;
        pickedDay.set(id, w.time.day);
        assert.ok(!ripe(w, area, prop), 'it is picked now');
      } else assert.equal(eventsOf(events, 'dropped').length, 0);
      // (what was spilled lies on the ground until he comes near it, and once he does it is in the bag)
      for (const item of ITEMS) assert.equal(owned(w, item.id), have[item.id] ?? 0, `the bag's and the ground's ${item.id} count`);
      for (const [item, n] of Object.entries(w.bag.trip)) assert.ok(n > 0 && n <= countItem(w.bag, item), 'the trip is part of the bag');
      // picking one spot never changes another
      for (const o of spots) if (o !== spots[op.spot]) {
        const d = pickedDay.get(`${o.area}:${o.prop.id}`);
        assert.equal(ripe(w, o.area, o.prop), d === undefined || w.time.day >= d + plantRow(must(o.prop.plant, 'o.prop.plant')).regrowDays);
      }
    }
    // home again: one step there ends the trip, and the bag and the ground keep everything
    w.mage.area = HOME; w.mage.x = areaOf(HOME).start.x; w.mage.y = areaOf(HOME).start.y;
    stepWorld(w, IDLE);
    assert.deepEqual(w.bag.trip, {});
    for (const item of ITEMS) assert.equal(owned(w, item.id), have[item.id] ?? 0);
  });

// --- drops --------------------------------------------------------------------------------------------------
check('drops keep their books: a spilled piece is on the ground or in the bag and never both, never rests inside anything, flies only once it has landed and settled near him, and walking up to every piece gets all of it',
  fc.tuple(seed, fc.constantFrom('forest', 'beach', 'town'),
    fc.array(fc.record({ fx: fc.double({ min: 0, max: 1, noNaN: true }), fy: fc.double({ min: 0, max: 1, noNaN: true }), item: fc.constantFrom('herb', 'wood', 'shell'), count: fc.integer({ min: 1, max: 7 }), lean: fc.boolean() }), { minLength: 1, maxLength: 6 }),
    session), ([s, areaId, spills, steps]) => {
    const w = newWorld(s), area = areaOf(areaId);
    for (const a of Object.keys(w.areas)) stateIn(w, a).actors = [];
    w.monsters.calm = true;
    const at = roomNear(area, area.start.x, area.start.y, w.mage.feet);
    w.mage.area = areaId; w.mage.x = at.x; w.mage.y = at.y;
    for (const sp of spills) {
      const x = sp.fx * areaW(area), y = sp.fy * areaH(area);
      if (!canStand(area, x, y, PIECE_FEET)) continue;
      spill(w, [], sp.item, sp.count, x, y, sp.lean ? w.mage : undefined);
    }
    const items = ['herb', 'wood', 'shell'];
    const ids = new Set<number>();
    for (const d of w.drops.list) { assert.ok(!ids.has(d.id), 'every piece has its own id'); ids.add(d.id); }
    const check1 = (events: GameEvent[], before: Record<string, number>): void => {
      for (const item of items) {
        const spilt = eventsOf(events, 'dropped').filter(e => e.item === item).reduce((n, e) => n + e.count, 0);
        assert.equal(owned(w, item), (before[item] ?? 0) + spilt, `nothing of ${item} is lost or made`);
      }
      for (const e of eventsOf(events, 'drop-collected')) assert.ok(eventsOf(events, 'granted').some(g => g.reward.items?.some(i => i.item === e.item && i.count === e.count)), 'a caught piece is paid out');
      for (const d of w.drops.list) {
        assert.ok(d.count > 0 && Number.isFinite(d.x) && Number.isFinite(d.y) && d.h >= 0);
        if (d.flying > 0) assert.ok(d.bounces > 0 && d.t >= SETTLE, 'only a piece that landed and settled flies');
        else if (d.area === w.mage.area) assert.ok(canStand(area, d.x, d.y, PIECE_FEET), `a piece at ${d.x},${d.y} is inside something`);
      }
      for (const e of eventsOf(events, 'drop-pulled')) assert.ok(Math.hypot(e.x - w.mage.x, e.y - w.mage.y) <= PULL + 0.001, 'pulled only from near him');
    };
    for (const i of steps) {
      const before = Object.fromEntries(items.map(k => [k, owned(w, k)]));
      const events = stepWorld(w, i);
      if (w.mage.area !== areaId || eventsOf(events, 'day-started').length) return; // walked out, or a night went by: the rest is other properties' business
      check1(events, before);
    }
    // now he walks up to every piece left: each one comes to him (and is not on his way out through an exit)
    w.crossing = 0;
    for (let guard = 0; guard < 40 && dropsIn(w, areaId).length; guard++) {
      const d = must(dropsIn(w, areaId)[0], 'a piece');
      const near = roomNear(area, d.x, d.y, w.mage.feet, []);
      w.mage.x = near.x; w.mage.y = near.y; w.mage.state = 'idle';
      for (let k = 0; k < 120 && w.drops.list.includes(d); k++) {
        const before = Object.fromEntries(items.map(it => [it, owned(w, it)]));
        check1(stepWorld(w, IDLE), before);
      }
      assert.ok(!w.drops.list.includes(d), `the piece at ${d.x},${d.y} came to him`);
    }
    assert.equal(dropsIn(w, areaId).length, 0);
    // and a new day sweeps away whatever is left anywhere
    spill(w, [], 'herb', 3, w.mage.x, w.mage.y);
    w.drops.list.forEach(d => { d.area = 'hill'; });
    w.time.minutes = DAY_END - 1; w.time.tick = STEPS_PER_MINUTE - 1; w.mage.area = HOME;
    // (a hit pause left from the session holds the clock for a few steps)
    let started = 0;
    for (let k = 0; k < 60 && !started; k++) started = eventsOf(stepWorld(w, IDLE), 'day-started').length;
    assert.equal(started, 1);
    assert.equal(w.drops.list.length, 0, 'the ground is clear in the morning');
  });

// --- requests -------------------------------------------------------------------------------------------------
/** Spots a request is solved from: in front of each thing a request is about and each villager, and by the board. */
const requestSpots = [
  [18, 15.15, 'east'], [6.5, 22.35, 'north'], [5, 22.6, 'north'], [18.6, 12.7, 'north'], [10, 25.1, 'north'], [32.2, 11.5, 'north'], [36, 14.6, 'north'],
  [17.6, 10.4, 'north'], [20.2, 23.7, 'north'], [24.1, 11.9, 'north'], [20.1, 17.1, 'north'], [7.5, 23.1, 'north'], [21.3, 13, 'north'], [25.4, 13.8, 'north'], [34.66, 10.66, 'north'], [26.7, 12.7, 'north'],
] as const;
const requestOp = fc.oneof(
  { weight: 9, arbitrary: fc.record({ kind: fc.constant('cast' as const), spot: fc.nat(requestSpots.length - 1), runes: fc.array(runeIndexOf(), { minLength: 1, maxLength: 2 }) }) },
  { weight: 4, arbitrary: fc.record({ kind: fc.constant('talk' as const), spot: fc.nat(requestSpots.length - 1) }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('take' as const), id: fc.constantFrom(...ALL_REQUESTS.map(r => r.id), 'no-such-request') }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('give' as const), item: fc.constantFrom('firewood', 'thorn', 'fish', 'potion-red', 'herb', 'shroom', 'ore'), n: fc.integer({ min: 1, max: 3 }) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('night' as const), days: fc.integer({ min: 1, max: 2 }) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('deed' as const), deed: fc.constantFrom('ward-east-gate', 'ward-south-gate') }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('kill' as const), who: fc.nat(VILLAGERS.length - 1) }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('play' as const), part: stretch }) },
);
/**
 * A goal's progress read the plain way, each part making its own answer: 'all' adds its parts up and 'any' takes the
 * part furthest along. The rules keep one tally and make nothing (they ask every step), and must agree with this.
 */
function plainProgress(w: World, area: string, goal: Goal, counts: readonly number[], at = { i: 0 }): { done: number; of: number } {
  if (goal.kind === 'all' || goal.kind === 'any') {
    const parts = goal.of.map(g => plainProgress(w, area, g, counts, at));
    if (goal.kind === 'all') return { done: parts.reduce((n, p) => n + p.done, 0), of: parts.reduce((n, p) => n + p.of, 0) };
    return parts.reduce((best, p) => p.done / p.of > best.done / best.of ? p : best);
  }
  const n = counts[at.i++] ?? 0;
  if (goal.kind === 'quench') return { done: n, of: Math.max(1, n + goal.props.filter(p => propStateOf(w, area, p) === 'burning').length) };
  if (goal.kind === 'stage') return { done: Number(propStage(w, area, goal.prop) === goal.stage), of: 1 };
  if (goal.kind === 'tide') return { done: Math.min(1, n), of: 1 };
  const of = goal.kind === 'tag' ? goal.count ?? 1 : goal.kind === 'items' || goal.kind === 'defeat' ? goal.count : goal.kind === 'push' ? goal.dist : 1;
  const have = goal.kind === 'items' ? countItem(w.bag, goal.item) : goal.kind === 'deed' ? Number(w.requests.deeds.includes(goal.deed)) : n;
  return { done: Math.min(of, Math.floor(have)), of };
}
function runeIndexOf(): fc.Arbitrary<number> { return fc.integer({ min: 0, max: RUNES.length - 1 }); }

check('requests keep their books: each ends once and stays ended, pays exactly its reward once, and the map follows',
  fc.tuple(seed, fc.integer({ min: 1, max: 6 }), fc.array(requestOp, { minLength: 1, maxLength: 30 }), fc.boolean()), ([s, day, ops, dailies]) => {
    const w = newWorld(s);
    w.requests.dailyJobs = dailies; // with and without the small daily jobs, which can come round again
    w.time.day = day; // start anywhere in the week, so the later requests are played as often as the first
    w.monsters.calm = true;
    w.progress.xp = 30; // every rune
    const ended: Record<string, RequestStatus> = {};
    let gold = 0, xp = w.progress.xp;
    const mixes = new Set<string>(); // the sets of runes cast so far, in any shape
    const hearts0: Record<string, number> = {};
    const settle = (events: GameEvent[]): void => {
      for (const e of events) {
        // a daily job can be asked again on a later morning: each asking ends once
        if (e.type === 'request-opened' && must(requestRow(e.request), 'requestRow(e.request)').daily) delete ended[e.request];
        if (e.type === 'request-done' || e.type === 'request-failed') {
          assert.equal(ended[e.request], undefined, `${e.request} ends once`);
          ended[e.request] = e.type === 'request-done' ? 'done' : e.reason === 'spoiled' ? 'failed' : e.reason;
        }
        if (e.type === 'request-done') {
          const row = must(requestRow(e.request), 'requestRow(e.request)');
          gold += row.reward.gold ?? 0; xp += row.reward.xp ?? 0;
          hearts0[row.from] = (hearts0[row.from] ?? 0) + row.hearts;
        }
        if (e.type === 'spell-discovered') { const mix = spellRow(e.spell).runes.join(); xp += mixes.has(mix) ? SHAPE_XP : DISCOVERY_XP; mixes.add(mix); }
        if (e.type === 'request-taken') assert.equal(w.requests.byId[e.request]?.taken, true);
      }
      assert.equal(w.progress.gold, gold, 'gold is exactly what finished requests paid');
      assert.equal(w.progress.xp, xp, 'and so is XP, with discoveries');
      for (const row of ALL_REQUESTS) {
        const st = w.requests.byId[row.id];
        if (!st) { assert.equal(ended[row.id], undefined); continue; }
        // (a daily job nobody took comes off the board with nothing reported)
        if (!(row.daily && !st.taken && st.status === 'expired')) assert.equal(st.status, ended[row.id] ?? 'open', `${row.id}: its record agrees with what was reported`);
        assert.equal(st.counts.length, leaves(row.goal).length);
        assert.ok(st.counts.every(n => Number.isFinite(n) && n >= 0));
        const p = requestProgress(w, row.id);
        assert.ok(p.of > 0 && p.done >= 0 && p.done <= p.of);
        assert.deepEqual(p, plainProgress(w, row.area, row.goal, st.counts), `${row.id}: its progress is the plain reading of its goal`);
        if (st.status === 'done') assert.ok(st.taken && st.ended >= st.opened);
        if (st.status === 'open') assert.ok(w.time.day >= st.opened && w.time.day <= st.opened + row.openDays - 1 || w.requests.day !== w.time.day, `${row.id} is open only on its days`);
        // what a request puts on the map is there exactly while the request is open
        if (row.spawn) assert.equal(stateIn(w, row.area).actors.some(a => a.id === must(row.spawn, 'row.spawn').id && alive(a)), st.status === 'open', `${row.id}: its ${row.spawn.id}`);
      }
      // the daily jobs: none unless the world has them, and never more than one on the board and one asked at a time
      const jobs = ALL_REQUESTS.filter(r => r.daily && w.requests.byId[r.id]?.status === 'open');
      if (!dailies) assert.ok(ALL_REQUESTS.every(r => !r.daily || !w.requests.byId[r.id]), 'no daily jobs in a world without them');
      assert.ok(jobs.filter(r => r.source === 'board').length <= 1 && jobs.filter(r => r.source === 'talk').length <= 1, `daily jobs open: ${jobs.map(r => r.id)}`);
      // every prop is in a stage it has a look for, and stages are only set on props that have them
      for (const p of town.props) assert.ok(propStage(w, 'town', p.id) <= (p.stages?.length ?? 0), `${p.id} stage ${propStage(w, 'town', p.id)}`);
      // friendship: a villager has at least the hearts their finished requests paid (talking adds a little more)
      for (const v of VILLAGERS) if (!must(w.villagers.byId[v.id], 'w.villagers.byId[v.id]').dead) assert.ok(hearts(w, v.id) >= Math.min(MAX_HEARTS, Math.floor(hearts0[v.id] ?? 0)));
      assert.deepEqual(JSON.parse(JSON.stringify(w.requests)), w.requests);
    };
    const run = (steps: Intent[]): void => { for (const i of steps) settle(stepWorld(w, i)); };
    const wait = (n: number): Intent[] => Array.from({ length: n }, () => IDLE);
    for (const op of ops) {
      if (op.kind === 'cast' || op.kind === 'talk') {
        const [tx, ty, d] = must(requestSpots[op.spot], 'a request spot');
        if (canStand(areaIn(w, 'town'), tx * 32, ty * 32, w.mage.feet, stateIn(w, 'town').actors)) { w.mage.area = 'town'; w.mage.x = tx * 32; w.mage.y = ty * 32; }
        w.mage.dir = d;
        w.mage.mana = w.mage.maxMana;
        if (op.kind === 'talk') run([{ ...IDLE, interact: true }, ...wait(2)]);
        else run([...op.runes.map(rune => ({ ...IDLE, rune })), { ...IDLE, cast: true }, ...wait(90)]);
      } else if (op.kind === 'take') run([{ ...IDLE, take: op.id }]);
      else if (op.kind === 'give') addItem(w.bag, op.item, op.n);
      else if (op.kind === 'night') { w.time.day += op.days; run(wait(2)); }
      else if (op.kind === 'deed') { noteDeed(w, op.deed); run(wait(1)); }
      else if (op.kind === 'kill') { const a = stateIn(w, 'town').actors.find(o => o.id === must(VILLAGERS[op.who], 'VILLAGERS[op.who]').id); if (a) a.hp = 0; run(wait(2)); }
      else run(Array.from({ length: op.part.hold }, () => ({ ...IDLE, x: op.part.x, y: op.part.y })));
    }
  });

// --- tower upgrades ---------------------------------------------------------------------------------------------
check('tower upgrades keep their books: gold is never spent twice, nothing is built twice, and the bars follow what is built',
  fc.tuple(seed, fc.array(fc.oneof(
    fc.record({ kind: fc.constant('order' as const), id: fc.constantFrom(...UPGRADES.map(u => u.id), 'nothing'), near: fc.boolean() }),
    fc.record({ kind: fc.constant('night' as const), days: fc.integer({ min: 1, max: 2 }) }),
    fc.record({ kind: fc.constant('stock' as const), gold: fc.integer({ min: 0, max: 150 }), item: fc.constantFrom('ore', 'firewood', 'thorn', 'shroom'), n: fc.integer({ min: 1, max: 4 }) }),
    fc.record({ kind: fc.constant('clock' as const), hour: fc.integer({ min: 6, max: 23 }) }),
    fc.record({ kind: fc.constant('mend' as const) }),
  ), { minLength: 1, maxLength: 40 })), ([s, ops]) => {
    const w = newWorld(s);
    w.monsters.calm = true;
    const book = must(town.props.find(p => p.use === 'orders'), "town.props.find(p => p.use === 'orders')");
    let spent = 0, given = 0;
    for (const op of ops) {
      const goldBefore = w.progress.gold, orderBefore = w.tower.upgrades.order;
      let events: GameEvent[] = [];
      if (op.kind === 'order') {
        w.mage.area = 'town'; w.mage.x = op.near ? book.x : 20 * 32; w.mage.y = op.near ? book.y + 14 : 16 * 32;
        events = stepWorld(w, { ...IDLE, act: { kind: 'order', upgrade: op.id } });
        const ordered = events.filter(e => e.type === 'upgrade-ordered');
        if (ordered.length) {
          const row = must(UPGRADES.find(u => u.id === op.id), 'UPGRADES.find(u => u.id === op.id)');
          assert.ok(op.near && !orderBefore && !w.tower.upgrades.built.includes(op.id), 'only at the book, one at a time, never twice');
          assert.equal(w.progress.gold, goldBefore - row.gold);
          spent += row.gold;
          assert.deepEqual(w.tower.upgrades.order, { id: op.id, day: w.time.day });
        } else assert.equal(w.progress.gold, goldBefore, 'a refused order costs nothing');
      } else if (op.kind === 'night') { w.time.day += op.days; events = stepWorld(w, IDLE); }
      else if (op.kind === 'stock') { w.progress.gold += op.gold; given += op.gold; addItem(w.bag, op.item, op.n); }
      else if (op.kind === 'clock') w.time.minutes = op.hour * 60;
      else if (!w.progress.unlocks.includes('brewing')) w.progress.unlocks.push('brewing');
      for (const e of events) if (e.type === 'upgrade-built') assert.ok(orderBefore?.id === e.upgrade && w.time.day > orderBefore.day, 'built only after a night');
      const up = w.tower.upgrades;
      assert.equal(new Set(up.built).size, up.built.length, 'nothing is built twice');
      assert.ok(up.built.every(id => UPGRADES.some(u => u.id === id)) && !(up.order && up.built.includes(up.order.id)));
      assert.equal(w.progress.gold, given - spent);
      assert.ok(w.progress.gold >= 0);
      for (const id of Object.keys(w.bag.items)) assert.ok(must(w.bag.items[id], 'w.bag.items[id]') >= 0);
      assert.equal(w.mage.maxMana, MAGE_MANA + (up.built.includes('crystal') ? UPGRADE.mana : 0));
      assert.equal(w.mage.maxHp, MAGE_HP + (up.built.includes('pot') ? UPGRADE.hp : 0));
      assert.ok(w.mage.mana <= w.mage.maxMana && w.mage.hp <= w.mage.maxHp);
      assert.deepEqual(JSON.parse(JSON.stringify(w.tower)), w.tower);
    }
  });

// --- small pieces -------------------------------------------------------------------------------------------
check('random numbers stay in range and replay from their seed', fc.tuple(seed, fc.integer({ min: 1, max: 1000 })), ([s, n]) => {
  const a = newRng(s), b = newRng(s);
  for (let i = 0; i < 50; i++) {
    const v = rand(a);
    assert.ok(v >= 0 && v < 1);
    assert.equal(rand(b), v);
    const k = randInt(a, n);
    assert.ok(Number.isInteger(k) && k >= 0 && k < n);
    assert.equal(randInt(b, n), k);
  }
  assert.ok(DIRS.includes(pick(a, DIRS)));
  assert.ok(Number.isInteger(a.s) && a.s >= 0 && a.s <= 0xffffffff, 'the state is a number a save can hold');
});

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

// --- the store, the bench and eating (stream H) ----------------------------------------------------------------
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

// Ground: whatever terrains meet at a tile's corners, it has pictures to draw. The bottom one leaves no gap (a
// fill tile, or a terrain blended with grass), only the terrains with a cut-out sheet are laid over another, and
// the top layer is the highest-ranked terrain present.
check('any mix of terrains at a tile draws', fc.array(fc.constantFrom(...TERRAINS), { minLength: 4, maxLength: 4 }), c => {
  const a = newArea('mix', 1, 1);
  c.forEach((t, i) => { a.corners[i] = TERRAINS.indexOf(t); });
  const layers = groundLayers(a, 0, 0);
  // the mine's walls: a tile of only stone and cave rock, with some rock, is one cell of cave.png. Cave rock meets
  // nothing else in a real area, and where it does it is left out like grass
  if (c.includes('rock') && c.every(t => t === 'rock' || t === 'stone')) {
    assert.deepEqual(layers.map(l => l.sheet), ['tiles/cave.png']);
    return;
  }
  const kinds = new Set<string>(c.filter(t => t !== 'grass' && t !== 'rock'));
  assert.ok(layers.length >= 1 && layers.length <= Math.max(1, kinds.size));
  assert.doesNotMatch(must(layers[0], 'layers[0]').sheet, /-over/);
  for (const l of layers.slice(1)) assert.match(l.sheet, /^tiles\/(sand|dirt|cobble|water)-over\.png$/);
  // sand and water alone are the shore, which has one sheet of its own; anything else ends with its top terrain
  const shore = kinds.size === 2 && kinds.has('sand') && kinds.has('water') && c.every(t => t === 'sand' || t === 'water');
  assert.equal(layers.some(l => l.sheet === 'tiles/shore.png'), shore);
  if (shore) assert.equal(layers.length, 1);
  const top = [...LAYER_ORDER].reverse().find(t => kinds.has(t)) ?? 'grass';
  if (!shore) assert.ok(must(layers[layers.length - 1], 'layers[layers.length - 1]').sheet.startsWith(`tiles/${top}`), `${c.join(',')} ends with ${must(layers[layers.length - 1], 'layers[layers.length - 1]').sheet}`);
  assert.deepEqual(groundLayers(a, 0, 0), layers);
});

// --- the defense night ----------------------------------------------------------------------------------------
const wardId = fc.constantFrom(...WARDS.map(r => r.id));
const defenseOp = fc.oneof(
  { weight: 6, arbitrary: fc.record({ kind: fc.constant('place' as const), at: standable, dir, ward: wardId }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('lift' as const), at: standable }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('give' as const), item: fc.constantFrom('trap', 'ward', 'barrier'), n: fc.integer({ min: 1, max: 3 }) }) },
);
/** A town on day 5 with the mage's pack as given, nobody about, and the mage set down where an op says. */
const defenseWorld = (s: number): World => {
  const w = newWorld(s);
  w.monsters.calm = true;
  w.time.day = DEFENSE.unlockDay;
  stepWorld(w, IDLE);
  return w;
};
const standAt = (w: World, at: { x: number; y: number }, d: Dir = 'south'): void => {
  const m = w.mage;
  m.area = 'town'; m.x = at.x; m.y = at.y; m.dir = d; m.vx = m.vy = 0; m.state = 'idle'; m.casting = null;
  w.crossing = 0; // put there by hand: he is not on his way through an exit
};

check('placing and taking back defenses keeps the books: the pack moves by exactly the one set down or taken back, and never more than the limit stand',
  fc.tuple(seed, fc.array(defenseOp, { maxLength: 50 })), ([s, ops]) => {
    const w = defenseWorld(s);
    assert.ok(unlocked(w, DEFENSES_UNLOCK));
    for (const item of ['trap', 'ward', 'barrier']) addItem(w.bag, item, 3);
    for (const op of ops) {
      if (op.kind === 'give') { addItem(w.bag, op.item, op.n); continue; }
      standAt(w, op.at, op.kind === 'place' ? op.dir : 'south');
      const bag = Object.fromEntries(ITEMS.map(i => [i.id, countItem(w.bag, i.id)])), stood = w.defense.placed.map(p => p.id);
      const expected = op.kind === 'place' ? placeRefusal(w, op.ward) : null;
      const events = stepWorld(w, { ...IDLE, act: op.kind === 'place' ? { kind: 'place', ward: op.ward } : { kind: 'lift' } });
      const placed = eventsOf(events, 'defense-placed'), lifted = eventsOf(events, 'defense-lifted'), refused = eventsOf(events, 'act-refused');
      assert.equal(placed.length + lifted.length + refused.length, 1, 'every ask gets exactly one answer');
      const moved = (item: string): number => countItem(w.bag, item) - must(bag[item], 'bag[item]');
      if (placed.length) {
        const row = must(wardRow(must(placed[0], 'placed[0]').ward), 'wardRow(placed[0].ward)'), p = w.defense.placed.find(q => q.id === must(placed[0], 'placed[0]').id);
        if (!p) { assert.ok(eventsOf(events, 'defense-spent').some(f => f.id === must(placed[0], 'placed[0]').id)); continue; }
        assert.equal(expected, null);
        for (const i of ITEMS) assert.equal(moved(i.id), i.id === row.id ? -1 : 0, `placing took one ${row.id} from the pack and nothing else`);
        // (a trap set down under a monster's feet goes off at once)
        assert.ok(!stood.includes(p.id) && p.charges === row.charges - eventsOf(events, 'defense-fired').filter(f => f.id === p.id).length);
        // it stands on clear ground in the town, off the inn's doorstep
        assert.ok(canStand(town, p.x, p.y, feetOf(row)), `a defense on bad ground at ${p.x},${p.y}`);
        assert.ok(Math.hypot(p.x - DOORS.inn.x, p.y - DOORS.inn.y) >= DEFENSE.doorClear);
      } else if (lifted.length) {
        const row = must(wardRow(must(lifted[0], 'lifted[0]').ward), 'wardRow(lifted[0].ward)');
        assert.ok(stood.includes(must(lifted[0], 'lifted[0]').id) && !w.defense.placed.some(q => q.id === must(lifted[0], 'lifted[0]').id));
        for (const i of ITEMS) assert.equal(moved(i.id), must(lifted[0], 'lifted[0]').refund && i.id === row.id ? 1 : 0);
      } else {
        if (op.kind === 'place') assert.equal(must(refused[0], 'refused[0]').reason, expected);
        for (const i of ITEMS) assert.equal(moved(i.id), 0, 'a refusal costs nothing');
        assert.deepEqual(w.defense.placed.map(q => q.id), stood);
      }
      assert.ok(w.defense.placed.length <= DEFENSE.maxPlaced);
      assert.equal(new Set(w.defense.placed.map(q => q.id)).size, w.defense.placed.length, 'every defense has its own id');
    }
    assert.deepEqual(JSON.parse(JSON.stringify(w)), w, 'and it all saves');
  });

check('whatever barriers stand, there is a way from every gate to the inn, and following it gets there',
  fc.tuple(seed, fc.array(fc.record({ at: standable, dir }), { maxLength: 12 }), fc.array(standable, { maxLength: 6 })), ([s, walls, starts]) => {
    const w = defenseWorld(s);
    addItem(w.bag, 'barrier', 12);
    for (const wall of walls) { standAt(w, wall.at, wall.dir); stepWorld(w, { ...IDLE, act: { kind: 'place', ward: 'barrier' } }); }
    // dusk on the defense day: the barriers rise
    standAt(w, town.start);
    w.time.day = 7; w.time.minutes = DEFENSE.start - 1; w.time.tick = STEPS_PER_MINUTE - 1;
    stepWorld(w, IDLE);
    assert.ok(nightOn(w));
    assert.equal(stateIn(w, 'town').actors.filter(a => a.row.startsWith('barrier')).length, w.defense.placed.length, 'every barrier rose');
    for (const from of [...Object.values(GATES), ...starts]) {
      assert.ok(Number.isFinite(distToInn(w, from.x, from.y)), `no way to the inn from ${from.x},${from.y}`);
      let at = { x: from.x, y: from.y }, left = distToInn(w, at.x, at.y);
      for (let n = 0; n < 800; n++) {
        const next = wayToInn(w, at.x, at.y);
        if (!next) break;
        const d = distToInn(w, next.x, next.y);
        assert.ok(d < left, 'every step of the way is nearer the inn');
        at = next; left = d;
      }
      assert.ok(Math.hypot(at.x - DOORS.inn.x, at.y - DOORS.inn.y) < 24, `the way from ${from.x},${from.y} ends at ${at.x},${at.y}, not the inn's door`);
    }
  });

check('a defense night always ends: by 1 AM it is the next morning, the mage is home and whole, and everyone is accounted for',
  fc.tuple(seed, fc.array(defenseOp, { maxLength: 12 }), fc.array(stretch, { minLength: 1, maxLength: 30 }), fc.integer({ min: 1, max: 100 })), ([s, ops, parts, hp]) => {
    const w = defenseWorld(s);
    for (const item of ['trap', 'ward', 'barrier']) addItem(w.bag, item, 8);
    for (const op of ops) {
      if (op.kind === 'give') continue;
      standAt(w, op.at, op.kind === 'place' ? op.dir : 'south');
      stepWorld(w, { ...IDLE, act: op.kind === 'place' ? { kind: 'place', ward: op.ward } : { kind: 'lift' } });
    }
    w.monsters.calm = false;
    standAt(w, town.start);
    w.mage.hp = hp;
    w.time.day = 7; w.time.minutes = DEFENSE.start - 1; w.time.tick = 0;
    const lives = new Set(VILLAGERS.filter(v => !must(w.villagers.byId[v.id], 'w.villagers.byId[v.id]').dead).map(v => v.id));
    // the same few seconds of play over and over, until the morning
    const loop = parts.flatMap(intentsOf);
    let ended: Extract<GameEvent, { type: 'night-ended' }> | null = null, morning = false, sawDoor = false;
    const limit = (DAY_END - DEFENSE.start + 2) * NIGHT_STEPS_PER_MINUTE * 3; // (hit pauses stop the clock, so allow plenty)
    for (let n = 0; n < limit && !morning; n++) {
      const events = stepWorld(w, must(loop[n % loop.length], 'loop[n % loop.length]'));
      const inn = innHealth(w);
      if (inn) { sawDoor = true; assert.ok(inn.hp >= 0 && inn.hp <= inn.max); }
      if (nightOn(w)) assert.equal(w.mage.area, 'town', 'nobody leaves the town on the night');
      else assert.ok(!stateIn(w, 'town').actors.some(a => a.kind === 'monster'), 'outside the night, no monster is in the town');
      for (const e of eventsOf(events, 'night-ended')) { assert.equal(ended, null, 'the night is decided once'); ended = e; }
      for (const e of eventsOf(events, 'day-ended')) {
        morning = true;
        assert.ok(ended, 'the day ends after the night is decided');
        assert.equal(e.reason, must(ended, 'ended').result === 'won' ? 'defended' : 'overrun');
        assert.ok(e.minutes < DAY_END);
      }
    }
    assert.ok(morning && sawDoor, `the night never ended: ${describe(w)}`);
    assert.deepEqual([w.time.day, w.time.minutes, w.mage.area, w.mage.hp], [8, DAY_START, HOME_AREA, w.mage.maxHp]);
    assert.ok(!nightOn(w) && !nightAhead(w) && w.defense.sheltered.length === 0);
    assert.ok(!stateIn(w, 'town').actors.some(a => a.id.startsWith('night:') || (a.kind === 'obstacle' && a.team === 'town')), 'the night leaves nothing behind on the map');
    assert.ok(Object.keys(w.monsters.brains).every(id => !id.startsWith('night:')));
    // every villager who went in is back on the map or was lost when the inn fell
    for (const id of lives) {
      const a = villagerOf(w, id), rec = must(w.villagers.byId[id], 'w.villagers.byId[id]');
      assert.equal(!!a, !must(ended, 'ended').died.includes(id), `${id} is home again unless the night took them`);
      if (a) assert.ok(a.hp > 0 && !rec.dead);
    }
    if (must(ended, 'ended').result === 'won') assert.deepEqual([must(ended, 'ended').died, must(ended, 'ended').hurt, must(ended, 'ended').lostGold], [[], [], 0]);
    assert.deepEqual(JSON.parse(JSON.stringify(w)), w, 'and it all saves');
  }, Math.max(8, Math.round(RUNS / 10)));

// the town is safe by day: whatever the day, the hour and the presses, a monster is in the town only while a defense
// night is on, and those are the night's own. A new game and a plain world alike, through the morning after.
check('no monster is ever in the town outside a defense night, and on one only the night\'s own',
  fc.tuple(seed, fc.boolean(), fc.integer({ min: 1, max: 9 }), clock, session), ([s, guided, day, c, steps]) => {
    const w = guided ? newGame(s) : newWorld(s);
    const sound = (): void => {
      const monsters = stateIn(w, 'town').actors.filter(a => a.kind === 'monster');
      if (!nightOn(w)) assert.deepEqual(monsters.map(a => a.id), [], `day ${w.time.day}, ${w.time.minutes} minutes`);
      else assert.ok(monsters.every(a => a.id.startsWith('night:')));
      assert.ok(Object.values(w.monsters.brains).every(b => b.area !== 'town' || nightOn(w)));
    };
    sound();
    w.time.day = day; w.time.minutes = c.minutes; w.time.tick = c.tick;
    for (const i of steps) { stepWorld(w, i); sound(); }
    // then on, pressing nothing, past the next morning (through the night, if this is a defense day)
    const from = w.time.day;
    for (let n = 0; n < (DAY_END - DAY_START + 2) * STEPS_PER_MINUTE * 3 && w.time.day === from; n++) { stepWorld(w, IDLE); sound(); }
    assert.ok(w.time.day > from);
    for (let n = 0; n < 200; n++) { stepWorld(w, IDLE); sound(); }
  }, Math.max(8, Math.round(RUNS / 10)));

// stream E, hit pauses: whatever is pressed while the world stands still is played on the first step that moves, and only once
const LIFT: Act = { kind: 'lift' };
const nameAct = (name: string): Act => ({ kind: 'name', name });
const press: fc.Arbitrary<Partial<Intent>> = fc.oneof(
  fc.constant({ cast: true }), fc.constant({ dodge: true }), fc.constant({ lock: true }), fc.constant({ interact: true }), fc.constant({ saved: true }), fc.constant({ sleep: true }),
  fc.constant({ clear: true }), fc.integer({ min: 0, max: 1 }).map(quick => ({ quick })), fc.integer({ min: 0, max: BAR_SLOTS - 1 }).map(hold => ({ hold })),
  fc.constantFrom(1 as const, -1 as const).map(cycle => ({ cycle })), fc.constant({ take: 'a-request' }), fc.constant({ act: LIFT }));
check('no press is lost in a hit pause: it is played once the world moves, and once only', fc.tuple(fc.integer({ min: 1, max: 12 }), fc.nat(11), press), ([stop, at, p]) => {
  const w = newWorld(1), when = at % stop;
  w.monsters.feel.stop = stop;
  for (let i = 0; i < stop; i++) assert.equal(stepHitPause(w, i === when ? { ...IDLE, ...p } : IDLE, []), null, 'held');
  assert.deepEqual(stepHitPause(w, IDLE, []), { ...IDLE, ...p }, 'played');
  assert.deepEqual(stepHitPause(w, IDLE, []), IDLE, 'once');
});

// --- the story (stream K) ----------------------------------------------------------------------------------------

check('whatever the player does in a new game, the story stays whole: a known beat, a proper name given once, a leader on open ground, runes never lost',
  fc.tuple(seed, fc.array(fc.record({
    x: fc.integer({ min: -1, max: 1 }), y: fc.integer({ min: -1, max: 1 }), n: fc.integer({ min: 1, max: 240 }),
    press: fc.constantFrom('none', 'interact', 'cast', 'rune', 'dodge', 'name', 'sleep', 'hill', 'tower', 'town', 'night', 'meet'),
    name: fc.string({ maxLength: 20 }),
  }), { minLength: 1, maxLength: 30 })),
  ([s, moves]) => {
    const w = newGame(s);
    w.monsters.calm = true;
    let named: string | null = null, runes = RUNES.filter(r => runeKnown(w, r)).length, slots = runeSlots(w);
    assert.deepEqual([runes, slots], [RUNES.length, 1], 'a new game has every rune and one slot');
    for (const mv of moves) {
      // edits a script could make: walking through an exit, a night passing, having met everyone
      if (mv.press === 'hill' || mv.press === 'tower' || mv.press === 'town') { w.mage.area = mv.press; w.mage.x = areaOf(mv.press).start.x; w.mage.y = areaOf(mv.press).start.y; }
      // (the night is put on by hand: it is not spent on the way through an exit, which holds the world until he is across)
      if (mv.press === 'night') { w.time.day++; w.crossing = 0; }
      if (mv.press === 'meet') for (const v of VILLAGERS) must(w.villagers.byId[v.id], 'w.villagers.byId[v.id]').met = true;
      for (let i = 0; i < mv.n; i++) {
        const first = i === 0;
        const intent: Intent = { ...IDLE, x: mv.x, y: mv.y, interact: first && mv.press === 'interact', cast: first && mv.press === 'cast', dodge: first && mv.press === 'dodge',
          rune: first && mv.press === 'rune' ? mv.n % 4 : null,
          ...(first && mv.press === 'name' ? { act: nameAct(mv.name) } : {}), ...(first && mv.press === 'sleep' ? { sleep: true } : {}) };
        const events = stepWorld(w, intent);
        for (const e of eventsOf(events, 'town-named')) { assert.equal(named, null, 'the town is named once'); named = e.name; }
        for (const e of eventsOf(events, 'story-beat')) assert.ok(e.beat === '' || beatRow(e.beat), `"${e.beat}" is a beat`);
      }
      const st = w.story;
      assert.ok(st.beat === '' || beatRow(st.beat));
      assert.equal(cleanName(st.town), st.town, 'the name is one the town can carry');
      if (named !== null) assert.equal(st.town, named);
      else assert.equal(st.town, DEFAULT_TOWN);
      assert.equal(new Set(st.done).size, st.done.length);
      // whoever is leading is alive, in the town and on ground they can stand on
      for (const v of VILLAGERS) {
        if (!storyLeading(w, v.id)) continue;
        const a = stateIn(w, v.area).actors.find(x => x.id === v.id);
        assert.ok(a && alive(a) && canStand(areaOf(v.area), a.x, a.y, a.feet), `${v.id} leads from open ground: ${describe(w)}`);
      }
      if (w.time.day > 1) assert.ok(!inIntro(w) && st.lead === null && st.named, 'a night ends the arrival');
      const known = RUNES.filter(r => runeKnown(w, r)).length;
      assert.ok(known >= runes, 'a rune once known stays known');
      runes = known;
      assert.ok(runeSlots(w) >= slots && w.spells.combo.length <= runeSlots(w), 'a rune slot once open stays open, and holds the combination');
      slots = runeSlots(w);
      // what the screen reads never fails, and every marker has somewhere to be
      const o = objective(w);
      if (o) for (const spot of o.spots) { const at = wayTo(w, spot); if (at) assert.ok(Number.isFinite(at.x) && Number.isFinite(at.y)); }
      assert.deepEqual(JSON.parse(JSON.stringify(w)), w, 'and it all saves');
      assert.deepEqual(loadSave(saveText(w)), w);
    }
  }, Math.max(20, Math.round(RUNS / 3)));

// --- the garden ---------------------------------------------------------------------------------------------
const openTiles: Array<{ tx: number; ty: number }> = [];
for (let ty = 0; ty < areaOf('hill').rows; ty++) for (let tx = 0; tx < areaOf('hill').cols; tx++) if (canPlot(areaOf('hill'), tx, ty)) openTiles.push({ tx, ty });
check('the garden keeps its books: plots are only made on open grass by the tower and never too many, a crop never grows past ripe or without water, seeds and harvests add up, and the use hint says what the key does',
  fc.tuple(seed,
    fc.array(fc.record({ tile: fc.nat(), crop: fc.constantFrom(null, 'herb', 'shroom'), growth: fc.nat(3), watered: fc.boolean() }), { maxLength: 6 }),
    fc.array(fc.tuple(session, fc.nat(), fc.integer({ min: -30, max: 30 }), fc.integer({ min: -30, max: 30 }), dir, fc.boolean()), { minLength: 1, maxLength: 8 })), ([s, start, visits]) => {
    const w = newWorld(s);
    w.mage.area = 'hill';
    // some tiles start as plots, at any point of a crop's life, so the short sessions meet every state
    for (const pl of start) {
      const t = must(openTiles[pl.tile % openTiles.length], 'openTiles[pl.tile % openTiles.length]');
      w.garden.plots[plotKey('hill', t.tx, t.ty)] = { area: 'hill', ...t, crop: pl.crop, growth: pl.crop ? Math.min(pl.growth, must(cropRow(pl.crop), 'cropRow(pl.crop)').growDays) : 0, watered: pl.watered };
    }
    addItem(w.bag, 'herb-seed', 3); addItem(w.bag, 'shroom-spore', 3);
    const seeds = (): number => countItem(w.bag, 'herb-seed') + countItem(w.bag, 'shroom-spore');
    const step = (intent: Intent, night = false): void => {
      const before = jsonCopy(w.garden.plots), hadSeeds = seeds(), hint = w.mage.area === 'hill' ? useHint(w) : null, day = w.time.day;
      const live = liveSteps(w), stood = `${w.mage.x},${w.mage.y},${w.mage.dir},${w.mage.state}`;
      if (night) { w.time.day++; w.crossing = 0; } // the night is put on by hand: it is not spent on the way through an exit
      const events = stepWorld(w, intent);
      const sown = eventsOf(events, 'sown'), cut = eventsOf(events, 'harvested');
      // (walking as he presses can carry a plot into or out of his reach: not this property)
      if (intent.interact && liveSteps(w) === live + 1 && w.time.day === day && w.mage.area === 'hill' && stood === `${w.mage.x},${w.mage.y},${w.mage.dir},${w.mage.state}`) {
        assert.equal(sown.length > 0, hint === 'sow', `sow, hint ${hint}`);
        assert.equal(cut.length > 0, hint === 'harvest', `harvest, hint ${hint}`);
      }
      assert.equal(seeds(), hadSeeds - sown.length, 'each sowing takes one seed');
      for (const e of cut) { const row = must(cropRow(e.crop), 'cropRow(e.crop)'); assert.ok(e.count >= row.min && e.count <= row.max && e.item === row.item); }
      assert.ok(Object.keys(w.garden.plots).length <= Math.max(MAX_PLOTS, Object.keys(before).length), 'never more plots than the garden holds');
      for (const [key, pl] of Object.entries(w.garden.plots)) {
        assert.equal(key, plotKey(pl.area, pl.tx, pl.ty));
        assert.ok(canPlot(areaOf(pl.area), pl.tx, pl.ty), `${key} is open grass by the tower`);
        const row = pl.crop ? must(cropRow(pl.crop), 'cropRow(pl.crop)') : null, was = before[key];
        assert.ok(pl.growth >= 0 && pl.growth <= (row?.growDays ?? 0), `${key} growth ${pl.growth}`);
        if (was && was.crop === pl.crop && pl.crop) {
          // it grows at most a day at a time, only over a night if it was watered the day before, or when earth
          // lands on it watered, at most once a day (garden.ts `fed`)
          const fed = eventsOf(events, 'plot-fed').some(e => e.tx === pl.tx && e.ty === pl.ty);
          const overnight = w.time.day > day && was.watered, byEarth = fed && pl.watered && was.fed !== w.time.day && pl.fed === w.time.day;
          assert.ok(pl.growth === was.growth || (pl.growth === was.growth + 1 && (overnight || byEarth)), `${key} grew from ${was.growth} to ${pl.growth}`);
        }
        if (w.time.day > day) assert.ok(!pl.watered || events.some(e => e.type === 'plot-watered' || e.type === 'plot-made'), 'the soil dries overnight');
      }
      for (const key of Object.keys(before)) assert.ok(w.garden.plots[key], 'a plot stays a plot');
    };
    for (const [steps, pick, dx, dy, d, night] of visits) {
      // stand near a plot (or some open grass), facing some way, and play; some visits end with a night going by
      const plots = Object.values(w.garden.plots), t = must(plots.length ? plots[pick % plots.length] : openTiles[pick % openTiles.length], 'a tile to stand by');
      const x = (t.tx + 0.5) * TILE + dx, y = (t.ty + 0.5) * TILE + dy;
      if (w.mage.hp > 0 && canStand(areaOf('hill'), x, y, w.mage.feet, stateIn(w, 'hill').actors)) { w.mage.area = 'hill'; w.mage.x = x; w.mage.y = y; w.mage.dir = d; w.crossing = 0; }
      steps.forEach(i => step(i));
      if (night) step({ ...IDLE }, true);
    }
    assert.deepEqual(loadSave(saveText(w)), w);
  });

// --- the tower's furniture ------------------------------------------------------------------------------------
check('however the furniture is floated, turned, set down, sent back and walked around, the room stays whole: every piece on the floor and on no other, the mage never inside one, the door, the bed and the bench never shut off, every piece set down is on the room\'s grid, and the save keeps it',
  fc.tuple(seed, fc.array(fc.oneof(
    fc.record({ kind: fc.constant('move' as const), piece: fc.nat(20), x: fc.integer({ min: 0, max: 288 }), y: fc.integer({ min: 0, max: 288 }), face: fc.constantFrom<Face>('s', 's', 'e', 'n', 'w'), mended: fc.boolean() }),
    fc.record({ kind: fc.constant('walk' as const), x: axis, y: axis, steps: fc.integer({ min: 1, max: 40 }) }),
    fc.record({ kind: fc.constant('tidy' as const) }),
    fc.record({ kind: fc.constant('key' as const), key: fc.constantFrom('interact' as const, 'interact' as const, 'lock' as const, 'cast' as const, 'dodge' as const), face: dir }),
  ), { minLength: 1, maxLength: 40 })),
  ([s, todo]) => {
    const w = newWorld(s);
    w.mage.area = 'tower'; w.mage.x = areaOf('tower').start.x; w.mage.y = areaOf('tower').start.y;
    const ids = furniture(w).map(p => p.id);
    for (const t of todo) {
      // a walk or a dodge may have carried him onto the door: the crossing runs its course first (no menu opens
      // during one, so nothing is asked meanwhile), and he is put back in the room
      if (w.crossing > 0) {
        while (w.crossing > 0) stepWorld(w, { ...IDLE });
        if (w.mage.area !== 'tower') { w.mage.area = 'tower'; const at = roomNear(areaIn(w, 'tower'), areaOf('tower').start.x, areaOf('tower').start.y, w.mage.feet); w.mage.x = at.x; w.mage.y = at.y; }
      }
      const layout = JSON.stringify(w.tower.layout);
      if (t.kind === 'walk') {
        for (let i = 0; i < t.steps && w.mage.area === 'tower'; i++) stepWorld(w, { ...IDLE, x: t.x, y: t.y });
        if (w.mage.area !== 'tower') { w.mage.area = 'tower'; const at = roomNear(areaIn(w, 'tower'), areaOf('tower').start.x, areaOf('tower').start.y, w.mage.feet); w.mage.x = at.x; w.mage.y = at.y; }
        assert.equal(JSON.stringify(w.tower.layout), layout, 'walking moves no furniture');
      } else if (t.kind === 'key') {
        // the floating spell's keys: lift what is in reach, turn it, set it down in front of him, send it back
        w.mage.dir = t.face;
        const was = w.tower.held ? { ...w.tower.held } : null, hp = w.mage.hp, mana = w.mage.mana;
        const events = stepWorld(w, { ...IDLE, [t.key]: true });
        const lifted = events.some(e => e.type === 'furniture-lifted'), down = events.find(e => e.type === 'furniture-moved'), sent = events.some(e => e.type === 'furniture-returned');
        if (was) {
          assert.ok(!lifted && !events.some(e => e.type === 'interact' || e.type === 'cast-start'), 'with a piece in the air the keys do nothing else');
          assert.ok(w.mage.state !== 'dodge' && w.mage.state !== 'cast' && w.mage.mana >= mana && w.mage.hp === hp);
          if (down || sent) assert.equal(w.tower.held, null);
          else assert.equal(w.tower.held?.prop, was.prop, 'it stays in the air until it is set down or sent back');
          if (!down) assert.equal(JSON.stringify(w.tower.layout), layout, 'only setting it down moves it');
        } else {
          assert.ok(!down && !sent);
          assert.equal(lifted, w.tower.held !== null);
          assert.equal(JSON.stringify(w.tower.layout), layout, 'lifting moves nothing yet');
        }
        if (w.tower.held) assert.ok(!areaIn(w, 'tower').props.some(p => p.id === must(w.tower.held, 'w.tower.held').prop), 'the piece in the air is not in the room');
      } else {
        if (w.tower.held && t.kind === 'move') stepWorld(w, { ...IDLE, dodge: true });
        if (w.tower.held && t.kind === 'move') continue; // he stands where it belongs: it stays in the air
        const act = t.kind === 'tidy' ? { kind: 'tidy' as const } : { kind: 'move' as const, prop: must(ids[t.piece % ids.length], 'a piece'), x: t.x, y: t.y, face: t.face };
        if (t.kind === 'move' && t.mended && !unlocked(w, BREWING)) grant(w, [], { unlock: BREWING });
        const events = stepWorld(w, { ...IDLE, act });
        const done = events.some(e => e.type === 'furniture-moved' || e.type === 'furniture-tidied'), refused = events.some(e => e.type === 'act-refused');
        assert.ok(done !== refused, 'a move lands or is refused, never both and never neither');
        if (refused) assert.equal(JSON.stringify(w.tower.layout), layout, 'a refused move changes nothing');
      }
      assert.equal(roomFault(w), null);
      for (const p of furniture(w)) if (w.tower.layout[p.id]) {
        const g = groundOf(p);
        assert.ok((p.x - g.halfW - ROOM.x0) % GRID === 0 || p.x + g.halfW === ROOM.x1, `${p.id} is on the grid across or against the right wall`);
        assert.ok((p.y - g.up - ROOM.y0) % GRID === 0 || p.y + g.down === ROOM.y1, `${p.id} is on the grid down or against the bottom wall`);
      }
    }
    assert.deepEqual(loadSave(saveText(w)), w);
  });

// --- wood cutting -------------------------------------------------------------------------------------------
const forestTrees = areaOf('forest').props.filter(p => p.tree);
check('wood cutting keeps its books: cuts only ever go up to a tree\'s toughness, only a felled tree gives wood and gives it once, a stump stays down until its days are up, and no tree outside the forest is touched',
  fc.tuple(seed,
    fc.array(fc.tuple(session, fc.nat(), fc.integer({ min: -40, max: 40 }), fc.integer({ min: -40, max: 40 }), dir, fc.constantFrom('forest', 'forest', 'forest', 'town', 'hill'), fc.boolean()), { minLength: 1, maxLength: 8 })), ([s, visits]) => {
    const w = newWorld(s);
    w.progress.xp = 99; // the wind rune is awake
    const step = (intent: Intent, night = false): void => {
      const here = w.mage.area, wood = owned(w, 'wood'), day = w.time.day;
      const was = new Map(areaOf(here).props.filter(p => p.tree).map(p => [p.id, { cuts: cutsIn(w, here, p), down: felled(w, here, p) }]));
      if (night) w.time.day++;
      w.mage.mana = w.mage.maxMana;
      const events = stepWorld(w, intent);
      const cut = eventsOf(events, 'tree-cut'), fell = eventsOf(events, 'tree-felled');
      if (w.mage.area !== 'forest' && here !== 'forest') {
        assert.deepEqual([...cut, ...fell], [], 'nothing is cut outside the forest');
        assert.ok(!areaOf(here).props.some(p => p.tree && (felled(w, here, p) || cutsIn(w, here, p) > 0)), 'every tree there is whole');
      }
      let gained = 0;
      for (const e of fell) {
        const row = treeRow(e.tree), before = was.get(e.prop);
        assert.ok(before && !before.down, `${e.prop} was standing`);
        assert.ok(e.count >= row.min && e.count <= row.max && e.item === row.item);
        assert.equal(fell.filter(o => o.prop === e.prop).length, 1, 'a tree falls once');
        gained += e.count;
      }
      assert.ok(owned(w, 'wood') >= wood + gained, 'the wood of every felled tree is spilled or in the bag');
      if (!fell.length && w.time.day === day) assert.ok(owned(w, 'wood') <= wood, 'no wood without a tree coming down');
      for (const e of cut) assert.ok(e.cuts >= 1 && e.cuts < e.of && e.of === treeRow(e.tree).toughness && (e.away === 1 || e.away === -1));
      if (w.mage.area !== here) return;
      for (const p of areaOf(here).props) {
        if (!p.tree) continue;
        const before = must(was.get(p.id), 'was.get(p.id)'), cuts = cutsIn(w, here, p), down = felled(w, here, p);
        assert.ok(cuts >= 0 && cuts < treeRow(p.tree).toughness, `${p.id} cuts ${cuts}`);
        if (down) assert.equal(cuts, 0);
        if (down && !before.down) assert.ok(fell.some(e => e.prop === p.id), `${p.id} came down with an event`);
        if (before.down && !down) assert.ok(w.time.day > day, 'a stump only grows back overnight');
        if (!before.down && !down && w.time.day === day) assert.ok(cuts >= before.cuts, 'a cut does not heal in a day');
        if (cuts > before.cuts) assert.ok(cut.some(e => e.prop === p.id));
        if (down) assert.ok(must(standsOn(w, here, p), 'standsOn(w, here, p)') > w.time.day);
      }
    };
    for (const [steps, pick, dx, dy, d, area, night] of visits) {
      // stand near a tree, facing some way, and play; some visits end with a night going by
      const trees = area === 'forest' ? forestTrees : areaOf(area).props.filter(p => p.tree), t = must(trees[pick % trees.length], 'trees[pick % trees.length]');
      const x = t.x + dx, y = t.y + dy;
      if (w.mage.hp > 0 && w.mage.state !== 'cast' && canStand(areaIn(w, area), x, y, w.mage.feet, stateIn(w, area).actors)) { w.mage.area = area; w.mage.x = x; w.mage.y = y; w.mage.dir = d; w.spells.shots = []; }
      steps.forEach(i => step(i));
      if (night) step({ ...IDLE }, true);
    }
    assert.deepEqual(loadSave(saveText(w)), w);
  });

check('the tide never leaves anyone in the sea: whatever the hour, however the clock jumps and whatever walls rise, every walker on the beach ends each step on dry ground, the sea covers only sand, and a bank stands only on ground the tide can reach, until it has gone back past',
  fc.tuple(seed, fc.integer({ min: DAY_START, max: DAY_END - 120 }), fc.constantFrom<[number, number]>([CREEK_NECK.x, CREEK_NECK.y - 0.8], [15, 20.4], [22, 9], [30, 21]), session, fc.nat(), fc.integer({ min: 0, max: 300 })),
  ([s, minutes, [tx, ty], steps, at, jump]) => {
    const w = newWorld(s);
    w.mage.area = 'beach';
    w.time.minutes = minutes;
    const p = roomNear(areaIn(w, 'beach'), tx * TILE, ty * TILE, w.mage.feet, stateIn(w, 'beach').actors);
    w.mage.x = p.x; w.mage.y = p.y;
    const sand = TERRAINS.indexOf('sand'), jumpAt = at % steps.length;
    steps.forEach((i, n) => {
      // the clock moved on by hand partway (a jump save, a cheat): the sea may now be far over where anyone stood
      if (n === jumpAt) w.time.minutes = Math.min(DAY_END - 2, w.time.minutes + jump);
      stepWorld(w, i);
      if (w.mage.area !== 'beach') return;
      const area = areaHere(w), here = stateHere(w).actors.filter(a => alive(a) && a.kind !== 'obstacle');
      for (const a of [w.mage, ...here]) assert.notEqual(terrainAtPx(area, a.x, a.y), 'water', `${a.id} stands in the sea at ${a.x}, ${a.y}`);
      for (let c = 0; c < area.corners.length; c++) if (area.corners[c] !== beach.corners[c]) assert.ok(beach.corners[c] === sand && area.corners[c] === TERRAINS.indexOf('water'), 'the tide only ever covers sand');
      const level = tideLevel(w.time.minutes), walls = new Map<string, Actor[]>();
      for (const a of stateHere(w).actors) if (isPillar(a) && alive(a) && a.state === BANKED) { const k = a.id.replace(/-\d+$/, ''); walls.set(k, [...walls.get(k) ?? [], a]); }
      for (const wall of walls.values()) {
        assert.ok(wall.every(holdsWater), 'only an Earth wall banks');
        const low = Math.min(...wall.map(a => lowestAt(beach, a.x, a.y)));
        assert.ok(low < HIGH_LEVEL, 'a bank holds ground the tide can reach');
        assert.ok(!(tideFalling(w.time.minutes) && level < low), 'a bank the sea has gone back past comes down');
      }
    });
  });

check('the ground keeps its books: whatever is cast at it, a cell is never burning and burned or dug at once, fire only stands where tall grass grew, a ditch holds no more than a pond gives and only on ground that can be dug, the mage is never hurt by it, every fire ends, and the save keeps it',
  fc.tuple(seed, fc.constantFrom<[string, number, number]>(['town', 15, 17], ['town', 9.6, 22.6], ['town', 38.4, 14.6], ['forest', 27.6, 12.4], ['forest', 33, 14]),
    fc.array(fc.record({ runes: fc.array(fc.nat(3), { minLength: 1, maxLength: MAX_RUNES }), shape: fc.constantFrom(...SHAPE_IDS), dir: fc.constantFrom<Dir>('north', 'east', 'south', 'west'), wait: fc.integer({ min: 1, max: 120 }) }), { minLength: 1, maxLength: 8 })),
  ([s, [area, tx, ty], casts]) => {
    const w = newWorld(s), a = areaOf(area), tall = must(tallMask(a), area);
    w.mage.area = area;
    stateIn(w, area).actors = [];
    const p = roomNear(a, tx * TILE, ty * TILE, w.mage.feet, []);
    w.mage.x = p.x; w.mage.y = p.y;
    const good = (): void => {
      const land = w.land.areas[area];
      if (!land) return;
      for (const [key, left] of Object.entries(land.fire)) {
        assert.ok(tall[Number(key)] === 1 && left > 0 && left <= LAND.burn, 'fire stands in tall grass and burns down');
        assert.ok(land.ash[key] === undefined && land.ditch[key] === undefined, 'a burning cell is neither ash nor ditch');
      }
      const ditches = Object.entries(land.ditch);
      assert.ok(ditches.length <= LAND.ditches);
      for (const [key, level] of ditches) {
        assert.ok(level >= 0 && level <= LAND.full && !openWater(area, Number(key)));
        assert.equal(land.ash[key], undefined, 'a ditch is not ash');
      }
    };
    for (const c of casts) {
      w.mage.dir = c.dir; w.mage.mana = w.mage.maxMana;
      for (const rune of c.runes) stepWorld(w, { ...IDLE, rune });
      stepWorld(w, { ...IDLE, shape: c.shape, cast: true });
      for (let i = 0; i < c.wait; i++) { stepWorld(w, IDLE); good(); }
    }
    assert.deepEqual(loadSave(saveText(w)), w);
    for (let i = 0; i < 60 * 60 && Object.keys(w.land.areas[area]?.fire ?? {}).length; i++) stepWorld(w, IDLE);
    good();
    assert.equal(Object.keys(w.land.areas[area]?.fire ?? {}).length, 0, 'every fire ends');
    assert.equal(w.mage.hp, w.mage.maxHp);
  });

console.log(`properties ok (${RUNS} runs each${PARTS > 1 ? `, part ${PART + 1} of ${PARTS}` : ''})`);
