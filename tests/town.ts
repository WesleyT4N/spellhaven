// The town map: every tile has art, the mage can stand where he starts, and the solid things block.
import assert from 'node:assert/strict';
import { canStand, COLS, cornerAt, ROWS, START, things, tileAt, TILE } from '../src/game/town';

// A tile may touch only one non-grass terrain (each atlas blends one terrain with grass), and the two diagonal
// tiles are avoided: they are stitched together by scripts/tiles.py and look rough.
for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
  const kinds = new Set([cornerAt(tx, ty), cornerAt(tx + 1, ty), cornerAt(tx, ty + 1), cornerAt(tx + 1, ty + 1)]);
  kinds.delete('grass');
  assert.ok(kinds.size <= 1, `tile ${tx},${ty} mixes ${[...kinds].join(' and ')}`);
  const t = tileAt(tx, ty);
  if (t) assert.ok(t.index !== 6 && t.index !== 9, `tile ${tx},${ty} is a diagonal (${t.terrain})`);
}

assert.ok(canStand(START.x, START.y), 'the mage starts somewhere he can stand');
assert.ok(!canStand(31.5 * TILE, 19.5 * TILE), 'the pond is not walkable');
assert.ok(!canStand(-5, 100) && !canStand(100, ROWS * TILE + 5), 'the map edge blocks');
for (const t of things) if (t.solid) assert.ok(!canStand(t.x, t.y - 1), `${t.id} blocks its own base`);
assert.equal(new Set(things.map(t => t.id)).size, things.length, 'thing ids are unique');

console.log('town ok');
