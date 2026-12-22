// The top floor of the mage's tower: one room under the roof, with three tall windows over the hills to the sea and the
// stormglass in the middle of it, where spells make tomorrow's weather (weather.ts). The stairs to it stand in the
// workshop only once the floor is open (floors.ts), and the stormglass on it only once it is built (data/upgrades.ts). None of its furniture can be moved.
//
// Like the home it is one picture (assets/props/tower-top-room.png, built by scripts/towertop.py) on a map a
// little bigger than its floor, walled in by unseen solid props. What the windows show is drawn by scenes/towerView.ts.
// The layout is a stand-in.
import type { Area } from '../area';
import { hatch, landing, newRoom, prop, walls, wayDown } from './room';

export const TOWER_TOP = 'tower-top';
/** The top-left corner of the picture of its windows (200 by 56) on the back wall. */
export const TOP_WINDOWS = { x: 44, y: 3 };
/** The stormglass's base point: over the star in the floor. */
export const GLASS_AT = { x: 150, y: 150 };
/** The near edge of the hole the stairs come up through. */
export const HATCH = { x: 66, y: 172 };
/** Where he stands when he has come up the stairs. */
export const TOP_LANDING = landing(HATCH);

const towerTop: Area = newRoom(TOWER_TOP);

towerTop.props = [
  ...walls('tower-top-room'),
  hatch(HATCH),
  // spells cast into it make tomorrow's weather
  { ...prop('stormglass', 'stormglass', GLASS_AT.x, GLASS_AT.y, 64, 100, 94, { halfW: 21, up: 18, down: 3 }), hit: { halfW: 25, up: 30, down: 8 }, upgrade: 'stormglass' },
  prop('telescope', 'telescope', 106, 98, 33, 51, 49, { halfW: 13, up: 10, down: 0 }),
  prop('star-globe', 'star-globe', 236, 92, 28, 44, 42, { halfW: 11, up: 8, down: 0 }),
  prop('star-desk', 'star-desk', 224, 214, 53, 50, 48, { halfW: 24, up: 18, down: 0 }),
  prop('plant', 'plant', 50, 246, 32, 55, 53, { halfW: 10, up: 8, down: 1 }),
];

// Down the stairs, into the workshop.
towerTop.exits = [wayDown('to-workshop', 'tower-workshop', HATCH)];
towerTop.start = { ...TOP_LANDING };

export { towerTop };
