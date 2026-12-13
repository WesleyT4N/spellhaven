// Property tests for the core rules: instead of a few hand-picked cases, fast-check plays thousands of random
// games and checks that the things that must always be true stay true. When one fails it prints the smallest
// input that breaks it and a seed to replay it.
//
// A new core rule should come with the property it must keep (see docs/ARCHITECTURE.md, "Testing and CI").
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { describe } from '../src/dev/ascii';
import { alive, DIRS, dirOf, hurt, mend, newActor, vecOf, WALKER_FEET, type Dir } from '../src/game/actors';
import { areaH, areaW, canStand, exitAt, moveActor, propAt, terrainAtPx } from '../src/game/area';
import { AREAS } from '../src/game/areas';
import { town } from '../src/game/areas/town';
import { addItem, countItem, HOME, newBag, removeItem, ripe } from '../src/game/bag';
import { ITEMS } from '../src/game/data/items';
import { plantRow } from '../src/game/data/plants';
import { STEP_HZ } from '../src/game/clock';
import { RUNES } from '../src/game/data/runes';
import { MAX_RUNES, spellFor, spellRow, SPELLS } from '../src/game/data/spells';
import { landEffect, TAGS } from '../src/game/effects';
import { eventsOf, type GameEvent } from '../src/game/events';
import { EFFECTS, fxFrame, type EffectName } from '../src/game/fx';
import { IDLE, type Intent } from '../src/game/intent';
import { ACCEL_STEPS, CAST_WALK, MAX_STEP_DIST, DODGE_INVULN, DODGE_STEPS, dodgeSpeed, WALK_SPEED } from '../src/game/mage';
import { unlocked } from '../src/game/progress';
import { DISCOVERY_XP, FIZZLE_MANA, runeKnown } from '../src/game/runes';
import { newRng, pick, rand, randInt } from '../src/game/rng';
import { loadSave, saveText } from '../src/game/save';
import { DAY_END, DAY_START, HOME_AREA, LATE_WAKE, nearBed, STEPS_PER_MINUTE } from '../src/game/time';
import { actorsHere, areaHere, newWorld, REACH, stepWorld, WORLD_VERSION, type World } from '../src/game/world';

const RUNS = Number(process.env.FC_RUNS ?? 150);
const check = <T>(name: string, arb: fc.Arbitrary<T>, prop: (v: T) => void, runs = RUNS): void => {
  const t0 = Date.now();
  try {
    fc.assert(fc.property(arb, prop), { numRuns: runs });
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
  press: fc.constantFrom('none', 'none', 'none', 'cast', 'cast', 'dodge', 'dodge', 'rune0', 'rune1', 'rune2', 'rune3', 'interact', 'quick', 'saved'),
});
/** A whole session as one intent per step. */
const session: fc.Arbitrary<Intent[]> = fc.array(stretch, { minLength: 1, maxLength: 40 }).map(parts => parts.flatMap(p => {
  const held: Intent = { ...IDLE, x: p.x, y: p.y };
  const first: Intent = { ...held, cast: p.press === 'cast', dodge: p.press === 'dodge', interact: p.press === 'interact', saved: p.press === 'saved',
    rune: p.press.startsWith('rune') ? Number(p.press.slice(4)) : null, quick: p.press === 'quick' ? 0 : null };
  return [first, ...Array.from({ length: p.hold - 1 }, () => held)];
}));
const seed = fc.integer({ min: 0, max: 0xffffffff });
const dir = fc.constantFrom<Dir>(...DIRS);
/** A point somewhere in the town where a walker can stand. */
const standable = fc.record({ x: fc.integer({ min: 0, max: areaW(town) * 8 }).map(v => v / 8), y: fc.integer({ min: 0, max: areaH(town) * 8 }).map(v => v / 8) })
  .filter(p => canStand(town, p.x, p.y, WALKER_FEET));

const playAll = (w: World, steps: Intent[]): GameEvent[] => steps.flatMap(i => stepWorld(w, i));
const STEP_DIST = WALK_SPEED / STEP_HZ;

