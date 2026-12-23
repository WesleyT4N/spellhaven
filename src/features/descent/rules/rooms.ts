// The rooms on the way down, as ground and props (see src/game/area.ts), all entered from the south: the last mage's camp, the
// four stones' room, a run of four trials through one long cave, and the gallery before the queen's hall. Each is fixed but for what
// has given way in it, so an area is made once for each state it can be in and kept (`areaIn` in content.ts asks for it
// many times a step). The old stair itself stands on the mine's fifth floor and on the mountain, which are not this feature's:
// `descentStands` puts it there.
import { newArea, paint, TILE, type Area, type Exit, type Prop } from '../../../game/area';
import type { World } from '../../../game/world';
import { campOpen, isSolved, waveShown, wayShines } from './reading';
import { SEAL, SEAL_USE, SLATE_USE, TRIALS, type Trial } from './tables';

export const CAMP = 'camp', STONES_ROOM = 'four-stones', GALLERY = 'gallery';
/** The queen's hall, which the way leads to (features/queen/). */
export const HALL = 'hall';
const COLS = 22, MID = COLS / 2;
type Box = NonNullable<Prop['solid']>;
interface Spot { x: number; y: number }
const at = (tx: number, ty: number): Spot => ({ x: Math.round(tx * TILE), y: Math.round(ty * TILE) });

/** A prop drawn with its foot in the middle of its bottom row, `rise` pixels up. */
const prop = (id: string, sprite: string, tx: number, ty: number, w: number, h: number, rise: number, solid?: Box, more: Partial<Prop> = {}): Prop =>
  ({ id, sprite: `props/${sprite}.png`, ...at(tx, ty), w, h, foot: { x: w / 2, y: h - rise }, solid, ...more });
/** Something with no picture of its own, which blocks the ground or is there for spells to land on. */
const unseen = (id: string, tx: number, ty: number, box: { solid?: Box; hit?: Box }): Prop => ({ id, sprite: '', ...at(tx, ty), w: 0, h: 0, foot: { x: 0, y: 0 }, ...box });

/** Rows of the map past the way out at the south end, so that the picture follows him as he comes in and he is not under the hotbar. */
const PAST = 4;
/** The ways between rooms are three corners wide, in the middle. All of the passage past a room's last row, and a strip at the north edge. */
const south = (id: string, rows: number, to: string, spot: Spot): Exit => ({ id, x0: (MID - 1.5) * TILE, y0: rows * TILE - 14, x1: (MID + 1.5) * TILE, y1: (rows + PAST) * TILE, to, at: spot, dir: 'south' });
const north = (id: string, to: string, spot: Spot): Exit => ({ id, x0: (MID - 1.5) * TILE, y0: 0, x1: (MID + 1.5) * TILE, y1: 34, to, at: spot, dir: 'north' });

/** The doorway of a passage north, shut by its slab or open between its posts. */
function doorway(id: string, ty: number, open: boolean): Prop[] {
  if (!open) return [prop(id, 'stone-door', MID, ty, 90, 84, 2, { halfW: 48, up: 18, down: 1 })];
  const post = (side: 'w' | 'e', dx: number): Prop => unseen(`edge-${id}-${side}`, MID + dx / TILE, ty, { solid: { halfW: 11, up: 18, down: 1 } });
  return [prop(id, 'stone-door-open', MID, ty, 90, 84, 2), post('w', -38), post('e', 38)];
}

const kept = new Map<string, Area>();
function keep(key: string, make: () => Area): Area {
  let a = kept.get(key);
  if (!a) kept.set(key, a = make());
  return a;
}

// ---- the camp ----
const CAMP_ROWS = 15, CAMP_DOOR = 4.1;
export const CAMP_START = at(MID, 12.6);
/** Where the way out of the camp comes up: before the old stair on the mountain, west of the mine's mouth. */
const HATCH = at(12.1, 5);
const HATCH_FRONT = { x: HATCH.x, y: HATCH.y + 34 };

