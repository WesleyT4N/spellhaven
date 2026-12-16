// Put the Bevy slice together as one self-contained page: dist/index.html (the wasm inlined as base64).
// Run from experiments/bevy after build.sh's cargo, wasm-bindgen and wasm-opt steps.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const glue = readFileSync('pkg/spellhaven_bevy.js', 'utf8')
  .replace(/^export \{[^}]*\};?$/gm, '').replace(/^export default [^;]*;?$/gm, '').replace(/^export /gm, '')
  .replace(/import\.meta\.url/g, 'location.href');
const wasm = readFileSync('pkg/opt.wasm');
const html = readFileSync('web/page.html', 'utf8').replace('%GLUE%', () => glue).replace('%WASM_SIZE%', String(wasm.length));
// dist/index.html: one file, the engine inlined (for local runs and the timing scripts)
const page = html.replace('%WASM%', () => wasm.toString('base64'));
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', page);
// dist-web/: the page and the engine as two files, for the published preview (one page may be at most 16 MiB)
mkdirSync('dist-web', { recursive: true });
writeFileSync('dist-web/index.html', html.replace('%WASM%', ''));
writeFileSync('dist-web/spellhaven_bevy.wasm', wasm);
console.log('dist/index.html', page.length, 'bytes; wasm', wasm.length, 'glue', glue.length);
