// The monsters made for the raids, each for the one thing that sets it apart: the Dusk Moth flies over walls until
// it is Wet, the Bark Ram breaks walls faster than it hurts people, the Balm Toad mends the monsters round it and
// hurts nobody, the Briar Mother slams and calls Bramble Imps, and the Slag Golem stomps and hurls boulders. Each is
// played alone on an open field so that a case shows one thing. (Weak and resisted elements: tests/monsters.ts and
// tests/properties/spells.ts. The raids' tables, the gates and the night's clock: tests/defense.ts.)
import assert from 'node:assert/strict';
import { alive, type Actor } from '../src/game/actors';
import { isBoss, monsterRow } from '../src/game/data/monsters';
import { landEffect } from '../src/game/effects';
import { eventsOf, type GameEvent } from '../src/game/events';
import { stateIn } from '../src/game/here';
import { IDLE } from '../src/game/intent';
import { flying, spawnMonster } from '../src/game/monsters';
import { stateOf } from '../src/game/states';
import { newWorld, stepWorld, type World } from '../src/game/world';
import { must } from '../src/must';

/** An open stretch of grass along the town's north side, clear of props for 400 pixels east and west. */
const FIELD = { x: 16 * 32, y: 4 * 32 };
const MAGE = { id: 'mage', team: 'town' } as const;

/** A world with nobody in town but the mage at the field and one monster `dx` pixels east of him. */
function duel(row: string, dx: number): { w: World; foe: Actor } {
  const w = newWorld(1);
  stateIn(w, 'town').actors = [];
  w.requests.byId = {};
  w.monsters.brains = {};
  w.mage.x = FIELD.x; w.mage.y = FIELD.y;
  w.mage.hp = w.mage.maxHp = 100000; // (he is here to be struck at, not to be knocked out)
  return { w, foe: spawnMonster(w, 'town', row, 'foe', FIELD.x + dx, FIELD.y) };
}
const steps = (w: World, n: number, until?: (events: GameEvent[]) => boolean): GameEvent[] => {
  const out: GameEvent[] = [];
  for (let i = 0; i < n; i++) { const now = stepWorld(w, { ...IDLE }); out.push(...now); if (until?.(out)) break; }
  return out;
};
const land = (w: World, a: Actor, effect: Parameters<typeof landEffect>[2]): GameEvent[] => {
  const out: GameEvent[] = [];
  landEffect(w, out, effect, MAGE, { kind: 'actor', id: a.id }, a.x, a.y);
  return out;
};

// ---- the Dusk Moth flies until it is soaked, and flies again once it dries
{
  const { w, foe } = duel('dusk-moth', 300);
  assert.equal(monsterRow('dusk-moth').flies, true);
  assert.ok(flying(w, foe), 'a dry moth flies');
  land(w, foe, { tag: 'water' });
  assert.equal(stateOf(w, foe.id), 'wet');
  assert.ok(!flying(w, foe), 'a soaked moth walks');
  steps(w, 4000, () => stateOf(w, foe.id) === null);
  assert.equal(stateOf(w, foe.id), null, 'it dries');
  assert.ok(flying(w, foe), 'and is in the air again');
  // nothing else flies
  for (const row of ['bramble-imp', 'bark-ram', 'balm-toad', 'briar-mother', 'slag-golem']) assert.ok(!flying(w, spawnMonster(w, 'town', row, `x:${row}`, FIELD.x + 380, FIELD.y)), `${row} walks`);
}

// ---- the Bark Ram hits a wall harder than it hits a person
{
  const row = monsterRow('bark-ram');
  assert.ok((row.siege ?? 1) > 1, 'it is made for breaking things');
  const { w, foe } = duel('bark-ram', 40);
  const hurt = eventsOf(steps(w, 600, ev => eventsOf(ev, 'actor-hurt').some(e => e.actor === 'mage')), 'actor-hurt').filter(e => e.actor === 'mage');
  assert.equal(must(hurt[0], 'its blow on the mage').amount, row.damage, 'a person takes its plain damage');
  // a wall of the town's in its way takes that times its siege
  const wall: Actor = { ...foe, id: 'wall', kind: 'obstacle', row: 'barrier', team: 'town', x: foe.x + 30, y: foe.y, hp: 500, maxHp: 500, state: 'idle', t: 0 };
  stateIn(w, 'town').actors.push(wall);
  w.mage.x = FIELD.x - 400; // (out of its sight)
  const b = must(w.monsters.brains[foe.id], 'its brain');
  b.target = wall.id; b.reach = 52; foe.state = 'approach';
  const dents = eventsOf(steps(w, 600, ev => eventsOf(ev, 'actor-hurt').some(e => e.actor === 'wall')), 'actor-hurt').filter(e => e.actor === 'wall');
  assert.equal(must(dents[0], 'its blow on the wall').amount, row.damage * must(row.siege, 'its siege'), 'a wall takes more');
}