function camp(open: boolean, slate: boolean): Area {
  const a = newArea(CAMP, COLS, CAMP_ROWS + PAST);
  paint(a, 'rock', 0, 0, COLS, CAMP_ROWS + PAST);
  paint(a, 'stone', 5, 4, 17, 11);
  paint(a, 'stone', 7, 12, 15, 12);
  paint(a, 'stone', MID - 1, 0, MID + 1, CAMP_ROWS + PAST);
  // where she lived, the floor is worn to earth
  paint(a, 'dirt', 7, 8, 8, 9);
  a.props = [
    prop('chalk', 'camp-chalk', 14.5, 10.6, 92, 72, 0),
    prop('camp-bed', 'camp-bed', 6, 8.1, 34, 52, 2, { halfW: 14, up: 40, down: 0 }),
    prop('kettle', 'camp-kettle', 7.9, 9.3, 56, 60, 8, { halfW: 21, up: 12, down: 4 }),
    prop('camp-books', 'camp-books', 7.3, 6.1, 46, 40, 3, { halfW: 19, up: 12, down: 0 }),
    prop('camp-crates', 'supply-crates', 15.8, 5.6, 52, 46, 3, { halfW: 24, up: 16, down: 0 }),
    prop('slate', 'camp-slate', 13.4, 6.1, 48, 56, 4, { halfW: 19, up: 10, down: 1 }, slate ? { use: SLATE_USE } : {}),
    ...doorway('camp-door', CAMP_DOOR, open),
  ];
  a.exits = [south('camp-out', CAMP_ROWS, 'mountain', HATCH_FRONT), north('camp-on', STONES_ROOM, STONES_START)];
  a.start = { ...CAMP_START };
  return a;
}
/** Where the last mage's half-finished spell is, before the slab (features/trail/). */
export const CAMP_AT = at(MID, 6.7);
export const campDoor = at(MID, CAMP_DOOR);

// ---- the four stones' room ----
const STONES_ROWS = 43;
const STONES_START = at(MID, 41);
/** The gap's edges and the stream's banks (tiles: half way between two corners), and where the trials stand. */
const GAP = { y0: 33, y1: 35 }, STREAM = { x0: 7, x1: 15, y0: 5, y1: 6 }, CROWD = { tx: MID, ty: 25 }, CROWD_DOOR = 21.6, ROOTS = 13.4;
/** The small stones round the middle of their ring, in pixels: as far as the smallest Ring reaches from there, and too far apart for anything else to reach them all. */
export const SMALL_STONES: readonly Spot[] = Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2; return { x: Math.round(Math.cos(a) * 38), y: Math.round(Math.sin(a) * 38 * 0.8) }; });
export const CROWD_MIDDLE = at(CROWD.tx, CROWD.ty);

/** Stretches of the stream, west to east. */
export const STREAM_AT: readonly Spot[] = [8.6, 11, 13.4].map(x => at(x, (STREAM.y0 + STREAM.y1) / 2));

/** Which trial a prop belongs to: its id begins with the trial's name. */
export const trialOf = (id: string): Trial | null => TRIALS.find(t => id.startsWith(`${t}:`)) ?? null;
/** Where a trial's answer shows: over the thing itself. */
export const TRIAL_AT: Readonly<Record<Trial, Spot>> = { gap: at(13.5, 32.05), crowd: CROWD_MIDDLE, roots: at(MID, ROOTS), stream: at(MID, 6) };

