// Does the game still play exactly as it did? Plays the same games on this checkout's rules and on another
// version's, step for step, and stops at the first difference. It is the check for a change that is meant to
// leave the game alone (a file moved, a loop made faster): the tests say the rules are right, this says they are
// the same.
//
//   npm run same                      against the commit this branch left main at
//   npm run same -- --base <ref>      against any commit, branch or tag
//   npm run same -- --quick           one week and no random play
//
// The games: the bot's first week from three seeds (src/dev/week.ts), and random presses from every snapshot
// (src/dev/snapshots.ts), so each area, the mine and a raid are played too. Compared on every step: the events, the
// sounds and the lines at the top of the screen they call for; and the whole World once a second and at the end.
// What is drawn is not compared: for that, take the same `npm run drive` shots on both.
//
// The other version is checked out in a temporary git worktree, which is removed again. A change that raises
// WORLD_VERSION cannot be compared: the older rules refuse the newer save.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Bot } from '../src/dev/bot';
import { makeJumps } from '../src/dev/jumps';
import { intentsOf, Recorder, stepsIn, type Recording } from '../src/dev/recording';
import { makeSnapshots } from '../src/dev/snapshots';
import { playWeek } from '../src/dev/week';
import { SHAPE_IDS } from '../src/game/data/spells';
import type { GameEvent } from '../src/game/events';
import { IDLE, type Intent } from '../src/game/intent';
import { newRng, pick, rand, randInt } from '../src/game/rng';
import { newGame, stepWorld, type World } from '../src/game/world';
import { loadSave } from '../src/game/save';
import { isRecord } from '../src/guards';
import { must } from '../src/must';

/** The parts of a checkout a game is played with. Both versions' Worlds are only ever stepped by their own rules and read as text. */
interface Rules {
  newGame: (seed?: number) => World;
  newWorld: (seed?: number) => World;
  stepWorld: (world: World, intent: Intent) => GameEvent[];
  loadSave: (text: string) => World | null;
  soundsForEvents: (events: readonly GameEvent[]) => string[];
  toastFor: (event: GameEvent) => string | null;
}
const FILES = { newGame: 'src/game/world.ts', newWorld: 'src/game/world.ts', stepWorld: 'src/game/world.ts', loadSave: 'src/game/save.ts', soundsForEvents: 'src/scenes/sound.ts', toastFor: 'src/scenes/toasts.ts' };
const isRules = (parts: Record<string, unknown>): parts is Record<string, unknown> & Rules => Object.keys(FILES).every(name => typeof parts[name] === 'function');

async function rulesOf(root: string): Promise<Rules> {
  const parts: Record<string, unknown> = {};
  for (const [name, file] of Object.entries(FILES)) {
    const module: unknown = await import(pathToFileURL(join(root, file)).href);
    if (isRecord(module)) parts[name] = module[name];
  }
  if (!isRules(parts)) throw new Error(`${root} lacks one of: ${Object.entries(FILES).filter(([name]) => typeof parts[name] !== 'function').map(([name, file]) => `${name} (${file})`).join(', ')}`);
  return parts;
}

// --- the games ----------------------------------------------------------------------------------------------

interface Game { name: string; recording: Recording }

/** A week as the bot plays it. `hands` makes one player a little different from the next (bot.ts). */
function week(seed: number, hands: number, lazy = false): Game {
  const bot = new Bot(newGame(seed), hands), recorder = new Recorder(bot.world);
  bot.onIntent = intent => recorder.step(intent);
  playWeek(bot, { lazy });
  return { name: `the week, seed ${seed}${lazy ? ', a lazy player' : ''}`, recording: recorder.taken() };
}

/** Random play from a World: walking about, mostly with a press at the start of each stretch. */
function wander(name: string, start: string, seed: number, steps: number): Game {
  const world = must(loadSave(start), `the World of ${name}`), recorder = new Recorder(world), dice = newRng(seed);
  const axis = (): number => randInt(dice, 3) - 1;
  const presses: Array<() => Partial<Intent>> = [
    () => ({}), () => ({ cast: true }), () => ({ cast: true }), () => ({ dodge: true }), () => ({ interact: true }), () => ({ interact: true }), () => ({ lock: true }),
    () => ({ rune: randInt(dice, 4) }), () => ({ rune: randInt(dice, 4) }), () => ({ rune: randInt(dice, 4) }), () => ({ shape: pick(dice, SHAPE_IDS) }),
    () => ({ quick: randInt(dice, 2) }), () => ({ cycle: rand(dice) < 0.5 ? 1 : -1 }), () => ({ hold: randInt(dice, 6) }), () => ({ clear: true }), () => ({ act: { kind: 'lift' } }),
  ];
  for (let n = 0; n < steps;) {
    const held: Intent = { ...IDLE, x: axis(), y: axis() }, press = pick(dice, presses)();
    for (let left = 1 + randInt(dice, 45), first = true; left > 0 && n < steps; left--, n++, first = false) {
      const intent = first ? { ...held, ...press } : held;
      recorder.step(intent);
      stepWorld(world, intent);
    }
  }
  return { name, recording: recorder.taken() };
}

function games(quick: boolean): Game[] {
  const weeks = quick ? [week(1, 0)] : [week(1, 0), week(2, 3), week(3, 0, true)];
  if (quick) return weeks;
  const wanders = makeSnapshots(makeJumps()).flatMap(s => [1, 2].map(seed => wander(`random play from ${s.id}, seed ${seed}`, s.save, seed, 60 * 45)));
  return [...weeks, ...wanders];
}

