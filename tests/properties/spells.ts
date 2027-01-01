// Spells and the effect pipeline: shots, aim, weak elements, shells, lasting states, HP and damage.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { alive, hurt, mend, MONSTER_BODY, newActor, vecOf, type Actor } from '../../src/game/actors';
import { canStand, exitAt, propAt } from '../../src/game/area';
import { areaOf } from '../../src/game/areas';
import { town } from '../../src/game/areas/town';
import { STEP_HZ } from '../../src/game/clock';
import { RUNES } from '../../src/game/data/runes';
import { SPELLS } from '../../src/game/data/spells';
import { baseDamage, landEffect, shelled, TAGS, type Tag } from '../../src/game/effects';
import { eventsOf, type GameEvent } from '../../src/game/events';
import { tallMask } from '../../src/game/land';
import { EFFECTS, fxFrame } from '../../src/game/fx';
import { IDLE } from '../../src/game/intent';
import { isBoss, monsterRow, MONSTERS, RESIST_DAMAGE, WEAK_DAMAGE } from '../../src/game/data/monsters';
import { spawnMonster } from '../../src/game/monsters';
import { AIM_CONE, aimShot, SHOT_PAD } from '../../src/game/spells';
import { newWorld, stepWorld, type World } from '../../src/game/world';
import { actorsHere, stateIn } from '../../src/game/here';
import { must } from '../../src/must';
import { keysOf } from '../../src/guards';
import { LONGEST, pushShare, STATE_IDS, STATE_STEPS, stateOf, stepStates, type StateId } from '../../src/game/states';
import { check, dir, playAll, standable } from './kit';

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
