// The world as a whole: any session of presses leaves it sound, a seed replays its game, a World saves and loads at any step, and hit pauses,
// knockouts and casts all end.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { describe } from '../../src/dev/ascii';
import { alive, DIRS, isPillar, dirToward, WALKER_FEET } from '../../src/game/actors';
import { areaH, areaW, canStand } from '../../src/game/area';
import { town } from '../../src/game/areas/town';
import { BAR_SLOTS } from '../../src/game/bag';
import { STEP_HZ } from '../../src/game/clock';
import { RUNES } from '../../src/game/data/runes';
import { MAX_RUNES, spellRow } from '../../src/game/data/spells';
import { eventsOf } from '../../src/game/events';
import { isSoaked } from '../../src/game/data/villagers';
import { IDLE, type Act, type Intent } from '../../src/game/intent';
import { HIT_FEEL, liveSteps, stepHitPause, tierOf } from '../../src/game/hitFeel';
import { ACCEL_STEPS, CAST_WALK, MAX_STEP_DIST, DODGE_STEPS, LOCK_RANGE } from '../../src/game/mage';
import { monsterRow } from '../../src/game/data/monsters';
import { MONSTER, spawnMonster } from '../../src/game/monsters';
import { WALL_STEPS } from '../../src/game/spells';
import { runeKnown, runeSlots } from '../../src/game/runes';
import { newRng, pick, rand, randInt } from '../../src/game/rng';
import { CROSS_STEPS } from '../../src/game/crossing';
import { newWorld, stepWorld, type World } from '../../src/game/world';
import { actorsHere, areaHere, stateHere } from '../../src/game/here';
import { must } from '../../src/must';
import { jsonCopy } from '../helpers/json';
import { LONGEST, STATE_STEPS } from '../../src/game/states';
import { check, playAll, seed, session, standableIn, STEP_DIST } from './kit';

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

// hit pauses: whatever is pressed while the world stands still is played on the first step that moves, and only once
const LIFT: Act = { kind: 'lift' };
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
