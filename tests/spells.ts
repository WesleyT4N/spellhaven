// Spells and effects: the effect sheets add up, and a spell lands what its row says through the one effect
// pipeline. The rune rules that pick the spell are in tests/runes.ts.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { town } from '../src/game/areas/town';
import { landEffect } from '../src/game/effects';
import { eventsOf, type GameEvent } from '../src/game/events';
import { EFFECTS, fxFrame, fxSteps, spawnFx, stepFx, type Fx } from '../src/game/fx';
import { everySpell, findSpell, SHAPE_IDS, SHAPES, SPELLS, spellFor, spellRow, type ShapeId, type SpellRow } from '../src/game/data/spells';
import { castSpell, PILLAR_FEET, WALL_STEPS } from '../src/game/spells';
import { isPillar } from '../src/game/actors';
import { canStand } from '../src/game/area';
import { isDefenseActor } from '../src/game/defense';
import { newWorld } from '../src/game/world';
import { stateIn } from '../src/game/here';
import { must } from '../src/must';

// every sheet's layout adds up
for (const [name, d] of Object.entries(EFFECTS)) {
  assert.ok(d.frames > 0 && d.columns > 0 && d.fps > 0 && d.anchor.length === 2, name);
  assert.ok(d.layer === 'behind' || d.layer === 'front', `${name} layer`);
}

// a one-shot effect holds its last frame and is removed when it has played through
const list: Fx[] = [];
const once = spawnFx(list, 'notice-mark', 0, 0);
for (let i = 0; i < fxSteps('notice-mark') - 1; i++) stepFx(list);
assert.equal(list.length, 1);
assert.equal(fxFrame(once), EFFECTS['notice-mark'].frames - 1);
stepFx(list);
assert.equal(list.length, 0);

const fireball = spellRow('fireball');
if (fireball.shape.kind !== 'bolt') throw new Error('fireball is a bolt');
const types = (events: GameEvent[]): string[] => events.map(e => e.type);

// fireball: goes off when the cast ends, flies the way he faces, bursts at the end of its range on nothing
let w = newWorld();
let events = play(w, 'tp 5 5; face east; rune 1; cast; wait 36');
assert.deepEqual(types(events), ['rune-pressed', 'cast-start', 'cast-end', 'spell-cast', 'spell-discovered', 'granted']);
assert.equal(w.spells.shots.length, 1);
events = play(w, 'wait 120');
assert.deepEqual(types(events), ['shot-burst']);
const burst = must(eventsOf(events, 'shot-burst')[0], "eventsOf(events, 'shot-burst')[0]");
assert.equal(burst.target, null);
assert.ok(Math.abs(burst.x - (5 * 32 + fireball.shape.range)) <= 4 && burst.y === 5 * 32, 'it bursts at the end of its range');
assert.equal(w.spells.shots.length, 0);

// fireball: bursts early on something solid and lands fire on it (the well, fired from just west of it)
const well = must(town.props.find(t => t.id === 'well'), "town.props.find(t => t.id === 'well')");
w = newWorld();
w.mage.x = well.x - 60; w.mage.y = well.y - 8;
events = play(w, 'face east; rune 1; cast; wait 120');
assert.ok(must(eventsOf(events, 'shot-burst')[0], "eventsOf(events, 'shot-burst')[0]").x < well.x, 'the well stops it');
assert.deepEqual(eventsOf(events, 'effect-landed').map(e => [e.effect.tag, e.target]), [['fire', { kind: 'prop', id: 'well' }]]);

// fireball: hurts a monster, and a second one kills it and takes it off the map (a Capling: fire is not its weakness)
w = newWorld();
w.monsters.calm = true; // the monsters stand still for this one (their own behaviour is in tests/monsters.ts)
play(w, 'monster capling 45.5 6.8');
const imp = must(stateIn(w, 'town').actors.find(a => a.row === 'capling'), "stateIn(w, 'town').actors.find(a => a.row === 'capling')");
w.mage.x = imp.x - 80; w.mage.y = imp.y;
events = play(w, 'face east; rune 1; cast; wait 80');
assert.deepEqual(eventsOf(events, 'actor-hurt').map(e => [e.actor, e.amount, e.hp, e.tag]), [[imp.id, 10, 10, 'fire']]);
assert.equal(imp.hp, 10);
events = play(w, 'cast; wait 80');
assert.deepEqual(eventsOf(events, 'actor-died').map(e => [e.actor, e.kind, e.row]), [[imp.id, 'monster', 'capling']]);
assert.ok(!stateIn(w, 'town').actors.includes(imp), 'the dead are taken off the map');

