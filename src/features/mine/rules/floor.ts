// The mine: one floor at a time, made from a seed. A floor is three by three rooms, each a handcrafted room piece
// (rooms.ts) set in solid cave rock and joined by passages: a random tree of passages that reaches every room, and
// a loop or two more. The mage comes down the ladder in the entry room. Rocks stand on some of the rooms' rock spots
// and monsters wait on some of their monster spots, picked by the floor's depth band (tables.ts).
//
// There are two ways down (Wes's pick): holes lie hidden under some of the rocks, one at least in every room that has
// rocks but the entry room, found by breaking the rock; and a hole opens in the room farthest from the ladder once
// every monster on the floor is beaten. Both lead to the next floor.
//
// A floor is fixed data worked out from (floor, seed), like any Area, and never saved: the World keeps only the
// floor, its seed (mine.ts) and which rocks are chipped or broken. `mineHere` is the floor as it stands in a World:
// without its broken rocks, cracked ones shown cracked, and with the holes that are open.
import { newArea, paint, TERRAINS, TILE, type Area, type Exit, type Prop } from '../../../game/area';
import { bandOf, LIFT_EVERY, rockRow, type RockRow } from './tables';
import { newRng, pick, rand, randInt, type Rng } from '../../../game/rng';
import type { World } from '../../../game/world';
import { must } from '../../../must';
import { ENTRY_ROOM, LADDER, ROOM_SIZE, ROOMS } from './rooms';

export const MINE = 'mine';
/** Rooms on a side, and the corner points from one room's edge to the next one's. */
export const GRID = 3, CELL = 10;
/** A floor's size in tiles. */
export const SIZE = GRID * CELL;

/** Where the ladder up comes out on the mountain: in front of the mine's mouth (mountain.ts). */
export const MOUTH_FRONT = { x: 15 * TILE, y: 6 * TILE };

/** The exits' ids, which say where they lead (mine.ts, `nextFloor`). */
export const UP = 'mine-up', DOWN = 'mine-down';

/** A rock standing on a floor. */
export interface MineRock { id: string; rock: string; x: number; y: number }
/** A monster waiting on a floor: its row of the monster table, and where it starts. */
export interface MineMonster { row: string; x: number; y: number }

export interface MineFloor {
  floor: number; seed: number;
  /** The floor with every rock standing and both holes shut. */
  area: Area;
  rocks: MineRock[];
  /** The rocks with a hidden hole under them, by id: at least one in every room but the entry room that has a rock. */
  holes: ReadonlySet<string>;
  /** Where the hole opens once every monster is beaten: the `o` of the room farthest from the ladder. */
  open: { x: number; y: number };
  monsters: MineMonster[];
}

const px = (corner: number): number => corner * TILE;
const at = (cx: number, cy: number): number => cy * (SIZE + 1) + cx;
const STONE = TERRAINS.indexOf('stone');

/** The hole's sprite and the strip of ground that drops the mage through it. */
export const HOLE = { sprite: 'props/mine-hole.png', w: 30, h: 30 };
const holeProp = (id: string, x: number, y: number): Prop =>
  ({ id, sprite: HOLE.sprite, x, y: y + 15, w: HOLE.w, h: HOLE.h, foot: { x: 15, y: 30 } });
const holeExit = (id: string, x: number, y: number): Exit =>
  ({ id: `${DOWN}:${id}`, x0: x - 9, y0: y - 7, x1: x + 9, y1: y + 7, to: MINE, at: { x, y } });

/** A rock as a prop: it stands on its corner point, blocks the ground under it and is what earth spells hit. */
export function rockProp(r: MineRock, row: RockRow, cracked = false): Prop {
  return {
    id: r.id, sprite: cracked ? row.cracked : row.sprite, x: r.x, y: r.y, w: row.w, h: row.h, foot: { x: Math.floor(row.w / 2), y: row.h - 2 },
    solid: { halfW: Math.floor(row.w / 2) - 2, up: 8, down: 2 }, hit: { halfW: Math.floor(row.w / 2), up: row.h - 6, down: 4 },
  };
}

/** Pick a key of `mix` with chances by its weights. */
function weighted(rng: Rng, mix: Readonly<Record<string, number>>): string {
  const entries = Object.entries(mix), total = entries.reduce((n, [, w]) => n + w, 0);
  let roll = rand(rng) * total;
  for (const [k, w] of entries) { roll -= w; if (roll < 0) return k; }
  return must(entries[entries.length - 1], 'a mix with no entries')[0];
}

const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/**
 * The passages between rooms, as pairs of room numbers (row * GRID + column): a random tree from the entry room that
 * reaches every room, then one or two passages more, so a floor has a loop.
 */
