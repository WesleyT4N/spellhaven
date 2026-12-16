// The page's speed test: the game's own TypeScript ink pass (src/engine/ink.ts) against the Rust one, on the same
// pixels in the same browser. Bundled into the page by build.mjs.
import { inkOutline } from '../../../src/engine/ink';
export function inkTs(rgba: Uint8ClampedArray, w: number, h: number): number {
  return inkOutline(rgba, w, h, { color: '#17121c', corners: false, tint: 1 });
}
