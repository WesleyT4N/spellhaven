// The TypeScript side of the parity test: walk and dodge the real mage (src/game/mage.ts) round the town with a
// made-up run of inputs, with nobody else about, and write where he is after every step. crate/tests/parity.rs
// runs the Rust port over the same inputs and checks it lands on the same spot each step.
// Run from the repo root:  npx tsx experiments/rust-wasm/bake/parity.ts
import { writeFileSync } from 'node:fs';
import { newWorld } from '../../../src/game/world';
import { stepMage } from '../../../src/game/mage';
import { stateHere } from '../../../src/game/world';
import { IDLE } from '../../../src/game/intent';
import { areaOf } from '../../../src/game/areas';

const w = newWorld(1);
w.mage.area = 'town';
const start = areaOf('town').start;
w.mage.x = start.x; w.mage.y = start.y;
const inputs: Array<[number, number, boolean]> = [], path: number[][] = [];
let seed = 7;
for (let s = 0; s < 6000; s++) {
  if (s % 20 === 0) seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
  const r = seed >>> 16, i: [number, number, boolean] = [(r % 3) - 1, (Math.floor(r / 3) % 3) - 1, s % 37 === 0];
  stateHere(w).actors.length = 0;
  stepMage(w, { ...IDLE, x: i[0], y: i[1], dodge: i[2] }, []);
  inputs.push(i); path.push([w.mage.x, w.mage.y]);
}
writeFileSync('experiments/rust-wasm/baked/parity.json', JSON.stringify({ start, inputs, path }));
console.log('end', w.mage.x, w.mage.y);
