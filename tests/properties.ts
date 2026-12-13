// Property tests for the core rules: instead of a few hand-picked cases, fast-check plays thousands of random
// games and checks that the things that must always be true stay true. When one fails it prints the smallest
// input that breaks it and a seed to replay it.
//
// A new core rule should come with the property it must keep (see docs/ARCHITECTURE.md, "Testing and CI").
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { describe } from '../src/dev/ascii';
import { alive, DIRS, dirOf, hurt, mend, newActor, vecOf, WALKER_FEET, type Dir } from '../src/game/actors';
import { areaH, areaW, canStand, moveActor, propAt, terrainAtPx } from '../src/game/area';
import { town } from '../src/game/areas/town';
import { addItem, countItem, newBag, removeItem } from '../src/game/bag';
import { STEP_HZ } from '../src/game/clock';
import { SPELLS } from '../src/game/data/spells';
import { landEffect, TAGS } from '../src/game/effects';
import { eventsOf, type GameEvent } from '../src/game/events';
import { EFFECTS, fxFrame, type EffectName } from '../src/game/fx';
import { IDLE, type Intent } from '../src/game/intent';
import { HIT_FEEL, liveSteps, tierOf } from '../src/game/hitFeel';
import { WALK_SPEED } from '../src/game/mage';
import { monsterRow } from '../src/game/data/monsters';
import { MONSTER } from '../src/game/monsters';
import { newRng, pick, rand, randInt } from '../src/game/rng';
import { actorsHere, newWorld, stepWorld, type World } from '../src/game/world';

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
  press: fc.constantFrom('none', 'none', 'none', 'cast', 'cast', 'rune0', 'rune1', 'rune2', 'rune3', 'interact', 'quick', 'saved'),
});
/** A whole session as one intent per step. */
const session: fc.Arbitrary<Intent[]> = fc.array(stretch, { minLength: 1, maxLength: 40 }).map(parts => parts.flatMap(p => {
  const held: Intent = { ...IDLE, x: p.x, y: p.y };
  const first: Intent = { ...held, cast: p.press === 'cast', interact: p.press === 'interact', saved: p.press === 'saved',
    rune: p.press.startsWith('rune') ? Number(p.press.slice(4)) : null, quick: p.press === 'quick' ? 0 : null };
  return [first, ...Array.from({ length: p.hold - 1 }, () => held)];
}));
const seed = fc.integer({ min: 0, max: 0xffffffff });
const dir = fc.constantFrom<Dir>(...DIRS);
/** A point somewhere in the town where a walker can stand. */
const standableIn = (x0: number, y0: number, x1: number, y1: number): fc.Arbitrary<{ x: number; y: number }> =>
  fc.record({ x: fc.integer({ min: x0 * 8, max: x1 * 8 }).map(v => v / 8), y: fc.integer({ min: y0 * 8, max: y1 * 8 }).map(v => v / 8) })
    .filter(p => canStand(town, p.x, p.y, WALKER_FEET));
const standable = standableIn(0, 0, areaW(town), areaH(town));

const playAll = (w: World, steps: Intent[]): GameEvent[] => steps.flatMap(i => stepWorld(w, i));
const STEP_DIST = WALK_SPEED / STEP_HZ;

