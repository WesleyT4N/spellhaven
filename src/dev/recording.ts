// Recordings: a stretch of play kept as where it started and what was asked for on each step after. The rules
// use no clock and no dice but the World's own, so the same start and the same intents always give the same game,
// and a recording replays to the very same World, event for event, on the build that made it. The bot's whole
// first week (over 100,000 steps) packs to about 14 KB.
//
// Three things use them: the dev build keeps the last minutes of every game (Flight) to watch again, take over
// from or copy out as a code (replayScene.ts); `npm run replay` plays a code from a terminal; and `npm run same`
// plays recordings on two versions of the rules side by side.
//
// Something other than a step that changes the World (a cheat, a dev script's edit) is not in a recording, so a
// flight starts afresh after one. Pure: it runs in Node.
import type { GameEvent } from '../game/events';
import { STEP_HZ } from '../game/clock';
import { IDLE, type Intent } from '../game/intent';
import { loadSave, saveText } from '../game/save';
import { stepWorld, type World } from '../game/world';
import { isList, isRecord } from '../guards';
import { must } from '../must';
import { packed, unpacked } from './codes';

/** What an intent asks for beyond standing still: only the fields that differ from IDLE. */
export type Asked = Partial<Intent>;

export interface Recording {
  /** The World it starts from, as save text (game/save.ts). */
  start: string;
  /** What was asked for, in order: how many steps running, and what on each of them. */
  runs: Array<[steps: number, asked: Asked]>;
}

/** An intent without what it leaves at rest. */
export function askedOf(intent: Intent): Asked {
  const rest = new Map<string, unknown>(Object.entries(IDLE));
  return Object.fromEntries(Object.entries(intent).filter(([key, value]) => value !== undefined && value !== rest.get(key)));
}

/** Two intents that ask for the same. Checked on every step of play, so it makes nothing. */
function alike(a: Intent, b: Intent): boolean {
  for (const key in a) if (Reflect.get(a, key) !== Reflect.get(b, key)) return false;
  for (const key in b) if (Reflect.get(a, key) !== Reflect.get(b, key)) return false;
  return true;
}

/** Writes a recording down as the game is played: made on the World it starts from, then told each step's intent just before the World takes it. */
export class Recorder {
  readonly start: string;
  private readonly runs: Array<[number, Asked]> = [];
  private last: Intent | null = null;
  /** How many steps it holds. */
  steps = 0;

  constructor(world: World) { this.start = saveText(world); }

  step(intent: Intent): void {
    this.steps++;
    const run = this.runs.at(-1);
    if (run && this.last && alike(this.last, intent)) { run[0]++; return; }
    this.runs.push([1, askedOf(intent)]);
    this.last = intent;
  }

  /** What has been written so far, as a recording of its own. */
  taken(): Recording { return { start: this.start, runs: this.runs.map(([n, asked]) => [n, asked]) }; }
}

/** How many steps a recording is long. */
export const stepsIn = (recording: Recording): number => recording.runs.reduce((sum, [n]) => sum + n, 0);

/** A recording's intents, one for each step. */
export function* intentsOf(recording: Recording): Generator<Intent> {
  for (const [n, asked] of recording.runs) { const intent = { ...IDLE, ...asked }; for (let i = 0; i < n; i++) yield intent; }
}

const worldOf = (save: string): World => must(loadSave(save), 'the World a recording starts from');

/** Play a recording from its start. Gives the World it ends in; `watch` is told each step's events. */
export function replay(recording: Recording, watch?: (events: GameEvent[], world: World) => void): World {
  const world = worldOf(recording.start);
  for (const intent of intentsOf(recording)) { const events = stepWorld(world, intent); watch?.(events, world); }
  return world;
}

// --- the last minutes of a game -----------------------------------------------------------------------------

/** A World on the way through a recording: after how many steps, and the World then, as save text. */
export interface Mark { at: number; save: string }

/** A flight is written in legs of this many steps, and keeps this many: the last three minutes and a little more. */
export const LEG_STEPS = 20 * STEP_HZ, LEGS = 10;

/** Records a game that goes on for as long as it likes, keeping only its last few minutes: the oldest leg goes as a new one starts. */
export class Flight {
  private legs: Recorder[] = [];