// ---- the Balm Toad mends the monsters round it, hurts nobody, and has nothing to do while nobody is hurt
{
  const row = monsterRow('balm-toad');
  assert.equal(row.behavior, 'mender');
  assert.equal(row.damage, 0);
  const { w, foe: toad } = duel('balm-toad', 260);
  const imp = spawnMonster(w, 'town', 'bramble-imp', 'imp', toad.x + 30, toad.y);
  const farImp = spawnMonster(w, 'town', 'bramble-imp', 'far', toad.x + must(row.radius, 'its radius') + 140, toad.y);
  w.mage.x = FIELD.x - 300;
  assert.equal(eventsOf(steps(w, 400), 'monster-mended').length, 0, 'nobody is hurt: it keeps quiet');
  imp.hp = 5; farImp.hp = 5;
  const events = steps(w, 600, ev => eventsOf(ev, 'monster-mended').length > 0);
  const mended = must(eventsOf(events, 'monster-mended')[0], 'its croak');
  assert.equal(mended.actor, toad.id);
  assert.equal(mended.mended, 1, 'one monster was near enough');
  assert.equal(imp.hp, 5 + must(row.mends, 'what it mends'));
  assert.equal(farImp.hp, 5, 'one out of its reach is not mended');
  assert.deepEqual(eventsOf(events, 'actor-healed').map(e => e.actor), ['imp']);
  assert.equal(eventsOf(events, 'actor-hurt').length, 0, 'it hurts nobody');
  // it never mends past full health, and never the town's side
  imp.hp = imp.maxHp - 1; w.mage.hp = 10; w.mage.x = toad.x - 40;
  steps(w, 900, ev => eventsOf(ev, 'monster-mended').length > 0);
  assert.equal(imp.hp, imp.maxHp);
  assert.ok(w.mage.hp <= 10, 'the mage gets nothing from it');
}

// ---- the Briar Mother: she slams, then calls two Bramble Imps to her side, and calls four in all
{
  const row = monsterRow('briar-mother'), boss = must(row.boss, 'her moves');
  assert.ok(isBoss(row.id));
  const call = must(boss.moves.find(m => m.calls), 'her call'), calls = must(call.calls, 'whom she calls');
  const { w, foe } = duel('briar-mother', 40);
  const moves: string[] = [];
  let called: string[] = [];
  steps(w, 6000, ev => {
    for (const e of ev.splice(0)) {
      if (e.type === 'monster-strike' && e.actor === foe.id) moves.push(e.move ?? '?');
      if (e.type === 'monster-called') called = called.concat(e.called);
    }
    // (the called are taken off the field as they come, so that she is free to call again)
    for (const a of stateIn(w, 'town').actors) if (a.id.startsWith(`${foe.id}:c`) && alive(a)) { assert.equal(a.row, calls.monster); a.hp = 0; }
    return moves.length >= 16;
  });
  const names = boss.order.map(i => must(boss.moves[i], 'a move').move);
  assert.deepEqual(moves.slice(0, names.length), names, 'her moves come in her order');
  assert.equal(called.length, calls.total, `she calls ${calls.total} in all, however long the fight`);
  assert.deepEqual(called, Array.from({ length: calls.total }, (_, i) => `${foe.id}:c${i + 1}`));
  assert.ok(moves.slice(names.length * 2).every(m => m !== call.move), 'and only slams after that');
}

// ---- the Slag Golem: a boulder at somebody far off, a stomp at somebody near
{
  const row = monsterRow('slag-golem'), boss = must(row.boss, 'its moves');
  const hurl = must(boss.moves.find(m => m.behavior === 'spitter'), 'its hurl'), stomp = must(boss.moves.find(m => m.behavior === 'brute'), 'its stomp');
  const { w, foe } = duel('slag-golem', 150);
  const far = steps(w, 900, ev => eventsOf(ev, 'spit-landed').length > 0);
  assert.equal(must(eventsOf(far, 'monster-strike').find(e => e.actor === foe.id), 'its first move').move, hurl.move, 'from far off it hurls');
  const landed = must(eventsOf(far, 'spit-landed')[0], 'the boulder');
  assert.equal(landed.radius, hurl.radius);
  assert.ok(landed.hit, 'it lands on a mage who stands still');
  assert.equal(must(eventsOf(far, 'actor-hurt').find(e => e.actor === 'mage'), 'the hit').amount, hurl.damage);
  // close up it stomps: the blow lands on everyone in its ring
  w.mage.x = foe.x - 30; w.mage.y = foe.y;
  const near = steps(w, 1500, ev => eventsOf(ev, 'monster-strike').some(e => e.actor === foe.id && e.move === stomp.move) && eventsOf(ev, 'actor-hurt').some(e => e.actor === 'mage' && e.amount === stomp.damage));
  assert.ok(eventsOf(near, 'monster-strike').some(e => e.move === stomp.move), 'near it stomps');
  assert.ok(eventsOf(near, 'actor-hurt').some(e => e.actor === 'mage' && e.amount === stomp.damage), 'and the stomp hurts');
}

console.log('raiders ok');
