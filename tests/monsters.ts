// Monsters and hit feel: each behavior warns, strikes and can be dodged; hits get a tier, a pause and a recoil;
// the mage can be knocked out and wakes. Scripts are played with monsters isolated so each case shows one thing.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { alive, dirToward, MONSTER_BODY, type Actor } from '../src/game/actors';
import { LOCK_BREAK, LOCK_RANGE } from '../src/game/mage';
import { canStand } from '../src/game/area';
import { forest } from '../src/game/areas/forest';
import { town } from '../src/game/areas/town';
import { MONSTERS, monsterRow, RESIST_DAMAGE, WEAK_BITE, WEAK_DAMAGE } from '../src/game/data/monsters';
import { SPELLS } from '../src/game/data/spells';
import { AREAS } from '../src/game/areas';
import { BANDS } from '../src/features/mine/rules/tables';
import { landEffect, shelled, TAGS } from '../src/game/effects';
import { eventsOf, type GameEvent } from '../src/game/events';
import { dropFlights } from '../src/game/flights';
import { HIT_FEEL, isDown, knockOut, liveSteps, settle, stepHitPause, tierOf } from '../src/game/hitFeel';
import { IDLE, type Intent } from '../src/game/intent';
import { MONSTER, removeMonsters, spawnMonster } from '../src/game/monsters';
import { aimShot, SHOT_PAD } from '../src/game/spells';
import { loadSave, saveText } from '../src/game/save';
import { newWorld, stepWorld, WORLD_VERSION, type World } from '../src/game/world';
import { actorsHere, stateIn } from '../src/game/here';
import { must } from '../src/must';
import { jsonCopy, list, obj, parseObj } from './helpers/json';
import { keysOf } from '../src/guards';

const types = (events: GameEvent[]): string[] => events.map(e => e.type);
/** An open stretch of grass along the town's north side, clear of props for 400 pixels east and west. */
const FIELD = { x: 16 * 32, y: 4 * 32 };

/** A world with nobody in town but the mage at the field and one monster `dx` pixels east of him. */
function duel(row: string, dx: number, seed = 1): { w: World; foe: Actor } {
  const w = newWorld(seed);
  stateIn(w, 'town').actors = [];
  w.requests.byId = {}; // nobody is left to ask for anything
  w.monsters.brains = {};
  w.mage.x = FIELD.x; w.mage.y = FIELD.y;
  w.spells.combo = ['fire']; // a fireball ready, so a bare cast press throws one
  return { w, foe: spawnMonster(w, 'town', row, 'foe', FIELD.x + dx, FIELD.y) };
}
const wait = (w: World, n: number): GameEvent[] => play(w, `wait ${n}`);

/** The monsters that live by the shared rules: all but a foe its feature steps itself (the queen, tests/queen.ts). */
const SHARED = MONSTERS.filter(m => !m.own);

// each monster has one weak element, and an effect of that element hurts it WEAK_DAMAGE times as much; an effect of
// an element it resists hurts it RESIST_DAMAGE times as much (decided by Wes: weak is double, resisted is half).
// The hit says which, and its tier follows the amount
{
  // no two that meet in one place share a weakness: the monsters of the map's areas, and each depth band of the mine
  const above = MONSTERS.filter(r => Object.values(AREAS).some(a => a.spawns.some(s => s.monster === r.id)));
  assert.equal(new Set(above.map(r => r.weak)).size, above.length, 'no two above ground share a weakness');
  for (const b of BANDS) assert.equal(new Set(b.monsters.map(id => monsterRow(id).weak)).size, b.monsters.length, `no two in the mine's ${b.id} band share a weakness`);
  for (const row of SHARED) {
    for (const tag of TAGS) {
      if (tag === 'heal') continue;
      const { w, foe } = duel(row.id, 200);
      if (row.shell) foe.state = 'recover'; // a shell is only open while it attacks
      const events: GameEvent[] = [];
      landEffect(w, events, { tag, damage: 12 }, { id: w.mage.id, team: w.mage.team }, { kind: 'actor', id: foe.id }, foe.x, foe.y);
      const hurt = eventsOf(events, 'actor-hurt');
      assert.equal(hurt.length, 1);
      const weak = tag === row.weak, resisted = row.resists.includes(tag);
      assert.equal(must(hurt[0], 'hurt[0]').amount, Math.min(row.hp, weak ? 12 * WEAK_DAMAGE : resisted ? 12 * RESIST_DAMAGE : 12), `${tag} on ${row.id}`);
      assert.equal(!!must(hurt[0], 'hurt[0]').weak, weak);
      assert.equal(!!must(hurt[0], 'hurt[0]').resisted, resisted);
    }
  }
  assert.deepEqual([WEAK_DAMAGE, RESIST_DAMAGE], [2, 0.5]);
  // a spell of the weak element that carries little or no damage of its own (a splash of water, a puff of wind) still
  // bites: its `bite`, doubled. Its own damage counts where that is more, and it bites nothing that is not weak to it.
  // An effect without a bite (a ward's water) hurts nobody
  for (const row of SHARED) {
    for (const tag of ['fire', 'water', 'earth', 'wind'] as const) {
      for (const [effect, want] of [[{ tag }, 0], [{ tag, bite: WEAK_BITE }, WEAK_BITE], [{ tag, damage: 2, bite: WEAK_BITE }, WEAK_BITE], [{ tag, damage: 30, bite: 20 }, 30]] as const) {
        const { w, foe } = duel(row.id, 200);
        foe.hp = foe.maxHp = 1000;
        if (row.shell) foe.state = 'recover';
        const events: GameEvent[] = [];
        landEffect(w, events, effect, { id: w.mage.id, team: w.mage.team }, { kind: 'actor', id: foe.id }, foe.x, foe.y);
        const amount = eventsOf(events, 'actor-hurt')[0]?.amount ?? 0, own = 'damage' in effect ? effect.damage : 0;
        assert.equal(amount, tag === row.weak ? want * WEAK_DAMAGE : own * (row.resists.includes(tag) ? RESIST_DAMAGE : 1), `${JSON.stringify(effect)} on ${row.id}`);
      }
    }
  }
  // every water, earth and wind effect of the mage's spells carries a bite, so each monster has a spell that suits it
  for (const s of SPELLS) for (const fx of s.effects) if (fx.tag === 'water' || fx.tag === 'earth' || fx.tag === 'wind') assert.ok((fx.bite ?? 0) >= WEAK_BITE, `${s.id}'s ${fx.tag} bites`);
  // the mage has no weakness
  const w = newWorld();
  const events: GameEvent[] = [];
  landEffect(w, events, { tag: 'fire', damage: 5 }, { id: 'x', team: 'wild' }, { kind: 'actor', id: 'mage' }, w.mage.x, w.mage.y);
  assert.equal(must(eventsOf(events, 'actor-hurt')[0], "eventsOf(events, 'actor-hurt')[0]").amount, 5);
}

