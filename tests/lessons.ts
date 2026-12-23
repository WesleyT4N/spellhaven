// Learning shapes: a new game knows Bolt and Spray, refuses the other two, Old Fen teaches Ring once he is a friend,
// and the forest's rune stone teaches Wall after fire burns its brambles off. Older saves know every shape.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { TWIN_RUNES } from '../src/game/data/skills';
import { START_SHAPES } from '../src/game/data/spells';
import { eventsOf, type GameEvent } from '../src/game/events';
import { BARE, OVERGROWN, STONE, stoneReady } from '../src/game/lessons';
import { propStage } from '../src/game/requests';
import { shapeKnown } from '../src/game/runes';
import { loadSave, saveText } from '../src/game/save';
import { RING_LESSON_HEARTS } from '../src/game/story';
import { HEART_POINTS } from '../src/game/villagers';
import { useHint } from '../src/game/useHint';
import { newGame, newWorld, WORLD_VERSION } from '../src/game/world';
import { must } from '../src/must';
import { obj, parseObj } from './helpers/json';

// a new game past its walk-in, with the guided story off so nothing holds the mage
const game = (): ReturnType<typeof newGame> => { const g = newGame(); g.story.guided = false; g.story.walkIn = 0; return g; };
const types = (events: GameEvent[]): string[] => events.map(e => e.type);
const learned = (events: GameEvent[]): string[] => eventsOf(events, 'shape-learned').map(e => `${e.shape}:${e.from}`);

/** The way down Magic to the second rune slot. */
const TO_TWIN = ['quick-casting', 'thrift', 'walking-words', 'free-magic', TWIN_RUNES].map(id => `learn ${id}`).join('; ');

// ---- a new game starts with Bolt and Spray; a world made for tests knows every shape
assert.deepEqual(START_SHAPES, ['bolt', 'spray']);
let w = newGame();
assert.deepEqual(w.spells.shapes, ['bolt', 'spray']);
assert.deepEqual(newWorld().spells.shapes, ['bolt', 'spray', 'ring', 'wall']);

// ---- pressing a shape he does not know is refused and leaves the shape as it was
w = game();
play(w, 'calm; wait 1; area town; tp 20 17');
let events = play(w, 'shape ring');
assert.deepEqual(eventsOf(events, 'shape-refused').map(e => e.shape), ['ring']);
assert.equal(w.spells.shape, null);
events = play(w, 'shape spray');
assert.equal(w.spells.shape, 'spray', 'a known shape still takes');
assert.equal(eventsOf(events, 'shape-refused').length, 0);

// ---- a rune whose own spell is a ring (water + earth: Heal) fizzles until he knows Ring, and costs no mana
w = game();
play(w, `calm; wait 1; area town; tp 20 17; xp 500; wait 2; ${TO_TWIN}; mana 99`);
const mana = w.mage.mana;
events = play(w, 'rune 2; rune 3; cast; wait 5');
assert.deepEqual(eventsOf(events, 'spell-fizzled').map(e => e.reason), ['shape']);
assert.equal(eventsOf(events, 'spell-cast').length, 0);
assert.equal(w.mage.mana, mana, 'a refused shape spends nothing');
// the same runes in a shape he knows cast
events = play(w, 'rune 2; rune 3; shape spray; cast; wait 40');
assert.deepEqual(eventsOf(events, 'spell-cast').map(e => e.spell), ['heal:spray']);

// ---- Old Fen teaches Ring once, the first talk after he is a friend
assert.ok(RING_LESSON_HEARTS >= 1);
const FEN = 'tp 25.4 13.8; face n; interact; wait 1';
w = game();
play(w, `calm; wait 1; area town; xp 500; wait 2; ${TO_TWIN}`);
events = play(w, FEN);
assert.ok(eventsOf(events, 'talk').some(e => e.villager === 'fen'), 'he talks');
assert.deepEqual(learned(events), [], 'a stranger teaches nothing');
must(w.villagers.byId.fen, 'fen').friendship = RING_LESSON_HEARTS * HEART_POINTS;
events = play(w, 'wait 60; ' + FEN);
assert.deepEqual(learned(events), ['ring:fen']);
assert.ok(shapeKnown(w, 'ring'));
events = play(w, 'wait 60; ' + FEN);
assert.deepEqual(learned(events), [], 'he teaches it once');
events = play(w, 'mana 99; tp 20 17; rune 2; rune 3; cast; wait 40');
assert.deepEqual(eventsOf(events, 'spell-cast').map(e => e.spell), ['heal'], 'Heal is a ring again');

// ---- the rune stone: overgrown, burned bare by fire, then read for Wall
w = game();
play(w, 'calm; wait 1; area forest; mana 99');
assert.equal(propStage(w, STONE.area, STONE.prop), OVERGROWN);
assert.equal(stoneReady(w), false);
// using it overgrown teaches nothing
events = play(w, 'tp 11.6 10.6; face n; interact; wait 2');
assert.deepEqual(learned(events), []);
// water does nothing to the brambles
events = play(w, 'tp 9.2 9.4; face e; rune 2; cast; wait 60');
assert.equal(eventsOf(events, 'brambles-burned').length, 0);
assert.equal(propStage(w, STONE.area, STONE.prop), OVERGROWN);
// fire burns them off, once
events = play(w, 'mana 99; tp 9.2 9.4; face e; rune 1; cast; wait 60');
assert.deepEqual(types(events).filter(t => t === 'brambles-burned'), ['brambles-burned']);
assert.equal(propStage(w, STONE.area, STONE.prop), BARE);
assert.ok(stoneReady(w));
events = play(w, 'mana 99; tp 9.2 9.4; face e; rune 1; cast; wait 60');
assert.equal(eventsOf(events, 'brambles-burned').length, 0, 'bare stays bare');
// now interact names it and reading it teaches Wall, once
play(w, 'tp 11.6 10.6; face n; wait 1');
assert.equal(useHint(w), 'stone');
events = play(w, 'interact; wait 2');
assert.deepEqual(learned(events), ['wall:stone']);
assert.ok(shapeKnown(w, 'wall'));
assert.equal(stoneReady(w), false);
events = play(w, 'interact; wait 2');
assert.deepEqual(learned(events), [], 'it teaches once');

// ---- saves: what he learned is kept; a save from before shapes were learned knows all four
const kept = loadSave(saveText(w));
assert.ok(kept);
assert.deepEqual(must(kept, 'kept').spells.shapes, ['bolt', 'spray', 'wall']);
assert.equal(propStage(must(kept, 'kept'), STONE.area, STONE.prop), BARE);
const before = parseObj(saveText(newGame()));
before.version = WORLD_VERSION - 1;
const was = obj(before, 'world');
was.version = WORLD_VERSION - 1;
delete obj(was, 'spells').shapes;
const upgraded = must(loadSave(JSON.stringify(before)), 'the older save loads');
assert.deepEqual(upgraded.spells.shapes, ['bolt', 'spray', 'ring', 'wall']);