export function passages(rng: Rng, entry: number): Array<[number, number]> {
  const out: Array<[number, number]> = [], seen = new Set([entry]), stack = [entry];
  while (stack.length) {
    const here = must(stack[stack.length - 1], 'the room on top of the stack');
    const open = NEIGHBOURS.map(([dx, dy]) => [here % GRID + dx, Math.floor(here / GRID) + dy] as const)
      .filter(([x, y]) => x >= 0 && y >= 0 && x < GRID && y < GRID && !seen.has(y * GRID + x));
    if (!open.length) { stack.pop(); continue; }
    const [nx, ny] = pick(rng, open), next = ny * GRID + nx;
    seen.add(next); stack.push(next); out.push([here, next]);
  }
  for (let extra = 1 + randInt(rng, 2); extra > 0; extra--) {
    const a = randInt(rng, GRID * GRID), [dx, dy] = pick(rng, NEIGHBOURS), bx = a % GRID + dx, by = Math.floor(a / GRID) + dy;
    if (bx < 0 || by < 0 || bx >= GRID || by >= GRID) continue;
    const b = by * GRID + bx;
    if (!out.some(([p, q]) => (p === a && q === b) || (p === b && q === a))) out.push([a, b]);
  }
  return out;
}

/** How many passages each room is from the entry room. */
function depths(links: ReadonlyArray<readonly [number, number]>, entry: number): number[] {
  const d: number[] = new Array<number>(GRID * GRID).fill(-1);
  d[entry] = 0;
  const queue = [entry];
  for (let i = 0; i < queue.length; i++) {
    const here = must(queue[i], 'a room in the queue'), next = (d[here] ?? 0) + 1;
    for (const [a, b] of links) {
      const other = a === here ? b : b === here ? a : -1;
      if (other >= 0 && d[other] === -1) { d[other] = next; queue.push(other); }
    }
  }
  return d;
}

/** Floor plans by floor and seed: a floor is worked out once and then read many times a step. */
const made = new Map<string, MineFloor>();

