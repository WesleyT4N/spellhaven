// The queen's hall, deep under the mountain: a wide paved room cut out of the rock, two rows of pillars, braziers along the walls,
// and her throne at the head of it. The mage comes in at the south. While the duel is on the door is shut, and the way
// out opens again once she is gone. Ground and props as data (see src/game/area.ts). The old stair leads
// here (features/descent/).
import { newArea, paint, TILE, type Area, type Exit, type Prop } from '../../../game/area';

export const HALL = 'hall';
export const COLS = 22, ROWS = 16;
/** The floor, in tiles: from the foot of the north wall to the south wall, and between the side walls. */
const FLOOR = { x0: 3, y0: 3, x1: 19, y1: 13 } as const;
/** The part of it an attack across the hall covers, in map pixels. */
export const ROOM = { x0: (FLOOR.x0 - 0.5) * TILE, y0: (FLOOR.y0 - 0.5) * TILE, x1: (FLOOR.x1 + 0.5) * TILE, y1: (FLOOR.y1 + 0.5) * TILE } as const;
const MID = COLS / 2;

const base: Area = newArea(HALL, COLS, ROWS);
paint(base, 'rock', 0, 0, COLS, ROWS);
paint(base, 'stone', FLOOR.x0, FLOOR.y0, FLOOR.x1, FLOOR.y1);
paint(base, 'stone', MID - 1, FLOOR.y1, MID + 1, ROWS); // the door
// a paved way from the door to the foot of the throne, and a round of it where she stands
paint(base, 'cobble', MID - 1, 6, MID + 1, FLOOR.y1 - 1);
paint(base, 'cobble', MID - 3, 5, MID + 3, 7);

const prop = (id: string, sprite: string, tx: number, ty: number, w: number, h: number, footX: number, footY: number, solid: Prop['solid']): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x: Math.round(tx * TILE), y: Math.round(ty * TILE), w, h, foot: { x: footX, y: footY }, solid });
const pillar = (n: number, tx: number, ty: number): Prop => prop(`pillar-${n}`, 'hall-pillar', tx, ty, 40, 112, 20, 104, { halfW: 13, up: 14, down: 6 });
const brazier = (n: number, tx: number, ty: number): Prop => prop(`brazier-${n}`, 'hall-brazier', tx, ty, 40, 52, 20, 48, { halfW: 11, up: 10, down: 2 });

base.props = [
  // what the last mage drew on the floor inside the door, before she went home again: which element stops which
  { id: 'chalk', sprite: 'props/hall-chalk.png', x: Math.round(14.2 * TILE), y: Math.round(10.9 * TILE), w: 92, h: 72, foot: { x: 46, y: 72 } },
  prop('throne', 'hall-throne', MID, 3.7, 80, 112, 40, 108, { halfW: 30, up: 18, down: 2 }),
  // the pillars stand well out from the walls: a fireball stops at one, so each is somewhere to stand behind
  pillar(1, 6, 6), pillar(2, 16, 6), pillar(3, 6, 10.6), pillar(4, 16, 10.6),
  brazier(1, 7.6, 3.4), brazier(2, 14.4, 3.4), brazier(3, 3.4, 8.2), brazier(4, 18.6, 8.2), brazier(5, 8.4, 13.2), brazier(6, 13.6, 13.2),
];
base.start = { x: MID * TILE, y: 12.3 * TILE };

/** Where she waits for him, in front of her throne. */
export const HER_PLACE = { x: MID * TILE, y: 5.4 * TILE } as const;
/** Where she glides to between her spells. */
export const HER_SPOTS: ReadonlyArray<{ x: number; y: number }> = [
  HER_PLACE, ...[[8, 7], [14, 7], [11, 8.6], [4.6, 5], [17.4, 5], [8.4, 11], [13.6, 11], [4.4, 11.6], [17.6, 11.6]].map(([x = 0, y = 0]) => ({ x: x * TILE, y: y * TILE })),
];

/** The way out comes up on the mountain, in front of the old stair there (features/descent/rules/stair.ts). */
const OUTSIDE = { area: 'mountain', x: Math.round(12.1 * TILE), y: 5 * TILE + 34 } as const;
const OUT: Exit = { id: 'hall-out', x0: (MID - 1.5) * TILE, y0: ROWS * TILE - 14, x1: (MID + 1.5) * TILE, y1: ROWS * TILE, to: OUTSIDE.area, at: { x: OUTSIDE.x, y: OUTSIDE.y }, dir: 'south' };
/** The way in, where her barrier stands while the duel is on. */
export const DOOR = { x: MID * TILE, y: (FLOOR.y1 + 1) * TILE, halfW: 1.5 * TILE } as const;

/** The hall with its way out open, and with it shut. */
export const hallOpen: Area = { ...base, exits: [OUT] };
export const hallShut: Area = { ...base, props: [...base.props, { id: 'hall-door', sprite: '', x: DOOR.x, y: DOOR.y, w: 1, h: 1, foot: { x: 0, y: 0 }, solid: { halfW: DOOR.halfW, up: 6, down: 6 } }] };
