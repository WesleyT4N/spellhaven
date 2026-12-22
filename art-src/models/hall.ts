// The models of the queen's hall: its pillars, its braziers and her throne, fitted to their pictures
// (scripts/queenart.py) with the same kit as every other model (models.ts), and written by the same `npm run models`.
import type { Model, UV, V } from '../../src/engine/modelFile';
import { Kit, T } from './models';

/** Where a block turned corner-on wears its picture: the rows of its two outer edges, top and foot, and of the edge toward the viewer. */
interface Rows { side: [number, number]; front: [number, number] }

/** A pillar, drawn with a corner toward the viewer: a stack of square blocks, each turned an eighth of a turn. */
function pillar(): Model {
  const MID = 20, k = new Kit(MID, 104), BACK = 2, FLAT = 0.45; // FLAT: how deep a corner stands for its width, as the picture is drawn
  const block = (half: number, h0: number, h1: number, r: Rows): void => {
    const deep = half * FLAT, at = (dx: number, dy: number, h: number): V => [dx * half, BACK + dy * deep, h];
    const l: [UV, UV] = [[MID - half, r.side[0]], [MID - half, r.side[1]]], f: [UV, UV] = [[MID, r.front[0]], [MID, r.front[1]]], e: [UV, UV] = [[MID + half, r.side[0]], [MID + half, r.side[1]]];
    const wall = (a: [number, number], b: [number, number], ua: [UV, UV], ub: [UV, UV], shade: number): void => {
      k.m.faces.push({ p: [at(a[0], a[1], h1), at(b[0], b[1], h1), at(a[0], a[1], h0), at(b[0], b[1], h0)], uv: [ua[0], ub[0], ua[1], ub[1]], shade });
    };
    wall([-1, 0], [0, -1], l, f, 1); wall([0, -1], [1, 0], f, e, 1);
    // the two sides the picture does not show wear the ones it does
    wall([1, 0], [0, 1], e, f, 0.8); wall([0, 1], [-1, 0], f, l, 0.8);
  };
  /** The level top of a block, cut in two so the far half can wear the near half turned over. */
  const top = (half: number, h: number, side: number, front: number, back: number): void => {
    const deep = half * FLAT, L: V = [-half, BACK, h], R: V = [half, BACK, h], F: V = [0, BACK - deep, h], B: V = [0, BACK + deep, h];
    const l: UV = [MID - half, side], r: UV = [MID + half, side];
    k.tri(F, R, L, [MID, front], r, l).tri(B, L, R, [MID, back], l, r);
  };
  block(19, 0, 6, { side: [96.5, 102], front: [104.5, 111] }); top(19, 6, 96, 104, 104);
  block(14, 6, 12, { side: [90.5, 95.5], front: [94.5, 101] }); top(14, 12, 91, 95, 95);
  block(8, 12, 78, { side: [36, 88], front: [36, 93] });
  block(10.3, 77, 87, { side: [21, 28.5], front: [21, 33] });
  block(14, 86, 91, { side: [12, 16], front: [17, 21] }); top(14, 91, 11.5, 16.5, 6);
  return k.m;
}

/** A brazier: a stone bowl of coals over a ring of embers. */
function brazier(): Model {
  const k = new Kit(20, 48), n = 12;
  /** A round wall between two rings, each its own width, depth and height, wearing the picture it covers. */
  const between = (cy: number, [r1, d1, h1]: V, [r0, d0, h0]: V): void => {
    const at = (i: number, r: number, d: number, h: number): V => { const a = Math.PI * i / n; return [-r * Math.cos(a), cy - d * Math.sin(a), h]; };
    for (let i = 0; i < n; i++) k.same(at(i, r1, d1, h1), at(i + 1, r1, d1, h1), at(i, r0, d0, h0), at(i + 1, r0, d0, h0));
  };
  k.lid(0, 29, 40, 48, 4); between(6, [20, 10, 4], [20, 10, 0]);
  between(10, [20, 10, 28], [19.5, 10, 23]); between(10, [19.5, 10, 23], [10, 5, 10]);
  k.lid(0, 0, 40, 20, 28);
  return k.m;
}

/** Her throne: a round step, a seat with its arms, and the tall back standing behind. */
function throne(): Model {
  const k = new Kit(40, 108), SEAT = 2, BACK = 17;
  k.lid(5, 98, 75, 108, 4).wall(5, 108, 75, 112, -4);
  k.wall(22, 87, 58, 99, SEAT).flat(22, 72, 58, 87, SEAT);
  k.wall(12, 0, 69, 72, BACK);
  for (const [x0, x1, edge] of [[7, 23, 12], [57, 73, 68]] as const) {
    k.wall(x0, 71, x1, 99, 0).flat(x0, 64, x1, 71, 0);
    k.wrap(-1, x0, 71, 99, 0, BACK, edge - 4, edge + 2).wrap(1, x1, 71, 99, 0, BACK, edge + 2, edge - 4);
    k.tiled([x0 - 40, BACK, 37], [x1 - 40, BACK, 37], [x0 - 40, 7, 37], [x1 - 40, 7, 37], T(x0 + 3, 65, 9, 5), 0.8);
  }
  return k.m;
}

export const HALL_SOURCES: Readonly<Record<string, Model[]>> = {
  'props/hall-pillar.png': [pillar()],
  'props/hall-brazier.png': [brazier()],
  'props/hall-throne.png': [throne()],
};
