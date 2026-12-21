// The asset files a build or the dev server hands the game (scripts/assetPacks.ts makes this module; src/assetUrls.ts
// is its one reader; the types are the PicturePack and SoundPack of src/engine/assets.ts): the URL of every file served on its own, and the packs that hold the rest.
declare module 'virtual:asset-files' {
  export const urls: Record<string, string>;
  /** The packed pictures: none from the dev server, which serves each PNG on its own. */
  export const pictures: Array<{ url: string; cells: Record<string, readonly [number, number, number, number]> }>;
  /** The packed short sounds, or null from the dev server. */
  export const sounds: { url: string; spans: Record<string, readonly [number, number]> } | null;
}
