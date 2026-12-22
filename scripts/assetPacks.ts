// Packs the art and the short sounds for a build: a Vite plugin that puts every PNG under assets/ onto four big
// pictures and every short sound into one file, so opening the game asks for a handful of files and not for three
// hundred. A phone pays a round trip for each file it asks for, and that waiting was most of the time it took to open.
//
// - Pictures: `ui`, `people`, `monsters` and `props`, each a lossless WebP (every pixel is the PNG's own;
//   tests/assetPacks.ts checks), with the place of each sprite on them. The page cuts a sprite out when it is first
//   needed (engine/assets.ts).
// - Sounds: `sfx`, the MP3s of assets/audio/sfx/ laid end to end, byte for byte, with where each starts. Music and
//   ambience stay files of their own: one plays at a time, and each is fetched when it first does.
//
// The game sees both through the module `virtual:asset-files` (src/virtual.d.ts). The dev server leaves everything as
// loose files, so an edited sprite shows at once. The packs are kept under node_modules/.cache, named by a hash of
// what went into them, so a build that changes no art does not make them again. Nothing is done by hand for a new file.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Transformer } from '@napi-rs/image';
import type { Plugin } from 'vite';
import type { Cell, Span } from '../src/engine/assets.ts';
import { isRecord } from '../src/guards.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), ASSETS = join(ROOT, 'assets'), SFX = 'audio/sfx/';
const CACHE = join(ROOT, 'node_modules/.cache/spellhaven-packs');

/** How wide a packed picture is, and the tallest it may be (what every phone's graphics card can hold). */
export const PAGE_W = 2048, PAGE_MAX_H = 4096;
/** Which picture a sprite goes on, by the folder it is in: what is on screen together sits together. */
export function pageOf(path: string): 'people' | 'monsters' | 'props' | 'ui' {
  const top = path.slice(0, path.indexOf('/'));
  return top === 'characters' || top === 'villagers' ? 'people' : top === 'monsters' ? 'monsters' : top === 'props' || top === 'plants' ? 'props' : 'ui';
}

export interface Art { path: string; w: number; h: number; rgba: Uint8Array }
export interface Page { name: string; w: number; h: number; cells: Record<string, Cell>; rgba: Uint8Array }

/** Lay pictures out in rows on a page of their own, tallest first, and copy them there. What nothing covers is clear. */
export function layPage(name: string, art: readonly Art[]): Page {
  const order = [...art].sort((a, b) => b.h - a.h || b.w - a.w || (a.path < b.path ? -1 : 1));
  const cells: Record<string, Cell> = {};
  let x = 0, y = 0, row = 0;
  for (const a of order) {
    if (a.w > PAGE_W) throw new Error(`${a.path} is ${a.w} pixels wide: a packed picture holds ${PAGE_W}`);
    if (x + a.w > PAGE_W) { x = 0; y += row; row = 0; }
    cells[a.path] = [x, y, a.w, a.h];
    x += a.w; row = Math.max(row, a.h);
  }
  const h = y + row;
  if (h > PAGE_MAX_H) throw new Error(`the ${name} pictures fill ${h} rows: a packed picture holds ${PAGE_MAX_H}. Split the page (pageOf)`);
  const rgba = new Uint8Array(PAGE_W * h * 4);
  for (const a of order) {
    const [cx, cy] = cells[a.path] ?? [0, 0];
    for (let r = 0; r < a.h; r++) rgba.set(a.rgba.subarray(r * a.w * 4, (r + 1) * a.w * 4), ((cy + r) * PAGE_W + cx) * 4);
  }
  // a clear pixel has no colour worth keeping, and all of them alike pack smaller
  for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 3] === 0) rgba[i] = rgba[i + 1] = rgba[i + 2] = 0;
  return { name, w: PAGE_W, h, cells, rgba };
}

/** Files laid end to end, and where each is. */
export function joinFiles(files: ReadonlyArray<{ path: string; bytes: Uint8Array }>): { bytes: Uint8Array; spans: Record<string, Span> } {
  const spans: Record<string, Span> = {};
  let at = 0;
  for (const f of files) { spans[f.path] = [at, f.bytes.length]; at += f.bytes.length; }
  return { bytes: Buffer.concat(files.map(f => f.bytes)), spans };
}

