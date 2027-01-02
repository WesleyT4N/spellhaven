// Recordings (src/dev/recording.ts): a game played by the bot and one of random presses replay to the same World and
// events; a flight keeps the last minutes and no more, and starts afresh when the World is changed by hand; a film
// shows the same World however it is reached; and a code comes back as the recording it was made of.
import assert from 'node:assert/strict';
import { Bot } from '../src/dev/bot';
import { DayOver } from '../src/dev/walker';
import { playWeek } from '../src/dev/week';
import { askedOf, Film, Flight, intentsOf, LEG_STEPS, LEGS, markOf, Recorder, replay, stepsIn, tapeCode, tapeFromCode } from '../src/dev/recording';
import { SHAPE_IDS } from '../src/game/data/spells';
import type { GameEvent } from '../src/game/events';
import { IDLE, type Intent } from '../src/game/intent';
import { newRng, randInt } from '../src/game/rng';
import { loadSave, saveText } from '../src/game/save';
import { newGame, newWorld, stepWorld, type World } from '../src/game/world';
import { must } from '../src/must';

// only what differs from standing still is written down
assert.deepEqual(askedOf({ ...IDLE }), {});
assert.deepEqual(askedOf({ ...IDLE, x: -1, cast: true, shape: undefined }), { x: -1, cast: true });
assert.deepEqual(askedOf({ ...IDLE, rune: 0, act: { kind: 'lift' } }), { rune: 0, act: { kind: 'lift' } });

// the bot's first two days, menus' asks and all: the same events on the same steps, and the same World at the end
{
  const world = newGame(5), bot = new Bot(world), recorder = new Recorder(world), was: GameEvent[] = [];
  bot.onIntent = intent => { if (world.time.day > 2) throw new DayOver(); recorder.step(intent); };
  bot.onEvents = events => { was.push(...events); };
  try { playWeek(bot, { lastDay: 2, watch: events => { was.push(...events); } }); } catch (e) { if (!(e instanceof DayOver)) throw e; }
  const taken = recorder.taken(), is: GameEvent[] = [];
  assert.ok(stepsIn(taken) > 10000 && taken.runs.length < stepsIn(taken) / 5, 'the same intent held is one run');
  const again = replay(taken, events => { is.push(...events); });
  assert.equal(saveText(again), saveText(world));
  assert.equal(is.length, was.length);
  assert.deepEqual(is, was);
}

/** Random presses, changing every few steps. */
function presses(seed: number, steps: number): Intent[] {
  const dice = newRng(seed), out: Intent[] = [];
  while (out.length < steps) {
    const held: Intent = { ...IDLE, x: randInt(dice, 3) - 1, y: randInt(dice, 3) - 1 }, what = randInt(dice, 7);
    out.push({ ...held, cast: what === 0, dodge: what === 1, interact: what === 2, rune: what === 3 || what === 4 ? randInt(dice, 4) : null, ...(what === 5 ? { shape: must(SHAPE_IDS[randInt(dice, SHAPE_IDS.length)], 'a shape') } : {}) });
    for (let n = randInt(dice, 30); n > 0; n--) out.push(held);
  }
  return out.slice(0, steps);
}
/** Play intents on a World, telling a flight of each step. */
function fly(world: World, flight: Flight, intents: readonly Intent[]): void {
  for (const intent of intents) { flight.step(world, intent); stepWorld(world, intent); }
}

// a flight: short of its length it holds the whole game, past it only the last legs, and both end where the game is
const world = newWorld(9), flight = new Flight();
assert.equal(flight.taken(), null, 'nothing before the first step');
const first = presses(1, LEG_STEPS * 2 + 77);
fly(world, flight, first);
const short = must(flight.taken(), 'a flight');
assert.equal(stepsIn(short.recording), first.length);
assert.equal(markOf(replay(short.recording)), markOf(world));
assert.deepEqual([...intentsOf(short.recording)].map(askedOf), first.map(askedOf));
fly(world, flight, presses(2, LEG_STEPS * LEGS));
const long = must(flight.taken(), 'a flight');
assert.ok(stepsIn(long.recording) > LEG_STEPS * (LEGS - 1) && stepsIn(long.recording) <= LEG_STEPS * LEGS, `${stepsIn(long.recording)} steps are kept`);
assert.equal(markOf(replay(long.recording)), markOf(world));

// a film shows the same World whether it is played to a point, jumped to on, or gone back to; its Worlds are its own
{
  const film = new Film(long.recording, long.marks), plain = new Film(long.recording), start = must(loadSave(long.recording.start), 'the start');
  assert.equal(film.length, stepsIn(long.recording));
  const shown = new Map<number, string>();
  const stops = [0, 1, 599, 600, 601, 1200, 5000, film.length - 1, film.length];
  for (let at = 0; at <= film.length; at++) {
    if (stops.includes(at)) shown.set(at, markOf(start));
    const intent = film.intentAt(at);
    if (intent) stepWorld(start, intent);
  }
  for (const at of [...stops].reverse()) for (const f of [film, plain]) assert.equal(markOf(f.worldAt(at)), shown.get(at), `after ${at} steps`);
  assert.equal(film.intentAt(film.length), undefined);
  const mine = film.worldAt(600);
  mine.progress.gold += 1000;
  assert.equal(markOf(film.worldAt(600)), shown.get(600), 'a World taken from a film is a copy');
  assert.equal(markOf(film.worldAt(-5)), shown.get(0));
  assert.equal(markOf(film.worldAt(film.length + 5)), shown.get(film.length));
}

// changed by hand: the flight begins again, and still replays
world.progress.gold += 100;
flight.cut();
assert.equal(flight.taken(), null);
fly(world, flight, presses(3, 500));
assert.equal(markOf(replay(must(flight.taken(), 'a flight').recording)), markOf(world));

// a code: small, the same back, also with the line breaks a chat adds; anything else is refused
const tape = { build: 'abc1234', recording: long.recording, end: markOf(world) };
const code = await tapeCode(tape);
assert.match(code, /^SPELLHAVEN-REPLAY-1:[A-Za-z0-9+/=]+$/);
assert.ok(code.length < 16000, `three minutes of play are ${code.length} letters`);
assert.deepEqual(await tapeFromCode(code), tape);
assert.deepEqual(await tapeFromCode(` ${code.slice(0, 50)}\n${code.slice(50)}\n`), tape);
for (const bad of ['', 'hello', code.slice(0, -30), await tapeCode({ ...tape, recording: { start: 'no save', runs: [] } }), await tapeCode({ ...tape, recording: { ...long.recording, runs: [[0, {}]] } })]) {
  assert.equal(await tapeFromCode(bad), null);
}
console.log('recording ok');