// --- the world as a whole -----------------------------------------------------------------------------------
check('whatever the player presses, the world stays sound', fc.tuple(seed, session), ([s, steps]) => {
  const w = newWorld(s);
  for (const i of steps) {
    const before = { x: w.mage.x, y: w.mage.y, vx: w.mage.vx, vy: w.mage.vy, step: w.step, area: w.mage.area, dir: w.mage.dir, state: w.mage.state };
    const events = stepWorld(w, i);
    const where = (): string => describe(w);
    assert.equal(w.step, before.step + 1);
    // the mage never ends a step somewhere he could not stand; he never moves faster than a dodge, and never
    // faster than a walk unless he is dodging
    const m = w.mage, went = Math.hypot(m.x - before.x, m.y - before.y);
    assert.ok(canStand(areaHere(w), m.x, m.y, m.feet, actorsHere(w), m), `standing in something: ${where()}`);
    const sameArea = m.area === before.area;
    assert.ok(!sameArea || went <= (m.state === 'dodge' ? MAX_STEP_DIST : STEP_DIST) + 1e-9, `moved too far: ${where()}`);
    // his velocity is what moved him (or less, where something was in the way), and walking never snaps it:
    // outside a dodge and a cast it changes by at most one step of acceleration
    assert.ok(Number.isFinite(m.vx) && Number.isFinite(m.vy) && (!sameArea || went <= Math.hypot(before.vx, before.vy) + STEP_DIST / ACCEL_STEPS + MAX_STEP_DIST * Number(m.state === 'dodge') + 1e-9));
    if (m.state !== 'dodge' && m.state !== 'cast' && before.state !== 'cast') {
      // a wall may also take an axis's speed away entirely
      const dvx = m.vx === 0 ? 0 : m.vx - before.vx, dvy = m.vy === 0 ? 0 : m.vy - before.vy;
      assert.ok(Math.hypot(dvx, dvy) <= STEP_DIST / ACCEL_STEPS + 1e-9, `velocity snapped: ${where()}`);
    }
    // a dodge runs its full length in one direction, and the counters never go negative
    assert.ok(m.invuln >= 0 && m.dodgeCd >= 0 && Number.isInteger(m.invuln) && Number.isInteger(m.dodgeCd));
    if (before.state === 'dodge' && m.state === 'dodge') assert.ok(m.t > 0 && m.t < DODGE_STEPS);
    assert.equal(eventsOf(events, 'dodge-start').length, Number(m.state === 'dodge' && m.t === 0));
    // through a cast he only shuffles, and keeps facing the way he aimed
    if (before.state === 'cast') {
      assert.ok(went <= STEP_DIST * CAST_WALK + 1e-9, `too fast for a cast: ${where()}`);
      assert.equal(m.dir, before.dir, 'he does not turn while casting');
    }
    // HP and mana stay inside their bars, and nobody dead is left standing
    for (const a of actorsHere(w)) assert.ok(a.hp >= 0 && a.hp <= a.maxHp && Number.isFinite(a.x) && Number.isFinite(a.y), `bad actor ${a.id}: ${where()}`);
    assert.ok(w.areas[w.mage.area].actors.every(alive));
    assert.ok(w.mage.mana >= 0 && w.mage.mana <= w.mage.maxMana);
    // shots are on the map with range left
    for (const shot of w.spells.shots) assert.ok(shot.left > 0 && shot.x >= 0 && shot.y >= 0 && shot.x <= areaW(areaHere(w)) && shot.y <= areaH(areaHere(w)), `stray shot: ${where()}`);
    // the combination holds at most two runes, all of them runes he has; the grimoire lists real spells once each
    assert.ok(w.spells.combo.length <= MAX_RUNES);
    for (const id of w.spells.combo) assert.ok(runeKnown(w, RUNES.find(r => r.id === id)!), `a locked rune in the combination: ${where()}`);
    assert.equal(new Set(w.spells.known).size, w.spells.known.length);
    for (const id of [...w.spells.known, ...w.spells.hinted]) spellRow(id);
    // every cast that starts ends, in order: never two starts without an end between
    assert.ok(eventsOf(events, 'cast-start').length + eventsOf(events, 'cast-end').length <= 1);
    assert.equal(w.mage.state === 'cast', w.mage.casting !== null);
  }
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
  const b: World = JSON.parse(JSON.stringify(a));
  assert.deepEqual(b, a);
  assert.deepEqual(playAll(b, steps.slice(at)), playAll(a, steps.slice(at)));
  assert.deepEqual(b, a);
});