function stonesRoom(done: readonly Trial[]): Area {
  const a = newArea(STONES_ROOM, COLS, STONES_ROWS + PAST), is = (t: Trial): boolean => done.includes(t);
  paint(a, 'rock', 0, 0, COLS, STONES_ROWS + PAST);
  for (const [y0, y1] of [[31, 39], [22, 28], [14, 18], [3, 10]] as const) paint(a, 'stone', 6, y0, 16, y1);
  paint(a, 'stone', MID - 1, 0, MID + 1, STONES_ROWS + PAST);
  paint(a, 'stone', MID - 2, 10, MID + 2, 14); // the roots' passage is wider
  const props: Prop[] = [];

  // the gap, and the orb beyond it: only a shot goes that far
  paint(a, 'gap', 6, GAP.y0, 16, GAP.y1);
  props.push(prop('chasm', 'chasm', MID, GAP.y1 + 0.6, 352, 100, 0));
  if (is('gap')) { paint(a, 'stone', MID, GAP.y0, MID, GAP.y1); props.push(prop('bridge', 'stone-bridge', MID, GAP.y1 + 0.75, 63, 112, 0)); }
  props.push(prop('gap:orb', is('gap') ? 'orb-stone-lit' : 'orb-stone', 13.5, 32.05, 36, 60, 5, { halfW: 13, up: 8, down: 2 }, { hit: { halfW: 14, up: 18, down: 8 } }));

  // the crowd round its ring, and the slab they hold shut
  props.push(prop('stone-ring', 'stone-ring', CROWD.tx, CROWD.ty + 40 / TILE, 104, 80, 0));
  SMALL_STONES.forEach((s, i) => props.push(prop(`crowd:${i}`, is('crowd') ? 'small-stone-lit' : 'small-stone', CROWD.tx + s.x / TILE, CROWD.ty + s.y / TILE, 30, 36, 3, { halfW: 9, up: 6, down: 2 }, { hit: { halfW: 13, up: 12, down: 4 } })));
  props.push(...doorway('crowd-door', CROWD_DOOR, is('crowd')));

  // the roots, across the whole width of the passage
  const root = (n: number, dx: number, halfW: number, live: boolean): Prop => unseen(`${live ? 'roots:' : 'edge-roots-'}${n}`, MID + dx / TILE, ROOTS, { solid: { halfW, up: 22, down: 2 }, ...(live ? { hit: { halfW, up: 26, down: 8 } } : {}) });
  props.push(prop('roots', is('roots') ? 'root-wall-dead' : 'root-wall', MID, ROOTS, 160, 72, 4));
  props.push(...(is('roots') ? [root(0, -58, 24, false), root(2, 58, 24, false)] : [root(0, -54, 27, true), root(1, 0, 27, true), root(2, 54, 27, true)]));

  // the stream, out of the rock on one side and into it on the other; held back, all but its head runs dry
  paint(a, 'water', STREAM.x0, STREAM.y0, STREAM.x1, STREAM.y1);
  const middle = (STREAM.y0 + STREAM.y1) / 2;
  for (const [side, tx] of [['w', STREAM.x0 - 1], ['e', STREAM.x1 + 1]] as const) {
    props.push(prop(`bank-${side}-1`, 'rock', tx, middle - 0.1, 32, 32, 5), prop(`bank-${side}-2`, 'rock', tx, middle + 0.9, 32, 32, 5));
    props.push(unseen(`edge-bank-${side}`, tx, middle + 1, { solid: { halfW: 17, up: 68, down: 2 } }));
  }
  if (is('stream')) {
    paint(a, 'dirt', STREAM.x0 + 2, STREAM.y0, STREAM.x1, STREAM.y1);
    props.push(prop('dam-1', 'stone-dam', STREAM.x0 + 1.8, middle - 0.2, 68, 53, 4), prop('dam-2', 'stone-dam', STREAM.x0 + 1.8, middle + 0.85, 68, 53, 4));
    props.push(unseen('edge-dam', STREAM.x0 + 1.8, middle + 0.85, { solid: { halfW: 30, up: 64, down: 0 } }));
  } else {
    for (let i = 0; i < 3; i++) props.push(unseen(`stream:${i}`, STREAM.x0 + 1.4 + i * 2.6, middle, { hit: { halfW: 42, up: 24, down: 24 } }));
  }

  a.props = props;
  a.exits = [south('stones-out', STONES_ROWS, CAMP, at(MID, 3.4 + 1.6)), north('stones-on', GALLERY, GALLERY_START)];
  a.start = { ...STONES_START };
  return a;
}
export const crowdDoor = at(MID, CROWD_DOOR);

// ---- the gallery ----
const GALLERY_ROWS = 17, GALLERY_DOOR = 3.2;
const GALLERY_START = at(MID, 14.4);
/** He is in once he is this far up the map (pixels): the fight begins. */
export const FIGHT_LINE = 10.6 * TILE;
/** Where the monsters of a wave come up, in the order the wave names them. */
export const WAVE_SPOTS: readonly Spot[] = [[5.6, 6.4], [16.4, 6.4], [4.6, 9.6], [17.4, 9.6], [11, 5.4]].map(([x = 0, y = 0]) => at(x, y));
export const GALLERY_STONES: readonly Spot[] = [at(8.7, 5.6), at(13.3, 5.6)];