// fireball: lands on a villager but does not hurt them (no friendly fire for now)
w = newWorld();
const maren = must(stateIn(w, 'town').actors.find(a => a.id === 'maren'), "stateIn(w, 'town').actors.find(a => a.id === 'maren')");
w.mage.x = maren.x - 80; w.mage.y = maren.y;
events = play(w, 'face east; rune 1; cast; wait 80');
assert.deepEqual(eventsOf(events, 'effect-landed').map(e => e.target), [{ kind: 'actor', id: 'maren' }]);
assert.equal(maren.hp, maren.maxHp);
assert.equal(eventsOf(events, 'actor-hurt').length, 0);

// sprinkle: lands water on whoever stands in front, and on the tile there
w = newWorld();
w.mage.x = maren.x - 30; w.mage.y = maren.y;
events = play(w, 'rune 2; face east; cast; wait 36');
assert.deepEqual(w.spells.combo, ['water']);
const wet = eventsOf(events, 'effect-landed');
assert.ok(wet.every(e => e.effect.tag === 'water'));
assert.ok(wet.some(e => e.target.kind === 'actor' && e.target.id === 'maren'), 'Maren gets wet');
assert.deepEqual(wet.filter(e => e.target.kind === 'tile').map(e => e.target), [{ kind: 'tile', tx: Math.floor(maren.x / 32), ty: Math.floor(maren.y / 32) }]);

// heal: mends the hurt on his side within reach, and nobody else
w = newWorld();
const m2 = must(stateIn(w, 'town').actors.find(a => a.id === 'maren'), "stateIn(w, 'town').actors.find(a => a.id === 'maren')");
m2.hp = 5; w.mage.hp = 95;
w.mage.x = m2.x; w.mage.y = m2.y - 24; // on her way home, so she waits in reach instead of walking off hurt
events = play(w, 'rune 3; rune 2; cast; wait 36');
assert.deepEqual(eventsOf(events, 'actor-healed').map(e => [e.actor, e.amount]).sort(), [['mage', 5], ['maren', 15]]);
assert.equal(must(stateIn(w, 'town').actors.find(a => a.id === 'fen'), "stateIn(w, 'town').actors.find(a => a.id === 'fen')").hp, 30);

// the pipeline itself: damage only crosses sides, heal only stays on one, and neither passes the ends of the bar
w = newWorld();
const ev: GameEvent[] = [];
play(w, 'monster lantern-shade 46.5 9.5');
const shade = must(stateIn(w, 'town').actors.find(a => a.row === 'lantern-shade'), "stateIn(w, 'town').actors.find(a => a.row === 'lantern-sh...");
landEffect(w, ev, { tag: 'force', damage: 999 }, { id: 'x', team: 'wild' }, { kind: 'actor', id: shade.id }, 0, 0);
assert.equal(shade.hp, shade.maxHp, 'a monster does not hurt a monster');
landEffect(w, ev, { tag: 'heal', heal: 5 }, { id: 'mage', team: 'town' }, { kind: 'actor', id: shade.id }, 0, 0);
landEffect(w, ev, { tag: 'force', damage: 999 }, { id: 'mage', team: 'town' }, { kind: 'actor', id: shade.id }, 0, 0);
assert.equal(shade.hp, 0);
assert.deepEqual(eventsOf(ev, 'actor-hurt').map(e => e.amount), [shade.maxHp]);
assert.equal(eventsOf(ev, 'actor-died').length, 1);
landEffect(w, ev, { tag: 'force', damage: 1 }, { id: 'mage', team: 'town' }, { kind: 'actor', id: shade.id }, 0, 0);
assert.equal(eventsOf(ev, 'actor-died').length, 1, 'the dead do not die twice');