check('every cast that starts goes off exactly once, a cast time later', fc.tuple(seed, session), ([s, steps]) => {
  const w = newWorld(s);
  let open: { spell: string; at: number; steps: number } | null = null;
  for (const i of [...steps, ...Array.from({ length: 60 }, () => IDLE)]) {
    for (const e of stepWorld(w, i)) {
      if (e.type === 'cast-start') { assert.equal(open, null); open = { spell: e.spell, at: w.step, steps: e.steps }; }
      if (e.type === 'cast-end') { assert.ok(open && open.spell === e.spell && w.step === open.at + open.steps); open = null; }
      if (e.type === 'spell-cast') assert.equal(open, null, 'the spell goes off as the cast ends');
    }
  }
  assert.equal(open, null, 'no cast is left hanging');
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
      if (toBed) { w.mage.x = 7 * 32; w.mage.y = 10.4 * 32; w.mage.state = 'idle'; w.mage.casting = null; }
      w.mage.mana = Math.max(0, w.mage.mana - 3); w.mage.hp = Math.max(1, w.mage.hp - 2); // spent before bed
      const before = { ...w.time }, atBed = nearBed(w);
      const events = stepWorld(w, intent);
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
      const slept = ended[0].reason === 'slept';
      assert.ok(slept ? !!intent.sleep && atBed : before.minutes === DAY_END - 1 && before.tick === STEPS_PER_MINUTE - 1);
      assert.deepEqual([ended[0].day, started[0].day, t.day], [before.day, before.day + 1, before.day + 1]);
      assert.deepEqual([t.minutes, t.late, started[0].late], slept ? [DAY_START, false, false] : [LATE_WAKE, true, true]);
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
  assert.deepEqual(stepWorld(w, IDLE).map(e => e.type), ['day-ended', 'day-started']);
}, Math.min(RUNS, 30));

