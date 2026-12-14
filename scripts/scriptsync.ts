// The script file's own tool. The script (script/script.json) holds every line of the game; this checks it, and
// carries it to the script editor page and back (docs/SCRIPT.md has the whole routine).
//
//   npm run script:check                 say what is wrong with script/script.json, if anything
//   npm run script:list                  every entry: who says it, when, how much room it has, and its lines
//
// The rules of a sound script are in src/dev/scriptCatalogue.ts.
import { readFileSync } from 'node:fs';
import { checkScript, scriptCatalogue } from '../src/dev/scriptCatalogue';

const FILE = 'script/script.json';
const read = (): Record<string, string[]> => JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, string[]>;

const [cmd] = process.argv.slice(2);
if (cmd === 'check' || !cmd) {
  const script = read(), problems = checkScript(script);
  for (const p of problems) console.log(`  ${p}`);
  const lines = Object.values(script).flat().length;
  console.log(problems.length ? `${FILE}: ${problems.length} problem${problems.length === 1 ? '' : 's'}` : `${FILE}: sound (${scriptCatalogue().length} entries, ${lines} lines)`);
  process.exit(problems.length ? 1 : 0);
} else if (cmd === 'list') {
  const script = read();
  let group = '';
  for (const e of scriptCatalogue()) {
    if (`${e.section} / ${e.group}` !== group) { group = `${e.section} / ${e.group}`; console.log(`\n== ${group}`); }
    const room = `${e.min === e.most ? e.most : `${e.min} to ${e.most}`} line${e.most === 1 ? '' : 's'}, ${e.max} characters each`;
    console.log(`${e.id}  [${e.label}${e.who ? `, said by ${e.who}` : ''}; ${room}${e.tokens.length ? `; may use ${e.tokens.join(' ')}` : ''}]`);
    console.log(`    (${e.note})`);
    for (const l of script[e.id] ?? []) console.log(`    | ${l}`);
  }
} else {
  console.error(`unknown command "${cmd}" (check, list)`);
  process.exit(2);
}