// the spell grammar: a spell is its runes and a shape. Today's 14 named spells are each combination in its own
// shape, and they come out exactly as they were before the grammar (main 982cbcb), number for number
const BEFORE = [
  { id: 'fireball', runes: ['fire'], mana: 8, castSteps: 36, shape: { kind: 'bolt', speed: 240, range: 176 }, effects: [{ tag: 'fire', damage: 10 }] },
  { id: 'sprinkle', runes: ['water'], mana: 4, castSteps: 36, shape: { kind: 'spray', dist: 30, radius: 26 }, effects: [{ tag: 'water' }] },
  { id: 'sprout', runes: ['earth'], mana: 4, castSteps: 36, shape: { kind: 'spray', dist: 30, radius: 26 }, effects: [{ tag: 'earth', chip: 1 }] },
  { id: 'gust', runes: ['wind'], mana: 6, castSteps: 24, shape: { kind: 'spray', dist: 34, radius: 30 }, effects: [{ tag: 'wind', damage: 2, push: 28, cut: 1 }] },
  { id: 'great-fireball', runes: ['fire', 'fire'], mana: 18, castSteps: 48, shape: { kind: 'bolt', speed: 260, range: 224 }, effects: [{ tag: 'fire', damage: 24 }] },
  { id: 'downpour', runes: ['water', 'water'], mana: 9, castSteps: 42, shape: { kind: 'spray', dist: 40, radius: 44 }, effects: [{ tag: 'water' }] },
  { id: 'overgrowth', runes: ['earth', 'earth'], mana: 9, castSteps: 42, shape: { kind: 'spray', dist: 40, radius: 44 }, effects: [{ tag: 'earth', chip: 3 }] },
  { id: 'gale', runes: ['wind', 'wind'], mana: 13, castSteps: 30, shape: { kind: 'spray', dist: 40, radius: 40 }, effects: [{ tag: 'wind', damage: 5, push: 60, cut: 3 }] },
  { id: 'steam', runes: ['fire', 'water'], mana: 12, castSteps: 42, shape: { kind: 'ring', radius: 44 }, effects: [{ tag: 'fire', damage: 8 }, { tag: 'water' }] },
  { id: 'magma', runes: ['fire', 'earth'], mana: 14, castSteps: 48, shape: { kind: 'bolt', speed: 150, range: 128 }, effects: [{ tag: 'fire', damage: 18 }, { tag: 'earth', push: 8, chip: 1 }] },
  { id: 'flame-gust', runes: ['fire', 'wind'], mana: 12, castSteps: 36, shape: { kind: 'spray', dist: 38, radius: 34 }, effects: [{ tag: 'fire', damage: 9 }, { tag: 'wind', push: 16, cut: 1 }] },
  { id: 'heal', runes: ['water', 'earth'], mana: 15, castSteps: 36, shape: { kind: 'ring', radius: 40 }, effects: [{ tag: 'heal', heal: 15 }] },
  { id: 'mist', runes: ['water', 'wind'], mana: 8, castSteps: 36, shape: { kind: 'ring', radius: 56 }, effects: [{ tag: 'water' }, { tag: 'wind', cut: 1 }] },
  { id: 'sandstorm', runes: ['earth', 'wind'], mana: 12, castSteps: 42, shape: { kind: 'ring', radius: 48 }, effects: [{ tag: 'earth', damage: 5, chip: 1 }, { tag: 'wind', push: 32, cut: 1 }] },
];
// (leaving out which effects make no lasting state: that came later, with states.ts, and is checked in tests/states.ts;
// and the bite on a monster weak to the element, which came with the raids and is checked in tests/monsters.ts)
const noReact = (effects: SpellRow['effects']): SpellRow['effects'] => effects.map(({ react: _react, bite: _bite, ...e }) => e);
assert.deepEqual(SPELLS.map(({ id, runes, mana, castSteps, shape, effects }) => ({ id, runes, mana, castSteps, shape, effects: noReact(effects) })), BEFORE);
for (const named of SPELLS) {
  assert.equal(spellFor(named.runes), named, `${named.id}: no shape is its own shape`);
  assert.equal(spellFor([...named.runes].reverse(), named.shape.kind), named, `${named.id} in its own shape is itself`);
}

// every combination makes a spell in every shape, sound and found again by its id
assert.equal(everySpell().length, SPELLS.length * SHAPE_IDS.length);
assert.equal(new Set(everySpell().map(s => s.id)).size, everySpell().length, 'no two spells share an id');
assert.equal(new Set(everySpell().map(s => s.name)).size, everySpell().length, 'no two spells share a name');
for (const s of everySpell()) {
  assert.equal(spellRow(s.id), s, `${s.id} is found by its id, as the same row`);
  assert.ok(s.mana > 0 && s.castSteps > 0 && s.name && s.about && s.hint, `${s.id}: a cost, a cast time and its lines`);
  if (s.shape.kind === 'bolt') assert.ok(s.shape.speed > 0 && s.shape.range > 0, `${s.id}: a bolt flies`);
  else if (s.shape.kind === 'wall') assert.ok(s.shape.len > 0 && s.shape.dist > 0, `${s.id}: a wall rises`);
  else assert.ok(s.shape.radius > 0, `${s.id}: covers something`);
  const named = must(spellFor(s.runes), 'its named spell');
  assert.deepEqual(s.effects.map(e => e.tag), named.effects.map(e => e.tag), `${s.id}: lands the same elements as ${named.id}`);
  assert.deepEqual(s.effects.map(e => [e.push, e.cut]), named.effects.map(e => [e.push, e.cut]), `${s.id}: pushes and cuts as ${named.id} does`);
}
for (const shape of SHAPES) for (const size of ['one', 'twice', 'two'] as const) assert.equal(shape.reach[size].kind, shape.id, `${shape.id}: its ${size} reach is its own kind`);
for (const bad of ['steam:arch', 'steam:ring', 'steam:bolt:bolt', 'nothing', 'nothing:bolt']) assert.equal(findSpell(bad), undefined, `"${bad}" is no spell`);

