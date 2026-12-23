// The rune rules: presses build a combination, cast looks it up, and what the mage learns is kept. Also the
// push that wind spells land, and the mana every cast spends.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { canStand } from '../src/game/area';
import { town } from '../src/game/areas/town';
import { RUNES, START_SLOTS, type RuneRow } from '../src/game/data/runes';
import { levelCost, TWIN_RUNES } from '../src/game/data/skills';
import { hasSkill } from '../src/game/skills';
import { MAX_RUNES, SPELLS, spellFor, spellRow } from '../src/game/data/spells';
import { eventsOf, type GameEvent } from '../src/game/events';
import { unlocked } from '../src/game/progress';
import { DISCOVERY_XP, SHAPE_XP, FIZZLE_MANA, giveHint, runeKnown, runeSlots } from '../src/game/runes';
import { MANA_REGEN_STEPS } from '../src/game/mage';
import { newGame, newWorld } from '../src/game/world';
import { actorsHere, stateIn } from '../src/game/here';
import { must } from '../src/must';

const types = (events: GameEvent[]): string[] => events.map(e => e.type);
const cast = (events: GameEvent[]): string[] => eventsOf(events, 'spell-cast').map(e => e.spell);

// a new mage has pressed nothing, knows no spells, and has all four runes
let w = newWorld();
assert.deepEqual(w.spells, { combo: [], shape: null, spent: false, known: [], hinted: [], shapes: ['bolt', 'spray', 'ring', 'wall'], shots: [] });
assert.deepEqual(RUNES.map(r => r.id), ['fire', 'water', 'earth', 'wind']);
assert.ok(RUNES.every(r => runeKnown(w, r)));
assert.deepEqual(types(play(w, 'rune 4; clear')), ['rune-pressed', 'combo-cleared']);
assert.deepEqual(w.spells.combo, []);

// cast with no runes does nothing but say so, and costs nothing
assert.deepEqual(types(play(w, 'cast')), ['spell-fizzled']);
assert.equal(w.mage.state, 'idle');
assert.equal(w.mage.mana, w.mage.maxMana);

// one rune is a spell; two runes are another, whichever is pressed first
assert.deepEqual(cast(play(w, 'rune 1; cast; wait 40')), ['fireball']);
w = newWorld();
assert.deepEqual(cast(play(w, 'rune 2; rune 3; cast; wait 40')), ['heal']);
w = newWorld();
assert.deepEqual(cast(play(w, 'rune 3; rune 2; cast; wait 40')), ['heal']);
assert.deepEqual(w.spells.combo, ['earth', 'water'], 'the combination is kept in the order pressed');

// the combination stays loaded after a cast, so cast repeats it; the next rune starts a new one
assert.ok(w.spells.spent);
assert.deepEqual(cast(play(w, 'cast; wait 40')), ['heal']);
play(w, 'rune 1');
assert.deepEqual(w.spells.combo, ['fire']);
// a third press on a full combination starts over too
play(w, 'rune 2; rune 3');
assert.deepEqual(w.spells.combo, ['earth']);

// mana is spent as the cast starts; with too little the cast does not start and the runes stay
w = newWorld();
play(w, 'rune 1; cast');
assert.equal(w.mage.mana, w.mage.maxMana - spellRow('fireball').mana);
w = newWorld();
let events = play(w, 'mana 5; rune 1; cast');
assert.deepEqual(eventsOf(events, 'spell-fizzled').map(e => e.reason), ['mana']);
assert.equal(w.mage.state, 'idle');
assert.equal(w.mage.mana, 5);
assert.deepEqual(w.spells.combo, ['fire']);

