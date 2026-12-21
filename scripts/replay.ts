// Play a recording from a terminal: the code the dev build's Cheats menu copies out ("Copy the last minutes"), so a
// bug seen on a phone is seen here just as it happened. Prints every event with its step, and says at the end
// whether the game came out as it did where it was recorded.
//
//   npm run replay -- bug.txt                 a file with the code in it (or the code itself)
//   npm run replay -- bug.txt --from 140      only the events from 140 seconds in
//   npm run replay -- bug.txt --map --json    the area as text, and the World, at the end
//
// To see it drawn: `npm run drive -- "replay bug.txt 140; shot bug; film 30; shot bug-after"`.
import { existsSync, readFileSync } from 'node:fs';
import { asciiMap, describe, formatEvent } from '../src/dev/ascii';
import { markOf, replay, stepsIn, tapeFromCode } from '../src/dev/recording';
import { STEP_HZ } from '../src/game/clock';

const args = process.argv.slice(2);
const flag = (name: string): boolean => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
const map = flag('--map'), json = flag('--json'), at = args.indexOf('--from');
const from = at < 0 ? 0 : Number(args.splice(at, 2)[1]) * STEP_HZ;
const given = args.join('');
const tape = await tapeFromCode(existsSync(given) ? readFileSync(given, 'utf8') : given);
if (!tape) {
  console.error('That is no recording these rules can read: give a code (SPELLHAVEN-REPLAY-1:...) or a file with one in it. One from a newer build needs that build\'s commit checked out.');
  process.exit(2);
}
console.log(`recorded on ${tape.build}: ${(stepsIn(tape.recording) / STEP_HZ).toFixed(0)} seconds`);
let step = 0;
const world = replay(tape.recording, events => {
  step++;
  if (step >= from) for (const e of events) console.log(`  ${(step / STEP_HZ).toFixed(1)} s: ${formatEvent(e)}`);
});
console.log(describe(world));
if (map) console.log(asciiMap(world));
if (json) console.log(JSON.stringify(world, null, 1));
if (markOf(world) !== tape.end) {
  console.log(`\nThis is not how it ended there: the rules have changed since ${tape.build}, or the game was changed by hand. Check that commit out to see what was seen.`);
  process.exitCode = 1;
}
