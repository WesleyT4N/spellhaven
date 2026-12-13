import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Same build as Spell VS Steel: the game reads its art from assets/ (see src/engine/assets.ts), and both builds
// pack everything into one self-contained index.html (assets as data URLs) so a build can be published as a
// playable artifact page.
// - default (dist/): the dev build, dev tools on (src/flags.ts).
// - `--mode prod` (dist-prod/): the player build, dev tools off.
export default defineConfig(({ mode }) => {
  const prod = mode === 'prod';
  return {
    plugins: [viteSingleFile()],
    define: { __DEV_TOOLS__: JSON.stringify(!prod) },
    build: { outDir: prod ? 'dist-prod' : 'dist', assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 100_000 },
  };
});
