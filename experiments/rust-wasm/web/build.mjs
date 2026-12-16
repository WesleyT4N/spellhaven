// Put the slice together as one self-contained page: dist/index.html. Run from experiments/rust-wasm after
// `cargo build`, wasm-bindgen and wasm-opt (see README.md, or ./build.sh which does all of it).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { buildSync } from 'esbuild';

const b64 = p => readFileSync(p).toString('base64');
const png = p => `data:image/png;base64,${b64(p)}`;
const glue = readFileSync('pkg/spellhaven_rs.js', 'utf8').replace(/^export \{[^}]*\};?$/gm, '').replace(/^export /gm, '').replace(/import\.meta\.url/g, 'location.href');
const bench = buildSync({ entryPoints: ['web/bench.ts'], bundle: true, format: 'iife', globalName: 'tsBench', write: false, minify: true }).outputFiles[0].text;
const page = readFileSync('web/page.html', 'utf8')
  .replace('%GROUND%', png('baked/ground.png'))
  .replace('%ATLAS%', png('baked/atlas-crop.png'))
  .replace('%WALK%', png('../../assets/characters/mage/walk.png'))
  .replace('%DODGE%', png('../../assets/characters/mage/dodge.png'))
  .replace('%IDLE%', png('../../assets/characters/mage/idle.png'))
  .replace('%BENCH%', () => bench)
  .replace('%GLUE%', () => glue)
  .replace('%WASM%', b64('pkg/opt.wasm'));
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', page);
console.log('dist/index.html', page.length, 'bytes; wasm', readFileSync('pkg/opt.wasm').length, 'glue', glue.length);
