// The layers the code is built in, read from the import lines of src/: the rules import nothing from the engine,
// the scenes or the dev tools; the engine imports nothing from the rules or the scenes; and inside the rules no
// system imports world.ts but for its types (save.ts, which makes and upgrades Worlds, is the one exception), since
// world.ts imports every system's step and an import back would close a loop. Readers of a World are in here.ts
// and reach.ts for that reason. The defense night's step (defense.ts) is imported in the rules by world.ts alone:
// other systems import the part of defense/ they read. And the bottom of the rules, the bag (bag.ts), the area
// readers (here.ts), the clock (clock.ts) and the calendar (calendar.ts), import only the maps and tables, so every
// system can use them without a loop.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');

function filesIn(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesIn(path) : path.endsWith('.ts') ? [path] : [];
  });
}

interface Import { from: string; to: string; typeOnly: boolean }
/** Every relative import and re-export of a file, as paths under src/ without the extension. */
function importsOf(file: string): Import[] {
  const text = readFileSync(file, 'utf8'), out: Import[] = [];
  for (const m of text.matchAll(/^(import|export)\s+(type\s+)?(?:[^'";]*?\s+from\s+)?'([^']+)'/gm)) {
    const spec = m[3];
    if (!spec?.startsWith('.')) continue;
    const to = relative(src, resolve(dirname(file), spec)).replace(/\\/g, '/').replace(/\.ts$/, '');
    out.push({ from: relative(src, file).replace(/\\/g, '/').replace(/\.ts$/, ''), to, typeOnly: !!m[2] });
  }
  return out;
}

const all = filesIn(src).flatMap(importsOf);
const inside = (path: string, folder: string): boolean => path.startsWith(`${folder}/`);
assert.ok(all.length > 200, `the import lines were read (${all.length})`);

const fromGame = all.filter(i => inside(i.from, 'game'));
for (const i of fromGame) {
  assert.ok(!['engine', 'scenes', 'dev'].some(f => inside(i.to, f)), `src/${i.from}.ts imports src/${i.to}.ts: the rules import nothing from the engine, scenes or dev tools`);
}
for (const i of all.filter(i => inside(i.from, 'engine'))) {
  assert.ok(!['game', 'scenes'].some(f => inside(i.to, f)), `src/${i.from}.ts imports src/${i.to}.ts: the engine imports nothing from the rules or the scenes`);
}
const intoWorld = fromGame.filter(i => i.to === 'game/world' && !i.typeOnly);
assert.deepEqual(intoWorld.map(i => i.from), ['game/save'], 'in the rules only save.ts imports world.ts for more than its types (readers are in here.ts and reach.ts)');

const intoDefense = fromGame.filter(i => i.to === 'game/defense' && !i.typeOnly);
assert.deepEqual(intoDefense.map(i => i.from), ['game/world'], 'in the rules only world.ts imports defense.ts for more than its types (systems import the part of defense/ they read)');

const BASE = ['game/bag', 'game/here', 'game/clock', 'game/calendar'];
const tables = (to: string): boolean => inside(to, 'game/data') || inside(to, 'game/areas') || ['game/areas', 'game/area', 'game/actors', 'must'].includes(to);
for (const i of fromGame.filter(i => BASE.includes(i.from) && !i.typeOnly)) {
  assert.ok(tables(i.to), `src/${i.from}.ts imports src/${i.to}.ts: the bag, here.ts, the clock and the calendar import only the maps and tables`);
}

console.log('layers ok');
