// The script file's own tool. The script (script/script.json) holds every line of the game; this checks it, and
// carries it to the script editor page and back (docs/SCRIPT.md has the whole routine).
//
//   npm run script:check                 say what is wrong with script/script.json, if anything
//   npm run script:list                  every entry: who says it, when, how much room it has, and its lines
//   npm run script:status -- <listing>   which entries were edited on the editor page and are not in the game yet
//   npm run script:pull -- <listing>     take the page's edits into script/script.json
//   npm run script:push -- <listing>     write the documents that bring the page up to date into .scriptsync/
//                                        (no listing: the documents for an empty editor)
//
// <listing> is a file with the editor's documents, one JSON object a line with id, data and version: what a
// listing of the page's `script` collection saves. This tool never talks to the page itself: Claude reads the
// listing and sends the written documents with its artifact tools.
//
// The rules of a sound script are in src/dev/scriptCatalogue.ts, the sync's in src/dev/scriptSync.ts.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { checkScript, scriptCatalogue } from '../src/dev/scriptCatalogue';
import { editedOnPage, pull, push, readListing, scriptText, type Held } from '../src/dev/scriptSync';
import { isRecordOf, isStrings } from '../src/guards';

const FILE = 'script/script.json';
const read = (): Record<string, string[]> => {
  const v: unknown = JSON.parse(readFileSync(FILE, 'utf8'));
  if (!isRecordOf(v, isStrings)) throw new Error(`${FILE} is not a table of lines`);
  return v;
};

const OUT = '.scriptsync';
function listing(path: string | undefined): Record<string, Held> {
  if (!path) { console.error('give the file with the listing of the editor\'s documents'); process.exit(2); }
  const held = readListing(readFileSync(path, 'utf8'));
  if (!Object.keys(held).length) { console.error(`${path}: no documents in it`); process.exit(2); }
  return held;
}

const [cmd, arg] = process.argv.slice(2);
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
} else if (cmd === 'status') {
  const edits = editedOnPage(listing(arg)), script = read();
  for (const [id, lines] of Object.entries(edits)) {
    console.log(id);
    for (const l of script[id] ?? []) console.log(`    game | ${l}`);
    for (const l of lines) console.log(`    page | ${l}`);
  }
  console.log(`${Object.keys(edits).length} entr${Object.keys(edits).length === 1 ? 'y' : 'ies'} edited on the page and not in the game yet`);
} else if (cmd === 'pull') {
  const got = pull(read(), listing(arg));
  if (got.taken.length) writeFileSync(FILE, scriptText(got.script));
  for (const id of got.taken) console.log(`took  ${id}`);
  for (const h of got.held) console.log(`left  ${h.id}: ${h.why}`);
  console.log(`${FILE}: ${got.taken.length} entr${got.taken.length === 1 ? 'y' : 'ies'} taken from the page, ${got.held.length} left there`);
} else if (cmd === 'push') {
  const script = read(), problems = checkScript(script);
  if (problems.length) { console.error(`${FILE} has problems: run npm run script:check`); process.exit(1); }
  const writes = push(script, arg ? listing(arg) : {});
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(`${OUT}/docs`, { recursive: true });
  const files: unknown[] = [], deletes: unknown[] = [];
  for (const w of writes) {
    if (w.op === 'delete') { deletes.push({ op: 'delete', path: `script/${w.id}`, ifVersion: w.ifVersion }); continue; }
    const file = resolve(`${OUT}/docs/${w.id}.json`);
    writeFileSync(file, JSON.stringify(w.data));
    files.push({ op: w.op, path: `script/${w.id}`, file_path: file, ...(w.ifVersion ? { ifVersion: w.ifVersion } : {}) });
  }
  // the page's store takes fifty documents a call
  const calls: unknown[][] = [];
  for (let i = 0; i < files.length; i += 50) calls.push(files.slice(i, i + 50));
  writeFileSync(`${OUT}/manifest.json`, JSON.stringify({ calls, deletes }, null, 1));
  console.log(`${OUT}/manifest.json: ${files.length} document${files.length === 1 ? '' : 's'} to write in ${calls.length} call${calls.length === 1 ? '' : 's'}, ${deletes.length} to remove`);
} else {
  console.error(`unknown command "${cmd}" (check, list, status, pull, push)`);
  process.exit(2);
}
