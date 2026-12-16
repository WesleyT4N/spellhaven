import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { labSave } from './scripts/labSave.ts';
import { squeezePng } from './scripts/squeezePng.ts';
import { makeJumps } from './src/dev/jumps.ts';

// The game reads its art and sound from assets/ (see src/engine/assets.ts); every build ships them as files beside
// the page, loaded by relative path (`base: './'`), so a browser fetches them in parallel, keeps them between visits
// and fetches a music track only when it first plays. Each file's name carries a hash of what it holds, so a new
// build changes the names of only the files that changed. The model files (.glb, about 0.3 MB in all) are the
// exception: they go into the code as data URLs, because a claude.ai page cannot serve a .glb file beside it.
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
export default defineConfig(({ mode, command }) => {
  const native = mode === 'native' || mode === 'native-dev';
  const onefile = mode === 'onefile';
  const prod = mode === 'prod' || mode === 'native' || onefile;
  const outDir = native ? 'dist-native' : onefile ? 'dist-onefile' : prod ? 'dist-prod' : 'dist';
  return {
    base: './',
    plugins: [...(onefile ? [viteSingleFile()] : []), squeezePng(), labSave()],
    define: { __DEV_TOOLS__: JSON.stringify(!prod), ...(command === 'build' ? { __JUMPS__: JSON.stringify(prod ? null : makeJumps()) } : {}) },
    build: onefile
      ? { outDir, assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 100_000 }
      : { outDir, assetsInlineLimit: (path: string) => path.endsWith('.glb'), chunkSizeWarningLimit: 4096 },
  };
});
