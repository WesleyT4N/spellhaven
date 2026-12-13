// The rune rules: presses build a combination, cast looks it up, and what the mage learns is kept. Also the
// push that wind spells land, and the mana every cast spends.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { canStand } from '../src/game/area';
import { town } from '../src/game/areas/town';
import { RUNES } from '../src/game/data/runes';
import { SPELLS, spellFor, spellRow } from '../src/game/data/spells';
import { eventsOf, type GameEvent } from '../src/game/events';
import { unlocked } from '../src/game/progress';
import { DISCOVERY_XP, FIZZLE_MANA, giveHint, MANA_TRICKLE_STEPS } from '../src/game/runes';
import { actorsHere, newWorld } from '../src/game/world';

const types = (events: GameEvent[]): string[] => events.map(e => e.type);
const cast = (events: GameEvent[]): string[] => eventsOf(events, 'spell-cast').map(e => e.spell);

// a new mage has pressed nothing, knows no spells, and has three runes: wind is locked
let w = newWorld();
assert.deepEqual(w.spells, { combo: [], spent: false, known: [], hinted: [], saved: [], shots: [] });
assert.deepEqual(RUNES.map(r => r.id), ['fire', 'water', 'earth', 'wind']);
assert.deepEqual(play(w, 'rune 4'), [{ type: 'rune-locked', rune: 'wind' }]);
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
  const plain = spellFor([rune.id])!, great = spellFor([rune.id, rune.id])!;
  assert.ok(great && great.id !== plain.id, `${rune.id} twice is a spell of its own`);
  assert.equal(great.shape.kind, plain.shape.kind);
  assert.equal(great.effects[0].tag, plain.effects[0].tag);
  assert.ok(great.mana > plain.mana, `${great.id} costs more`);
  // and it has effect art of its own, not its plain spell's
  const sheets = (s: typeof plain): string[] => [...(s.fx.cast?.sheets ?? []), s.fx.shot ?? '', s.fx.burst ?? ''].filter(Boolean);
  assert.ok(sheets(great).length > 0 && sheets(great).every(name => !sheets(plain).includes(name)), `${great.id} has its own effects`);
  const reach = (s: typeof plain): number => s.shape.kind === 'shot' ? s.shape.range : s.shape.radius;
  assert.ok(reach(great) > reach(plain) && (great.effects[0].damage ?? 0) >= (plain.effects[0].damage ?? 0) && (great.effects[0].push ?? 0) >= (plain.effects[0].push ?? 0));
}
w = newWorld();
events = play(w, 'rune 1; rune 1; cast');
assert.equal(w.mage.mana, w.mage.maxMana - spellRow('great-fireball').mana);
assert.deepEqual(eventsOf(play(w, 'wait 60'), 'spell-cast').map(e => e.spell), ['great-fireball']);

// a combination that means nothing fizzles: a little mana is lost and the runes are cleared. Every combination
// means something today, so one row is taken out of the table for this check
const goneAt = SPELLS.findIndex(s => s.id === 'great-fireball'), gone = SPELLS.splice(goneAt, 1)[0];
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

