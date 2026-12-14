// Play the rules from a terminal, with no browser: run a script against a fresh World and print what happened.
//
//   npm run sim -- "walk east 60; cast; wait 60"
//   npm run sim -- --seed 7 --map "tp 31 9; face n; cast; wait 80"
//
// The script language is in src/dev/script.ts. --map prints the area as text afterwards, --json prints the World.
// --game starts as New game does (the story's arrival on day 1) instead of the plain world tests use.
import { asciiMap, describe, formatEvent } from '../src/dev/ascii';
import { parseScript } from '../src/dev/script';
import { stepWorld, newGame, newWorld } from '../src/game/world';

const args = process.argv.slice(2);
const flag = (name: string): boolean => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
const showMap = flag('--map'), showJson = flag('--json'), game = flag('--game');
let seed = 1;
const si = args.indexOf('--seed');
if (si >= 0) { seed = Number(args[si + 1]); args.splice(si, 2); }

const world = game ? newGame(seed) : newWorld(seed);
console.log(describe(world));
for (const op of parseScript(args.join(' '))) {
  if (op.kind === 'edit') { op.run(world); continue; }
  for (let i = 0; i < op.n; i++) for (const e of stepWorld(world, op.intent)) console.log(`  ${world.step}: ${formatEvent(e)}`);
}
console.log(describe(world));
if (showMap) console.log(asciiMap(world));
if (showJson) console.log(JSON.stringify(world, null, 1));