/** The floor `floor` laid out from `seed`: always the same for the same two. */
export function mineFloor(floor: number, seed: number): MineFloor {
  const key = `${floor}:${seed}`, have = made.get(key);
  if (have) return have;
  const rng = newRng((seed ^ Math.imul(floor, 0x9e3779b1)) >>> 0), band = bandOf(floor);
  const area: Area = { ...newArea(MINE, SIZE, SIZE), wards: true };
  paint(area, 'rock', 0, 0, SIZE, SIZE);
  const entry = randInt(rng, GRID * GRID), links = passages(rng, entry), depth = depths(links, entry);
  // the room farthest from the ladder (the first of them, counting from the entry room on round the grid)
  const far = must([...depth.keys()].map(i => (entry + i) % (GRID * GRID)).reduce((best, i) => ((depth[i] ?? 0) > (depth[best] ?? 0) ? i : best), entry), 'the farthest room');
  const rockSpots: Array<{ room: number; cx: number; cy: number }> = [], monsterSpots: Array<{ cx: number; cy: number }> = [];
  let open = { x: 0, y: 0 };
  for (let room = 0; room < GRID * GRID; room++) {
    const ox = (room % GRID) * CELL + 1, oy = Math.floor(room / GRID) * CELL + 1;
    const plan = room === entry ? ENTRY_ROOM : pick(rng, ROOMS);
    for (let row = 0; row < ROOM_SIZE; row++) for (let col = 0; col < ROOM_SIZE; col++) {
      const ch = must(plan[row], 'a room row')[col] ?? '#', cx = ox + col, cy = oy + row;
      // a doorway in a room's outer ring that faces the map's edge stays rock: the cave is closed all round
      const edge = (col === 0 && room % GRID === 0) || (col === ROOM_SIZE - 1 && room % GRID === GRID - 1) ||
        (row === 0 && room < GRID) || (row === ROOM_SIZE - 1 && room >= GRID * (GRID - 1));
      if (ch === '#' || edge) continue;
      area.corners[at(cx, cy)] = STONE;
      if (ch === 'r') rockSpots.push({ room, cx, cy });
      if (ch === 'm' && room !== entry) monsterSpots.push({ cx, cy });
      if (ch === 'o' && room === far) open = { x: px(cx), y: px(cy) };
    }
  }
  // the passages: three points wide, from room middle to room middle
  const carved = new Set<number>();
  for (const [a, b] of links) {
    const ax = (a % GRID) * CELL + 5, ay = Math.floor(a / GRID) * CELL + 5, bx = (b % GRID) * CELL + 5, by = Math.floor(b / GRID) * CELL + 5;
    for (let x = Math.min(ax, bx) - 1; x <= Math.max(ax, bx) + 1; x++) for (let y = Math.min(ay, by) - 1; y <= Math.max(ay, by) + 1; y++) {
      area.corners[at(x, y)] = STONE;
      carved.add(at(x, y));
    }
  }
  // outcrops of cave rock standing up out of a room's floor, so a room is broken up rather than one wide hall. An
  // outcrop keeps a clear ring of floor all round it, so it never narrows a way to less than two corners and never
  // closes off a pocket; it stays off a room's middle row and column and away from the monsters' spots
  const ROCK = TERRAINS.indexOf('rock');
  const nearMonster = (cx: number, cy: number): boolean => monsterSpots.some(m => Math.abs(m.cx - cx) <= 1 && Math.abs(m.cy - cy) <= 1);
  for (let room = 0; room < GRID * GRID; room++) {
    if (room === entry) continue;
    const ox = (room % GRID) * CELL + 1, oy = Math.floor(room / GRID) * CELL + 1;
    for (let n = 0; n < band.outcrops; n++) {
      const w = 1 + randInt(rng, 2), h = 1 + randInt(rng, 2), x0 = ox + 1 + randInt(rng, ROOM_SIZE - 1 - w), y0 = oy + 1 + randInt(rng, ROOM_SIZE - 1 - h);
      let fits = true;
      for (let y = y0 - 1; fits && y <= y0 + h; y++) for (let x = x0 - 1; fits && x <= x0 + w; x++) {
        const inside = x >= x0 && x < x0 + w && y >= y0 && y < y0 + h;
        if (area.corners[at(x, y)] !== STONE || (inside && (nearMonster(x, y) || x % CELL === 5 || y % CELL === 5))) fits = false;
      }
      if (!fits) continue;
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) area.corners[at(x, y)] = ROCK;
    }
  }
  // the rocks, kept out of the passages so no way between rooms is ever blocked
  const rocks: MineRock[] = [];
  for (const s of rockSpots) {
    if (carved.has(at(s.cx, s.cy)) || area.corners[at(s.cx, s.cy)] !== STONE || rand(rng) >= band.rocks) continue;
    rocks.push({ id: `rock-${rocks.length + 1}`, rock: weighted(rng, band.mix), x: px(s.cx), y: px(s.cy) });
  }
  // and loose rocks scattered over the rest of the open floor, so a cave is cluttered, not a bare hall. Never on a
  // room's middle row or column, which every passage runs along (a rock beside that line leaves room to pass, so
  // every room still joins), in the entry room, or on or beside a monster's spot
  const kept = new Set<number>(rocks.map(r => at(Math.round(r.x / TILE), Math.round(r.y / TILE))));
  for (let room = 0; room < GRID * GRID; room++) {
    if (room === entry) continue;
    const ox = (room % GRID) * CELL + 1, oy = Math.floor(room / GRID) * CELL + 1;
    for (let cy = oy; cy < oy + ROOM_SIZE; cy++) for (let cx = ox; cx < ox + ROOM_SIZE; cx++) {
      const i = at(cx, cy);
      if (area.corners[i] !== STONE || cx % CELL === 5 || cy % CELL === 5 || kept.has(i) || nearMonster(cx, cy) || rand(rng) >= band.scatter) continue;
      kept.add(i);
      rocks.push({ id: `rock-${rocks.length + 1}`, rock: weighted(rng, band.mix), x: px(cx), y: px(cy) });
    }
  }
  // the hidden holes go under rocks out of the entry room; a floor with none there gets a stone for one
  const roomOf = (r: MineRock): number => Math.floor(r.y / TILE / CELL) * GRID + Math.floor(r.x / TILE / CELL);
  let away = rocks.filter(r => roomOf(r) !== entry);
  if (!away.length) {
    const spare = rockSpots.filter(s => s.room !== entry && !carved.has(at(s.cx, s.cy)) && area.corners[at(s.cx, s.cy)] === STONE);
    const s = spare.length ? pick(rng, spare) : { cx: (far % GRID) * CELL + 3, cy: Math.floor(far / GRID) * CELL + 3 };
    area.corners[at(s.cx, s.cy)] = STONE;
    const r = { id: `rock-${rocks.length + 1}`, rock: 'stone', x: px(s.cx), y: px(s.cy) };
    rocks.push(r);
    away = [r];
  }
  const holes = new Set([pick(rng, away).id]);
  // every other room hides its share too, so whichever room he digs in has a way down. These have dice of their own:
  // how many holes a floor has changes nothing else about it
  const dice = newRng((seed ^ Math.imul(floor, 0x85ebca6b)) >>> 0);
  for (let room = 0; room < GRID * GRID; room++) {
    const here = away.filter(r => roomOf(r) === room), left = here.filter(r => !holes.has(r.id));
    for (let n = here.length - left.length; left.length && n < Math.max(1, Math.round(here.length * band.holes)); n++) {
      holes.add(must(left.splice(randInt(dice, left.length), 1)[0], 'a rock for a hole').id);
    }
  }
  // the monsters, on monster spots out of the entry room, none on a rock
  const free = monsterSpots.filter(s => !rocks.some(r => r.x === px(s.cx) && r.y === px(s.cy)));
  const count = band.count[0] + randInt(rng, band.count[1] - band.count[0] + 1), monsters: MineMonster[] = [];
  while (monsters.length < count && free.length) {
    const s = must(free.splice(randInt(rng, free.length), 1)[0], 'a monster spot');
    monsters.push({ row: pick(rng, band.monsters), x: px(s.cx), y: px(s.cy) });
  }
  // the ladder up, against the entry room's north wall, and the strip in front of it that climbs it
  const lx = px((entry % GRID) * CELL + 1 + LADDER.col), ly = px(Math.floor(entry / GRID) * CELL + 1 + LADDER.row);
  area.props = [
    { id: 'ladder', sprite: 'props/mine-ladder.png', x: lx, y: ly - 4, w: 19, h: 44, foot: { x: 9, y: 42 }, solid: { halfW: 8, up: 6, down: 1 } },
    ...rocks.map(r => rockProp(r, rockRow(r.rock))),
  ];
  area.exits = [{ id: UP, x0: lx - 12, y0: ly - 2, x1: lx + 12, y1: ly + 8, to: 'mountain', at: MOUTH_FRONT, dir: 'south' }];
  area.start = { x: px((entry % GRID) * CELL + 5), y: px(Math.floor(entry / GRID) * CELL + 5) };
  const floorPlan: MineFloor = { floor, seed, area, rocks, holes, open, monsters };
  if (made.size > 8) made.clear();
  made.set(key, floorPlan);
  return floorPlan;
}

