// The casting lessons: which jobs teach what, the boulder, Old Fen's targets (a bolt for the straw one, one spray for all
// three dummies), the button pointed out next, a new shape pointed out until it is cast, and saves from before them.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { nextPress } from '../src/features/primer/rules/coach';
import { boulderHits, FOR_GOOD, practiceOut } from '../src/features/primer/rules/reading';
import { TARGETS, UP_AFTER } from '../src/features/primer/rules/tables';
import { WALKER_FEET } from '../src/game/actors';
import { canStand, type Area } from '../src/game/area';
import { areaOf } from '../src/game/areas';
import { BOULDER, TARGET_SPRAY } from '../src/game/data/requestProps';
import { requestRow } from '../src/game/data/requests';
import { RUNES } from '../src/game/data/runes';
import { INTRO, LESSONS } from '../src/game/data/story';
import { VILLAGERS, villagerRow } from '../src/game/data/villagers';
import { eventsOf, type GameEvent } from '../src/game/events';
import { areaIn } from '../src/game/here';
import { leaves } from '../src/game/goals';
import { questsLeft } from '../src/game/requests';
import { loadSave, saveText } from '../src/game/save';
import { newGame, newWorld, WORLD_VERSION, type World } from '../src/game/world';
import { must } from '../src/must';
import { obj, parseObj } from './helpers/json';

const DOWN = 'rune 4; shape bolt; cast; wait 60', SPRAY = 'rune 4; shape spray; cast; wait 60';
/** West of the straw target facing it with a clear way; and south of the middle dummy facing them all. */
const AT_STRAW = 'tp 27.8 18.2; face e', AT_DUMMIES = 'tp 26.9 22.7; face n';
const types = (events: GameEvent[]): string[] => events.map(e => e.type).filter(t => t.startsWith('target') || t.startsWith('boulder'));
const targets = (w: World): string[] => areaIn(w, 'town').props.filter(p => p.id.startsWith('target-')).map(p => p.sprite);
/** A guided game past its arrival, at the lesson named. */
const lesson = (beat: string, day = 1): World => { const w = newGame(3); w.story.walkIn = 0; w.story.named = true; w.story.lead = null; play(w, `calm; ${day > 1 ? `day ${day - 1}; ` : ''}wait 1; area town; clock 10:00; lesson ${beat}; mana 100; hold staff; clear`); return w; };

// ---- the table: the first day has one job for each element, each asked by somebody else, and the second day one for the shapes
{
  const first = LESSONS.filter(l => INTRO.some(b => b.id === l.beat));
  const tags = first.map(l => { const g = leaves(must(requestRow(l.request), l.request).goal)[0]; return g?.kind === 'tag' ? g.tag : ''; });
  assert.deepEqual([...tags].sort(), RUNES.map(r => r.tag).sort(), 'every element is used once on the first day');
  assert.equal(new Set(first.map(l => l.villager)).size, first.length);
  for (const l of LESSONS) {
    const row = must(requestRow(l.request), l.request);
    assert.deepEqual([row.from, row.source, row.day], [l.villager, 'talk', first.includes(l) ? 1 : 2], `${l.request}: asked in person, on its day`);
  }
}

/** Every villager can still walk his day's round. */
function walkable(town: Area, past: string): void {
  for (const v of VILLAGERS) v.route.forEach((b, i) => {
    const a = v.route[i - 1];
    for (let t = 0; a && t <= 1; t += 0.02) assert.ok(canStand(town, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, { halfW: 9, halfD: 4 }), `${v.id} walks past ${past}`);
  });
}

// ---- the boulder: it stands in nobody's way, takes two earth spells and nothing else, and is gone for good
{
  const w = lesson('boulder'), at = 'tp 37.6 13.4; face n';
  const town = areaIn(w, 'town'), stone = must(town.props.find(p => p.id === BOULDER), 'the boulder');
  walkable(town, 'the boulder');
  assert.ok(canStand(areaOf('town'), stone.x, stone.y, WALKER_FEET), 'the ground under it is open');
  assert.deepEqual(types(play(w, `${at}; rune 1; cast; wait 80; clear; rune 2; cast; wait 80; clear`)), [], 'fire and water do nothing to it');
  assert.deepEqual(types(play(w, `${at}; rune 3; cast; wait 80`)), ['boulder-cracked']);
  assert.deepEqual([boulderHits(w), areaIn(w, 'town').props.find(p => p.id === BOULDER)?.sprite], [1, 'props/boulder-cracked.png'], 'it shows');
  const broke = play(w, `${at}; rune 3; cast; wait 80`);
  assert.deepEqual(types(broke), ['boulder-broken']);
  assert.ok(eventsOf(broke, 'request-done').some(e => e.request === 'isolde-boulder'));
  assert.equal(areaIn(w, 'town').props.find(p => p.id === BOULDER), undefined);
  // left alone, it is gone with the job
  const left = newWorld(2);
  play(left, 'calm; day 3; wait 2');
  assert.equal(boulderHits(left), null);
}