// --- the world as a whole -----------------------------------------------------------------------------------
/** Play a session on a world, checking after every step that nothing has gone somewhere it cannot be. */
function playSound(w: World, steps: Intent[]): void {
  const warned: Record<string, number[]> = {};
  for (const i of steps) {
    const before = { x: w.mage.x, y: w.mage.y, step: w.step, area: w.mage.area, live: liveSteps(w) };
    const was = new Map(w.areas.town.actors.map(a => [a.id, { x: a.x, y: a.y }]));
    const snap = JSON.stringify({ ...w, step: 0, monsters: { ...w.monsters, feel: 0 } });
    const events = stepWorld(w, i);
    const where = (): string => describe(w);
    assert.equal(w.step, before.step + 1);
    // a step frozen by a hit pause changes nothing but the pause itself
    if (liveSteps(w) === before.live) {
      assert.deepEqual(events, []);
      assert.equal(JSON.stringify({ ...w, step: 0, monsters: { ...w.monsters, feel: 0 } }), snap, 'a frozen step moved something');
    }
    const f = w.monsters.feel;
    assert.ok(f.stop >= 0 && f.stop <= HIT_FEEL.stop[3] && f.slow >= 0 && f.slow <= HIT_FEEL.slowKnockout && f.down >= 0 && f.down <= HIT_FEEL.down, `bad pause: ${where()}`);
    // the mage never ends a step somewhere he could not stand (knocked out he blocks nobody, so a monster may walk over
    // him), and never moves faster than a walk (waking from a knockout aside)
    if (alive(w.mage)) assert.ok(canStand(town, w.mage.x, w.mage.y, w.mage.feet, actorsHere(w), w.mage), `standing in something: ${where()}`);
    if (!events.some(e => e.type === 'mage-woke')) assert.ok(Math.abs(w.mage.x - before.x) <= STEP_DIST + 1e-9 && Math.abs(w.mage.y - before.y) <= STEP_DIST + 1e-9, `moved too far: ${where()}`);
    if (w.mage.state === 'cast') assert.ok(w.mage.x === before.x && w.mage.y === before.y, 'a cast roots him');
    assert.equal(w.mage.hp <= 0, f.down > 0, 'at zero HP he is knocked out, and only then');
    // HP and mana stay inside their bars, and nobody dead is left standing
    for (const a of actorsHere(w)) assert.ok(a.hp >= 0 && a.hp <= a.maxHp && Number.isFinite(a.x) && Number.isFinite(a.y), `bad actor ${a.id}: ${where()}`);
    assert.ok(w.areas.town.actors.every(alive));
    assert.ok(w.mage.mana >= 0 && w.mage.mana <= w.mage.maxMana);
    // monsters stay on ground they can stand on, clear of everyone, and never move faster than a lunge plus a shove
    for (const a of w.areas.town.actors) {
      if (a.kind !== 'monster') continue;
      const row = monsterRow(a.row), from = was.get(a.id)!;
      assert.ok(canStand(town, a.x, a.y, a.feet, actorsHere(w), a), `${a.id} is standing in something: ${where()}`);
      const reach = Math.max(row.speed, MONSTER.lunge) / STEP_HZ + MONSTER.shove[3] * row.shove + 1e-9;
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
    // shots are on the map with range left, and the selected spell exists
    for (const shot of w.spells.shots) assert.ok(shot.left > 0 && shot.x >= 0 && shot.y >= 0 && shot.x <= areaW(town) && shot.y <= areaH(town), `stray shot: ${where()}`);
    assert.ok(SPELLS.some(sp => sp.id === w.spells.selected));
    // every cast that starts ends, in order: never two starts without an end between
    assert.ok(eventsOf(events, 'cast-start').length + eventsOf(events, 'cast-end').length <= 1);
    assert.equal(w.mage.state === 'cast', w.mage.casting !== null);
  }
}
/** The table row of a living monster by actor id, if it is one. */
const rowOf = (w: World, id: string) => { const a = w.areas.town.actors.find(o => o.id === id && o.kind === 'monster'); return a ? monsterRow(a.row) : undefined; };

/** A new world with the mage moved next to the monsters at the forest edge, so a random session is a fight. */
function fightWorld(s: number, near: { x: number; y: number }): World {
  const w = newWorld(s);
  w.mage.x = near.x; w.mage.y = near.y;
  return w;
}
/** A standable point within reach of the placeholder monsters, and not on top of one. */
const nearMonsters = standableIn(26 * 32, 2 * 32, 39 * 32, 14 * 32).filter(p => canStand(town, p.x, p.y, WALKER_FEET, newWorld().areas.town.actors));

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
  const b: World = JSON.parse(JSON.stringify(a));
  assert.deepEqual(b, a);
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
  const b: World = JSON.parse(JSON.stringify(a));
  assert.deepEqual(b, a);
  assert.deepEqual(playAll(b, steps.slice(at)), playAll(a, steps.slice(at)));
  assert.deepEqual(b, a);
});

check('every cast that starts goes off exactly once, a cast time later', fc.tuple(seed, session), ([s, steps]) => {
  const w = newWorld(s);
  let open: { spell: string; at: number; steps: number } | null = null;
  for (const i of [...steps, ...Array.from({ length: 200 }, () => IDLE)]) {
    for (const e of stepWorld(w, i)) {
      // cast time is counted in steps the world really played: a hit pause holds the cast too
      if (e.type === 'cast-start') { assert.equal(open, null); open = { spell: e.spell, at: liveSteps(w), steps: e.steps }; }
      if (e.type === 'cast-end') { assert.ok(open && open.spell === e.spell && liveSteps(w) === open.at + open.steps); open = null; }
      // a knockout is the one thing that drops a cast
      if (e.type === 'mage-down') open = null;
      if (e.type === 'spell-cast') assert.equal(open, null, 'the spell goes off as the cast ends');
    }
  }
  assert.equal(open, null, 'no cast is left hanging');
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
    if (!moved) assert.deepEqual({ x: a.x, y: a.y }, p);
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

// --- spells and the effect pipeline -------------------------------------------------------------------------
check('a shot fired from anywhere lands or bursts within its range and its time', fc.tuple(standable, dir), ([p, d]) => {
  const w = newWorld();
  w.areas.town.actors = []; // an empty town, so only props and the edge can stop it
  w.mage.x = p.x; w.mage.y = p.y; w.mage.dir = d;
  const row = SPELLS[0];
  if (row.shape.kind !== 'shot') throw new Error('the first spell is a shot');
  stepWorld(w, { ...IDLE, cast: true });
  const flight = Math.ceil(row.shape.range / (row.shape.speed / STEP_HZ));
  const events = playAll(w, Array.from({ length: row.castSteps + flight }, () => IDLE));
  const bursts = eventsOf(events, 'shot-burst');
  assert.equal(bursts.length, 1, 'exactly one burst');
  assert.equal(w.spells.shots.length, 0);
  assert.ok(Math.hypot(bursts[0].x - p.x, bursts[0].y - p.y) <= row.shape.range + row.shape.speed / STEP_HZ + 1e-6);
  // it lands an effect exactly when it hit something
  assert.equal(eventsOf(events, 'effect-landed').length, bursts[0].target ? row.effects.length : 0);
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
    heal: fc.option(fc.integer({ min: 0, max: 40 }), { nil: undefined }), fromTown: fc.boolean(), target: fc.nat() }), { maxLength: 40 }), hits => {
    const w = newWorld();
    const all = actorsHere(w);
    const events: GameEvent[] = [];
    for (const h of hits) {
      const target = all[h.target % all.length], before = target.hp;
      const team = h.fromTown ? 'town' : 'wild';
      landEffect(w, events, { tag: h.tag, damage: h.damage, heal: h.heal }, { id: 'someone', team }, { kind: 'actor', id: target.id }, target.x, target.y);
      if (target.team === team) assert.ok(target.hp >= before, 'no friendly fire');
      else assert.ok(target.hp <= before, 'no healing the other side');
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