/** The floor the mage is on (the first, if he has never been down). */
export const floorOf = (world: World): MineFloor => mineFloor(Math.max(1, world.mine.floor), world.mine.seed);

/** The prop-state keys of a rock: how many chips it has taken. It is broken once they reach its toughness. */
export const CHIPS = 'chips';

/** How many chips a rock on the floor the mage is on has taken. */
export const chipsOf = (world: World, id: string): number => world.areas[MINE]?.props[id]?.[CHIPS] ?? 0;
export const isBroken = (world: World, r: MineRock): boolean => chipsOf(world, r.id) >= rockRow(r.rock).toughness;

const views = new WeakMap<MineFloor, Map<string, Area>>();

/** The floor as it stands in a World: broken rocks gone, a hidden hole open once its rock is, the far hole once the floor is cleared. */
export function mineHere(world: World): Area {
  const f = floorOf(world);
  const looks = f.rocks.map(r => { const c = chipsOf(world, r.id), t = rockRow(r.rock).toughness; return c >= t ? 'x' : c * 2 >= t ? 'c' : '-'; });
  const cleared = world.mine.cleared, key = `${looks.join('')}:${cleared ? 1 : 0}`;
  let byKey = views.get(f);
  if (!byKey) { byKey = new Map(); views.set(f, byKey); }
  let area = byKey.get(key);
  if (!area) {
    const props: Prop[] = [], exits: Exit[] = [...f.area.exits];
    f.rocks.forEach((r, i) => {
      if (looks[i] !== 'x' || !f.holes.has(r.id)) return;
      props.push(holeProp(`hole-${r.id}`, r.x, r.y)); exits.push(holeExit(r.id, r.x, r.y));
    });
    if (cleared) { props.push(holeProp('hole-open', f.open.x, f.open.y)); exits.push(holeExit('open', f.open.x, f.open.y)); }
    for (const p of f.area.props) {
      const i = f.rocks.findIndex(r => r.id === p.id), look = looks[i], r = f.rocks[i];
      if (!r || look === undefined) { props.push(p); continue; }
      if (look !== 'x') props.push(rockProp(r, rockRow(r.rock), look === 'c'));
    }
    area = { ...f.area, props, exits };
    byKey.set(key, area);
  }
  return area;
}

/** Is `floor` a stop of the lift? */
export const liftStop = (floor: number): boolean => floor > 0 && floor % LIFT_EVERY === 0;