// a new world: every spawn point's monster is there, idle, with a brain that remembers its home. They are in the
// forest, and the Shell Crabs on the beach: the town has no spawn point that names a monster, and nobody but
// villagers stands in it
{
  const w = newWorld();
  assert.ok(!town.spawns.some(s => s.monster), 'no monster lives in the town');
  assert.deepEqual(stateIn(w, 'town').actors.filter(a => a.kind === 'monster'), []);
  assert.ok(Object.values(w.monsters.brains).every(b => b.area === 'forest' || b.area === 'beach'));
  const crabs = stateIn(w, 'beach').actors.filter(a => a.kind === 'monster');
  assert.ok(crabs.length > 0 && crabs.every(a => a.row === 'shell-crab'), 'only Shell Crabs live on the beach');
  const monsters = [...stateIn(w, 'forest').actors.filter(a => a.kind === 'monster'), ...crabs];
  assert.ok(!stateIn(w, 'forest').actors.some(a => a.row === 'shell-crab'));
  // every monster lives somewhere above ground, but those of the mine's depth bands, which only the mine spawns, and
  // the raiders and bosses, which only a defense night sends (tests/defense.ts checks that every one of them comes)
  const lives = (id: string): boolean => Object.values(AREAS).some(a => a.spawns.some(s => s.monster === id));
  const raidOnly = (id: string): boolean => !lives(id) && !BANDS.some(b => b.monsters.includes(id));
  assert.deepEqual(SHARED.filter(m => raidOnly(m.id)).map(m => m.id), ['dusk-moth', 'bark-ram', 'balm-toad', 'briar-mother', 'slag-golem']);
  const aboveGround = SHARED.filter(m => !raidOnly(m.id) && (!BANDS.some(b => b.monsters.includes(m.id)) || lives(m.id)));
  assert.deepEqual([...new Set(monsters.map(a => a.row))].sort(), aboveGround.map(m => m.id).sort());
  for (const a of monsters) {
    assert.equal(a.state, 'idle');
    assert.deepEqual(must(w.monsters.brains[a.id], 'w.monsters.brains[a.id]').home, { x: a.x, y: a.y });
  }
  // nobody near: they stay where they are
  wait(w, 300);
  for (const a of monsters) assert.deepEqual({ x: a.x, y: a.y }, must(w.monsters.brains[a.id], 'w.monsters.brains[a.id]').home);
}

// tiers come from the damage, a kill is big, and only a finishing blow is tier 3
assert.deepEqual([1, HIT_FEEL.solid - 1, HIT_FEEL.solid, HIT_FEEL.big - 1, HIT_FEEL.big, 99].map(n => tierOf(n, false, false)), [0, 0, 1, 1, 2, 2]);
assert.equal(tierOf(1, true, false), 2);
assert.equal(tierOf(1, true, true), 3);
assert.equal(tierOf(99, false, true), 2);

// the Bramble Imp: notices, runs in faster than the mage walks, warns, lunges and hits
{
  const imp = monsterRow('bramble-imp');
  const { w, foe } = duel('bramble-imp', 120);
  const events = wait(w, 140);
  assert.deepEqual(types(events).slice(0, 4), ['monster-noticed', 'monster-windup', 'monster-strike', 'effect-landed']);
  const hurt = must(eventsOf(events, 'actor-hurt')[0], "eventsOf(events, 'actor-hurt')[0]");
  assert.deepEqual([hurt.actor, hurt.amount, hurt.tag, hurt.source], ['mage', imp.damage, 'force', 'foe']);
  assert.equal(w.mage.hp, w.mage.maxHp - imp.damage * eventsOf(events, 'actor-hurt').length);
  const hit = must(eventsOf(events, 'hit')[0], "eventsOf(events, 'hit')[0]");
  assert.equal(hit.tier, 0, 'a scratch is a light hit');
  assert.ok(hit.dx < -0.9, 'the hit travelled west, from the imp to the mage');
  assert.equal(hit.pause, HIT_FEEL.stop[0]);
  assert.ok(foe.x < FIELD.x + 60, 'it closed the distance');
  // one lunge lands at most one hit
  const strikes = eventsOf(events, 'monster-strike').length;
  assert.ok(eventsOf(events, 'actor-hurt').length <= strikes);
}

