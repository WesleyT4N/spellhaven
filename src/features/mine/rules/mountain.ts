// The mountain: north of the town up a footpath, a stony shelf under a cliff, with the mine's mouth in the cliff
// and the lift beside it. Walking into the mouth goes down to the mine's first floor; the lift goes down to the
// deepest of every fifth floor the mage has reached (mine.ts), and has no way in until he has reached one. Its
// ground and props as data (see src/game/area.ts). Nothing spawns here. The layout is a stand-in.
import { blob, newArea, paint, patch, stroke, TILE, type Area, type Exit, type Prop } from '../../../game/area';
import { MINE, mineFloor, MOUTH_FRONT } from './floor';

export const MOUNTAIN = 'mountain';
export const COLS = 30;
export const ROWS = 20;

const mountain: Area = newArea(MOUNTAIN, COLS, ROWS);
// the stony shelf under the cliff, then the cliff itself: stone always lies between the cave rock and the grass
patch(mountain, 'stone', 0, 0, COLS, 7);
blob(mountain, 'stone', 15, 8, 9, 3.2);
/** The mountain's foot: how many rows down the rock reaches at each corner point from west to east. It comes down either side of the shelf, and steps back west of the mouth, where the old stair lies under a boulder (features/descent). */
const FOOT = [8, 7, 6, 6, 5, 4, 4, 4, 5, 5, 4, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 5, 4, 5, 5, 6, 7, 8] as const;
FOOT.forEach((rows, x) => paint(mountain, 'rock', x, 0, x, rows));
mountain.rockStands = true;
mountain.skyline = 72;
// the footpath up from the town, worn into the grass and then the stone
stroke(mountain, 'dirt', [[15, ROWS], [14.4, 17], [15.6, 14], [15, 11], [15, 8]], 2);
patch(mountain, 'forest', 0, 15, 5, ROWS);
patch(mountain, 'forest', 25, 14, COLS, ROWS);

const prop = (id: string, sprite: string, tx: number, ty: number, w: number, h: number, footX: number, footY: number, solid?: Prop['solid']): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x: Math.round(tx * TILE), y: Math.round(ty * TILE), w, h, foot: { x: footX, y: footY }, solid });
const pine = (n: number, tx: number, ty: number): Prop => ({ ...prop(`pine-${n}`, 'pine', tx, ty, 64, 96, 32, 90, { halfW: 7, up: 8, down: 2 }), tree: 'pine' });
const rock = (n: number, tx: number, ty: number): Prop => prop(`rock-${n}`, 'rock', tx, ty, 32, 32, 16, 27, { halfW: 13, up: 10, down: 1 });
const bush = (n: number, tx: number, ty: number): Prop => prop(`bush-${n}`, 'bush', tx, ty, 32, 32, 16, 27, { halfW: 11, up: 8, down: 1 });

/** The mine's mouth, set into the foot of the cliff. Its two timber posts block the ground; the dark between them is the way in. */
const mouth = prop('mine-mouth', 'mine-mouth', 15, 4.7, 66, 62, 33, 60);
/** Where the mouth stands. */
export const MOUTH_AT = { x: mouth.x, y: mouth.y } as const;
/** The lift: a cage on a rope under a timber frame. */
const lift = prop('mine-lift', 'mine-lift', 20.6, 5.4, 46, 56, 23, 54, { halfW: 18, up: 10, down: 2 });

/** Where the mountain's model is set down (art-src/models/mountain.ts writes it from here). What it stands on is rock on the map, so it blocks nothing itself. */
export const ROCK_AT = { x: COLS / 2 * TILE, y: 4.5 * TILE } as const;

mountain.props = [
  { id: 'mountain', sprite: 'props/mountain.png', ...ROCK_AT, w: 240, h: 240, foot: { x: 120, y: 240 } },
  mouth, lift,
  // the posts of the mouth, as two blocks either side of the way in
  { id: 'edge-mouth-w', sprite: '', x: mouth.x - 26, y: mouth.y, w: 1, h: 1, foot: { x: 0, y: 0 }, solid: { halfW: 7, up: 12, down: 0 } },
  { id: 'edge-mouth-e', sprite: '', x: mouth.x + 26, y: mouth.y, w: 1, h: 1, foot: { x: 0, y: 0 }, solid: { halfW: 7, up: 12, down: 0 } },
  prop('sign-town', 'sign', 16.8, 17.6, 32, 52, 14, 50, { halfW: 4, up: 4, down: 1 }),
  rock(1, 9.5, 6.4), rock(2, 24.4, 7.8), rock(3, 7.2, 10.5), rock(4, 11.4, 5.6),
  bush(1, 21.5, 12.6), bush(2, 9, 13.4),
  pine(1, 1.5, 16), pine(2, 3.8, 18.8), pine(3, 2.4, 13.2), pine(4, 27, 15.5), pine(5, 28.8, 18.4), pine(6, 25.8, 18.9), pine(7, 6.2, 15.8),
];

/**
 * Where a way into the mine puts the mage. The rules put him at the ladder of the fresh floor they make (mine.ts);
 * this is that spot on the first floor as the seed 1 lays it out, for what reads exits without a World.
 */
const IN = mineFloor(1, 1).area.start;

/** The way into the mine, and the way back to the town. */
const MOUTH: Exit = { id: 'mine-in', x0: mouth.x - 16, y0: mouth.y - 6, x1: mouth.x + 16, y1: mouth.y + 4, to: MINE, at: IN };
export const TO_TOWN: Exit = { id: 'to-town', x0: 13.5 * TILE, y0: ROWS * TILE - 14, x1: 16.5 * TILE, y1: ROWS * TILE, to: 'town', at: { x: 9.4 * TILE, y: 1.5 * TILE }, dir: 'south' };
mountain.exits = [MOUTH, TO_TOWN];
mountain.start = { x: MOUTH_FRONT.x, y: MOUTH_FRONT.y };

/** The strip in front of the lift that rides it down, once the mage has reached a lift stop. */
export const LIFT_EXIT: Exit = { id: 'mine-lift', x0: lift.x - 14, y0: lift.y + 3, x1: lift.x + 14, y1: lift.y + 11, to: MINE, at: IN };
/** The mountain with the lift working: its exits and the lift's. */
export const mountainWithLift: Area = { ...mountain, exits: [...mountain.exits, LIFT_EXIT] };

export { mountain };
