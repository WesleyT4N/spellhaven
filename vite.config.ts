import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { labSave } from './scripts/labSave.ts';
import { squeezePng } from './scripts/squeezePng.ts';
import { makeJumps } from './src/dev/jumps.ts';
import { makeSnapshots } from './src/dev/snapshots.ts';

// The game reads its art and sound from assets/ (see src/engine/assets.ts); every build ships them as files beside
// the page, loaded by relative path (`base: './'`), so a browser fetches them in parallel, keeps them between visits
// and fetches a music track only when it first plays. Each file's name carries a hash of what it holds, so a new
// build changes the names of only the files that changed. Two kinds go into the code as data URLs instead: the model
// files (.glb, about 0.3 MB in all), because a claude.ai page cannot serve a .glb file beside it, and pictures under
// 4 KB (about 240 of them, 0.3 MB), because a claude.ai page holds at most 512 files.
// - default (dist/): the dev build, dev tools on (src/flags.ts). Published as the dev build page.
// - `--mode prod` (dist-prod/): the player build, dev tools off. Published as the main build page.
// - `--mode native` (dist-native/): the player build for the Windows app (Electron) and the Android app (Capacitor).
// - `--mode native-dev` (dist-native/): the same files with the dev tools on, for trying the dev build as an app on a phone.
// - `--mode onefile` (dist-onefile/): the player build as one self-contained index.html, every asset a data URL in
//   it, for playing straight from a downloaded file (the release's web page).
// Every build squeezes the PNGs it ships (scripts/squeezePng.ts). The dev server also lets the asset lab save
// tweaked JSON back into assets/ (scripts/labSave.ts).
// The dev build also packs in the Jump menu's starting points: the test player plays the week here, while
// building, so they come from the rules being built (src/dev/jumps.ts). The dev server leaves them out and the
// page makes them itself, so they follow the code as it is edited.
/** Pictures smaller than this many bytes go into the code (see above). */
const SMALL_PNG = 4096;

/**
 * What a build packs in for the playtest menus: the jump points, the snapshots made from them, and the snapshot
 * the page opens in, named by PREVIEW_SNAPSHOT (a PR's preview build), with the looks it opens in, named by
 * PREVIEW_LOOKS (`smooth world sound`, see src/dev/looks.ts), or in the full 3D look with PREVIEW_ROAM=1
 * (src/dev/roamPanel.ts). The player build gets none of them.
 */
function packed(prod: boolean): Record<string, string> {
  if (prod) return { __JUMPS__: 'null', __SNAPSHOTS__: 'null', __OPEN_IN__: 'null', __LOOKS__: 'null', __ROAM__: 'false' };
  const jumps = makeJumps(), snapshots = makeSnapshots(jumps), open = process.env.PREVIEW_SNAPSHOT || null;
  if (open !== null && !snapshots.some(s => s.id === open)) throw new Error(`PREVIEW_SNAPSHOT=${open} is not a snapshot (${snapshots.map(s => s.id).join(', ')})`);
  return { __JUMPS__: JSON.stringify(jumps), __SNAPSHOTS__: JSON.stringify(snapshots), __OPEN_IN__: JSON.stringify(open), __LOOKS__: JSON.stringify(process.env.PREVIEW_LOOKS || null), __ROAM__: JSON.stringify(!!process.env.PREVIEW_ROAM) };
}

/** What a pack holds that is fetched only once it is worn goes in one file of its own. */
const packChunk = (id: string): string | null => { const m = /\/packs\/(\w+)\/.*\.(?:glb|png)\?url/.exec(id); return m && (id.includes('/figures/') || m[1] === 'pixel') ? `pack-${m[1]}` : null; };

export default defineConfig(({ mode, command }) => {
  const native = mode === 'native' || mode === 'native-dev';
  const onefile = mode === 'onefile';
  const prod = mode === 'prod' || mode === 'native' || onefile;
  const outDir = native ? 'dist-native' : onefile ? 'dist-onefile' : prod ? 'dist-prod' : 'dist';
  return {
    base: './',
    // the packs (packs/, src/packUrls.ts) are for trying other looks: only the dev build has them
    resolve: { alias: prod ? [{ find: './packUrls', replacement: fileURLToPath(new URL('./src/noPacks.ts', import.meta.url)) }] : [] },
    plugins: [...(onefile ? [viteSingleFile()] : []), squeezePng(), labSave()],
    define: { __DEV_TOOLS__: JSON.stringify(!prod), ...(command === 'build' ? packed(prod) : {}) },
    build: onefile
      ? { outDir, assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 100_000 }
      : { outDir, assetsInlineLimit: (path: string, content: Buffer) => path.endsWith('.glb') || path.includes('/packs/pixel/') || (path.endsWith('.png') && content.length < SMALL_PNG), chunkSizeWarningLimit: 4096, rolldownOptions: { output: { codeSplitting: { groups: [{ name: packChunk }] } } } },
  };
});