// the wind-up is the warning: step aside while it lasts and the lunge misses
{
  const { w, foe } = duel('bramble-imp', 120);
  let events: GameEvent[] = [];
  while (foe.state !== 'windup') events = events.concat(stepWorld(w, IDLE));
  const aim = { ...must(w.monsters.brains.foe, 'w.monsters.brains.foe').aim };
  events = events.concat(play(w, 'walk n 40'));
  assert.deepEqual(must(w.monsters.brains.foe, 'w.monsters.brains.foe').aim, aim, 'the lunge keeps the direction it was aimed in');
  assert.equal(eventsOf(events, 'monster-strike').length, 1);
  assert.equal(eventsOf(events, 'actor-hurt').length, 0, 'dodged');
  assert.equal(w.mage.hp, w.mage.maxHp);
}

// the Capling: keeps its distance, marks a spot, and its glob lands there a moment later
{
  const cap = monsterRow('capling');
  const { w, foe } = duel('capling', 110);
  let events = wait(w, MONSTER.notice + 2);
  assert.equal(foe.state, 'windup');
  assert.deepEqual(must(w.monsters.brains.foe, 'w.monsters.brains.foe').aim, FIELD, 'it aims at where its target stands');
  assert.equal(foe.x, FIELD.x + 110, 'in range already, it does not come closer');
  events = wait(w, cap.windup + 2);
  assert.equal(w.monsters.spits.length, 1, 'the glob is in the air');
  events = wait(w, 80);
  const landed = must(eventsOf(events, 'spit-landed')[0], "eventsOf(events, 'spit-landed')[0]");
  assert.deepEqual([landed.x, landed.y, landed.hit], [FIELD.x, FIELD.y, true]);
  assert.equal(must(eventsOf(events, 'hit')[0], "eventsOf(events, 'hit')[0]").tier, 1, 'a solid hit');
  assert.equal(w.mage.hp, w.mage.maxHp - cap.damage);

  // walking off the marked spot is enough to dodge it
  const b = duel('capling', 110);
  play(b.w, `wait ${MONSTER.notice + 2}; walk s 60; wait 40`);
  assert.equal(b.w.mage.hp, b.w.mage.maxHp);
  // too close and it backs away
  const c = duel('capling', 40);
  wait(c.w, MONSTER.notice + 20);
  assert.ok(c.foe.x > FIELD.x + 40, 'it backed off');
}

// the Lantern Shade: slow, slams the ground in front of it, and the slam is a big hit
{
  const shade = monsterRow('lantern-shade');
  const { w, foe } = duel('lantern-shade', 60);
  const events = wait(w, 160);
  const hit = must(eventsOf(events, 'hit')[0], "eventsOf(events, 'hit')[0]");
  assert.deepEqual([hit.actor, hit.amount, hit.tier, hit.pause], ['mage', shade.damage, 2, HIT_FEEL.stop[2]]);
  assert.ok(foe.x > FIELD.x + shade.range - 8, 'it stopped at arm\'s length');
  // walking away during the long wind-up gets clear of it
  const b = duel('lantern-shade', 60);
  while (b.foe.state !== 'windup') stepWorld(b.w, IDLE);
  play(b.w, `walk w ${shade.windup + 10}`);
  assert.equal(b.w.mage.hp, b.w.mage.maxHp);
}

// a hit pause: the world stands still for the tier's steps, then plays on; a press made meanwhile is not lost
{
  const { w, foe } = duel('lantern-shade', 60);
  let events: GameEvent[] = [];
  while (!events.some(e => e.type === 'hit')) events = stepWorld(w, IDLE);
  const pause = must(eventsOf(events, 'hit')[0], "eventsOf(events, 'hit')[0]").pause;
  const before = JSON.stringify({ mage: w.mage, foe, live: liveSteps(w) });
  for (let i = 0; i < pause; i++) {
    assert.deepEqual(stepWorld(w, { ...IDLE, x: 1, cast: i === 0 }), [], 'nothing happens in a frozen step');
    assert.equal(JSON.stringify({ mage: w.mage, foe, live: liveSteps(w) }), before);
  }
  events = stepWorld(w, IDLE);
  assert.deepEqual(types(events), ['cast-start'], 'the cast pressed during the pause starts on the first live step');
  assert.equal(w.monsters.feel.frozen, pause);
}

// hits in quick succession do not each pause: the second one inside the gap plays straight through
{
  const { w } = duel('lantern-shade', 400);
  w.monsters.calm = true;
  const a = fireballLands(w), b = fireballLands(w);
  assert.ok(must(eventsOf(a, 'hit')[0], "eventsOf(a, 'hit')[0]").pause > 0);
  assert.equal(b.length, 0, 'the pause from the first holds the world');
  for (let i = 0; i < 20 && w.monsters.feel.stop > 0; i++) stepWorld(w, IDLE);
  const c = fireballLands(w);
  assert.equal(must(eventsOf(c, 'hit')[0], "eventsOf(c, 'hit')[0]").pause, 0, 'inside the gap, no second pause');
  wait(w, HIT_FEEL.gap + 1);
  assert.ok(must(eventsOf(fireballLands(w), 'hit')[0], "eventsOf(fireballLands(w), 'hit')[0]").pause > 0, 'after the gap, hits pause again');
}
/** One step in which a fireball of the mage's, already one step short of the monster, lands on it. */
function fireballLands(w: World): GameEvent[] {
  const foe = must(stateIn(w, 'town').actors.find(a => a.id === 'foe'), "stateIn(w, 'town').actors.find(a => a.id === 'foe')");
  w.spells.shots.push({ spell: 'fireball', source: { id: 'mage', team: 'town' }, x: foe.x - 4, y: foe.y, vx: 4, vy: 0, left: 50, t: 0 });
  return stepWorld(w, IDLE);
}