// the same rune twice is an empowered version of that rune's spell: dearer, and it does more
for (const rune of RUNES) {
  const plain = must(spellFor([rune.id]), 'spellFor([rune.id])'), great = must(spellFor([rune.id, rune.id]), 'spellFor([rune.id, rune.id])');
  assert.ok(great && great.id !== plain.id, `${rune.id} twice is a spell of its own`);
  assert.equal(great.shape.kind, plain.shape.kind);
  assert.equal(must(great.effects[0], 'great.effects[0]').tag, must(plain.effects[0], 'plain.effects[0]').tag);
  assert.ok(great.mana > plain.mana, `${great.id} costs more`);
  const reach = (s: typeof plain): number => s.shape.kind === 'bolt' ? s.shape.range : s.shape.kind === 'wall' ? s.shape.len : s.shape.radius;
  assert.ok(reach(great) > reach(plain) && (must(great.effects[0], 'great.effects[0]').damage ?? 0) >= (must(plain.effects[0], 'plain.effects[0]').damage ?? 0) && (must(great.effects[0], 'great.effects[0]').push ?? 0) >= (must(plain.effects[0], 'plain.effects[0]').push ?? 0));
}
w = newWorld();
events = play(w, 'rune 1; rune 1; cast');
assert.equal(w.mage.mana, w.mage.maxMana - spellRow('great-fireball').mana);
assert.deepEqual(eventsOf(play(w, 'wait 60'), 'spell-cast').map(e => e.spell), ['great-fireball']);

// a combination that means nothing fizzles: a little mana is lost and the runes are cleared. Every combination
// means something today, so one row is taken out of the table for this check
const goneAt = SPELLS.findIndex(s => s.id === 'great-fireball'), gone = must(SPELLS.splice(goneAt, 1)[0], 'SPELLS.splice(goneAt, 1)[0]');
assert.equal(spellFor(['fire', 'fire']), undefined);
w = newWorld();
events = play(w, 'rune 1; rune 1; cast');
assert.deepEqual(eventsOf(events, 'spell-fizzled').map(e => [e.reason, e.combo]), [['unknown', ['fire', 'fire']]]);
assert.equal(w.mage.mana, w.mage.maxMana - FIZZLE_MANA);
assert.deepEqual(w.spells.combo, []);
assert.equal(w.mage.state, 'idle');
play(w, 'mana 1; rune 1; rune 1; cast');
assert.equal(w.mage.mana, 0, 'a fizzle cannot take mana below nothing');
SPELLS.splice(goneAt, 0, gone);

// the first cast of a spell goes in the grimoire and pays XP; the second does not
w = newWorld();
events = play(w, 'rune 1; cast; wait 40; cast; wait 40');
assert.deepEqual(eventsOf(events, 'spell-discovered').map(e => e.spell), ['fireball']);
assert.deepEqual(w.spells.known, ['fireball']);
assert.equal(w.progress.xp, DISCOVERY_XP);
// the same runes in another shape are a new spell too, but a smaller find
play(w, 'shape spray; cast; wait 50');
assert.equal(w.spells.known.length, 2);
assert.equal(w.progress.xp, DISCOVERY_XP + SHAPE_XP);
w = newWorld();
play(w, 'rune 1; cast; wait 50');

// a hint is kept until the spell is cast; hinting a spell he knows, or twice, does nothing
const ev: GameEvent[] = [];
assert.ok(giveHint(w, ev, 'heal'));
assert.ok(!giveHint(w, ev, 'heal') && !giveHint(w, ev, 'fireball'));
assert.deepEqual(ev, [{ type: 'spell-hinted', spell: 'heal' }]);
assert.deepEqual(w.spells.hinted, ['heal']);
assert.throws(() => giveHint(w, ev, 'nonsense'), /no spell/);
play(w, 'rune 2; rune 3; cast; wait 40');
assert.deepEqual(w.spells.hinted, []);
assert.deepEqual(w.spells.known, ['fireball', 'heal']);

