// The docs hold together: every link between them, and every #anchor, leads somewhere; every page under
// docs/architecture/ is on the map in docs/ARCHITECTURE.md; and every code file has its place in the tables, so a
// file added, moved or deleted without them is caught here.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
/** Every file under a folder of the repo, as paths from the root. */
const under = (folder: string): string[] => readdirSync(join(ROOT, folder), { recursive: true, encoding: 'utf8' }).map(f => join(folder, f)).filter(f => statSync(join(ROOT, f)).isFile()).sort();

const PAGES = 'docs/architecture';
const docs = ['README.md', 'CLAUDE.md', ...under('docs').filter(f => f.endsWith('.md'))];

/** A page's text without its fenced blocks, where a # is not a heading and a bracket not a link. */
const prose = (path: string): string => read(path).replace(/^```[\s\S]*?^```$/gm, '');
/** The anchors GitHub gives a page's headings. */
const anchors = (path: string): Set<string> => new Set([...prose(path).matchAll(/^#+ (.+)$/gm)].map(([, heading = '']) => heading.trim().toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, '').replace(/ /g, '-')));

const astray: string[] = [];
for (const doc of docs) {
  for (const [link, to = ''] of prose(doc).matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z]+:/.test(to)) continue;
    const [path = '', anchor] = to.split('#'), target = path ? relative(ROOT, resolve(ROOT, dirname(doc), path)) : doc;
    if (!existsSync(join(ROOT, target))) astray.push(`${doc}: ${link} leads to no file`);
    else if (anchor !== undefined && target.endsWith('.md') && !anchors(target).has(anchor)) astray.push(`${doc}: ${link} names no heading of ${target}`);
  }
}
assert.deepEqual(astray, [], 'links that lead nowhere');

const map = read('docs/ARCHITECTURE.md');
for (const page of under(PAGES)) assert.ok(map.includes(`](${relative('docs', page)})`), `docs/ARCHITECTURE.md does not link ${page}`);

// a table names a file by its path or the end of it, and a content table by its bare name
const folders = read(`${PAGES}/folders.md`), tests = read(`${PAGES}/testing.md`);
const named = (path: string): boolean => {
  const parts = path.split('/');
  return parts.some((_, i) => folders.includes(`\`${parts.slice(i).join('/')}\``)) || path.startsWith('src/game/data/') && folders.includes(`\`${path.slice('src/game/data/'.length, -'.ts'.length)}\``);
};
const code = /\.(ts|mjs|cjs|py)$/;
assert.deepEqual([...under('src'), ...under('scripts')].filter(f => code.test(f) && !named(f)), [], `files with no row in ${PAGES}/folders.md`);
assert.deepEqual(under('tests').filter(f => code.test(f) && !tests.includes(`\`${f}\``)), [], `tests with no row in ${PAGES}/testing.md`);
// and the tables name no file that is gone
for (const [, path = ''] of (folders + tests).matchAll(/`((?:src|scripts|tests)\/[\w./-]+\.\w+)`/g)) assert.ok(existsSync(join(ROOT, path)), `the tables name ${path}, which is not there`);

console.log('docs ok');