// a fireball: staggers a Capling out of its wind-up and knocks it back, away from the mage, never into anything
{
  const { w, foe } = duel('capling', 120);
  while (foe.state !== 'windup') stepWorld(w, IDLE);
  const x0 = foe.x;
  const events = fireballLands(w);
  assert.equal(must(eventsOf(events, 'hit')[0], "eventsOf(events, 'hit')[0]").tier, 1);
  assert.equal(foe.state, 'stagger', 'a solid hit breaks its wind-up');
  wait(w, HIT_FEEL.stop[1] + 8);
  assert.ok(foe.x > x0 + 6 && foe.x < x0 + 20, `knocked back east (${foe.x - x0}px)`);
  assert.ok(canStand(town, foe.x, foe.y, foe.feet, actorsHere(w), foe));
  assert.equal(eventsOf(wait(w, 30), 'monster-strike').length, 0, 'the broken wind-up never strikes');

  // the heavy Lantern Shade shrugs the same hit off and carries on winding up
  const b = duel('lantern-shade', 60);
  while (b.foe.state !== 'windup') stepWorld(b.w, IDLE);
  const bx = b.foe.x;
  fireballLands(b.w);
  assert.equal(b.foe.state, 'windup');
  wait(b.w, HIT_FEEL.stop[1] + 8);
  assert.ok(b.foe.x - bx < 5, 'and barely moves');
}

// hit from out of sight, a monster comes for whoever did it
{
  const { w, foe } = duel('capling', 260);
  wait(w, 30);
  assert.equal(foe.state, 'idle', 'too far to notice');
  const events = fireballLands(w);
  assert.ok(types(events).includes('monster-noticed'));
  assert.equal(must(w.monsters.brains.foe, 'w.monsters.brains.foe').target, 'mage');
}

// the last monster standing: a finishing blow, the longest pause, then slow motion; and its drop is rolled
{
  const { w, foe } = duel('bramble-imp', 300, 3);
  w.monsters.calm = true;
  foe.hp = 5;
  const events = fireballLands(w);
  const hit = must(eventsOf(events, 'hit')[0], "eventsOf(events, 'hit')[0]");
  assert.deepEqual([hit.tier, hit.died, hit.pause], [3, true, HIT_FEEL.stop[3]]);
  assert.equal(w.monsters.feel.slow, HIT_FEEL.slowLast);
  assert.ok(!stateIn(w, 'town').actors.includes(foe));
  const drops = eventsOf(events, 'dropped');
  assert.equal(w.drops.list.reduce((n, d) => n + d.count, 0), drops.length, 'what it dropped lies on the ground');
  assert.ok(drops.every(e => e.x === foe.x && e.y === foe.y), 'where it fell');
  // slow motion: 3 live steps in every 10 until it runs out
  wait(w, HIT_FEEL.stop[3]);
  const live0 = liveSteps(w);
  wait(w, HIT_FEEL.slowLast);
  assert.equal(liveSteps(w) - live0, HIT_FEEL.slowLast * HIT_FEEL.slowLive / HIT_FEEL.slowOf);
  wait(w, 10);
  assert.equal(liveSteps(w) - live0, HIT_FEEL.slowLast * HIT_FEEL.slowLive / HIT_FEEL.slowOf + 10, 'then full speed again');
  assert.equal(w.monsters.brains.foe, undefined, 'its brain is forgotten');
  // with another monster still up, a kill is a big hit and not a finishing blow
  const b = duel('bramble-imp', 300);
  b.w.monsters.calm = true;
  spawnMonster(b.w, 'town', 'capling', 'other', FIELD.x, FIELD.y + 200);
  b.foe.hp = 5;
  assert.equal(must(eventsOf(fireballLands(b.w), 'hit')[0], "eventsOf(fireballLands(b.w), 'hit')[0]").tier, 2);
}

// a monster hurting a villager gets its hit and its tier, but the world does not pause for it
{
  const { w } = duel('lantern-shade', 60);
  w.mage.x = FIELD.x - 400;
  const bystander: Actor = { ...w.mage, id: 'bystander', kind: 'villager', x: FIELD.x, y: FIELD.y, hp: 30, maxHp: 30 };
  stateIn(w, 'town').actors.push(bystander);
  const events = wait(w, 200);
  const hit = must(eventsOf(events, 'hit')[0], "eventsOf(events, 'hit')[0]");
  assert.deepEqual([hit.actor, hit.pause], ['bystander', 0]);
  assert.equal(w.monsters.feel.frozen, 0);
}

// knocked out: the mage drops, presses do nothing, the monster loses interest, and he wakes at the start with full HP
{
  const { w, foe } = duel('lantern-shade', 60);
  w.mage.hp = 5;
  let events: GameEvent[] = [];
  while (!events.some(e => e.type === 'mage-down')) events = stepWorld(w, { ...IDLE, cast: true });
  assert.equal(must(eventsOf(events, 'hit')[0], "eventsOf(events, 'hit')[0]").tier, 3);
  assert.ok(isDown(w) && !alive(w.mage));
  assert.equal(w.mage.casting, null, 'the cast he was in is dropped');
  const at = { x: w.mage.x, y: w.mage.y };
  events = [];
  let guard = 0;
  while (!events.some(e => e.type === 'mage-woke')) {
    events = stepWorld(w, { ...IDLE, x: 1, cast: true });
    if (!events.some(e => e.type === 'mage-woke')) assert.deepEqual({ x: w.mage.x, y: w.mage.y, state: w.mage.state }, { ...at, state: 'idle' });
    assert.ok(++guard < 1000);
  }
  assert.deepEqual(types(events), ['mage-woke']);
  assert.ok(!isDown(w));
  assert.deepEqual([w.mage.x, w.mage.y, w.mage.hp], [town.start.x, town.start.y, w.mage.maxHp]);
  assert.equal(must(w.monsters.brains.foe, 'w.monsters.brains.foe').target, null);
  wait(w, 600);
  assert.ok(Math.hypot(foe.x - (FIELD.x + 60), foe.y - FIELD.y) < 3, 'the monster walked home');
}