// a rune added later can be locked: a row with an unlock flag is dark until the flag is granted, by its XP total if it has one
{
  const late: RuneRow = { id: 'late', name: 'Late', tag: 'fire', icon: 'rune_ember', unlock: 'rune-late', unlockXp: 40 };
  RUNES.push(late);
  try {
    w = newWorld();
    events = play(w, 'xp 39; wait 1; rune 5');
    assert.deepEqual(types(events), ['rune-locked']);
    assert.deepEqual(w.spells.combo, []);
    events = play(w, 'xp 1; wait 2; rune 5');
    assert.deepEqual(eventsOf(events, 'rune-unlocked'), [{ type: 'rune-unlocked', rune: 'late' }]);
    assert.ok(unlocked(w, 'rune-late') && runeKnown(w, late));
    assert.deepEqual(w.spells.combo, ['late']);
  } finally { RUNES.pop(); }
}

// rune slots: a new game has one, so a spell holds one rune and a second press starts over
w = newGame();
play(w, 'wait 90'); // (he walks in by himself first)
assert.deepEqual([START_SLOTS, runeSlots(w), hasSkill(w, TWIN_RUNES)], [1, 1, false]);
events = play(w, 'rune 1; rune 2');
assert.deepEqual(eventsOf(events, 'rune-pressed').map(e => e.combo), [['fire'], ['water']]);
events = play(w, 'rune 2; cast; wait 40; rune 3; cast; wait 40; rune 4; cast; wait 30; rune 1; cast; wait 40');
assert.deepEqual(cast(events), ['sprinkle', 'sprout', 'gust', 'fireball'], 'the four plain spells are his from the start');
// the four of them alone reach level 2 (a first cast pays 3), but XP alone opens no slot: the second slot
// is a later skill, at the foot of Magic (tests/skills.ts)
const plain = SPELLS.filter(s => s.runes.length === 1);
assert.ok(plain.length * DISCOVERY_XP >= levelCost(1) && w.progress.xp === plain.length * DISCOVERY_XP);
play(w, 'xp 500; wait 2');
assert.equal(runeSlots(w), 1);
events = play(w, `learn quick-casting; learn thrift; learn walking-words; learn free-magic; learn ${TWIN_RUNES}`);
assert.equal(eventsOf(events, 'skill-learned').at(-1)?.skill, TWIN_RUNES);
assert.ok(runeSlots(w) === MAX_RUNES);
// (Steam is a ring, which a new game has not learned yet: tests/lessons.ts; as a bolt it casts)
events = play(w, 'mana 99; rune 1; rune 2; shape bolt; cast; wait 50');
assert.deepEqual(cast(events), ['steam:bolt']);
// a world with no story has both slots from the start
assert.equal(runeSlots(newWorld()), MAX_RUNES);

// every spell in the table can be cast from its runes
w = newWorld();
play(w, 'xp 999; wait 1');
for (const s of SPELLS) {
  const keys = s.runes.map(r => `rune ${RUNES.findIndex(x => x.id === r) + 1}`).join('; ');
  assert.deepEqual(cast(play(w, `mana 100; ${keys}; cast; wait ${s.castSteps}`)), [s.id]);
  play(w, 'wait 60');
}
assert.deepEqual([...w.spells.known].sort(), SPELLS.map(s => s.id).sort());
assert.equal(w.spells.shots.length, 0);

