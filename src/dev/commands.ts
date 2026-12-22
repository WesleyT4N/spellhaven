// What a command of the dev script is (script.ts has the language and most of its commands; a feature's own are in its
// dev.ts). Pure: it runs in Node.
import type { Intent } from '../game/intent';
import type { World } from '../game/world';

/** A command as written: the first three words after its name, every word of it (the name is `words[0]`), and the whole of it for error messages. */
export interface Said { a: string | undefined; b: string | undefined; c: string | undefined; words: readonly string[]; line: string }
/** What a command adds to the script. */
export interface Out {
  /** Hold an intent for n steps. */
  steps(n: number, intent: Intent): void;
  /** One step with these keys down. */
  press(intent: Partial<Intent>): void;
  /** Write to the World between steps. */
  edit(run: (world: World) => void): void;
}
export interface Command {
  /** The words it takes after its name. */
  takes: string;
  does: string;
  run(said: Said, out: Out): void;
}

/** A word that must be a number, or an error naming the command. */
export function num(word: string | undefined, line: string): number {
  const n = Number(word);
  if (word === undefined || !Number.isFinite(n)) throw new Error(`"${line}": expected a number, got "${word}"`);
  return n;
}