/** Every file under assets/ with an ending, by its path there, sorted. */
export function assetFiles(ending: string, under = ''): string[] {
  return readdirSync(join(ASSETS, under), { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith(ending)).map(f => under + f.replaceAll('\\', '/')).sort();
}
const read = (path: string): Buffer => readFileSync(join(ASSETS, path));

/** A PNG's (or a WebP's) pixels, four bytes each. */
export async function pixels(file: Uint8Array): Promise<{ w: number; h: number; rgba: Uint8Array }> {
  const { width, height } = await new Transformer(file).metadata(), raw = await new Transformer(file).rawPixels();
  if (raw.length !== width * height * 4) throw new Error('a picture under assets/ must be a PNG with an alpha channel (RGBA)');
  return { w: width, h: height, rgba: raw };
}

/** What the packs hold: the pictures' and the sounds' places, kept beside them in the cache. */
export interface PackIndex { pages: Array<{ name: string; cells: Record<string, Cell> }>; spans: Record<string, Span> }

const isIndex = (v: unknown): v is PackIndex => isRecord(v) && Array.isArray(v.pages) && isRecord(v.spans);

/** Make the packs, or find the ones made before from the same files, and give the folder they are in and what they hold. */
export async function makePacks(): Promise<{ dir: string; index: PackIndex }> {
  const pngs = assetFiles('.png').map(path => ({ path, bytes: read(path) })), sfx = assetFiles('.mp3', SFX).map(path => ({ path, bytes: read(path) }));
  const hash = createHash('sha256').update(readFileSync(fileURLToPath(import.meta.url)));
  for (const f of [...pngs, ...sfx]) hash.update(`${f.path} ${f.bytes.length}\n`).update(f.bytes);
  const dir = join(CACHE, hash.digest('hex').slice(0, 20)), indexFile = join(dir, 'index.json');
  if (existsSync(indexFile)) {
    const index: unknown = JSON.parse(readFileSync(indexFile, 'utf8'));
    if (isIndex(index)) return { dir, index };
  }

  const byPage = new Map<string, Art[]>();
  for (const a of await Promise.all(pngs.map(async f => ({ path: f.path, ...await pixels(f.bytes) })))) {
    const name = pageOf(a.path), had = byPage.get(name);
    if (had) had.push(a); else byPage.set(name, [a]);
  }
  const pages = [...byPage].map(([name, art]) => layPage(name, art)), sounds = joinFiles(sfx);
  // written beside its place and moved there whole, so two builds at once never read half a pack
  const making = `${dir}.${process.pid}`;
  rmSync(making, { recursive: true, force: true });
  mkdirSync(making, { recursive: true });
  await Promise.all(pages.map(async p => writeFileSync(join(making, `${p.name}.webp`), await Transformer.fromRgbaPixels(p.rgba, p.w, p.h).webpLossless())));
  writeFileSync(join(making, 'sfx.mp3'), sounds.bytes);
  const index: PackIndex = { pages: pages.map(p => ({ name: p.name, cells: p.cells })), spans: sounds.spans };
  writeFileSync(join(making, 'index.json'), JSON.stringify(index));
  if (existsSync(dir)) rmSync(making, { recursive: true }); else renameSync(making, dir);
  return { dir, index };
}

const ID = 'virtual:asset-files', LOOSE = '{ttf,mp3,glb}';
/** Files under assets/ the game itself never asks for: the script editor's small face. */
const NOT_GAME = '!/assets/ui/fonts/Silkscreen-Regular.ttf';
const GLOB = (what: string): string => `import.meta.glob(${what}, { query: '?url', import: 'default', eager: true })`;

/** The plugin: gives the game its asset files, packed in a build and loose from the dev server. */
export function assetPacks(): Plugin {
  let build = false;
  return {
    name: 'spellhaven-asset-packs',
    configResolved(config) { build = config.command === 'build'; },
    resolveId(id) { return id === ID ? `\0${ID}` : undefined; },
    async load(id) {
      if (id !== `\0${ID}`) return undefined;
      if (!build) return `export const urls = ${GLOB(`['/assets/**/*.{png,${LOOSE.slice(1)}', '${NOT_GAME}']`)};\nexport const pictures = [];\nexport const sounds = null;`;
      const { dir, index } = await makePacks(), file = (name: string): string => JSON.stringify(`${join(dir, name).replaceAll('\\', '/')}?url`);
      return [
        ...index.pages.map((p, i) => `import page${i} from ${file(`${p.name}.webp`)};`),
        `import sfx from ${file('sfx.mp3')};`,
        `export const urls = ${GLOB(`['/assets/**/*.${LOOSE}', '!/assets/${SFX}**', '${NOT_GAME}']`)};`,
        `export const pictures = [${index.pages.map((p, i) => `{ url: page${i}, cells: ${JSON.stringify(p.cells)} }`).join(', ')}];`,
        `export const sounds = { url: sfx, spans: ${JSON.stringify(index.spans)} };`,
      ].join('\n');
    },
    // the page asks for the pictures and the fonts as it opens, beside the code and not after it
    transformIndexHtml: {
      order: 'post',
      handler(_, { bundle }) {
        return Object.keys(bundle ?? {}).filter(f => /\.(webp|ttf)$/.test(f)).map(f => ({
          tag: 'link', injectTo: 'head' as const,
          attrs: { rel: 'preload', as: f.endsWith('.webp') ? 'image' : 'font', href: `./${f}`, crossorigin: true },
        }));
      },
    },
  };
}