// a gust shoves a monster away from the mage and does not move a villager
w = newWorld();
w.monsters.calm = true; // the monsters stand still for this: it is about the shove alone
play(w, 'xp 999; monster bramble-imp 45.5 6.8; wait 1');
const imp = must(stateIn(w, 'town').actors.find(a => a.row === 'bramble-imp'), "stateIn(w, 'town').actors.find(a => a.row === 'bramble-imp')");
w.mage.x = imp.x - 30; w.mage.y = imp.y;
const impX = imp.x;
events = play(w, 'face e; rune 4; cast; wait 30');
const pushed = eventsOf(events, 'actor-pushed');
assert.deepEqual(pushed.map(e => e.actor), [imp.id]);
// (being hit also knocks it back a little, which is the monsters' own rule: the shove itself is what the spell says)
assert.ok(imp.x > impX && must(pushed[0], 'pushed[0]').dx > 0 && must(pushed[0], 'pushed[0]').dx <= 28 + 1e-9 && imp.y === must(pushed[0], 'pushed[0]').y, 'pushed east, no further than the spell says');
assert.ok(canStand(town, imp.x, imp.y, imp.feet, actorsHere(w), imp));
const maren = must(stateIn(w, 'town').actors.find(a => a.id === 'maren'), "stateIn(w, 'town').actors.find(a => a.id === 'maren')");
w.mage.x = maren.x - 30; w.mage.y = maren.y;
const marenX = maren.x;
events = play(w, 'mana 100; cast; wait 30');
assert.ok(eventsOf(events, 'effect-landed').some(e => e.target.kind === 'actor' && e.target.id === 'maren'));
assert.equal(maren.x, marenX);
// something solid stops a shove: an imp against the well goes nowhere
const well = must(town.props.find(t => t.id === 'well'), "town.props.find(t => t.id === 'well')");
imp.x = well.x - must(well.solid, 'well.solid').halfW - imp.feet.halfW; imp.y = well.y - 2;
w.mage.x = imp.x - 30; w.mage.y = imp.y;
play(w, 'mana 100; face e; cast; wait 30');
assert.equal(imp.x, well.x - must(well.solid, 'well.solid').halfW - imp.feet.halfW);

// mana comes back by itself, a point every MANA_REGEN_STEPS, and stops at a full bar (food and potions restore it faster: tests/tower.ts)
w = newWorld();
play(w, `mana 40; wait ${MANA_REGEN_STEPS - 1}`);
assert.equal(w.mage.mana, 40);
play(w, 'wait 1');
assert.equal(w.mage.mana, 41);
play(w, `wait ${MANA_REGEN_STEPS * 9}`);
assert.equal(w.mage.mana, 50);
play(w, `mana 99; wait ${MANA_REGEN_STEPS * 5}`);
assert.equal(w.mage.mana, w.mage.maxMana, 'never past the top');
// not while he casts: the steps of a cast count for nothing
w = newWorld();
play(w, 'mana 40; rune 1; cast');
const castFor = spellRow('fireball').castSteps;
play(w, `wait ${castFor}`);
assert.equal(w.mage.mana, 40 - spellRow('fireball').mana, 'a cast longer than a point takes earns none');
assert.ok(castFor > MANA_REGEN_STEPS);
// nor while he lies knocked out
w = newWorld();
w.mage.hp = 0;
play(w, `mana 10; wait ${MANA_REGEN_STEPS * 3}`);
assert.ok(w.mage.mana === 10 || w.mage.hp > 0, 'a mage who is down gets nothing back until he is up');