// a monster gives up when its target runs far from its home, and goes back
{
  const { w, foe } = duel('lantern-shade', 100);
  wait(w, 40);
  assert.equal(foe.state, 'approach');
  w.mage.x = FIELD.x + 100 + MONSTER.leash + 40; w.mage.y = FIELD.y + 200;
  wait(w, 400);
  assert.equal(foe.state, 'idle');
  assert.ok(Math.hypot(foe.x - (FIELD.x + 100), foe.y - FIELD.y) < 3);
}

// calm: monsters ignore everyone
{
  const { w, foe } = duel('bramble-imp', 60);
  const events = play(w, 'calm; wait 200');
  assert.deepEqual(events, []);
  assert.equal(foe.state, 'idle');
  assert.ok(eventsOf(play(w, 'calm off; wait 5'), 'monster-noticed').length === 1);
}

// two runes and a cast pressed during one pause come out in order: both runes, then the spell they make
{
  const { w } = duel('lantern-shade', 60);
  w.spells.combo = [];
  let events: GameEvent[] = [];
  while (!events.some(e => e.type === 'hit')) events = stepWorld(w, IDLE);
  assert.ok(w.monsters.feel.stop >= 3);
  assert.deepEqual(stepWorld(w, { ...IDLE, rune: 0 }), []);
  assert.deepEqual(stepWorld(w, { ...IDLE, rune: 1 }), []);
  assert.deepEqual(stepWorld(w, { ...IDLE, cast: true }), []);
  events = [];
  for (let i = 0; i < 30 && !events.some(e => e.type === 'cast-start'); i++) events.push(...stepWorld(w, IDLE));
  assert.deepEqual(eventsOf(events, 'rune-pressed').length, 2, 'both runes were pressed');
  assert.deepEqual(w.spells.combo.length, 2);
  assert.equal(eventsOf(events, 'cast-start').length, 1, 'and the cast followed them');
  assert.equal(eventsOf(events, 'spell-fizzled').length, 0);
}

// coming back from the forest with a monster standing where the road comes in: he arrives beside it, not inside it
{
  const w = newWorld(2);
  w.monsters.calm = true;
  play(w, 'tp 45 12; walk e 100');
  assert.equal(w.mage.area, 'forest');
  const at = { x: 47 * 32 - 8, y: 12 * 32 };
  spawnMonster(w, 'town', 'lantern-shade', 'gatecrasher', at.x, at.y);
  play(w, 'walk w 80');
  assert.equal(w.mage.area, 'town', 'one step onto the road back, and he stays in town');
  assert.ok(canStand(town, w.mage.x, w.mage.y, w.mage.feet, actorsHere(w), w.mage), 'there is room where he arrived');
}


// the hurt box: a shot that crosses a monster's body lands, though it passes well clear of its feet
{
  const pass = (dy: number): number => {
    const { w, foe } = duel('capling', 120);
    w.monsters.calm = true;
    w.spells.shots.push({ spell: 'fireball', source: { id: 'mage', team: 'town' }, x: foe.x - 40, y: foe.y + dy, vx: 4, vy: 0, left: 80, t: 0 });
    wait(w, 30);
    return foe.maxHp - foe.hp;
  };
  for (const dy of [0, 10, -10, MONSTER_BODY.halfD + SHOT_PAD - 1]) assert.equal(pass(dy), 10, `a shot ${dy}px off its feet lands`);
  for (const dy of [MONSTER_BODY.halfD + SHOT_PAD + 1, -30]) assert.equal(pass(dy), 0, `a shot ${dy}px off its feet flies past`);
  assert.ok(MONSTER_BODY.halfW > foe0().feet.halfW && MONSTER_BODY.halfD > foe0().feet.halfD, 'the body is bigger than the feet');
  function foe0(): Actor { return duel('capling', 120).foe; }

  // a spray reaches a body whose feet are just outside its circle, and a monster still walks and blocks on its feet
  const { w, foe } = duel('capling', 30 + 26 + 10);
  w.monsters.calm = true;
  w.spells.combo = ['water'];
  play(w, 'face east; cast; wait 60');
  assert.ok(eventsOf(play(w, 'cast; wait 60'), 'effect-landed').some(e => e.target.kind === 'actor' && e.target.id === foe.id), 'the spray wets it');
  assert.ok(canStand(town, foe.x + foe.feet.halfW + 8, foe.y, { halfW: 7, halfD: 4 }, actorsHere(w)), 'the body does not block walking');
}

// aim assist: a fireball thrown with a monster a little off the way he faces flies at it
{
  const at = (dx: number, dy: number, dir = 'east'): { w: World; foe: Actor; events: GameEvent[] } => {
    const { w, foe } = duel('capling', dx);
    w.monsters.calm = true;
    foe.y += dy;
    return { w, foe, events: play(w, `face ${dir}; cast; wait 90`) };
  };
  assert.equal(at(100, 45).foe.hp, 10, 'a foe 24 degrees off his facing is hit');
  assert.equal(at(100, -45).foe.hp, 10);
  const wide = at(60, 100);
  assert.equal(wide.foe.hp, 20, 'a foe far off to the side is not');
  const burst = must(eventsOf(wide.events, 'shot-burst')[0], "eventsOf(wide.events, 'shot-burst')[0]");
  assert.ok(Math.abs(burst.y - FIELD.y) < 1e-6 && burst.target === null, 'and the shot flies straight on');
  assert.equal(at(100, 30, 'west').foe.hp, 20, 'nor one behind him');
  // the nearer of two foes in the cone is the one it flies at
  const two = duel('capling', 150);
  two.w.monsters.calm = true;
  const near = spawnMonster(two.w, 'town', 'capling', 'near', FIELD.x + 70, FIELD.y + 30);
  play(two.w, 'face east; cast; wait 90');
  assert.deepEqual([near.hp, two.foe.hp], [10, 20]);
  // it never bends toward his own side
  const w = newWorld();
  w.monsters.calm = true;
  const maren = must(stateIn(w, 'town').actors.find(a => a.id === 'maren'), "stateIn(w, 'town').actors.find(a => a.id === 'maren')");
  w.mage.x = maren.x - 80; w.mage.y = maren.y - 30; w.mage.dir = 'east';
  assert.deepEqual(aimShot(w, w.mage, 176), { x: 1, y: 0 });
}

