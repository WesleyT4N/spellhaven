// Spells and effects: the effect sheets add up, and a spell lands what its row says through the one effect
// pipeline. The rune rules that pick the spell are in tests/runes.ts.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { town } from '../src/game/areas/town';
import { landEffect } from '../src/game/effects';
import { eventsOf, type GameEvent } from '../src/game/events';
import { EFFECTS, followFx, fxFrame, fxSteps, spawnFx, stepFx, type Fx } from '../src/game/fx';
import { spellRow } from '../src/game/data/spells';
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
const once = spawnFx(list, 'fireball-impact', 0, 0);
for (let i = 0; i < fxSteps('fireball-impact') - 1; i++) stepFx(list);
assert.equal(list.length, 1);
assert.equal(fxFrame(once), EFFECTS['fireball-impact'].frames - 1);
stepFx(list);
assert.equal(list.length, 0);

const fireball = spellRow('fireball');
if (fireball.shape.kind !== 'shot') throw new Error('fireball is a shot');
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

console.log('spells ok');

// an effect that follows the mage stays on his feet while he casts and is dropped when the cast stops; others stay put
{
  const playing: Fx[] = [];
  spawnFx(playing, 'cast-circle-ground', 10, 10, { life: 99, follow: true });
  spawnFx(playing, 'fireball-impact', 10, 10);
  followFx(playing, { x: 14, y: 12, state: 'cast' });
  assert.deepEqual(playing.map(f => [f.x, f.y]), [[14, 12], [10, 10]]);
  followFx(playing, { x: 20, y: 12, state: 'dodge' });
  assert.deepEqual(playing.map(f => f.name), ['fireball-impact']);
}