// ---- Old Fen's targets
{
  // they come out as he asks, and not before
  const w = newWorld(4);
  play(w, 'calm; day 1; wait 1; area town; clock 10:00');
  assert.deepEqual([practiceOut(w), targets(w).length], [false, 0]);
  const spot = must(must(villagerRow('fen'), 'fen').route[0], 'his spot');
  const talk = `tp ${spot.x / 32} ${spot.y / 32 + 0.75}; face n; interact; wait 2`;
  play(w, `${talk}; ${talk}`);
  assert.deepEqual([practiceOut(w), targets(w).length], [true, TARGETS.length]);
  walkable(areaIn(w, 'town'), 'the targets');
}
{
  const w = lesson('practice', 2);
  // the straw one only shakes under a spray, and falls to a bolt
  assert.deepEqual(types(play(w, `tp 29.8 18.2; face e; ${SPRAY}; clear`)), ['target-shaken']);
  assert.deepEqual(types(play(w, `${AT_STRAW}; ${DOWN}; wait 30; clear`)), ['target-down']);
  assert.deepEqual([w.primer.down[0], questsLeft(w, 'fen-targets')], [FOR_GOOD, [TARGET_SPRAY]]);
  // one dummy at a time springs up again
  const one = play(w, `${AT_DUMMIES}; ${DOWN}; clear`);
  assert.deepEqual(eventsOf(one, 'target-down').map(e => e.back), [true], 'a bolt fells one of them');
  assert.equal(targets(w).filter(s => s === 'props/dummy-down.png').length, 1);
  assert.deepEqual(types(play(w, `wait ${UP_AFTER}`)), ['target-up']);
  assert.equal(targets(w).filter(s => s === 'props/dummy.png').length, 3);
  // one that lies there counts with the two a spray fells
  const all = play(w, `${AT_DUMMIES}; ${DOWN}; clear; ${SPRAY}`);
  assert.equal(eventsOf(all, 'target-down').filter(e => !e.back).length, 3, 'one spray takes all three, and they stay down');
  assert.ok(eventsOf(all, 'request-done').some(e => e.request === 'fen-targets'));
  play(w, `wait ${UP_AFTER + 10}`);
  assert.deepEqual([practiceOut(w), targets(w).filter(s => s === 'props/dummy.png').length], [true, 0], 'they lie there for the rest of the day');
  play(w, 'day 1; wait 2');
  assert.equal(practiceOut(w), false, 'and are cleared away by morning');
}

// ---- the button to press next
{
  const rune = (id: string): number => RUNES.findIndex(r => r.id === id);
  const w = lesson('lantern');
  play(w, 'tp 19 17.4; face n');
  assert.deepEqual(nextPress(w), { on: 'rune', rune: rune('fire') });
  play(w, 'rune 2; wait 1');
  assert.deepEqual(nextPress(w), { on: 'rune', rune: rune('fire') }, 'the wrong rune: still the right one');
  play(w, 'rune 1; wait 1');
  assert.deepEqual(nextPress(w), { on: 'cast', shape: null });
  play(w, 'face s');
  assert.equal(nextPress(w), null, 'turned away, there is nothing to press yet');
  play(w, 'face n; cast; wait 90');
  assert.equal(nextPress(w), null, 'done');
  play(w, 'hold staff; tp 5.4 21.6; face e; hold 2; wait 1');
  assert.ok(nextPress(w)?.on === 'staff' || nextPress(w)?.on === 'rune');
  // a plain world and a fight are never taught in
  w.story.guided = false;
  assert.equal(nextPress(w), null);

  // the practice: any rune, then the shape, then cast
  const p = lesson('practice', 2);
  play(p, AT_STRAW);
  assert.equal(nextPress(p)?.on, 'rune');
  play(p, 'rune 4; wait 1');
  assert.deepEqual(nextPress(p), { on: 'shape', shape: 'bolt', near: true });
  play(p, 'shape bolt; wait 1');
  assert.deepEqual(nextPress(p), { on: 'cast', shape: 'bolt' });
}

// ---- a shape he has just learned is pointed out until he casts it, or the day is over
{
  const w = lesson('practice', 2);
  play(w, 'tp 30 16; learnt ring; wait 1');
  must(w.requests.byId['fen-targets'], 'the practice').status = 'done';
  assert.equal(nextPress(w)?.on, 'rune');
  play(w, 'rune 1; wait 1');
  assert.deepEqual(nextPress(w), { on: 'shape', shape: 'ring', near: true });
  play(w, 'shape ring; cast; wait 90');
  assert.deepEqual([w.primer.fresh, nextPress(w)], [null, null]);
  play(w, 'learnt wall; wait 1');
  assert.ok(w.primer.fresh);
  play(w, 'day 1; wait 1');
  assert.equal(w.primer.fresh, null);
}

// ---- saves: one in the middle of a lesson reads back the same, and an older one goes past the jobs that were never asked
{
  const w = lesson('practice', 2);
  play(w, `${AT_STRAW}; ${DOWN}`);
  assert.deepEqual(loadSave(saveText(w)), w);
  const old = parseObj(saveText(lesson('lantern'))), world = obj(old, 'world'), jobs = obj(obj(world, 'requests'), 'byId');
  delete world.primer;
  for (const id of ['tobin-plots', 'isolde-boulder', 'maren-washing']) delete jobs[id];
  world.version = old.version = 31;
  const back = must(loadSave(JSON.stringify(old)), 'the old save');
  assert.equal(back.version, WORLD_VERSION);
  play(back, 'tp 19 17.4; face n; rune 1; cast; wait 90; tp 20.1 17.1; face n; interact; wait 2');
  assert.equal(back.story.beat, 'ask-maren', 'from the lantern straight to Maren, as it was');
}

console.log('primer ok');
