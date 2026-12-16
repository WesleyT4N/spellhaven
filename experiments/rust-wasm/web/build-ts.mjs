// Put the TypeScript twin together as one self-contained page: dist-ts/index.html, the same page as the Rust one
// (web/page.html) without the speed test. Run from experiments/rust-wasm: NODE_PATH=../../node_modules node web/build-ts.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { buildSync } from 'esbuild';

const png = p => `data:image/png;base64,${readFileSync(p).toString('base64')}`;
const js = buildSync({ entryPoints: ['ts/main.ts'], bundle: true, format: 'iife', minify: true, write: false, target: 'es2022',
  loader: { '.glsl': 'text' }, define: { TOWN_BIN_B64: JSON.stringify(readFileSync('baked/town.bin').toString('base64')) } }).outputFiles[0].text;
let page = readFileSync('web/page.html', 'utf8');
page = page.slice(0, page.indexOf('<script>%BENCH%</script>')) + `<script>${js.replace(/<\/script/g, '<\\/script')}</script>\n</body>\n</html>\n`;
page = page
  .replace('<button id="speed">Speed test</button>', '')
  .replace('<title>Spellhaven: Rust WebAssembly experiment</title>', '<title>Spellhaven: TypeScript twin of the Rust experiment</title>')
  .replace(/<meta name="claude:search" content="[^"]*">/, '<meta name="claude:search" content="A playable test slice of the cozy wizard life sim Spellhaven, written in TypeScript the same way as its Rust WebAssembly twin, to compare the two languages fairly. Walk the young mage round the lit 3D pixel-art town and dash about; a frame timer shows how long each frame takes.">')
  .replace('%GROUND%', png('baked/ground.png')).replace('%ATLAS%', png('baked/atlas-crop.png'))
  .replace('%WALK%', png('../../assets/characters/mage/walk.png')).replace('%DODGE%', png('../../assets/characters/mage/dodge.png'))
  .replace('%IDLE%', png('../../assets/characters/mage/idle.png'));
mkdirSync('dist-ts', { recursive: true });
writeFileSync('dist-ts/index.html', page);
console.log('dist-ts/index.html', page.length, 'bytes; script', js.length);
