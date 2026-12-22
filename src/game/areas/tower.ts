// The inside of the mage's tower: one small square room with a fireplace in the middle of the back wall and a window
// either side of it, the alchemy bench, a bookshelf, a bed, and a rug and an armchair by the fire. The room is
// smaller than the screen, so the play scene centres it.
//
// The room is one picture (assets/props/tower-room.png, built by scripts/tower.py): a square plank floor with the
// back wall standing behind it. The map is a little bigger than the floor, so unseen solid props (`edge-...`) wall
// it in and leave the doorway open. The fire in the fireplace and the sky in the windows are drawn by
// scenes/towerView.ts. The layout is a stand-in.
import { newArea, paint, TILE, type Area, type Face, type Prop } from '../area';
import FACINGS from '../../../assets/props/facings.json';
import { TOWER_DOOR } from './hill';
import { TOP_LANDING, TOWER_TOP } from './towerTop';
import { must } from '../../must';

export const COLS = 9;
export const ROWS = 9;
const W = COLS * TILE, H = ROWS * TILE;
/** The floor, in map pixels, and how tall the back wall stands behind it. scripts/tower.py draws the picture from the same numbers. */
export const ROOM = { x0: 32, y0: 64, x1: 256, y1: 264, wall: 64 };
/** Half the width of the doorway, in the middle of the near wall. */
const DOOR = 16;
/** The fireplace's base point, in the middle of the back wall. Things that stand by the fire are placed from it. */
export const FIREPLACE = { x: 144, y: 74 };
/** The alchemy bench's base point, by the wall on the left. */
export const BENCH = { x: 62, y: 150 };
/** The top-left corner of each window's picture (32 by 48) on the back wall, either side of the fireplace. */
export const WINDOWS = [{ x: 68, y: 8 }, { x: 188, y: 8 }];
/** The foot of the stairs up to the top floor, in the back corner on the left. They stand only once that floor is open (floors.ts). */
export const STAIRS = { x: 48, y: 100 };
/** The size of those stairs, in map pixels: they climb from their foot back to the wall and up to its top. Their model (art-src/models/models.ts) is built from it. */
export const FLIGHT = { halfW: 16, deep: STAIRS.y - ROOM.y0, tall: ROOM.wall, steps: 10 };
/** The use of a piece of furniture that does nothing else: using it lifts it (furniture.ts). */
export const ARRANGE_USE = 'arrange';

const tower: Area = newArea('tower', COLS, ROWS);
paint(tower, 'planks', 0, 0, COLS, ROWS);

const prop = (id: string, sprite: string, x: number, y: number, w: number, h: number, footY: number, solid?: Prop['solid'], use?: string): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x, y, w, h, foot: { x: w / 2, y: footY }, solid, use });
/** A piece of furniture the player can move (furniture.ts). One with nothing else to do is lifted by using it. */
const movable = (p: Prop): Prop => ({ ...p, movable: true, use: p.use ?? ARRANGE_USE });

/** Something an upgrade adds to the room: standing on its bottom edge, drawn only once the upgrade is built. */
const built = (upgrade: string, sprite: string, x: number, y: number, w: number, h: number): Prop =>
  ({ id: `up-${upgrade}`, sprite: `props/upgrade-${sprite}.png`, x, y, w, h, foot: { x: w / 2, y: h - 1 }, upgrade });

type Solid = NonNullable<Prop['solid']>;
type Sizes = Record<string, Partial<Record<Face, { w: number; h: number; footY: number }>>>;
const SIZES: Sizes = FACINGS;
/** A piece's picture size facing one way, from facings.json. */
const sizeOf = (name: string, f: Face): { w: number; h: number; footY: number } => must(SIZES[name]?.[f], `the ${f} facing of ${name} (facings.json)`);

/**
 * A piece of furniture that can face four ways (area.ts, `faced`). Its art is `props/<name>.png` facing south and
 * `props/<name>-e.png`, `-n.png` and `-w.png` for the rest; scripts/tower.py cut them and wrote their sizes to
 * facings.json, which is where every size here comes from. `solid` is the ground it blocks facing south, and
 * facing north too, though no wider than that picture; `side` is the ground it blocks facing east or west.
 */
function piece(id: string, name: string, x: number, y: number, solid: Solid, side: Solid, use?: string): Prop {
  const facing = (f: Face, blocks: Solid) => {
    const size = sizeOf(name, f);
    return { sprite: f === 's' ? `props/${name}.png` : `props/${name}-${f}.png`, w: size.w, h: size.h, foot: { x: size.w / 2, y: size.footY }, solid: blocks };
  };
  const north = { ...solid, halfW: Math.min(solid.halfW, Math.floor(sizeOf(name, 'n').w / 2)) };
  return { id, x, y, ...facing('s', solid), use, faces: { e: facing('e', side), n: facing('n', north), w: facing('w', side) } };
}

/** The other facings of something lying flat (the rug, the doormat): its picture turned, blocking nothing. */
function turns(p: Prop): Prop {
  const name = p.sprite.slice('props/'.length, -'.png'.length);
  const facing = (f: 'e' | 'n' | 'w') => ({ sprite: `props/${name}-${f}.png`, w: sizeOf(name, f).w, h: sizeOf(name, f).h, foot: { x: sizeOf(name, f).w / 2, y: 0 } });
  return { ...p, faces: { e: facing('e'), n: facing('n'), w: facing('w') } };
}

