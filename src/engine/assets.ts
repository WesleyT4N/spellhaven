// Game assets are real files under the repo's assets/ folder (PNG sheets, JSON metadata, fonts); none are written
// into the code. The browser entry (src/assetUrls.ts) hands this module the URL of every file. Images decode once
// at boot (loadImages) so drawing code can read them synchronously. Paths are relative to assets/, e.g.
// "characters/mage/walk.png".
//
// In Node (tests) nothing is registered: every lookup comes back empty and nothing draws.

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

/** A decoded image asset (after loadImages), or null. */
export const assetImage = (path: string): HTMLImageElement | null => images.get(path) ?? null;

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
