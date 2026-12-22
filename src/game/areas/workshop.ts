// The workshop, the middle floor of the mage's tower: one room with the alchemy bench under its two windows, a shelf of
// jars, a worktable and an iron stove. The stairs from the home come up through the floor on the right, and those to the
// top floor climb the back wall on the left once that floor stands (floors.ts). The bench stands here from the day the floor does:
// until then it is in the home (tower.ts).
//
// Like the home it is one picture (assets/props/tower-workshop-room.png, built by scripts/workshop.py), walled in by
// unseen solid props, and the windows' sky is drawn by scenes/towerView.ts. The layout is a stand-in.
import type { Area } from '../area';
import { built, hatch, landing, movable, newRoom, piece, prop, stairsUp, walls, wayDown, wayUp } from './room';
import { TOP_LANDING, TOWER_TOP } from './towerTop';

export const WORKSHOP = 'tower-workshop';
/** The near edge of the hole the stairs come up through. */
export const WORK_HATCH = { x: 222, y: 172 };
/** Where he stands when he has come up them. */
export const WORK_LANDING = landing(WORK_HATCH);
/** The top-left corner of each window's picture (32 by 48) on the back wall, over the bench. */
export const WORK_WINDOWS = [{ x: 118, y: 8 }, { x: 166, y: 8 }];
/** The alchemy bench's id here. In the home it is another prop, so each room keeps its own place for it (`world.tower.layout`). */
export const WORKBENCH = 'workbench';

const workshop: Area = newRoom(WORKSHOP, 'stone');

workshop.props = [
  ...walls('tower-workshop-room'),
  stairsUp(TOWER_TOP),
  hatch(WORK_HATCH),
  movable(piece(WORKBENCH, 'bench', 143, 92, { halfW: 27, up: 16, down: 2 }, { halfW: 12, up: 32, down: 0 }, 'bench')),
  // what the copper still adds, once it is built (data/upgrades.ts): beside the bench, and nothing he can walk into
  built('still', 'still', 184, 88, 24, 40),
  // the stove, which keeps the room warm and lit
  prop('stove', 'stove', 236, 84, 39, 64, 60, { halfW: 15, up: 12, down: 1 }),
  // furniture he can move. These have the one view, so they cannot be turned
  movable(prop('jars', 'jar-shelf', 90, 76, 54, 76, 74, { halfW: 22, up: 9, down: 2 })),
  movable(prop('worktable', 'worktable', 104, 192, 82, 54, 52, { halfW: 37, up: 22, down: 0 })),
  movable(prop('crates', 'supply-crates', 62, 250, 52, 55, 53, { halfW: 23, up: 16, down: 0 })),
];

// Down the stairs into the home, and up to the top floor.
workshop.exits = [wayDown('to-tower', 'tower', WORK_HATCH), wayUp('to-top', TOWER_TOP, TOP_LANDING)];
workshop.start = { ...WORK_LANDING };

export { workshop };
