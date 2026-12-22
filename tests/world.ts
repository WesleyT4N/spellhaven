// The World as a whole: what a new one holds, interacting, walking between areas, saving, the reward and bag
// rules, the overlay stack and the dev script.
import assert from 'node:assert/strict';
import { asciiMap, describe } from '../src/dev/ascii';
import { COMMANDS, parseScript, play } from '../src/dev/script';
import { newArea } from '../src/game/area';
import { AREAS } from '../src/game/areas';
import { addItem, countItem, newBag, removeItem } from '../src/game/bag';
import { VILLAGERS } from '../src/game/data/villagers';
import { eventsOf, type GameEvent } from '../src/game/events';
import { IDLE } from '../src/game/intent';
import { grant, unlocked } from '../src/game/progress';
import { liveSteps } from '../src/game/hitFeel';
import { loadSave, saveText } from '../src/game/save';
import { CROSS_STEPS } from '../src/game/crossing';
import { newWorld, stepWorld, WORLD_VERSION } from '../src/game/world';
import { actorsHere, stateIn } from '../src/game/here';
import { NO_UI, type UiInput } from '../src/scenes/controls';
import { OverlayStack, type Overlay } from '../src/scenes/overlays/overlay';
import { must } from '../src/must';
import { jsonCopy } from './helpers/json';

// a new world: the mage in town, the five villagers and no monster (the town is safe by day), every actor id unique
let w = newWorld(7);
assert.equal(w.version, WORLD_VERSION);
assert.equal(w.mage.area, 'town');
assert.deepEqual(stateIn(w, 'town').actors.filter(a => a.kind === 'villager').map(a => a.id).sort(), VILLAGERS.map(v => v.id).sort());
assert.equal(stateIn(w, 'town').actors.filter(a => a.kind === 'monster').length, 0);
assert.equal(new Set(actorsHere(w).map(a => a.id)).size, actorsHere(w).length);
assert.deepEqual(Object.keys(w.areas).sort(), Object.keys(AREAS).sort());
assert.deepEqual(stepWorld(w, IDLE), [], 'standing still, nothing happens');
assert.equal(w.step, 1);

// interact reports what is in front of him: the board, a villager, or nothing
w = newWorld();
const board = [{ type: 'interact', target: { kind: 'prop', id: 'board' }, use: 'board' }];
assert.deepEqual(play(w, 'tp 26.7 12.8; face n; interact'), board);
// right beside him it is reached whichever way he faces, and he turns to it; a little further off, only facing it
assert.deepEqual(play(w, 'face s; interact'), board);
assert.equal(w.mage.dir, 'north', 'he turns to what he reached behind him');
assert.deepEqual(play(w, 'tp 26.7 13.1; face s; interact'), []);
assert.equal(w.mage.dir, 'south');
assert.deepEqual(play(w, 'face n; interact'), board);
assert.deepEqual(play(w, 'tp 20.5 12.4; face e; interact')[0], { type: 'interact', target: { kind: 'actor', id: 'maren' }, use: 'villager' });
assert.deepEqual(play(w, 'tp 5 5; interact'), []);

// walking onto an exit moves him to the other area; only the area he is in is stepped, and shots do not follow
const a = newArea('test-a', 12, 8), b = newArea('test-b', 12, 8);
a.start = { x: 100, y: 100 };
a.exits.push({ id: 'east', x0: 352, y0: 0, x1: 384, y1: 256, to: 'test-b', at: { x: 48, y: 120 }, dir: 'east' });
b.exits.push({ id: 'west', x0: 0, y0: 0, x1: 16, y1: 256, to: 'test-a', at: { x: 330, y: 100 }, dir: 'west' });
AREAS['test-a'] = a; AREAS['test-b'] = b;
try {
  w = newWorld();
  w.mage.area = 'test-a'; w.mage.x = 300; w.mage.y = 100;
  // stepping onto the exit starts the crossing: the world stands still for CROSS_STEPS steps, and only then is he through
  let events = play(w, 'face e; rune 1; cast; wait 36');
  while (w.crossing === 0) events = stepWorld(w, { ...IDLE, x: 1 });
  assert.deepEqual(eventsOf(events, 'area-leaving'), [{ type: 'area-leaving', from: 'test-a', to: 'test-b', x: w.mage.x, y: w.mage.y }]);
  assert.equal(w.crossing, CROSS_STEPS);
  {
    const held = JSON.stringify({ mage: w.mage, areas: w.areas, time: w.time, spells: w.spells }), live = liveSteps(w);
    for (let i = 1; i < CROSS_STEPS; i++) assert.deepEqual(stepWorld(w, { ...IDLE, x: -1, cast: true, interact: true }), []);
    assert.equal(JSON.stringify({ mage: w.mage, areas: w.areas, time: w.time, spells: w.spells }), held, 'nothing moves on the way through, whatever is pressed');
    assert.equal(liveSteps(w), live, 'the steps of a crossing are frozen ones');
    // a save made on the way through arrives just the same
    const copy = must(loadSave(saveText(w)), 'loadSave(saveText(w))');
    assert.deepEqual(stepWorld(copy, { ...IDLE }), [{ type: 'area-changed', from: 'test-a', to: 'test-b' }]);
    assert.deepEqual([copy.mage.area, copy.crossing], ['test-b', 0]);
  }
  events = stepWorld(w, { ...IDLE });
  assert.deepEqual(eventsOf(events, 'area-changed'), [{ type: 'area-changed', from: 'test-a', to: 'test-b' }]);
  assert.equal(w.crossing, 0);
  play(w, 'walk e 10');
  assert.equal(w.mage.area, 'test-b');
  assert.equal(w.spells.shots.length, 0);
  assert.ok(w.mage.x >= 48 && w.mage.y === 120 && w.mage.dir === 'east');
  events = play(w, 'walk w 90');
  assert.equal(w.mage.area, 'test-a');
  assert.ok(asciiMap(w).includes('@') && asciiMap(w).includes('>'));
} finally {
  delete AREAS['test-a']; delete AREAS['test-b'];
}

