// The layers the code is built in, read from the import lines of src/: the rules import nothing from the engine,
// the scenes or the dev tools; the engine imports nothing from the rules or the scenes; and inside the rules no
// system imports world.ts but for its types (save.ts, which makes and upgrades Worlds, is the one exception), since
// world.ts imports every system's step and an import back would close a loop. Readers of a World are in here.ts
// and reach.ts for that reason. The defense night's step (defense.ts) is imported in the rules by world.ts alone:
// other systems import the part of defense/ they read. And the bottom of the rules, the bag (bag.ts), the area
// readers (here.ts), the clock (clock.ts) and the calendar (calendar.ts), import only the maps and tables, so every
// system can use them without a loop.
//
// A feature's folder (src/features/<name>/) keeps the same layers inside itself: its rules/ and content.ts are rules, its
// look is the scenes', its dev.ts is the dev tools'. The rest of the game reaches a feature only through the lists in
// src/features/ (content.ts, rules.ts, events.ts, looks.ts, views.ts, tools.ts), and no feature reaches into another's folder.
//
// Last, no file under src/ imports itself back through other files (type-only imports aside), so the order modules
// load in never matters. The play scene goes back to the title screen, which opens it, through scenes/scene.ts (`toTitle`).
// And nothing the player build runs imports the dev tools but main.ts, behind its flag: the rest reach them through
// scenes/devSeam.ts.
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

/** Which layer a file of src/features/ is in: the rules, the looks (the scenes' layer), the dev tools, or kinds.ts, which is only types. */
type Layer = 'rules' | 'looks' | 'tools' | 'kinds';
const LISTS = new Map<string, Layer>([['content', 'rules'], ['rules', 'rules'], ['events', 'rules'], ['looks', 'looks'], ['views', 'looks'], ['tools', 'tools'], ['kinds', 'kinds']]);
const OWN = new Map<string, Layer>([['rules', 'rules'], ['content', 'rules'], ['look', 'looks'], ['dev', 'tools']]);
function featureLayer(path: string): Layer {
  const [, first = '', second] = path.split('/');
  const layer = second === undefined ? LISTS.get(first) : OWN.get(second);
  assert.ok(layer, `src/${path}.ts is in no layer: a feature has rules/, content.ts, look.ts (or look/) and dev.ts (or dev/)`);
  return layer;
}
const isRules = (path: string): boolean => inside(path, 'game') || (inside(path, 'features') && featureLayer(path) === 'rules');
const fromGame = all.filter(i => isRules(i.from));
for (const i of fromGame) {
  assert.ok(!['engine', 'scenes', 'dev'].some(f => inside(i.to, f)) && (!inside(i.to, 'features') || isRules(i.to) || (i.to === 'features/kinds' && i.typeOnly)), `src/${i.from}.ts imports src/${i.to}.ts: the rules import nothing from the engine, scenes or dev tools`);
}
for (const i of all.filter(i => inside(i.from, 'features'))) {
  const layer = featureLayer(i.from), feature = i.from.split('/').length > 2 ? i.from.split('/')[1] : null;
  if (layer === 'kinds') assert.ok(i.typeOnly, `src/${i.from}.ts imports src/${i.to}.ts: it is only types`);
  if (layer === 'looks') assert.ok(!inside(i.to, 'dev') && !(inside(i.to, 'features') && featureLayer(i.to) === 'tools'), `src/${i.from}.ts imports src/${i.to}.ts: a look imports nothing from the dev tools`);
  if (feature) assert.ok(!inside(i.to, 'features') || i.to === 'features/kinds' || inside(i.to, `features/${feature}`), `src/${i.from}.ts imports src/${i.to}.ts: a feature reaches into no other's folder, nor the lists`);
}
for (const i of all.filter(i => inside(i.to, 'features') && !inside(i.from, 'features'))) {
  assert.equal(i.to.split('/').length, 2, `src/${i.from}.ts imports src/${i.to}.ts: the game reaches a feature only through the lists in src/features/`);
  if (featureLayer(i.to) === 'tools') assert.ok(inside(i.from, 'dev'), `src/${i.from}.ts imports src/${i.to}.ts: only the dev tools import the features' dev tools`);
}
for (const i of all.filter(i => inside(i.from, 'engine'))) {
  assert.ok(!['game', 'scenes'].some(f => inside(i.to, f)), `src/${i.from}.ts imports src/${i.to}.ts: the engine imports nothing from the rules or the scenes`);
}
const intoWorld = fromGame.filter(i => i.to === 'game/world' && !i.typeOnly);
assert.deepEqual(intoWorld.map(i => i.from), ['game/save'], 'in the rules only save.ts imports world.ts for more than its types (readers are in here.ts and reach.ts)');

