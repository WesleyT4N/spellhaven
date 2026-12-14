// Game assets are real files under the repo's assets/ folder (PNG sheets, JSON metadata, fonts); none are written
// into the code. The browser entry (src/assetUrls.ts) hands this module the URL of every file. Images decode once
// at boot (loadImages) so drawing code can read them synchronously. Paths are relative to assets/, e.g.
// "characters/mage/walk.png".
//
// Sprites named by assets/ink.json also get an inked copy with a dark outline around them (inkImages); the drawing
// helpers in gfx.ts ask for a `drawable`, which is that copy when there is one.
//
// In Node (tests) nothing is registered: every lookup comes back empty and nothing draws.
import { inkOutline, inkRgb, inks, type InkRule } from './ink';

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

/** A JSON asset file's contents ("characters/mage/mage.json"), or undefined when there is none. */
export const assetData = <T>(path: string): T | undefined => data.get(path) as T | undefined;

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
    img.src = url;
    jobs.push(img.decode().then(() => { images.set(path, img); }, () => console.warn(`asset ${path} did not decode`)));
  }
  return (loading = Promise.all(jobs).then(() => undefined));
}

/** A decoded image asset (after loadImages), or null. This is the file as it is, never the inked copy. */
export const assetImage = (path: string): HTMLImageElement | null => images.get(path) ?? null;

/** Something to draw for an asset: `img` holds the art with `pad` extra pixels on every side (0 for the plain file). */
export interface Drawable { img: CanvasImageSource; pad: number; width: number; height: number }

/** How much room the ink pass adds around an image for its outline. */
const INK_PAD = 1;
const inked = new Map<string, Drawable>();
let inkOn = true;

/**
 * Make the inked copy of every loaded image a rule names (after loadImages): the art on a canvas one pixel
 * bigger on every side, with the outline drawn around it. Calling it again replaces the copies.
 */
export function inkImages(rule: InkRule | undefined): void {
  inked.clear();
  if (!rule || typeof document === 'undefined') return;
  const color = inkRgb(rule.color);
  for (const [path, img] of images) {
    if (!inks(rule, path)) continue;
    const w = img.width + INK_PAD * 2, h = img.height + INK_PAD * 2;
    const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = cv.getContext('2d', { willReadFrequently: true });
    if (!g) continue;
    g.drawImage(img, INK_PAD, INK_PAD);
    const px = g.getImageData(0, 0, w, h);
    inkOutline(px.data, w, h, color, rule.corners);
    g.putImageData(px, 0, 0);
    inked.set(path, { img: cv, pad: INK_PAD, width: img.width, height: img.height });
  }
}

/** Turn the inked copies on or off (the asset lab's before and after). */
export function setInk(on: boolean): void { inkOn = on; }
export const inkIsOn = (): boolean => inkOn;

/** What to draw for an image asset: its inked copy when it has one and ink is on, otherwise the file itself. */
export function drawable(path: string): Drawable | null {
  const ink = inkOn ? inked.get(path) : undefined;
  if (ink) return ink;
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
