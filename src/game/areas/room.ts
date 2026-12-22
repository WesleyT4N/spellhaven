// What the rooms of the mage's tower are built from. Each floor is one room of the same size: one picture for its floor and
// back wall, unseen solid props (`edge-...`) that wall it in, and its furniture. Its map is a little bigger than its floor.
// Here are the numbers they share, the helpers that make a piece of furniture, and the stairs between them, which
// climb away from the viewer: a flight against the back wall leads up, and comes out of a railed hole in the floor above.
import { newArea, paint, TILE, type Area, type Exit, type Face, type Prop, type Terrain } from '../area';
import FACINGS from '../../../assets/props/facings.json';
import { must } from '../../must';

export const COLS = 9;
export const ROWS = 9;
const W = COLS * TILE, H = ROWS * TILE;
/** The floor, in map pixels, and how tall the back wall stands behind it. scripts/tower.py, towertop.py and workshop.py draw the pictures from the same numbers. */
export const ROOM = { x0: 32, y0: 64, x1: 256, y1: 264, wall: 64 };
/** Half the width of the home's doorway, in the middle of the near wall. */
const DOOR = 16;
/** The size of the stairs up, in map pixels: they climb from their foot back to the wall and up to its top. Their model (art-src/models/models.ts) is built from it. */
export const FLIGHT = { halfW: 16, deep: 36, tall: ROOM.wall, steps: 10 };
/** Where the foot of the stairs up is, in a room that has them: in the back corner on the left. */
export const STAIRS = { x: ROOM.x0 + FLIGHT.halfW, y: ROOM.y0 + FLIGHT.deep };
/** Where he stands when he has come back down them. */
export const FOOT_OF_STAIRS = { x: STAIRS.x, y: STAIRS.y + 22 };
/** The size of the hole stairs come up through, and the stairs in it: how many and how far down each is from the one above. They end at its far edge, the highest level with the floor. */
export const STAIRWELL = { halfW: 14, deep: 38, steps: 8, rise: 4.6 };
/** Where he stands when he has come up through a hole whose near edge is at `hatch`. */
export const landing = (hatch: { x: number; y: number }): { x: number; y: number } => ({ x: hatch.x, y: hatch.y - STAIRWELL.deep - 20 });
/** The use of a piece of furniture that does nothing else: using it lifts it (furniture.ts). */
export const ARRANGE_USE = 'arrange';

/** An empty room: its floor, and nothing on it yet. The picture lies over the floor, which says what a footstep sounds like. */
export function newRoom(id: string, floor: Terrain = 'planks'): Area {
  const room = newArea(id, COLS, ROWS);
  paint(room, floor, 0, 0, COLS, ROWS);
  return room;
}

/** A prop by its picture's name, standing on the middle of the picture at `footY`. */
export const prop = (id: string, sprite: string, x: number, y: number, w: number, h: number, footY: number, solid?: Prop['solid'], use?: string): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x, y, w, h, foot: { x: w / 2, y: footY }, solid, use });
/** A piece of furniture the player can move (furniture.ts). One with nothing else to do is lifted by using it. */
export const movable = (p: Prop): Prop => ({ ...p, movable: true, use: p.use ?? ARRANGE_USE });

/** Something an upgrade adds to the room: standing on its bottom edge, drawn only once the upgrade is built. */
export const built = (upgrade: string, sprite: string, x: number, y: number, w: number, h: number): Prop =>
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
export function piece(id: string, name: string, x: number, y: number, solid: Solid, side: Solid, use?: string): Prop {
  const facing = (f: Face, blocks: Solid) => {
    const size = sizeOf(name, f);
    return { sprite: f === 's' ? `props/${name}.png` : `props/${name}-${f}.png`, w: size.w, h: size.h, foot: { x: size.w / 2, y: size.footY }, solid: blocks };
  };
  const north = { ...solid, halfW: Math.min(solid.halfW, Math.floor(sizeOf(name, 'n').w / 2)) };
  return { id, x, y, ...facing('s', solid), use, faces: { e: facing('e', side), n: facing('n', north), w: facing('w', side) } };
}

