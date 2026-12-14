import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The script editor page (script/editor/index.html) with its previews of the game (src/dev/scriptPreview.ts)
// packed into one self-contained file, dist-editor/index.html, which is what gets published. See docs/SCRIPT.md.
export default defineConfig({
  root: 'script/editor',
  plugins: [viteSingleFile()],
  define: { __DEV_TOOLS__: 'false' },
  build: { outDir: '../../dist-editor', emptyOutDir: true, assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 100_000 },
});