/** The walls as blocks: everything outside the floor is solid, but for the doorway in the near wall. */
function edges(): Prop[] {
  const block = (id: string, x0: number, x1: number, y0: number, y1: number): Prop =>
    ({ id, sprite: '', x: (x0 + x1) / 2, y: y1, w: x1 - x0, h: y1 - y0, foot: { x: (x1 - x0) / 2, y: y1 - y0 }, solid: { halfW: (x1 - x0) / 2, up: y1 - y0, down: 0 } });
  const { x0, y0, x1, y1 } = ROOM;
  return [
    block('edge-top', 0, W, 0, y0),
    block('edge-w', 0, x0, y0, H),
    block('edge-e', x1, W, y0, H),
    block('edge-sw', x0, W / 2 - DOOR, y1, H),
    block('edge-se', W / 2 + DOOR, x1, y1, H),
  ];
}

/** Something lying flat on the floor: its ground line is its top edge, so anyone standing on it draws over it. */
const flat = (id: string, sprite: string, x: number, y: number, w: number, h: number): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x, y, w, h, foot: { x: w / 2, y: 0 } });

tower.props = [
  // the room itself: drawn first (its ground line is the top of the map), nothing about it is solid
  { id: 'room', sprite: 'props/tower-room.png', x: W / 2, y: 0, w: W, h: H, foot: { x: W / 2, y: 0 } },
  ...edges(),
  // the fireplace, in the middle of the back wall. Its fire is an effect drawn over it (scenes/towerView.ts)
  prop('fireplace', 'fireplace', FIREPLACE.x, FIREPLACE.y, 80, 78, 72, { halfW: 33, up: 12, down: 0 }),
  // the rug in front of the fire, the armchair beside it and a tea table by the armchair
  movable(turns(flat('rug', 'rug', W / 2, 88, 60, 60))),
  movable(piece('armchair', 'armchair', 198, 126, { halfW: 17, up: 10, down: 0 }, { halfW: 13, up: 14, down: 0 })),
  // a plant beside the door, the bookshelf in the back corner on the right. The one on the left is kept for the stairs
  movable(piece('plant', 'plant', 104, 246, { halfW: 8, up: 6, down: 0 }, { halfW: 8, up: 6, down: 0 })),
  movable(piece('shelf', 'bookshelf', 237, 74, { halfW: 17, up: 8, down: 2 }, { halfW: 11, up: 22, down: 0 })),
  // the alchemy bench, by the wall on the left. Its sprite follows whether it has been repaired (scenes/towerView.ts)
  movable(piece('bench', 'bench', BENCH.x, BENCH.y, { halfW: 27, up: 16, down: 2 }, { halfW: 12, up: 32, down: 0 }, 'bench')),
  // the bed, in the near corner on the right
  movable(piece('bed', 'bed', 232, 222, { halfW: 21, up: 50, down: 0 }, { halfW: 30, up: 28, down: 0 }, 'bed')),
  movable(piece('tea-table', 'tea-table', 234, 130, { halfW: 11, up: 8, down: 0 }, { halfW: 11, up: 8, down: 0 })),
  // the mat inside the door
  turns(flat('mat', 'doormat', W / 2, ROOM.y1 - 34, 48, 32)),
  // what the tower's upgrades add to the room (data/upgrades.ts): each is drawn only once it is built, and none
  // blocks the floor, so they stand where there is little walking: the stew pot left of the fireplace, the crystal
  // on its stand against the right wall between the bookshelf and the tea table, the still below the bench, the rack in the near corner on the
  // left, the rune rug flat on the floor between the fire's rug and the doormat. Spots are placeholders
  built('pot', 'pot', 90, 82, 26, 45),
  built('still', 'still', 46, 180, 24, 40),
  built('crystal', 'crystal', 244, 98, 20, 39),
  built('rack', 'rack', 64, 250, 42, 42),
  // the stairs to the top floor, which are not here at all until it is open (here.ts)
  { ...prop('stairs-up', 'tower-stairs', STAIRS.x, STAIRS.y, 34, 70, 69, { halfW: FLIGHT.halfW, up: FLIGHT.deep, down: 0 }), floor: TOWER_TOP },
  { id: 'up-door', sprite: 'props/upgrade-rug.png', x: W / 2, y: 172, w: 47, h: 27, foot: { x: 23.5, y: 0 }, upgrade: 'door' },
];

// Walking down through the doorway, at the bottom of the room, leads out to the tower's door on the hill (the other half is in hill.ts).
// The stairs lead to whatever floor this exit names: a floor put between the two later only changes the exits here and in towerTop.ts.
tower.exits = [
  { id: 'to-hill', x0: W / 2 - 16, y0: H - 7, x1: W / 2 + 16, y1: H, to: 'hill', at: { x: TOWER_DOOR.x, y: TOWER_DOOR.y + 12 }, dir: 'south' },
  { id: 'to-top', x0: STAIRS.x - 12, y0: STAIRS.y, x1: STAIRS.x + 12, y1: STAIRS.y + 8, to: TOWER_TOP, at: TOP_LANDING, dir: 'north', floor: TOWER_TOP,
    stairs: { x: STAIRS.x - 1, y: STAIRS.y - FLIGHT.deep / FLIGHT.steps / 2, steps: FLIGHT.steps, run: -FLIGHT.deep / FLIGHT.steps, rise: FLIGHT.tall / FLIGHT.steps } },
];

/** In the middle of the floor. */
tower.start = { x: 144, y: 184 };

export { tower };