// a spell is its runes and a shape, pressed in any order (7 8 9 on the keyboard). No shape is the runes' own
w = newWorld();
let shaped = play(w, 'rune 1; shape ring; cast');
assert.deepEqual(eventsOf(shaped, 'shape-pressed').map(e => e.shape), ['ring']);
assert.deepEqual(eventsOf(shaped, 'cast-start').map(e => e.spell), ['fireball:ring']);
assert.equal(w.mage.mana, w.mage.maxMana - spellRow('fireball:ring').mana);
assert.deepEqual(eventsOf(play(w, 'wait 60'), 'spell-cast').map(e => e.spell), ['fireball:ring'], 'Fire Ring goes off');
w = newWorld();
shaped = play(w, 'shape spray; rune 1; cast');
assert.deepEqual(eventsOf(shaped, 'cast-start').map(e => e.spell), ['fireball:spray'], 'the shape can come first');
w = newWorld();
shaped = play(w, 'shape spray; shape bolt; rune 2; cast');
assert.deepEqual(eventsOf(shaped, 'cast-start').map(e => e.spell), ['sprinkle:bolt'], 'a second shape replaces the first');
w = newWorld();
shaped = play(w, 'rune 1; shape bolt; cast');
assert.deepEqual(eventsOf(shaped, 'cast-start').map(e => e.spell), ['fireball'], 'its own shape is the named spell');
// after a cast the parts stay loaded, so cast repeats it. A shape then keeps the runes, and the next rune starts a new spell
w = newWorld();
play(w, 'rune 2; shape ring; cast; wait 60');
assert.deepEqual(eventsOf(play(w, 'cast'), 'cast-start').map(e => e.spell), ['sprinkle:ring'], 'cast repeats it');
play(w, 'wait 60; shape bolt');
assert.deepEqual([w.spells.combo, w.spells.shape], [['water'], 'bolt'], 'a shape after a cast keeps the runes');
assert.deepEqual(eventsOf(play(w, 'cast'), 'cast-start').map(e => e.spell), ['sprinkle:bolt'], 'and cast sends them in it');
play(w, 'wait 60; shape spray; rune 1');
assert.deepEqual([w.spells.combo, w.spells.shape], [['fire'], 'spray'], 'a rune after that starts afresh, in the shape pressed since the cast');
play(w, 'clear; shape bolt');
assert.deepEqual(eventsOf(play(w, 'cast'), 'spell-fizzled').map(e => e.reason), ['empty'], 'a shape alone is no spell');
play(w, 'rune 1; cast; wait 60; rune 2');
assert.deepEqual([w.spells.combo, w.spells.shape], [['water'], null], 'a rune after a cast starts afresh too');
// a shape pressed with cast in one step (a flick of the touch cast button) reshapes what is loaded, cast already or not
w = newWorld();
assert.deepEqual(eventsOf(play(w, 'rune 2; cast bolt'), 'cast-start').map(e => e.spell), ['sprinkle:bolt']);
assert.deepEqual(eventsOf(play(w, 'wait 60; cast ring'), 'cast-start').map(e => e.spell), ['sprinkle:ring'], 'a spell cast already, cast again in another shape');
assert.deepEqual([w.spells.combo, w.spells.shape], [['water'], 'ring']);
w.spells.shapes = ['bolt', 'spray', 'ring'];
const refused = play(w, 'wait 60; shape wall');
assert.deepEqual(eventsOf(refused, 'shape-refused').map(e => e.shape), ['wall']);
assert.deepEqual([w.spells.combo, w.spells.shape], [['water'], 'ring'], 'a shape not learned leaves what is loaded');
// a full combination starts over with the next rune and keeps its shape; clear drops both
w = newWorld();
play(w, 'shape ring; rune 1; rune 2; rune 3');
assert.deepEqual([w.spells.combo, w.spells.shape], [['earth'], 'ring']);
assert.deepEqual(eventsOf(play(w, 'clear'), 'combo-cleared').length, 1);
assert.deepEqual([w.spells.combo, w.spells.shape], [[], null]);
play(w, 'shape ring');
assert.equal(eventsOf(play(w, 'clear'), 'combo-cleared').length, 1, 'clear drops a shape pressed alone');

console.log('runes ok');

// what the screen says about it stays short: a toast is one sentence, and the grimoire lists every spell without
// running off the 384 pixel screen
{
  const { toastFor } = await import('../src/scenes/toasts');
  const { grimoireHeight } = await import('../src/scenes/overlays/grimoire');
  const { H } = await import('../src/engine/gfx');
  const lines = [
    toastFor({ type: 'spell-discovered', spell: 'fireball' }),
    ...(['empty', 'mana', 'unknown'] as const).map(reason => toastFor({ type: 'spell-fizzled', actor: 'mage', reason, combo: [], x: 0, y: 0 })),
  ];
  assert.equal(lines[0], 'New spell: Fireball.');
  for (const line of lines) assert.ok(line && line.split('. ').length <= 2 && line.length <= 32, `"${line}" is a short toast`);
  assert.ok(grimoireHeight() <= H, 'the grimoire fits the screen');
}