// a save is the World as JSON: a loaded copy plays on exactly as the original does, mid-cast and mid-flight
w = newWorld(3);
play(w, 'walk e 40; rune 1; cast; wait 37; walk s 5; cast; wait 10');
assert.ok(w.spells.shots.length === 1 && w.mage.state === 'cast');
const loaded = jsonCopy(w);
const rest = 'wait 40; walk nw 90; rune 3; rune 2; cast; wait 50; rune 1; rune 1; cast; interact';
assert.deepEqual(play(loaded, rest), play(w, rest));
assert.deepEqual(loaded, w);

// rewards: everything earned goes through grant
w = newWorld();
const got: GameEvent[] = [];
grant(w, got, { gold: 12, xp: 5, items: [{ item: 'herb', count: 2 }], unlock: 'rune-wind' });
grant(w, got, { gold: 3, unlock: 'rune-wind' });
assert.deepEqual([w.progress.gold, w.progress.xp, w.progress.unlocks, countItem(w.bag, 'herb')], [15, 5, ['rune-wind'], 2]);
assert.ok(unlocked(w, 'rune-wind') && !unlocked(w, 'brewing'));
assert.equal(got.length, 2);

// the bag stacks, and will not go below nothing
const bag = newBag();
addItem(bag, 'herb', 3);
assert.ok(!removeItem(bag, 'herb', 4) && countItem(bag, 'herb') === 3);
assert.ok(removeItem(bag, 'herb', 3));
assert.deepEqual(bag.items, { staff: 1 }, 'a new bag holds only the staff');

// overlays: the top one gets the input, and closing it uncovers the one below
const log: string[] = [];
const overlay = (name: string): Overlay => ({ update: (ui: UiInput) => { log.push(name); return ui.cancel ? 'close' : undefined; }, draw: () => {} });
const stack = new OverlayStack();
assert.ok(!stack.open);
stack.push(overlay('board')); stack.push(overlay('note'));
stack.update(NO_UI);
stack.update({ ...NO_UI, cancel: true });
stack.update({ ...NO_UI, cancel: true });
assert.deepEqual(log, ['note', 'note', 'board']);
assert.ok(!stack.open);

// the dev script: steps add up, and mistakes are reported
const ops = parseScript('walk ne 10; wait 5\ncast; rune 2; interact; face w; tp 3 4; mana 50; xp 10; hint heal');
assert.equal(ops.reduce((n, op) => n + (op.kind === 'steps' ? op.n : 0), 0), 18);
assert.throws(() => parseScript('jump 3'), /unknown command/);
// the commands are one table: each says what it does, the error for an unknown one lists them all, and a word
// every object answers to (toString) is not a command
for (const [name, c] of Object.entries(COMMANDS)) assert.ok(/^[a-z]+$/.test(name) && c.does.length > 0, `the script command ${name} says what it does`);
assert.throws(() => parseScript('jump 3'), (e: unknown) => e instanceof Error && Object.keys(COMMANDS).every(name => e.message.includes(name)));
assert.throws(() => parseScript('toString'), /unknown command/);
assert.deepEqual(parseScript('cast ring; track').map(op => op.kind === 'steps' && [op.intent.cast, op.intent.shape, op.intent.track]), [[true, 'ring', undefined], [false, undefined, '']]);
assert.throws(() => parseScript('walk sideways 3'), /not a direction/);
assert.throws(() => parseScript('wait soon'), /expected a number/);
assert.throws(() => parseScript('hint nonsense'), /no spell/);
assert.match(describe(newWorld()), /^step 0 \| day 1 6:00 AM \| town \| mage at 704,512/);

console.log('world ok');
