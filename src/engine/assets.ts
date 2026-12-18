// Game assets are real files under the repo's assets/ folder (PNG sheets, JSON metadata, fonts); none are written
// into the code. The browser entry (src/assetUrls.ts) hands this module the URL of every file: a file beside the
// page, or a data URL in the one-file build. Images decode once
// at boot (loadImages) so drawing code can read them synchronously. Paths are relative to assets/, e.g.
// "characters/mage/walk.png".
//
// Sprites named by assets/ink.json also get an inked copy with a dark outline around them (inkImages); the drawing
// helpers in gfx.ts ask for a `drawable`, which is that copy. A copy is made the first time its sprite is drawn,
// and the rest are made a few at a time in the background after boot, so opening the page does not wait for them.
//
// In Node (tests) nothing is registered: every lookup comes back empty and nothing draws.
import { inkOutline, inkStyle, inks, type InkRule } from './ink';
import { readModel, type ModelFile } from './modelFile';

const urls = new Map<string, string>();
const data = new Map<string, unknown>();
const images = new Map<string, HTMLImageElement>();
let loading: Promise<void> | null = null;

/** Register asset URLs by file path (anything up to and including "assets/" is dropped from the keys). */
export function registerAssets(map: Record<string, string>): void {
  for (const [path, url] of Object.entries(map)) urls.set(path.replace(/^.*?assets\//, ''), url);
}

/** Register parsed JSON asset files (sprite metadata and the like) by file path. */
export function registerAssetData(map: Record<string, unknown>): void {
  for (const [path, v] of Object.entries(map)) data.set(path.replace(/^.*?assets\//, ''), v);
}

/**
 * A JSON asset file's contents ("characters/mage/mage.json"), or undefined when there is none, read as the shape its
 * caller names. Like a save (src/game/save.ts), this is a place where a guard takes a value it has only partly checked:
 * the files ship inside the build, never come from outside, and tests/data.ts checks the character and monster
 * sheets among them against what the game reads.
 */
export function assetData<T>(path: string): T | undefined {
  const v = data.get(path);
  return shipped<T>(v) ? v : undefined;
}
/** Only that a JSON asset holds an object or a list: see `assetData`. */
function shipped<T>(v: unknown): v is T { return typeof v === 'object' && v !== null; }

/** Every registered JSON asset path under a folder, sorted. */
export const assetDataPaths = (prefix: string): string[] => [...data.keys()].filter(k => k.startsWith(prefix)).sort();

/** The URL of an asset file, or undefined when there is none. */
export const assetUrl = (path: string): string | undefined => urls.get(path);

/** Every registered asset path under a folder ("ui/kit/"), sorted. */
export const assetPaths = (prefix: string): string[] => [...urls.keys()].filter(k => k.startsWith(prefix)).sort();

/** Decode every PNG asset. Resolves once all are ready (a file that fails to decode is left out). */
export function loadImages(): Promise<void> {
  if (loading) return loading;
  if (typeof Image === 'undefined') return (loading = Promise.resolve());
  const jobs: Array<Promise<void>> = [];
  for (const [path, url] of urls) {
    if (!path.endsWith('.png')) continue;
    const img = new Image();
    // asked for as a cross-origin read: a page whose files are served from another origin than the page itself
    // still gets pictures it may read back (the ink pass and the 3D stage do), and a same-origin file is unchanged
    img.crossOrigin = 'anonymous';
    img.src = url;
    jobs.push(img.decode().then(() => { images.set(path, img); }, () => console.warn(`asset ${path} did not decode`)));
  }
  return (loading = Promise.all(jobs).then(() => undefined));
}

/** The bytes of an asset file. A data URL (the one-file build, and the model files in every build) is decoded here
 *  rather than fetched: a claude.ai page may not fetch data URLs. */
export async function assetBytes(url: string): Promise<ArrayBuffer> {
  if (!url.startsWith('data:')) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url} answered ${r.status}`);
    return r.arrayBuffer();
  }
  const bin = atob(url.slice(url.indexOf(',') + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

const models = new Map<string, ModelFile>();
/** Read a model file (a .glb under assets/models/) and keep it under the sprite it is made from. */
export function addModel(bytes: Uint8Array): void { const m = readModel(bytes); models.set(m.sprite, m); }
/** Read every model file. Resolves once all are in (a file that fails is left out). */
export function loadModels(): Promise<void> {
  if (typeof atob === 'undefined') return Promise.resolve();
  const jobs: Array<Promise<void>> = [];
  for (const [path, url] of urls) {
    if (!path.endsWith('.glb')) continue;
    jobs.push(assetBytes(url).then(b => addModel(new Uint8Array(b)), () => console.warn(`model ${path} did not load`)));
  }
  return Promise.all(jobs).then(() => undefined);
}
/** The model file made for a sprite ("props/inn.png"), after loadModels, or undefined. */
export const assetModel = (sprite: string): ModelFile | undefined => models.get(sprite);

/** A decoded image asset (after loadImages), or null. This is the file as it is, never the inked copy. */
export const assetImage = (path: string): HTMLImageElement | null => images.get(path) ?? null;

/** Something to draw for an asset: `img` holds the art with `pad` extra pixels on every side (0 for the plain file). */
export interface Drawable { img: CanvasImageSource; pad: number; width: number; height: number }

/** How much room the ink pass adds around an image for its outline. */
const INK_PAD = 1;
const inked = new Map<string, Drawable>();
/** The inked copies' canvases: made once and never drawn on again (see unchanging). */
const inkedPictures = new WeakSet<object>();
let inkOn = true;
/** The rule in force, and the images it names that have no inked copy yet. */
let inkRule: InkRule | undefined;
let inkQueue: string[] = [];
/** One canvas the art is read back from, whatever its size. The copies themselves are ordinary canvases. */
let scratch: { cv: HTMLCanvasElement; g: CanvasRenderingContext2D } | null = null;
/** How long one sitting of inking in the background may take, in milliseconds, and the wait before the next. */
const INK_SLICE_MS = 4, INK_REST_MS = 16;

/** Make the inked copy of one loaded image: the art on a canvas one pixel bigger on every side, with the outline around it. */
function inkOne(path: string, rule: InkRule): Drawable | undefined {
  const img = images.get(path);
  if (!img) return undefined;
  const w = img.width + INK_PAD * 2, h = img.height + INK_PAD * 2;
  if (!scratch) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    if (!g) return undefined;
    scratch = { cv, g };
  }
  // setting the size also wipes it
  scratch.cv.width = w; scratch.cv.height = h;
  scratch.g.drawImage(img, INK_PAD, INK_PAD);
  const px = scratch.g.getImageData(0, 0, w, h);
  inkOutline(px.data, w, h, inkStyle(rule, path));
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = cv.getContext('2d');
  if (!g) return undefined;
  g.putImageData(px, 0, 0);
  const d = { img: cv, pad: INK_PAD, width: img.width, height: img.height };
  inked.set(path, d);
  inkedPictures.add(cv);
  return d;
}

/** Ink a few of the images still waiting, then come back for the rest: the page never stops for the whole job. */
function inkSome(): void {
  const rule = inkRule, until = performance.now() + INK_SLICE_MS;
  while (rule && performance.now() < until) {
    const path = inkQueue.pop();
    if (path === undefined) break;
    if (!inked.has(path)) inkOne(path, rule);
  }
  if (inkQueue.length) setTimeout(inkSome, INK_REST_MS);
}

/**
 * Set the rule for inked copies (after loadImages). Nothing waits for them: an image is inked the first time it
 * is drawn, and the rest are inked a few at a time between frames, so they are ready before they are needed.
 * Calling it again throws the copies away and starts over with the new rule.
 */
export function inkImages(rule: InkRule | undefined): void {
  inked.clear();
  inkQueue = [];
  inkRule = typeof document === 'undefined' ? undefined : rule;
  if (!inkRule) return;
  for (const path of images.keys()) if (inks(inkRule, path)) inkQueue.push(path);
  setTimeout(inkSome, INK_REST_MS);
}

/** Whether a picture's pixels never change: a loaded image, or an inked copy. A canvas drawn on during play is not. */
export const unchanging = (pic: object): boolean => inkedPictures.has(pic) || (typeof HTMLImageElement !== 'undefined' && pic instanceof HTMLImageElement);

/** Turn the inked copies on or off (the asset lab's before and after). */
export function setInk(on: boolean): void { inkOn = on; }
export const inkIsOn = (): boolean => inkOn;

/** What to draw for an image asset: its inked copy when a rule names it and ink is on, otherwise the file itself. */
export function drawable(path: string): Drawable | null {
  if (inkOn && inkRule) {
    const ink = inked.get(path) ?? (inks(inkRule, path) ? inkOne(path, inkRule) : undefined);
    if (ink) return ink;
  }
  const img = images.get(path);
  return img ? { img, pad: 0, width: img.width, height: img.height } : null;
}

/** Load a font file from assets/ under a CSS family name, for canvas text. A font that fails is skipped. */
export async function loadFont(family: string, path: string): Promise<void> {
  const url = urls.get(path);
  if (!url || typeof FontFace === 'undefined') return;
  try {
    const face = await new FontFace(family, `url(${url})`).load();
    document.fonts.add(face);
  } catch {
    console.warn(`font ${path} did not load`);
  }
}