// aim lock: a press locks onto a foe and he keeps facing it, however he walks and whatever he casts
{
  const { w, foe } = duel('capling', 100);
  w.monsters.calm = true;
  w.mage.dir = 'west';
  let events = play(w, 'lock');
  assert.deepEqual(eventsOf(events, 'lock-on').map(e => e.target), ['foe']);
  assert.equal(w.mage.lock, 'foe');
  play(w, 'wait 1');
  assert.equal(w.mage.dir, 'east', 'he turns to it though it was behind him');
  // walking away from it, he backs off still facing it; walking round it, his facing follows it
  play(w, 'walk w 20');
  assert.ok(w.mage.x < FIELD.x - 10 && w.mage.dir === 'east');
  play(w, 'walk s 70');
  assert.equal(w.mage.dir, dirToward(foe.x - w.mage.x, foe.y - w.mage.y));
  assert.notEqual(w.mage.dir, 'east');
  // a fireball thrown from well off any of the eight facings still flies straight at it
  w.mage.x = foe.x - 90; w.mage.y = foe.y + 38; // 23 degrees off east
  play(w, 'cast; wait 80');
  assert.equal(foe.hp, 10, 'the locked fireball lands');
  // and a spray is laid toward it: sprinkle reaches 30px out, and wets it from an angle no facing gives
  w.mage.x = foe.x - 44; w.mage.y = foe.y + 19; w.spells.combo = ['water'];
  events = play(w, 'cast; wait 60');
  assert.ok(eventsOf(events, 'effect-landed').some(e => e.target.kind === 'actor' && e.target.id === 'foe'), 'the locked spray lands');
  // a second press lets go, and he faces where he walks again
  events = play(w, 'lock; walk w 10');
  assert.deepEqual(eventsOf(events, 'lock-off').map(e => e.reason), ['pressed']);
  assert.ok(w.mage.lock === null && w.mage.dir === 'west');
}
// what a press takes: the foe in front of him before a nearer one behind, nobody out of reach, never his own side
{
  const { w } = duel('capling', 150);
  w.monsters.calm = true;
  spawnMonster(w, 'town', 'bramble-imp', 'behind', FIELD.x - 60, FIELD.y);
  w.mage.dir = 'east';
  play(w, 'lock');
  assert.equal(w.mage.lock, 'foe');
  play(w, 'lock; face w; lock');
  assert.equal(w.mage.lock, 'behind');

  const far = duel('capling', LOCK_RANGE + 20);
  far.w.monsters.calm = true;
  assert.equal(eventsOf(play(far.w, 'lock'), 'lock-on').length, 0, 'out of reach');
  assert.equal(far.w.mage.lock, null);
  const town = newWorld();
  town.monsters.calm = true;
  stateIn(town, 'town').actors = stateIn(town, 'town').actors.filter(a => a.kind === 'villager');
  const maren = must(stateIn(town, 'town').actors.find(a => a.id === 'maren'), "stateIn(town, 'town').actors.find(a => a.id === 'maren')");
  town.mage.x = maren.x - 40; town.mage.y = maren.y;
  play(town, 'lock');
  assert.equal(town.mage.lock, null, 'a villager is never locked onto');
}
// a lock ends when its foe gets too far away, and moves to the next foe when its own dies
{
  const { w, foe } = duel('capling', 120);
  w.monsters.calm = true;
  play(w, 'lock');
  foe.x += LOCK_BREAK;
  assert.deepEqual(eventsOf(play(w, 'wait 1'), 'lock-off').map(e => e.reason), ['lost']);
  assert.equal(w.mage.lock, null);

  const b = duel('capling', 80);
  b.w.monsters.calm = true;
  spawnMonster(b.w, 'town', 'capling', 'next', FIELD.x - 90, FIELD.y);
  b.w.spells.combo = ['fire', 'fire']; // a great fireball kills a Capling outright
  b.w.mage.dir = 'east';
  const events = play(b.w, 'lock; cast; wait 120');
  assert.deepEqual(eventsOf(events, 'actor-died').map(e => e.actor), ['foe']);
  assert.deepEqual(eventsOf(events, 'lock-off').map(e => e.reason), ['died']);
  assert.deepEqual(eventsOf(events, 'lock-on').map(e => e.target), ['foe', 'next']);
  assert.equal(b.w.mage.lock, 'next');
  assert.equal(b.w.mage.dir, 'west', 'he turns to the next one');
}
// a dodge keeps its own direction, and a knockout drops the lock
{
  const { w } = duel('capling', 100);
  w.monsters.calm = true;
  play(w, 'lock; wait 1');
  stepWorld(w, { ...IDLE, x: -1, dodge: true });
  assert.ok(w.mage.state === 'dodge' && w.mage.dir === 'west');
  const x0 = w.mage.x;
  play(w, 'wait 6');
  assert.ok(w.mage.dir === 'west' && w.mage.x < x0 - 10, 'he dodges away from it');
  play(w, 'wait 20');
  assert.equal(w.mage.dir, 'east', 'and faces it again after');
  w.mage.hp = 0;
  play(w, 'wait 2');
  assert.equal(w.mage.lock, null);
}
// every kind of press made while a hit pause holds the world comes out again on the first step that plays. The
// record is keyed by Intent's own fields, so a new kind of press has to be added here (and kept in stepHitPause)
{
  const PRESSES: Record<Exclude<keyof Intent, 'x' | 'y'>, Partial<Intent>> = {
    cast: { cast: true }, dodge: { dodge: true }, lock: { lock: true }, interact: { interact: true }, rune: { rune: 2 }, quick: { quick: 1 }, saved: { saved: true },
    clear: { clear: true }, sleep: { sleep: true }, rest: { rest: true }, act: { act: { kind: 'lift' } }, hold: { hold: 3 }, cycle: { cycle: -1 }, take: { take: 'wick-lantern' },
    track: { track: 'wick-lantern' }, shape: { shape: 'ring' },
  };
  for (const [name, press] of Object.entries(PRESSES)) {
    const w = newWorld(1);
    w.monsters.feel.stop = 2;
    assert.equal(stepHitPause(w, { ...IDLE, ...press }, []), null, 'the world is held');
    assert.equal(stepHitPause(w, IDLE, []), null);
    const live = stepHitPause(w, IDLE, []);
    assert.ok(live, 'it plays again');
    for (const k of keysOf(press)) assert.deepEqual(live[k], press[k], `${name} is kept through a hit pause`);
    assert.deepEqual(stepHitPause(w, IDLE, []), IDLE, `${name} is played once`);
  }
}