const intoDefense = fromGame.filter(i => i.to === 'game/defense' && !i.typeOnly);
assert.deepEqual(intoDefense.map(i => i.from), ['game/world'], 'in the rules only world.ts imports defense.ts for more than its types (systems import the part of defense/ they read)');

const BASE = ['game/bag', 'game/here', 'game/clock', 'game/calendar'];
const tables = (to: string): boolean => inside(to, 'game/data') || inside(to, 'game/areas') || ['game/areas', 'game/area', 'game/areaVariants', 'game/actors', 'features/content', 'must'].includes(to);
for (const i of fromGame.filter(i => BASE.includes(i.from) && !i.typeOnly)) {
  assert.ok(tables(i.to), `src/${i.from}.ts imports src/${i.to}.ts: the bag, here.ts, the clock and the calendar import only the maps and tables`);
}

/**
 * The import loops under src/: each group of files that reach one another through imports that are not type-only
 * (Tarjan's strongly connected components), biggest first. A folder imported by its name stands for its index file.
 */
function loops(): string[][] {
  const files = new Set(filesIn(src).map(f => relative(src, f).replace(/\\/g, '/').replace(/\.ts$/, '')));
  const out = new Map<string, string[]>();
  for (const i of all) {
    if (i.typeOnly) continue;
    const to = files.has(i.to) ? i.to : `${i.to}/index`;
    if (files.has(to)) out.set(i.from, [...(out.get(i.from) ?? []), to]);
  }
  const index = new Map<string, number>(), low = new Map<string, number>(), stack: string[] = [], on = new Set<string>(), found: string[][] = [];
  const visit = (v: string): void => {
    const n = index.size;
    index.set(v, n); low.set(v, n); stack.push(v); on.add(v);
    for (const w of out.get(v) ?? []) {
      if (!index.has(w)) { visit(w); low.set(v, Math.min(low.get(v) ?? n, low.get(w) ?? n)); }
      else if (on.has(w)) low.set(v, Math.min(low.get(v) ?? n, index.get(w) ?? n));
    }
    if (low.get(v) !== n) return;
    const group: string[] = [];
    for (;;) {
      const w = stack.pop();
      if (w === undefined) break;
      on.delete(w); group.push(w);
      if (w === v) break;
    }
    if (group.length > 1 || (out.get(v) ?? []).includes(v)) found.push(group.sort());
  };
  for (const f of [...files].sort()) if (!index.has(f)) visit(f);
  return found.sort((a, b) => b.length - a.length);
}
assert.deepEqual(loops(), [], 'no file under src/ imports itself back through others');

const isDev = (path: string): boolean => inside(path, 'dev') || (inside(path, 'features') && featureLayer(path) === 'tools');
for (const i of all.filter(i => inside(i.to, 'dev') && !isDev(i.from) && i.from !== 'features/kinds')) {
  assert.equal(i.from, 'main', `src/${i.from}.ts imports src/${i.to}.ts: only main.ts imports the dev tools (a screen reaches them through scenes/devSeam.ts)`);
}

console.log('layers ok');
