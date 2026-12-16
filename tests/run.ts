// Runs the Node tests: every tests/*.ts except the browser ones, each in its own process, several at a time.
//
//   npm test                    all of them
//   npm test -- mage defense    only the named ones
//
// A test is a plain script of assertions, so it passes when its process ends with code 0. Every test runs even
// after one has failed; what each printed is shown in name order once it ends, and the failed ones are listed
// together at the bottom. A new file in tests/ is picked up without being listed anywhere.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { must } from '../src/must';

/** The tests that need a built page and a browser: `npm run test:e2e` runs those. */
const BROWSER = ['e2e', 'labBrowser', 'editorBrowser'];

const here = dirname(fileURLToPath(import.meta.url));
const all = readdirSync(here).filter(f => f.endsWith('.ts')).map(f => f.slice(0, -3)).filter(n => n !== 'run' && !BROWSER.includes(n)).sort();
const asked = process.argv.slice(2).map(a => a.replace(/^tests\//, '').replace(/\.ts$/, ''));
const unknown = asked.filter(a => !all.includes(a));
if (unknown.length) {
  console.error(`No such test: ${unknown.join(', ')}. The tests are: ${all.join(', ')}`);
  process.exit(2);
}
const names = asked.length ? all.filter(n => asked.includes(n)) : all;

interface Result { name: string; code: number; out: string; seconds: number }

function run(name: string): Promise<Result> {
  return new Promise(done => {
    const started = Date.now();
    const child = spawn(process.execPath, ['--import', 'tsx', join(here, `${name}.ts`)], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { out += d; });
    child.on('close', code => done({ name, code: code ?? 1, out, seconds: (Date.now() - started) / 1000 }));
  });
}

const started = Date.now();
const results: Result[] = [];
let next = 0, shown = 0;
/** Prints the finished tests in name order, each as soon as all before it are done. */
function show(): void {
  for (; shown < names.length && results[shown]; shown++) {
    const r = must(results[shown], 'results[shown]');
    process.stdout.write(r.out.endsWith('\n') || !r.out ? r.out : `${r.out}\n`);
    if (r.code !== 0) console.log(`FAILED ${r.name} (exit code ${r.code})`);
  }
}
async function worker(): Promise<void> {
  while (next < names.length) {
    const i = next++;
    results[i] = await run(must(names[i], 'names[i]'));
    show();
  }
}
await Promise.all(Array.from({ length: Math.min(availableParallelism(), names.length) }, worker));

const failed = results.filter(r => r.code !== 0);
const took = ((Date.now() - started) / 1000).toFixed(1);
if (failed.length) {
  console.log(`\n${failed.length} of ${names.length} tests failed in ${took} s: ${failed.map(r => r.name).join(', ')}`);
  console.log(`Run them again with: npm test -- ${failed.map(r => r.name).join(' ')}`);
  process.exit(1);
}
console.log(`\n${names.length} tests passed in ${took} s`);
