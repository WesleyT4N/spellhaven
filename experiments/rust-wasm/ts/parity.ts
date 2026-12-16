// The TypeScript twin walks the same path as the real game's mage (baked/parity.json): npx tsx experiments/rust-wasm/ts/parity.ts
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { readTown } from './town';
import { newMage, stepMage } from './mage';
const town = readTown(new Uint8Array(inflateRawSync(readFileSync(new URL('../baked/town.bin', import.meta.url)))));
const { inputs, path } = JSON.parse(readFileSync(new URL('../baked/parity.json', import.meta.url), 'utf8'));
const m = newMage(town.start.x, town.start.y);
inputs.forEach(([x, y, dodge]: [number, number, boolean], s: number) => {
  stepMage(town, m, { x, y, dodge });
  if (Math.abs(m.x - path[s][0]) > 1e-9 || Math.abs(m.y - path[s][1]) > 1e-9) throw new Error(`step ${s}: (${m.x}, ${m.y}) vs (${path[s]})`);
});
console.log(inputs.length, 'steps, all the same as the game');
