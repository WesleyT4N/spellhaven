// The overlap check: draws the HUD part by part on a canvas of its own and reports every two parts that paint the
// same pixels, and every part that runs off the screen. tests/hudBrowser.ts asks it on each shape of screen, and
// `window.spellhaven.hudClashes()` answers for the game as it stands.
import { H, view, type Ctx } from '../engine/gfx';
import { hearParts } from '../scenes/hudParts';
import { must } from '../must';

/** Two parts drawn over each other (or a part and 'the edge of the screen'), on how many game pixels, and the first of them. */
export interface Clash { a: string; b: string; pixels: number; x: number; y: number }

/** Room round the screen, so what runs off it is seen; how solid a pixel must be to count; and how many may touch (two round corners meeting). */
const MARGIN = 60, SOLID = 60, SPARE = 6;

export function hudClashes(draw: (c: Ctx) => void): Clash[] {
  const canvas = document.createElement('canvas'), w = canvas.width = view.w + MARGIN * 2, h = canvas.height = H + MARGIN * 2;
  const c = must(canvas.getContext('2d', { willReadFrequently: true }), 'a 2D canvas');
  c.imageSmoothingEnabled = false;
  c.translate(MARGIN, MARGIN);
  const masks = new Map<string, Uint8Array>();
  let now = '';
  // what was drawn since the last name goes into that part's mask, and the canvas is wiped for the next
  const collect = (): void => {
    const px = c.getImageData(0, 0, w, h).data, mask = masks.get(now) ?? new Uint8Array(w * h);
    let any = false;
    for (let i = 0; i < mask.length; i++) if ((px[i * 4 + 3] ?? 0) >= SOLID) { mask[i] = 1; any = true; }
    if (any) masks.set(now, mask);
    c.clearRect(-MARGIN, -MARGIN, w, h);
  };
  hearParts(name => { if (name !== now) { collect(); now = name; } }, () => draw(c));
  collect();

  const parts = [...masks], out: Clash[] = [];
  const compare = (a: string, b: string, both: (i: number) => boolean): void => {
    let pixels = 0, first = 0;
    for (let i = 0; i < w * h; i++) if (both(i)) { if (!pixels) first = i; pixels++; }
    if (pixels > SPARE) out.push({ a, b, pixels, x: first % w - MARGIN, y: Math.floor(first / w) - MARGIN });
  };
  const offScreen = (i: number): boolean => { const x = i % w - MARGIN, y = Math.floor(i / w) - MARGIN; return x < 0 || y < 0 || x >= view.w || y >= H; };
  parts.forEach(([a, ma], i) => {
    compare(a, 'the edge of the screen', k => ma[k] === 1 && offScreen(k));
    for (const [b, mb] of parts.slice(i + 1)) compare(a, b, k => ma[k] === 1 && mb[k] === 1);
  });
  return out;
}