// a wider shape hits each target softer and costs more: fire as a bolt, a spray and a ring
const fireAs = (shape: ShapeId): SpellRow => must(spellFor(['fire'], shape), `fire as a ${shape}`);
const hit = (s: SpellRow): number => s.effects.reduce((n, e) => n + (e.damage ?? 0), 0);
assert.ok(hit(fireAs('bolt')) > hit(fireAs('spray')) && hit(fireAs('spray')) > hit(fireAs('ring')));
assert.ok(fireAs('ring').mana > fireAs('bolt').mana && fireAs('ring').castSteps > fireAs('bolt').castSteps);
assert.equal(fireAs('ring').name, 'Fire Ring');
assert.equal(must(spellFor(['water', 'fire'], 'bolt'), 'steam as a bolt').name, 'Steam Bolt');

// a built spell goes off like a named one: Steam as a bolt flies and lands fire and water on what it meets
w = newWorld();
const sev: GameEvent[] = [];
play(w, 'monster bramble-imp 8.5 5.5');
const foe = must(stateIn(w, 'town').actors.find(a => a.row === 'bramble-imp'), 'the imp');
w.mage.x = 5 * 32; w.mage.y = 5.5 * 32; w.mage.dir = 'east';
castSpell(w, sev, w.mage, spellRow('steam:bolt'));
assert.deepEqual(w.spells.shots.map(s => s.spell), ['steam:bolt']);
const landed: GameEvent[] = play(w, 'wait 60');
assert.deepEqual(eventsOf(landed, 'effect-landed').filter(e => e.target.kind === 'actor' && e.target.id === foe.id).map(e => e.effect.tag), ['fire', 'water']);

// a wall: earth as a wall rises across his aim, in front of him, lands on what is on its line, and blocks walkers
w = newWorld();
w.mage.x = 5 * 32; w.mage.y = 5.5 * 32; w.mage.dir = 'east';
play(w, 'monster bramble-imp 5.95 5.5');
const wallImp = must(stateIn(w, 'town').actors.find(a => a.row === 'bramble-imp'), 'the imp');
const wev: GameEvent[] = [];
const earthWall = must(spellFor(['earth'], 'wall'), 'earth as a wall');
assert.equal(earthWall.name, 'Earth Wall');
castSpell(w, wev, w.mage, earthWall);
assert.deepEqual(eventsOf(wev, 'effect-landed').filter(e => e.target.kind === 'actor').map(e => e.target.kind === 'actor' ? e.target.id : ''), [wallImp.id], 'it lands on the imp on its line');
const raised = must(eventsOf(wev, 'wall-raised')[0], 'the wall rose');
const pillars = stateIn(w, 'town').actors.filter(isPillar);
assert.ok(pillars.length >= 3 && pillars.length === raised.pillars.length, 'a row of pillars stands');
for (const p of pillars) {
  assert.ok(Math.abs(p.x - (w.mage.x + 26)) < 1e-6, 'across his aim, in front of him');
  assert.ok(!isDefenseActor(p), 'a pillar is no defense of the night');
  assert.ok(!canStand(town, p.x, p.y, { halfW: 4, halfD: 3 }, [w.mage, ...stateIn(w, 'town').actors]), 'nobody can stand in a pillar');
}
assert.ok(!pillars.some(p => Math.abs(p.y - wallImp.y) < PILLAR_FEET.halfD + wallImp.feet.halfD && Math.abs(p.x - wallImp.x) < PILLAR_FEET.halfW + wallImp.feet.halfW), 'no pillar rises inside the imp');
// it stands WALL_STEPS, then every pillar comes down and goes (the imp goes first: its blows would pause the world)
wallImp.hp = 0;
const fell: GameEvent[] = play(w, `wait ${WALL_STEPS + 1}`);
assert.equal(eventsOf(fell, 'wall-fell').length, pillars.length);
assert.ok(!stateIn(w, 'town').actors.some(isPillar), 'the wall is gone');
// a wall left behind in another area still comes down on time
w = newWorld();
w.mage.x = 5 * 32; w.mage.y = 5.5 * 32; w.mage.dir = 'east';
castSpell(w, [], w.mage, earthWall);
const away = stateIn(w, 'town').actors.filter(isPillar);
stateIn(w, 'town').actors = stateIn(w, 'town').actors.filter(a => !isPillar(a));
stateIn(w, 'forest').actors.push(...away);
play(w, `wait ${WALL_STEPS + 1}`);
assert.ok(!stateIn(w, 'forest').actors.some(isPillar), 'a wall in another area is gone too');

console.log('spells ok');