// knockOut and settle are the only ways another system touches the knockout; removeMonsters takes the brain too
{
  const { w, foe } = duel(must(MONSTERS[0], 'MONSTERS[0]').id, 60);
  knockOut(w, 7);
  assert.deepEqual([isDown(w), w.monsters.feel.down, w.monsters.feel.downFor], [true, 7, 7]);
  w.monsters.feel.stop = 3; w.monsters.feel.slow = 5;
  settle(w);
  assert.deepEqual([isDown(w), w.monsters.feel.stop, w.monsters.feel.slow], [false, 0, 0]);
  const list = stateIn(w, 'town').actors;
  assert.deepEqual(removeMonsters(w, 'town', a => a.id === foe.id), [foe]);
  assert.ok(list === stateIn(w, 'town').actors && !list.includes(foe) && !(foe.id in w.monsters.brains), 'gone from the same list, with its brain');
}

// whatever takes the mage elsewhere leaves everything in the air behind: shots and globs alike
{
  const fly = (w: World): void => {
    w.spells.shots = [{ spell: 'fireball', source: { id: 'mage', team: 'town' }, x: 0, y: 0, vx: 1, vy: 0, left: 99, t: 0 }];
    w.monsters.spits = [{ area: w.mage.area, source: 'capling', team: 'wild', row: 'capling', x0: 0, y0: 0, tx: 9, ty: 9, t: 0, steps: 99 }];
  };
  const w = newWorld(1);
  fly(w); dropFlights(w);
  assert.deepEqual([w.spells.shots.length, w.monsters.spits.length], [0, 0]);
  fly(w); play(w, 'area forest');
  assert.deepEqual([w.mage.area, w.spells.shots.length, w.monsters.spits.length], ['forest', 0, 0], 'the script\'s area command');
}
// the forest stays wild: a monster beaten there is back the next morning, and the morning puts none in the town
{
  const w = newWorld(4);
  const ids = (area: string): string[] => stateIn(w, area).actors.filter(a => a.kind === 'monster').map(a => a.id).sort();
  const forestAll = ids('forest');
  assert.ok(forestAll.length >= 3);
  assert.ok(forest.spawns.every(s => s.returns));
  stateIn(w, 'forest').actors = stateIn(w, 'forest').actors.filter(a => a.id !== 'forest:far-1' && a.id !== 'forest:grove-1');
  const hurt = must(stateIn(w, 'forest').actors.find(a => a.id === 'forest:far-3'), "stateIn(w, 'forest').actors.find(a => a.id === 'forest:fa...");
  hurt.hp = 7;
  play(w, 'wait 30');
  assert.equal(ids('forest').length, forestAll.length - 2, 'nothing comes back during the day');
  const events = play(w, 'clock 0:59; wait 70');
  assert.equal(eventsOf(events, 'day-started').length, 1);
  assert.deepEqual(ids('forest'), forestAll, 'the forest is full again in the morning');
  const back = must(stateIn(w, 'forest').actors.find(a => a.id === 'forest:far-1'), "stateIn(w, 'forest').actors.find(a => a.id === 'forest:fa...");
  const spot = must(forest.spawns.find(s => s.id === 'far-1'), "forest.spawns.find(s => s.id === 'far-1')");
  assert.deepEqual([back.x, back.y, back.hp, back.row], [spot.x, spot.y, monsterRow(must(spot.monster, 'spot.monster')).hp, spot.monster], 'whole, and where it lives');
  assert.deepEqual(must(w.monsters.brains[back.id], 'w.monsters.brains[back.id]').home, { x: spot.x, y: spot.y });
  assert.equal(stateIn(w, 'forest').actors.filter(a => a.id === 'forest:far-3').length, 1, 'one that was never beaten is not doubled');
  assert.equal(hurt.hp, 7, 'nor healed');
  assert.deepEqual(ids('town'), [], 'and the town is still empty of them');
  JSON.stringify(w);
}
// a save from when three monsters lived at the town's forest edge: they are gone when it loads, with their brains;
// the forest's are untouched, and so are a night's own monsters in a save made in the middle of one
{
  const old = parseObj(saveText(newWorld(3)));
  const lodger = (id: string, row: string, x: number, y: number): void => {
    const w = newWorld(3), a = spawnMonster(w, 'town', row, id, x, y);
    list(old, 'world.areas.town.actors').push(jsonCopy(a));
    obj(old, 'world.monsters.brains')[id] = jsonCopy(must(w.monsters.brains[id], `the brain of ${id}`));
  };
  lodger('town:edge-1', 'capling', 43 * 32, 6 * 32);
  lodger('town:edge-3', 'lantern-shade', 46.5 * 32, 9.5 * 32);
  lodger('night:4', 'bramble-imp', 40 * 32, 12 * 32);
  obj(old, 'world').version = old.version = 8;
  const w = must(loadSave(JSON.stringify(old)), 'loadSave(JSON.stringify(old))');
  assert.ok(w, 'a version 8 save still loads');
  assert.equal(w.version, WORLD_VERSION);
  assert.deepEqual(stateIn(w, 'town').actors.filter(a => a.kind === 'monster').map(a => a.id), ['night:4']);
  assert.deepEqual(Object.keys(w.monsters.brains).filter(id => !id.startsWith('forest:') && !id.startsWith('beach:')), ['night:4']);
  assert.deepEqual(stateIn(w, 'forest').actors, must(newWorld(3).areas.forest, 'newWorld(3).areas.forest').actors);
  assert.equal(stateIn(w, 'town').actors.filter(a => a.kind === 'villager').length, 5);
}

