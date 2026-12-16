import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { labSave } from './scripts/labSave.ts';
import { makeJumps } from './src/dev/jumps.ts';

// Same builds as Spell VS Steel. The game reads its art and sound from assets/ (see src/engine/assets.ts); how
// they ship depends on the build:
// - default (dist/): the dev build, dev tools on (src/flags.ts). One self-contained index.html, assets as data URLs.
// - `--mode prod` (dist-prod/): the player build, dev tools off, also one file, so it can be published as a
//   playable artifact page.
// - `--mode native` (dist-native/): the player build for the Windows app (Electron) and the Android app
//   (Capacitor): index.html with the game's script and every asset as real files beside it, loaded by relative path.
// - `--mode native-dev` (dist-native/): the same files with the dev tools on, for trying the dev build as an app on a phone.
// The dev server also lets the asset lab save tweaked JSON back into assets/ (scripts/labSave.ts).
// The dev build also packs in the Jump menu's starting points: the test player plays the week here, while
// building, so they come from the rules being built (src/dev/jumps.ts). The dev server leaves them out and the
// page makes them itself, so they follow the code as it is edited.
export default defineConfig(({ mode, command }) => {
  const native = mode === 'native' || mode === 'native-dev';
  const prod = mode === 'prod' || mode === 'native';
  return {
    base: native ? './' : '/',
    plugins: native ? [] : [viteSingleFile(), labSave()],
    define: { __DEV_TOOLS__: JSON.stringify(!prod), ...(command === 'build' ? { __JUMPS__: JSON.stringify(prod ? null : makeJumps()) } : {}) },
    build: native
      ? { outDir: 'dist-native', assetsInlineLimit: 0, chunkSizeWarningLimit: 4096 }
      : { outDir: prod ? 'dist-prod' : 'dist', assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 100_000 },
  };
});