/** The other facings of something lying flat (the rug, the doormat): its picture turned, blocking nothing. */
export function turns(p: Prop): Prop {
  const name = p.sprite.slice('props/'.length, -'.png'.length);
  const facing = (f: 'e' | 'n' | 'w') => ({ sprite: `props/${name}-${f}.png`, w: sizeOf(name, f).w, h: sizeOf(name, f).h, foot: { x: sizeOf(name, f).w / 2, y: 0 } });
  return { ...p, faces: { e: facing('e'), n: facing('n'), w: facing('w') } };
}

/** Something lying flat on the floor: its ground line is its top edge, so anyone standing on it draws over it. */
export const flat = (id: string, sprite: string, x: number, y: number, w: number, h: number): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x, y, w, h, foot: { x: w / 2, y: 0 } });

/** The room itself (its picture, drawn first and not solid) and its walls as blocks: everything outside the floor is solid, but for the doorway in the near wall of a room with a `door`. */
export function walls(picture: string, door = false): Prop[] {
  const block = (id: string, x0: number, x1: number, y0: number, y1: number): Prop =>
    ({ id, sprite: '', x: (x0 + x1) / 2, y: y1, w: x1 - x0, h: y1 - y0, foot: { x: (x1 - x0) / 2, y: y1 - y0 }, solid: { halfW: (x1 - x0) / 2, up: y1 - y0, down: 0 } });
  const { x0, y0, x1, y1 } = ROOM;
  return [
    { id: 'room', sprite: `props/${picture}.png`, x: W / 2, y: 0, w: W, h: H, foot: { x: W / 2, y: 0 } },
    block('edge-top', 0, W, 0, y0),
    block('edge-w', 0, x0, y0, H),
    block('edge-e', x1, W, y0, H),
    ...(door ? [block('edge-sw', x0, W / 2 - DOOR, y1, H), block('edge-se', W / 2 + DOOR, x1, y1, H)] : [block('edge-s', x0, x1, y1, H)]),
  ];
}

/** The stairs up to a floor, against the back wall: they are not in the room at all until it stands (here.ts). */
export const stairsUp = (floor: string): Prop => ({ ...prop('stairs-up', 'tower-stairs', STAIRS.x, STAIRS.y, 34, 70, 69, { halfW: FLIGHT.halfW, up: FLIGHT.deep, down: 0 }), floor });
/** The way up them, to where he comes out on that floor. */
export const wayUp = (id: string, to: string, at: { x: number; y: number }): Exit => ({
  id, x0: STAIRS.x - 12, y0: STAIRS.y, x1: STAIRS.x + 12, y1: STAIRS.y + 8, to, at, dir: 'north', floor: to,
  stairs: { x: STAIRS.x - 1, y: STAIRS.y - FLIGHT.deep / FLIGHT.steps / 2, steps: FLIGHT.steps, run: -FLIGHT.deep / FLIGHT.steps, rise: FLIGHT.tall / FLIGHT.steps },
});
/** The hole the stairs come up through, railed on three sides: he goes down it from its open far side. */
export const hatch = (at: { x: number; y: number }): Prop =>
  ({ ...prop('hatch', 'stair-hatch', at.x, at.y, 46, 44, 43, { halfW: STAIRWELL.halfW + 3, up: STAIRWELL.deep, down: 2 }), opening: { halfW: STAIRWELL.halfW, up: STAIRWELL.deep } });
/** The way down it, to the foot of the stairs in the room below. */
export function wayDown(id: string, to: string, at: { x: number; y: number }): Exit {
  const far = at.y - STAIRWELL.deep;
  return { id, x0: at.x - 14, y0: far - 8, x1: at.x + 14, y1: far, to, at: FOOT_OF_STAIRS, dir: 'south',
    stairs: { x: at.x, y: far + 1.5 * STAIRWELL.deep / STAIRWELL.steps, steps: STAIRWELL.steps - 1, run: STAIRWELL.deep / STAIRWELL.steps, rise: -STAIRWELL.rise } };
}