// the Shell Crab: tucked in its shell it shrugs off a hit, which only tells it who threw it; once it opens up to
// attack it can be hurt, and it drops seashells
{
  const crab = monsterRow('shell-crab');
  assert.equal(crab.shell, true);
  assert.ok(MONSTERS.filter(m => m.shell).length === 1, 'the only monster with a shell');
  // far enough away that it has not noticed him: a fireball bounces off and it comes for him
  const { w, foe } = duel('shell-crab', 150);
  assert.ok(shelled(foe));
  let events = play(w, 'face east; cast; wait 100');
  const blocked = eventsOf(events, 'hit-blocked');
  assert.deepEqual(blocked.map(e => [e.actor, e.source, e.tag]), [['foe', 'mage', 'fire']]);
  assert.equal(foe.hp, foe.maxHp, 'the shell took it');
  assert.deepEqual([eventsOf(events, 'actor-hurt').length, eventsOf(events, 'hit').length], [0, 0], 'no hurt, no hit pause');
  assert.ok(types(events).indexOf('monster-noticed') > types(events).indexOf('hit-blocked'), 'the knock on its shell is what it noticed');
  assert.equal(must(w.monsters.brains.foe, 'w.monsters.brains.foe').target, 'mage');
  // it walks in shut, then opens to pinch: from the wind-up until it has caught its breath, it can be hurt
  events = wait(w, 400);
  assert.ok(eventsOf(events, 'monster-strike').length > 0, 'it attacked');
  for (const state of ['windup', 'strike', 'recover', 'stagger']) {
    const d = duel('shell-crab', 60);
    d.foe.state = state;
    assert.ok(!shelled(d.foe), state);
    const out: GameEvent[] = [];
    landEffect(d.w, out, { tag: 'fire', damage: 5, push: 20 }, { id: 'mage', team: 'town' }, { kind: 'actor', id: 'foe' }, d.foe.x, d.foe.y);
    assert.equal(d.foe.hp, d.foe.maxHp - 5 * RESIST_DAMAGE, state); // (the crab resists fire)
    assert.deepEqual(eventsOf(out, 'hit-blocked'), []);
  }
  for (const state of ['idle', 'notice', 'approach']) {
    const d = duel('shell-crab', 60), at = { x: d.foe.x, y: d.foe.y };
    d.foe.state = state;
    const out: GameEvent[] = [];
    landEffect(d.w, out, { tag: 'wind', damage: 5, push: 20 }, { id: 'mage', team: 'town' }, { kind: 'actor', id: 'foe' }, d.foe.x, d.foe.y);
    assert.deepEqual([d.foe.hp, d.foe.x, d.foe.y], [d.foe.maxHp, at.x, at.y], `${state}: neither hurt nor shoved`);
    assert.equal(eventsOf(out, 'hit-blocked').length, 1);
    // a slow still takes hold through the shell, and its own side can still mend it
    landEffect(d.w, out, { tag: 'water', slow: 30 }, { id: 'mage', team: 'town' }, { kind: 'actor', id: 'foe' }, d.foe.x, d.foe.y);
    assert.equal(eventsOf(out, 'hit-blocked').length, 1, 'a slow is not turned away');
  }
  // the other monsters have no shell: nothing is ever blocked for them
  for (const m of MONSTERS.filter(o => !o.shell)) assert.ok(!shelled(duel(m.id, 60).foe));
  // killed while it is open, it drops a seashell three times in four
  let shells = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const d = duel('shell-crab', 60, seed);
    d.foe.state = 'recover';
    d.foe.hp = 1;
    d.w.spells.shots.push({ spell: 'fireball', source: { id: 'mage', team: 'town' }, x: d.foe.x - 30, y: d.foe.y, vx: 4, vy: 0, left: 120, t: 0 });
    const out = wait(d.w, 30);
    assert.equal(eventsOf(out, 'actor-died').length, 1);
    shells += eventsOf(out, 'dropped').filter(e => e.item === 'shell').length;
  }
  assert.ok(shells > 20 && shells < 40, `${shells} shells from 40 crabs`);
}
console.log('monsters ok');