check('save text loads back as the same game at any moment, and plays on identically through a night',
  fc.tuple(seed, clock, nights, fc.nat()), ([s, c, steps, cut]) => {
    const at = cut % (steps.length + 1);
    const a = worldAt(s, c);
    const go = (w: World, part: typeof steps): GameEvent[] => part.flatMap(({ intent, toBed }) => {
      if (toBed) { w.mage.x = 7 * 32; w.mage.y = 10.4 * 32; w.mage.state = 'idle'; w.mage.casting = null; }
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
    if (w) assert.ok(w.version === WORLD_VERSION && Number.isFinite(w.mage.x) && w.areas[w.mage.area].actors.length >= 0 && w.time.day >= 1);
  });

// --- areas and movement -------------------------------------------------------------------------------------
check('anywhere a walker can stand is on the map, out of the water and clear of every solid prop', standable, p => {
  assert.ok(p.x >= 0 && p.y >= 0 && p.x <= areaW(town) && p.y <= areaH(town));
  assert.notEqual(terrainAtPx(town, p.x, p.y), 'water');
  assert.equal(propAt(town, p.x, p.y), null);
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
  const v = vecOf(d!);
  assert.ok(Math.abs(Math.hypot(v.x, v.y) - 1) < 1e-12, 'unit length');
  assert.deepEqual([Math.sign(v.x), Math.sign(v.y)], [x, y]);
});

check('a dodge from anywhere, any way, with anything held, never ends a step inside something or goes further than its curve',
  fc.tuple(standable, dir, fc.array(fc.tuple(axis, axis), { minLength: DODGE_STEPS + 12, maxLength: DODGE_STEPS + 12 }), fc.integer({ min: 0, max: 30 })), ([p, d, held, runUp]) => {
    const w = newWorld();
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
      if (m.area !== 'town') { left = true; return; }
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
    w.areas.town.actors = [];
    w.mage.x = p.x; w.mage.y = p.y; w.mage.dir = d;
    const path: Array<{ x: number; y: number }> = [{ ...p }];
    stepWorld(w, { ...IDLE, dodge: true });
    // the path stops if the road out of town carries him to another area
    if (w.mage.area === 'town') path.push({ x: w.mage.x, y: w.mage.y });
    for (let i = 1; i < DODGE_STEPS && w.mage.area === 'town'; i++) { stepWorld(w, IDLE); if (w.mage.area === 'town') path.push({ x: w.mage.x, y: w.mage.y }); }
    // every point between two steps of the dodge is ground he could have stood on, checked every half pixel
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], n = Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 2);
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
  w.areas.town.actors = []; // an empty town, so only props and the edge can stop it
  fc.pre(!exitAt(town, p.x, p.y)); // standing on the road out of town would carry him to the forest first
  w.mage.x = p.x; w.mage.y = p.y; w.mage.dir = d;
  const row = SPELLS[0];
  if (row.shape.kind !== 'shot') throw new Error('the first spell is a shot');
  stepWorld(w, { ...IDLE, rune: RUNES.findIndex(r => r.id === row.runes[0]) });
  stepWorld(w, { ...IDLE, cast: true });
  // a spot on an exit strip takes the mage to the next area as he starts the cast, so measure from where he stands now
  const from = { x: w.mage.x, y: w.mage.y };
  const flight = Math.ceil(row.shape.range / (row.shape.speed / STEP_HZ));
  const events = playAll(w, Array.from({ length: row.castSteps + flight }, () => IDLE));
  const bursts = eventsOf(events, 'shot-burst');
  assert.equal(bursts.length, 1, 'exactly one burst');
  assert.equal(w.spells.shots.length, 0);
  assert.ok(Math.hypot(bursts[0].x - from.x, bursts[0].y - from.y) <= row.shape.range + row.shape.speed / STEP_HZ + 1e-6);
  // it lands an effect exactly when it hit something
  assert.equal(eventsOf(events, 'effect-landed').length, bursts[0].target ? row.effects.length : 0);
});

// --- runes ---------------------------------------------------------------------------------------------------
/** A session with XP already earned on some seeds, so the fourth rune is in play in about half the games. */
const headStart = (w: World, s: number): void => { if (s % 2) w.progress.xp = 30; };

check('mana only goes where the rules say: a cast costs its spell, a fizzle a little, and it trickles back', fc.tuple(seed, session), ([s, steps]) => {
  const w = newWorld(s);
  headStart(w, s);
  for (const i of steps) {
    const before = w.mage.mana;
    const events = stepWorld(w, i);
    const starts = eventsOf(events, 'cast-start'), fizzles = eventsOf(events, 'spell-fizzled');
    let spent = 0;
    for (const e of starts) { spent += spellRow(e.spell).mana; assert.ok(before >= spellRow(e.spell).mana, 'a cast never starts on too little mana'); }
    for (const e of fizzles) {
      assert.equal(starts.length, 0, 'a fizzle is not a cast');
      if (e.reason === 'unknown') { spent += Math.min(FIZZLE_MANA, before); assert.equal(spellFor(e.combo), undefined); }
      if (e.reason === 'mana') assert.ok(before < spellFor(e.combo)!.mana);
      if (e.reason === 'empty') assert.equal(e.combo.length, 0);
    }
    const gained = w.mage.mana - (before - spent);
    assert.ok(gained === 0 || gained === 1, `mana moved by ${w.mage.mana - before} with ${spent} spent`);
    assert.ok(Number.isInteger(w.mage.mana));
  }
});