function gallery(won: boolean, sign: string): Area {
  const a = newArea(GALLERY, COLS, GALLERY_ROWS + PAST);
  paint(a, 'rock', 0, 0, COLS, GALLERY_ROWS + PAST);
  paint(a, 'stone', 3, 3, 19, 13);
  paint(a, 'stone', MID - 1, 0, MID + 1, GALLERY_ROWS + PAST);
  paint(a, 'cobble', MID - 1, 5, MID + 1, 12);
  const pillar = (n: number, tx: number, ty: number): Prop => prop(`pillar-${n}`, 'hall-pillar', tx, ty, 40, 112, 8, { halfW: 13, up: 14, down: 6 });
  const brazier = (n: number, tx: number, ty: number): Prop => prop(`brazier-${n}`, 'hall-brazier', tx, ty, 40, 52, 4, { halfW: 11, up: 10, down: 2 });
  a.props = [
    pillar(1, 7, 9), pillar(2, 15, 9), brazier(1, 4.4, 4.2), brazier(2, 17.6, 4.2), brazier(3, 6.6, 13.2), brazier(4, 15.4, 13.2),
    ...GALLERY_STONES.map((s, i) => prop(`wave-stone-${i}`, sign, s.x / TILE, s.y / TILE, 44, 58, 4, { halfW: 15, up: 10, down: 2 })),
    ...doorway('gallery-door', GALLERY_DOOR, won),
  ];
  a.exits = [south('gallery-out', GALLERY_ROWS, STONES_ROOM, at(MID, 2)), north('gallery-on', HALL, HALL_START)];
  a.start = { ...GALLERY_START };
  return a;
}
export const galleryDoor = at(MID, GALLERY_DOOR);
/** Where he comes into the queen's hall, and where her hall lets him out into the gallery (features/queen/rules/hall.ts has the same). */
const HALL_START = at(11, 12.3);

// ---- as they stand in a World ----
export const campIn = (world: World): Area => {
  const open = campOpen(world), slate = !world.spells.shapes.includes('wall');
  return keep(`camp ${open} ${slate}`, () => camp(open, slate));
};
export const stonesIn = (world: World): Area => {
  const done = TRIALS.filter(t => isSolved(world, t));
  return keep(`stones ${done.join()}`, () => stonesRoom(done));
};
/** The stones beside the gallery's door: grown over once the fight is won, and else the rune the wave is weak to, burning while it is on. */
export const galleryIn = (world: World): Area => {
  const wave = waveShown(world), sign = wave ? `tower-stone-${wave.element}${world.descent.wave ? '-lit' : ''}` : 'tower-stone';
  return keep(`gallery ${sign}`, () => gallery(!wave, sign));
};
/** The rooms with everything in them done, so that every way through is open, for whatever reads the areas without a World. */
export const ROOMS: Readonly<Record<string, Area>> = { [CAMP]: camp(true, false), [STONES_ROOM]: stonesRoom(TRIALS), [GALLERY]: gallery(true, 'tower-stone') };

// ---- the old stair, on maps that are not this feature's ----
/** Where the seal lies on its floor of the mine. */
export const sealAt = (floor: Area): Spot => ({ x: Math.round(floor.start.x + SEAL.tx * TILE), y: Math.round(floor.start.y + SEAL.ty * TILE) });
/** The stair where it lies: its picture, and the strip in the middle of it that goes down to the camp. */
const stair = (id: string, p: Spot): { props: Prop[]; exit: Exit } => ({
  props: [{ id, sprite: 'props/way-down.png', ...p, w: 60, h: 60, foot: { x: 30, y: 30 } }],
  exit: { id, x0: p.x - 14, y0: p.y - 12, x1: p.x + 14, y1: p.y + 10, to: CAMP, at: CAMP_START, dir: 'north' },
});

const standing = new WeakMap<Area, Map<string, Area>>();
function stand(area: Area, key: string, make: () => Area): Area {
  let byKey = standing.get(area);
  if (!byKey) { byKey = new Map(); standing.set(area, byKey); }
  let a = byKey.get(key);
  if (!a) byKey.set(key, a = make());
  return a;
}
/** The seal's floor and the mountain, with the way down on them: the seal to open while the light is on it, and the stair once it is open. */
export function descentStands(world: World, area: Area): Area {
  if (area.id === 'mine' && world.mine.floor === SEAL.floor) {
    if (wayShines(world)) return stand(area, 'shines', () => ({ ...area, props: [...area.props, { ...unseen('old-way', 0, 0, {}), ...sealAt(area), solid: { halfW: 26, up: 18, down: 18 }, use: SEAL_USE }] }));
    if (world.descent.open) return stand(area, 'open', () => { const s = stair('old-way', sealAt(area)); return { ...area, props: [...area.props, ...s.props], exits: [...area.exits, s.exit] }; });
  }
  // on the mountain a boulder lay on it
  if (area.id === 'mountain' && world.descent.open) return stand(area, 'open', () => { const s = stair('old-hatch', HATCH); return { ...area, props: [...area.props.filter(p => p.id !== 'rock-4'), ...s.props], exits: [...area.exits, s.exit] }; });
  return area;
}