  /** Told each step's intent just before the World takes it. */
  step(world: World, intent: Intent): void {
    let leg = this.legs.at(-1);
    if (!leg || leg.steps >= LEG_STEPS) {
      this.legs.push(leg = new Recorder(world));
      if (this.legs.length > LEGS) this.legs.shift();
    }
    leg.step(intent);
  }

  /** The World was changed by hand: what came before no longer leads to it. */
  cut(): void { this.legs = []; }

  /** What is kept, as one recording, and the World at the start of each leg. Null before the first step. */
  taken(): { recording: Recording; marks: Mark[] } | null {
    const first = this.legs[0];
    if (!first) return null;
    const marks: Mark[] = [];
    let at = 0;
    for (const leg of this.legs) { marks.push({ at, save: leg.start }); at += leg.steps; }
    return { recording: { start: first.start, runs: this.legs.flatMap(leg => leg.taken().runs) }, marks };
  }
}

// --- a recording as something to watch ----------------------------------------------------------------------

/** How many steps apart a film keeps the World, so that going back plays no more than this many again. */
export const MARK_EVERY = 10 * STEP_HZ;

/** A recording that can be played from anywhere in it: each step's intent, and the World after any number of steps. */
export class Film {
  private readonly intents: Intent[];
  private readonly marks: Mark[];

  constructor(recording: Recording, marks: readonly Mark[] = []) {
    this.intents = [...intentsOf(recording)];
    this.marks = marks.length ? [...marks] : [{ at: 0, save: recording.start }];
  }

  get length(): number { return this.intents.length; }
  /** What was asked for on the step after `at` steps. Undefined at the end. */
  intentAt(at: number): Intent | undefined { return this.intents[at]; }

  /** The World after `at` steps, as a copy of its own. */
  worldAt(at: number): World {
    const to = Math.max(0, Math.min(at, this.length));
    const from = must(this.marks.filter(m => m.at <= to).at(-1), 'the film\'s first mark');
    const world = worldOf(from.save);
    for (let n = from.at; n < to; n++) {
      this.pass(n, world);
      stepWorld(world, must(this.intents[n], 'an intent of the film'));
    }
    return world;
  }

  /** The World stands `at` steps in: keep it if there is none kept near before it. */
  pass(at: number, world: World): void {
    if (at % MARK_EVERY !== 0) return;
    const after = this.marks.findIndex(m => m.at >= at);
    if (this.marks[after]?.at === at) return;
    this.marks.splice(after < 0 ? this.marks.length : after, 0, { at, save: saveText(world) });
  }
}

// --- a recording as a code ----------------------------------------------------------------------------------

/** What a recording's code starts with: the game, and the code's own version. */
const MARK = 'SPELLHAVEN-REPLAY-1:';

export interface Tape {
  /** The commit the build that recorded it was made from (build.ts). */
  build: string;
  recording: Recording;
  /** The mark of the World it ended in (`markOf`): a replay that ends in another is not the game that was played. */
  end: string;
}

/** A short mark of a World: the same for the same World, and as good as never the same for another (FNV-1a over its save text). */
export function markOf(world: World): string {
  const text = saveText(world);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

export const tapeCode = (tape: Tape): Promise<string> => packed(MARK, JSON.stringify(tape));

const isRun = (v: unknown): v is [number, Asked] => isList(v) && v.length === 2 && Number.isInteger(v[0]) && Number(v[0]) > 0 && isRecord(v[1]);

/** The tape a code holds, or null: for text that is not a code, a damaged one, or a start this build cannot read. */
export async function tapeFromCode(code: string): Promise<Tape | null> {
  const text = await unpacked(MARK, code);
  if (text === null) return null;
  try {
    const data: unknown = JSON.parse(text);
    if (!isRecord(data) || typeof data.build !== 'string' || typeof data.end !== 'string' || !isRecord(data.recording)) return null;
    const { start, runs } = data.recording;
    if (typeof start !== 'string' || !isList(runs) || !runs.every(isRun) || !loadSave(start)) return null;
    return { build: data.build, recording: { start, runs }, end: data.end };
  } catch { return null; }
}