check('what the mage learns is kept: each spell is discovered once, pays once, and a locked rune is never pressed', fc.tuple(seed, session), ([s, steps]) => {
  const w = newWorld(s);
  headStart(w, s);
  const xp0 = w.progress.xp;
  const found: string[] = [];
  for (const i of steps) {
    for (const e of stepWorld(w, i)) {
      if (e.type === 'spell-discovered') { assert.ok(!found.includes(e.spell)); found.push(e.spell); }
      if (e.type === 'spell-cast') assert.ok(w.spells.known.includes(e.spell), 'a spell that has gone off is in the grimoire');
      if (e.type === 'rune-pressed') {
        assert.ok(runeKnown(w, RUNES.find(r => r.id === e.rune)!));
        assert.deepEqual(e.combo, w.spells.combo);
        assert.equal(e.combo[e.combo.length - 1], e.rune);
      }
      if (e.type === 'cast-start') assert.equal(spellFor(w.spells.combo)?.id, e.spell, 'the cast is the spell the runes make');
    }
  }
  assert.deepEqual(w.spells.known, found);
  assert.equal(w.progress.xp, xp0 + found.length * DISCOVERY_XP);
  // a rune with an XP total is unlocked exactly when the total has been reached (checked at the start of a step)
  playAll(w, [IDLE]);
  for (const r of RUNES) if (r.unlock && r.unlockXp !== undefined) assert.equal(unlocked(w, r.unlock), w.progress.xp >= r.unlockXp);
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
  const row = spellFor([RUNES[a].id, RUNES[b].id]);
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
      const target = all[h.target % all.length], before = target.hp, at = { x: target.x, y: target.y };
      const team = h.fromTown ? 'town' : 'wild';
      // town effects come from the mage and wild ones from the first monster, so a push has somewhere to push from
      const from = all.find(a => a.team === team && a !== target) ?? all[0];
      landEffect(w, events, { tag: h.tag, damage: h.damage, heal: h.heal, push: h.push }, { id: from.id, team }, { kind: 'actor', id: target.id }, target.x, target.y);
      if (target.team === team) { assert.ok(target.hp >= before, 'no friendly fire'); assert.deepEqual({ x: target.x, y: target.y }, at, 'a push does not move a friend'); }
      else assert.ok(target.hp <= before, 'no healing the other side');
      // a push never goes further than it says, never away at an angle, and never leaves anyone inside anything
      const moved = Math.hypot(target.x - at.x, target.y - at.y);
      assert.ok(moved <= (h.push ?? 0) + 1e-9);
      if (moved > 0) assert.ok(Math.hypot(target.x - from.x, target.y - from.y) > Math.hypot(at.x - from.x, at.y - from.y), 'pushed away from the source');
      if (alive(target)) assert.ok(canStand(town, target.x, target.y, target.feet, all, target), `${target.id} was pushed into something`);
    }
    assert.equal(eventsOf(events, 'effect-landed').length, hits.length, 'every effect is reported, whatever it did');
    const died = eventsOf(events, 'actor-died').map(e => e.actor);
    assert.equal(new Set(died).size, died.length);
    assert.deepEqual(died.sort(), all.filter(a => !alive(a)).map(a => a.id).sort());
    const lost = (id: string): number => eventsOf(events, 'actor-hurt').filter(e => e.actor === id).reduce((n, e) => n + e.amount, 0);
    const gained = (id: string): number => eventsOf(events, 'actor-healed').filter(e => e.actor === id).reduce((n, e) => n + e.amount, 0);
    for (const a of all) assert.equal(a.hp, a.maxHp - lost(a.id) + gained(a.id), 'the events add up to the HP');
  });