// --- side by side -------------------------------------------------------------------------------------------

/** The first few places two values differ, as `path: was -> is`. */
function differences(was: unknown, is: unknown, path = '', out: string[] = []): string[] {
  if (out.length >= 6 || JSON.stringify(was) === JSON.stringify(is)) return out;
  const wasBag = typeof was === 'object' && was !== null, isBag = typeof is === 'object' && is !== null;
  if (!wasBag || !isBag) { out.push(`${path || 'all of it'}: ${brief(was)} -> ${brief(is)}`); return out; }
  const a = new Map<string, unknown>(Object.entries(was)), b = new Map<string, unknown>(Object.entries(is)), before = out.length;
  for (const key of new Set([...a.keys(), ...b.keys()])) differences(a.get(key), b.get(key), path ? `${path}.${key}` : key, out);
  if (out.length === before) out.push(`${path}: the same fields in another order`);
  return out;
}
const brief = (v: unknown): string => { const text = JSON.stringify(v) ?? 'nothing'; return text.length > 90 ? `${text.slice(0, 90)}...` : text; };

/** How many steps go by between two looks at the whole World. */
const LOOK_EVERY = 60;

interface Parting { step: number; at: string; what: string; lines: string[] }

/** Play one recording on both versions. Null if they never part; else the first step they do, and how. */
function partingOf(recording: Recording, was: Rules, is: Rules, kinds: Set<string>, lookEvery = LOOK_EVERY): Parting | null {
  const a = must(was.loadSave(recording.start), 'the start, on the other version (has WORLD_VERSION gone up?)'), b = must(is.loadSave(recording.start), 'the start');
  let step = 0, looked = 0;
  const parted = (what: string, x: unknown, y: unknown): Parting => ({ step, at: `day ${b.time.day}, ${Math.floor(b.time.minutes / 60)}:${String(Math.floor(b.time.minutes % 60)).padStart(2, '0')}, ${b.mage.area}`, what, lines: differences(x, y) });
  /** The Worlds differ now and did not at the last look: play it again, looking after every step, to find where it began. */
  const worlds = (): Parting | null => {
    if (JSON.stringify(a) === JSON.stringify(b)) { looked = step; return null; }
    return lookEvery === 1 ? parted('the World', a, b) : partingOf(recording, was, is, kinds, 1) ?? parted('the World', a, b);
  };
  const start = worlds();
  if (start) return start;
  for (const intent of intentsOf(recording)) {
    step++;
    const x = was.stepWorld(a, intent), y = is.stepWorld(b, intent);
    if (x.length || y.length) {
      if (JSON.stringify(x) !== JSON.stringify(y)) return parted('the events', x, y);
      const heard = [was.soundsForEvents(x), is.soundsForEvents(y)], read = [x.map(was.toastFor), y.map(is.toastFor)];
      if (JSON.stringify(heard[0]) !== JSON.stringify(heard[1])) return parted(`the sounds of ${x.map(e => e.type).join(', ')}`, heard[0], heard[1]);
      if (JSON.stringify(read[0]) !== JSON.stringify(read[1])) return parted(`the lines on screen for ${x.map(e => e.type).join(', ')}`, read[0], read[1]);
      for (const e of y) kinds.add(e.type);
    }
    if (step - looked >= lookEvery) { const found = worlds(); if (found) return found; }
  }
  return worlds();
}

// --- the run ------------------------------------------------------------------------------------------------

const args = process.argv.slice(2), root = resolve(import.meta.dirname, '..');
const quick = args.includes('--quick'), named = args.includes('--base') ? args[args.indexOf('--base') + 1] : undefined;
const git = (...words: string[]): string => execFileSync('git', words, { cwd: root, encoding: 'utf8' }).trim();
const sha = named === undefined ? git('merge-base', 'HEAD', 'origin/main') : git('rev-parse', '--verify', `${named}^{commit}`);
console.log(`comparing with ${git('log', '-1', '--format=%h %s', sha)}`);

const began = Date.now(), other = join(mkdtempSync(join(tmpdir(), 'spellhaven-same-')), 'was');
let failed = false;
try {
  git('worktree', 'add', '--quiet', '--detach', other, sha);
  symlinkSync(join(root, 'node_modules'), join(other, 'node_modules'));
  const was = await rulesOf(other), is = await rulesOf(root), kinds = new Set<string>();
  for (const [name, a, b] of [['a new game', was.newGame(1), is.newGame(1)], ['a plain world', was.newWorld(1), is.newWorld(1)]] as const) {
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    failed = true;
    console.log(`DIFFERENT ${name} starts apart:\n${differences(a, b).map(l => `    ${l}`).join('\n')}`);
  }
  let steps = 0;
  for (const game of failed ? [] : games(quick)) {
    const parting = partingOf(game.recording, was, is, kinds);
    steps += stepsIn(game.recording);
    if (!parting) { console.log(`same  ${game.name} (${stepsIn(game.recording)} steps)`); continue; }
    failed = true;
    console.log(`DIFFERENT ${game.name}: ${parting.what}, at step ${parting.step} (${parting.at})\n${parting.lines.map(l => `    ${l}`).join('\n')}`);
  }
  if (!failed) console.log(`\nthe same game: ${steps} steps, ${kinds.size} kinds of event, in ${((Date.now() - began) / 1000).toFixed(0)} s`);
} finally {
  git('worktree', 'remove', '--force', other);
  rmSync(resolve(other, '..'), { recursive: true, force: true });
}
if (failed) process.exitCode = 1;
