// The inside of the mage's tower: one small square room with a fireplace in the middle of the back wall and a window
// either side of it, the alchemy bench (until there is a workshop for it), a bookshelf, a bed, and a rug and an armchair by the fire. The room is
// smaller than the screen, so the play scene centres it.
//
// The room is one picture (assets/props/tower-room.png, built by scripts/tower.py): a square plank floor with the
// back wall standing behind it. The map is a little bigger than the floor, so unseen solid props (`edge-...`) wall
// it in and leave the doorway open. The fire in the fireplace and the sky in the windows are drawn by
// scenes/towerView.ts. The layout is a stand-in.
import { TILE, type Area } from '../area';
import { TOWER_DOOR } from './hill';
import { built, COLS, flat, movable, newRoom, piece, prop, ROOM, ROWS, stairsUp, turns, walls, wayUp } from './room';
import { WORK_LANDING, WORKSHOP } from './workshop';

const W = COLS * TILE, H = ROWS * TILE;
/** The fireplace's base point, in the middle of the back wall. Things that stand by the fire are placed from it. */
export const FIREPLACE = { x: 144, y: 74 };
/** The alchemy bench's base point, by the wall on the left. */
export const BENCH = { x: 62, y: 150 };
/** The top-left corner of each window's picture (32 by 48) on the back wall, either side of the fireplace. */
export const WINDOWS = [{ x: 68, y: 8 }, { x: 188, y: 8 }];

const tower: Area = newRoom('tower');

tower.props = [
  ...walls('tower-room', true),
  // the fireplace, in the middle of the back wall. Its fire is an effect drawn over it (scenes/towerView.ts)
  prop('fireplace', 'fireplace', FIREPLACE.x, FIREPLACE.y, 80, 78, 72, { halfW: 33, up: 12, down: 0 }),
  // the rug in front of the fire, the armchair beside it and a tea table by the armchair
  movable(turns(flat('rug', 'rug', W / 2, 88, 60, 60))),
  movable(piece('armchair', 'armchair', 198, 126, { halfW: 17, up: 10, down: 0 }, { halfW: 13, up: 14, down: 0 })),
  // a plant beside the door, the bookshelf in the back corner on the right. The one on the left is kept for the stairs
  movable(piece('plant', 'plant', 104, 246, { halfW: 8, up: 6, down: 0 }, { halfW: 8, up: 6, down: 0 })),
  movable(piece('shelf', 'bookshelf', 237, 74, { halfW: 17, up: 8, down: 2 }, { halfW: 11, up: 22, down: 0 })),
  // the alchemy bench, by the wall on the left. Its sprite follows whether it has been repaired (scenes/towerView.ts),
  // and it goes up to the workshop once that floor stands (workshop.ts)
  { ...movable(piece('bench', 'bench', BENCH.x, BENCH.y, { halfW: 27, up: 16, down: 2 }, { halfW: 12, up: 32, down: 0 }, 'bench')), until: WORKSHOP },
  // the bed, in the near corner on the right
  movable(piece('bed', 'bed', 232, 222, { halfW: 21, up: 50, down: 0 }, { halfW: 30, up: 28, down: 0 }, 'bed')),
  movable(piece('tea-table', 'tea-table', 234, 130, { halfW: 11, up: 8, down: 0 }, { halfW: 11, up: 8, down: 0 })),
  // the mat inside the door
  turns(flat('mat', 'doormat', W / 2, ROOM.y1 - 34, 48, 32)),
  // what the tower's upgrades add to the room (data/upgrades.ts): each is drawn only once it is built, and none
  // blocks the floor, so they stand where there is little walking: the stew pot left of the fireplace, the crystal
  // on its stand against the right wall between the bookshelf and the tea table, the rack in the near corner on the
  // left, the rune rug flat on the floor between the fire's rug and the doormat. Spots are placeholders
  built('pot', 'pot', 90, 82, 26, 45),
  built('crystal', 'crystal', 244, 98, 20, 39),
  built('rack', 'rack', 64, 250, 42, 42),
  // the stairs up to the workshop
  stairsUp(WORKSHOP),
  { id: 'up-door', sprite: 'props/upgrade-rug.png', x: W / 2, y: 172, w: 47, h: 27, foot: { x: 23.5, y: 0 }, upgrade: 'door' },
];

// Walking down through the doorway, at the bottom of the room, leads out to the tower's door on the hill (the other half is in hill.ts).
tower.exits = [
  { id: 'to-hill', x0: W / 2 - 16, y0: H - 7, x1: W / 2 + 16, y1: H, to: 'hill', at: { x: TOWER_DOOR.x, y: TOWER_DOOR.y + 12 }, dir: 'south' },
  wayUp('to-workshop', WORKSHOP, WORK_LANDING),
];

/** In the middle of the floor. */
tower.start = { x: 144, y: 184 };

export { tower };