check('an effect always shows a frame its sheet has', fc.tuple(fc.constantFrom(...Object.keys(EFFECTS) as EffectName[]), fc.nat(100000)), ([name, t]) => {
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
      const from = w.mage.area;
      const events = stepWorld(w, i);
      const moved = eventsOf(events, 'area-changed');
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
  { weight: 5, arbitrary: fc.record({ kind: fc.constant('pick' as const), spot: fc.nat(spots.length - 1) }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('night' as const), days: fc.integer({ min: 1, max: 3 }) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('save' as const) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('sell' as const), item: fc.constantFrom('herb', 'shroom'), n: fc.integer({ min: 1, max: 3 }) }) },
);
check('a gathering spot pays out exactly when it is ripe, grows back on its day, and the bag holds what the events say',
  fc.tuple(seed, fc.array(gatherOp, { maxLength: 60 })), ([s, ops]) => {
    let w = newWorld(s);
    for (const a of Object.keys(w.areas)) w.areas[a].actors = []; // nobody standing on a spot
    const pickedDay = new Map<string, number>(), have: Record<string, number> = {};
    for (const op of ops) {
      if (op.kind === 'night') { w.time.day += op.days; continue; }
      if (op.kind === 'save') { const copy: World = JSON.parse(JSON.stringify(w)); assert.deepEqual(copy, w); w = copy; continue; }
      if (op.kind === 'sell') {
        const ok = removeItem(w.bag, op.item, op.n);
        assert.equal(ok, (have[op.item] ?? 0) >= op.n);
        if (ok) have[op.item] -= op.n;
        continue;
      }
      // stand just south of the spot, face it and press interact
      const { area, prop } = spots[op.spot], row = plantRow(prop.plant!), id = `${area}:${prop.id}`;
      w.mage.area = area; w.mage.x = prop.x; w.mage.y = prop.y + REACH; w.mage.dir = 'north';
      const last = pickedDay.get(id);
      const shouldBeRipe = last === undefined || w.time.day >= last + row.regrowDays;
      assert.equal(ripe(w, area, prop), shouldBeRipe);
      const events = stepWorld(w, { ...IDLE, interact: true });
      const got = eventsOf(events, 'gathered');
      assert.equal(got.length, shouldBeRipe ? 1 : 0, shouldBeRipe ? 'a ripe spot pays out' : 'a picked spot gives nothing');
      if (shouldBeRipe) {
        assert.ok(got[0].prop === prop.id && got[0].item === row.item && Number.isInteger(got[0].count) && got[0].count >= row.min && got[0].count <= row.max);
        assert.deepEqual(eventsOf(events, 'granted').map(e => e.reward), [{ items: [{ item: row.item, count: got[0].count }] }]);
        have[row.item] = (have[row.item] ?? 0) + got[0].count;
        pickedDay.set(id, w.time.day);
        assert.ok(!ripe(w, area, prop), 'it is picked now');
      } else assert.equal(eventsOf(events, 'granted').length, 0);
      for (const item of ITEMS) assert.equal(countItem(w.bag, item.id), have[item.id] ?? 0, `the bag's ${item.id} count`);
      for (const [item, n] of Object.entries(w.bag.trip)) assert.ok(n > 0 && n <= countItem(w.bag, item), 'the trip is part of the bag');
      // picking one spot never changes another
      for (const o of spots) if (o !== spots[op.spot]) {
        const d = pickedDay.get(`${o.area}:${o.prop.id}`);
        assert.equal(ripe(w, o.area, o.prop), d === undefined || w.time.day >= d + plantRow(o.prop.plant!).regrowDays);
      }
    }
    // home again: one step there ends the trip, and the bag keeps everything
    w.mage.area = HOME; w.mage.x = AREAS[HOME].start.x; w.mage.y = AREAS[HOME].start.y;
    stepWorld(w, IDLE);
    assert.deepEqual(w.bag.trip, {});
    for (const item of ITEMS) assert.equal(countItem(w.bag, item.id), have[item.id] ?? 0);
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
        if (ok) model[item] -= n;
      }
      for (const k of ['herb', 'ore', 'bread']) assert.equal(countItem(bag, k), model[k] ?? 0);
      assert.ok(Object.values(bag.items).every(c => c > 0), 'no empty stacks are kept');
    }
  });

console.log(`properties ok (${RUNS} runs each)`);
