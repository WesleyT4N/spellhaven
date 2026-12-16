// Copy the stage's shaders out of src/engine/diorama.ts word for word, so the Rust slice draws with the very same GLSL.
// Run from the repo root:  node experiments/rust-wasm/bake/shaders.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const src = readFileSync('src/engine/diorama.ts', 'utf8');
const body = src.slice(src.indexOf('const VERT_FULL'), src.indexOf('export interface DioramaLight'));
const names = [...body.matchAll(/^const (\w+) =/gm)].map(m => m[1]);
const got = new Function(`${body}; return { ${names.join(', ')} };`)();
mkdirSync('experiments/rust-wasm/crate/shaders', { recursive: true });
for (const n of names) if (n !== 'COMMON') writeFileSync(`experiments/rust-wasm/crate/shaders/${n.toLowerCase()}.glsl`, got[n]);
console.log(names.join(' '));
