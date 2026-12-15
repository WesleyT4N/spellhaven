import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { labSave } from './scripts/labSave.ts';

// Same builds as Spell VS Steel. The game reads its art and sound from assets/ (see src/engine/assets.ts); how
// they ship depends on the build:
// - default (dist/): the dev build, dev tools on (src/flags.ts). One self-contained index.html, assets as data URLs.
// - `--mode prod` (dist-prod/): the player build, dev tools off, also one file, so it can be published as a
//   playable artifact page.
// - `--mode native` (dist-native/): the player build for the Windows app (Electron) and the Android app
//   (Capacitor): index.html with the game's script and every asset as real files beside it, loaded by relative path.
// The dev server also lets the asset lab save tweaked JSON back into assets/ (scripts/labSave.ts).
export default defineConfig(({ mode }) => {
  const native = mode === 'native';
  const prod = mode === 'prod' || native;
  return {
    base: native ? './' : '/',
    plugins: native ? [] : [viteSingleFile(), labSave()],
    define: { __DEV_TOOLS__: JSON.stringify(!prod) },
    build: native
      ? { outDir: 'dist-native', assetsInlineLimit: 0, chunkSizeWarningLimit: 4096 }
      : { outDir: prod ? 'dist-prod' : 'dist', assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 100_000 },
  };
});