// wind unlocks at its XP total, however the XP was earned, and only once
const wind = RUNES.find(r => r.id === 'wind')!;
w = newWorld();
events = play(w, `xp ${wind.unlockXp! - 1}; wait 1; rune 4`);
assert.deepEqual(types(events), ['rune-locked']);
events = play(w, 'xp 1; wait 2; rune 4; cast; wait 30');
assert.deepEqual(eventsOf(events, 'rune-unlocked'), [{ type: 'rune-unlocked', rune: 'wind' }]);
assert.ok(unlocked(w, 'rune-wind'));
assert.deepEqual(cast(events), ['gust']);
// discovering every spell the first three runes make is enough XP on its own
const three = SPELLS.filter(s => !s.runes.includes('wind'));
assert.ok(three.length * DISCOVERY_XP >= wind.unlockXp!, 'wind can be reached by experimenting alone');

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
play(w, 'xp 999; wait 1');
const imp = w.areas.town.actors.find(a => a.row === 'bramble-imp')!;
w.mage.x = imp.x - 30; w.mage.y = imp.y;
const impX = imp.x;
events = play(w, 'face e; rune 4; cast; wait 30');
const pushed = eventsOf(events, 'actor-pushed');
assert.deepEqual(pushed.map(e => e.actor), [imp.id]);
// (being hit also knocks it back a little, which is the monsters' own rule: the shove itself is what the spell says)
assert.ok(imp.x > impX && pushed[0].dx > 0 && pushed[0].dx <= 28 + 1e-9 && imp.y === pushed[0].y, 'pushed east, no further than the spell says');
assert.ok(canStand(town, imp.x, imp.y, imp.feet, actorsHere(w), imp));
const maren = w.areas.town.actors.find(a => a.id === 'maren')!;
w.mage.x = maren.x - 30; w.mage.y = maren.y;
const marenX = maren.x;
events = play(w, 'mana 100; cast; wait 30');
assert.ok(eventsOf(events, 'effect-landed').some(e => e.target.kind === 'actor' && e.target.id === 'maren'));
assert.equal(maren.x, marenX);
// something solid stops a shove: an imp against the well goes nowhere
const well = town.props.find(t => t.id === 'well')!;
imp.x = well.x - well.solid!.halfW - imp.feet.halfW; imp.y = well.y - 2;
w.mage.x = imp.x - 30; w.mage.y = imp.y;
play(w, 'mana 100; face e; cast; wait 30');
assert.equal(imp.x, well.x - well.solid!.halfW - imp.feet.halfW);

// the saved combination. With nothing kept, asking for it says so and casts nothing; nothing loaded, nothing to keep
w = newWorld();
assert.deepEqual(play(w, 'saved'), [{ type: 'combo-missing', reason: 'nothing-saved' }]);
assert.deepEqual(play(w, 'save'), [{ type: 'combo-missing', reason: 'nothing-loaded' }]);
assert.deepEqual(w.spells.saved, []);
// keeping a combination leaves it loaded, and it can be kept before or after it is cast
assert.deepEqual(types(play(w, 'rune 1; rune 2; save')), ['rune-pressed', 'rune-pressed', 'combo-saved']);
assert.deepEqual([w.spells.saved, w.spells.combo, w.spells.spent], [['fire', 'water'], ['fire', 'water'], false]);
// one press loads it over whatever was half pressed and casts it in the same step
const steam = spellFor(['fire', 'water'])!;
events = play(w, 'rune 3; saved');
assert.deepEqual(types(events), ['rune-pressed', 'combo-recalled', 'cast-start']);
assert.equal(eventsOf(events, 'cast-start')[0].spell, steam.id);
assert.deepEqual([w.spells.combo, w.spells.spent, w.mage.mana], [['fire', 'water'], true, 100 - steam.mana]);
assert.deepEqual(cast(play(w, `wait ${steam.castSteps}`)), [steam.id]);
// it is pressed again and again without touching a rune, and a new save replaces it
assert.deepEqual(cast(play(w, `saved; wait ${steam.castSteps}`)), [steam.id]);
play(w, 'rune 3; save');
assert.deepEqual(w.spells.saved, ['earth']);
assert.deepEqual(cast(play(w, `mana 100; saved; wait 60`)), [spellFor(['earth'])!.id]);
// pressed mid-dodge it waits for the dodge to end, as cast does; without the mana it fizzles and stays kept
events = play(w, 'mana 100; dodge; wait 3; saved; wait 60');
assert.deepEqual(cast(events), [spellFor(['earth'])!.id]);
assert.equal(eventsOf(play(w, 'mana 0; saved'), 'spell-fizzled')[0].reason, 'mana');
assert.deepEqual(w.spells.saved, ['earth']);
// and it is part of the World, so a save file keeps it
assert.deepEqual((JSON.parse(JSON.stringify(w)) as typeof w).spells.saved, ['earth']);

// mana trickles back, one point at a time, and stops at the top of the bar
w = newWorld();
play(w, `mana 98; wait ${MANA_TRICKLE_STEPS * 2}`);
assert.equal(w.mage.mana, 100);
play(w, `wait ${MANA_TRICKLE_STEPS * 2}`);
assert.equal(w.mage.mana, 100);

console.log('runes ok');
