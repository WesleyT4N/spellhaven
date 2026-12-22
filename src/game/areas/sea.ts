// The sea of a shore and how far up the tide has come over it (the tide's steps are in tide.ts). An area with a tide
// keeps one height per corner point in `Area.sea`, built once when its map is made: 0 for the sea itself (water
// joined to the bottom edge of the map), the distance in tiles from that sea for sand, and NEVER for everything else
// (grass, roads, a tide pool), which the tide never covers. A map then shapes it by hand: `carve` cuts a creek into
// the sand and `hollow` scoops out a dip, both by lowering it, so the sea can reach a low place far up the beach
// through one narrow way in.
//
// The sea comes in and goes out once a day: lowest at 6 AM, when it has drawn back off the flats, highest at 7 PM,
// then going out again until the day ends. Its level is a plain function of the clock, in tiles above low water.
// What it covers is worked out from that level, never saved: from the sea's own corner points it spreads over every
// sand corner lower than the level that it can reach side by side. A pillar of a wall with Earth in it stands in
// its way: the corners within DAM_REACH of one are dry ground the water cannot cross, so a wall across a creek keeps
// the sea out of the hollow behind it.
//
// This sits among the maps, not beside tide.ts, because here.ts's `areaIn` hands out the area with the tide on it,
// and here.ts imports only maps and tables (tests/layers.ts).
import { alive, isPillar, pillarSpell, type Actor } from '../actors';
import { TERRAINS, terrainAtPx, TILE, type Area } from '../area';
import { WEATHER } from '../data/skies';
import { findSpell } from '../data/spells';
import type { World } from '../world';
import { must } from '../../must';

const WATER = TERRAINS.indexOf('water'), SAND = TERRAINS.indexOf('sand');

/** The height of a corner the tide never covers. */
export const NEVER = 99;

/** The eight neighbours of a corner point and how far each is, in tiles. */
const AROUND: ReadonlyArray<readonly [number, number, number]> = [
  [-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1], [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, 1, Math.SQRT2],
];

/** The corner points of the sea: water joined (side by side) to the bottom edge of the map. */
export function seaCorners(a: Area): Uint8Array {
  const W = a.cols + 1, H = a.rows + 1, sea = new Uint8Array(W * H), queue: number[] = [];
  for (let x = 0; x < W; x++) { const i = (H - 1) * W + x; if (a.corners[i] === WATER) { sea[i] = 1; queue.push(i); } }
  for (let q = 0; q < queue.length; q++) {
    const i = must(queue[q], 'a sea corner'), x = i % W, y = (i - x) / W;
    for (const [dx, dy] of AROUND.slice(0, 4)) {
      const nx = x + dx, ny = y + dy, j = ny * W + nx;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || sea[j] || a.corners[j] !== WATER) continue;
      sea[j] = 1; queue.push(j);
    }
  }
  return sea;
}

/** Each corner's height above low water, in tiles: 0 for the sea, the distance to it for sand, NEVER for the rest. */
export function seaHeights(a: Area): Float32Array {
  const W = a.cols + 1, H = a.rows + 1, sea = seaCorners(a), h = new Float32Array(W * H).fill(NEVER);
  for (let i = 0; i < h.length; i++) if (sea[i]) h[i] = 0;
  // the distance over the sand, by sweeps until nothing gets nearer (a few dozen on a beach)
  for (let changed = true, sweeps = 0; changed && sweeps < 200; sweeps++) {
    changed = false;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (a.corners[i] !== SAND) continue;
      let best = h[i] ?? NEVER;
      for (const [dx, dy, d] of AROUND) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = h[ny * W + nx] ?? NEVER;
        if (n < NEVER && n + d < best - 1e-6) best = n + d;
      }
      if (best < (h[i] ?? NEVER)) { h[i] = best; changed = true; }
    }
  }
  return h;
}

/** Lower the sand within `width / 2` tiles of the line through `points` to at most `height`: a creek the tide runs up. */
export function carve(a: Area, h: Float32Array, points: ReadonlyArray<readonly [number, number]>, width: number, height: number): void {
  const W = a.cols + 1;
  for (let y = 0; y <= a.rows; y++) for (let x = 0; x <= a.cols; x++) {
    const i = y * W + x;
    if (a.corners[i] !== SAND) continue;
    let d = Infinity;
    for (let k = 0; k + 1 < points.length; k++) {
      const [x0, y0] = must(points[k], 'a creek point'), [x1, y1] = must(points[k + 1], 'a creek point');
      const dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)));
      d = Math.min(d, Math.hypot(x - x0 - t * dx, y - y0 - t * dy));
    }
    if (d <= width / 2) h[i] = Math.min(h[i] ?? NEVER, height);
  }
}

/** Lower the sand inside the ellipse around (cx, cy), radii rx and ry in tiles, to at most `height`: a dip. */
export function hollow(a: Area, h: Float32Array, cx: number, cy: number, rx: number, ry: number, height: number): void {
  const W = a.cols + 1;
  for (let y = 0; y <= a.rows; y++) for (let x = 0; x <= a.cols; x++) {
    const i = y * W + x;
    if (a.corners[i] === SAND && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) h[i] = Math.min(h[i] ?? NEVER, height);
  }
}

/** The area with a tide. Only the beach has one. */
export const TIDE_AREA = 'beach';
/** Placeholders (decided by Claude): the game minutes of low water (6 AM, the day's start) and high water (7 PM). */
export const LOW_TIDE = 6 * 60, HIGH_TIDE = 19 * 60;
/** Placeholders: the sea's level at low and high water, in tiles above low water (sand lower than the level is covered). */
export const LOW_LEVEL = -0.5, HIGH_LEVEL = 4.6;
/** How near a pillar of an Earth wall a corner point must be for the wall to keep the sea off it, in pixels. */
export const DAM_REACH = 20;

/**
 * The sea's level at a minute of the day, in tiles above low water: it rises from LOW_LEVEL at LOW_TIDE to
 * HIGH_LEVEL at HIGH_TIDE along half a wave, slow at each end, and goes back down the same way after. `surge` lifts
 * high water that much more (a thunderstorm, `surgeOf`).
 */
export function tideLevel(minutes: number, surge = 0): number {
  const f = Math.max(0, Math.min(2, (minutes - LOW_TIDE) / (HIGH_TIDE - LOW_TIDE)));
  return LOW_LEVEL + (HIGH_LEVEL + surge - LOW_LEVEL) * (1 - Math.cos(Math.PI * f)) / 2;
}
/** How much higher the sea comes up today, in tiles: a thunderstorm drives it up the beach. */
export const surgeOf = (world: World): number => (world.weather.today === 'storm' ? WEATHER.surge : 0);
/** Is the tide going out? After high water it is. */
export const tideFalling = (minutes: number): boolean => minutes > HIGH_TIDE;

/** Does this actor hold the sea back? A standing pillar of a wall spell with Earth among its runes does. */
export function holdsWater(a: Actor): boolean {
  if (!isPillar(a) || !alive(a)) return false;
  return findSpell(pillarSpell(a))?.runes.includes('earth') ?? false;
}

/** The corner points that the pillars among `actors` keep the sea off: those within DAM_REACH of one. */
export function damsOf(a: Area, actors: readonly Actor[]): Set<number> {
  const dams = new Set<number>(), W = a.cols + 1, r = Math.ceil(DAM_REACH / TILE);
  for (const p of actors) {
    if (!holdsWater(p)) continue;
    const cx = Math.round(p.x / TILE), cy = Math.round(p.y / TILE);
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x > a.cols || y > a.rows) continue;
      if (Math.hypot(x * TILE - p.x, y * TILE - p.y) <= DAM_REACH) dams.add(y * W + x);
    }
  }
  return dams;
}

const seaOf = new WeakMap<Area, Uint8Array>();

/**
 * The sand corner points the sea covers at `level`, with `dams` kept dry: every sand corner lower than the level
 * that the sea reaches through others like it, side by side (never corner to corner). Sorted.
 */
export function covered(a: Area, level: number, dams: ReadonlySet<number> = new Set()): number[] {
  const h = a.sea;
  if (!h) return [];
  let sea = seaOf.get(a);
  if (!sea) { sea = seaCorners(a); seaOf.set(a, sea); }
  const W = a.cols + 1, H = a.rows + 1, wet = new Uint8Array(W * H), queue: number[] = [], out: number[] = [];
  for (let i = 0; i < sea.length; i++) if (sea[i]) queue.push(i);
  for (let q = 0; q < queue.length; q++) {
    const i = must(queue[q], 'a wet corner'), x = i % W, y = (i - x) / W;
    for (const j of [x > 0 ? i - 1 : -1, x + 1 < W ? i + 1 : -1, y > 0 ? i - W : -1, y + 1 < H ? i + W : -1]) {
      if (j < 0 || wet[j] || sea[j] || a.corners[j] !== SAND || dams.has(j) || (h[j] ?? Infinity) >= level) continue;
      wet[j] = 1; queue.push(j); out.push(j);
    }
  }
  return out.sort((p, q) => p - q);
}

/** The area with these corner points turned to water, without the gathering spots they cover. Kept by which corners, so the same tide gives the same Area (and the ground is not drawn again). */
const flooded = new WeakMap<Area, Map<string, Area>>();
function withSea(base: Area, wet: readonly number[]): Area {
  if (!wet.length) return base;
  const key = wet.join(',');
  let byKey = flooded.get(base);
  if (!byKey) { byKey = new Map(); flooded.set(base, byKey); }
  let area = byKey.get(key);
  if (!area) {
    const corners = base.corners.slice();
    for (const i of wet) corners[i] = WATER;
    const sea: Area = { ...base, corners };
    // the gathering spots out on the flats go under with them: out of reach and not drawn until the sea goes out
    area = { ...sea, props: base.props.filter(p => !(p.plant && terrainAtPx(sea, p.x, p.y) === 'water')) };
    if (byKey.size > 48) byKey.clear(); // a day's tide passes through a few dozen of them; older ones are not asked for again
    byKey.set(key, area);
  }
  return area;
}

/** Each tide area's sand heights, every one once and lowest first: the levels at which what the sea covers changes. */
const marksOf = new WeakMap<Area, Float32Array>();

/**
 * How many of an area's sand heights lie under a level. `covered` reads the level only by which sand is lower than
 * it, so two levels with the same count cover the same sand: the sea's reach moves a few dozen times a day, not
 * with every minute.
 */
export function tideMark(a: Area, level: number): number {
  let marks = marksOf.get(a);
  if (!marks) {
    const h = a.sea ?? new Float32Array(0), seen = new Set<number>();
    for (let i = 0; i < h.length; i++) { const v = h[i]; if (v !== undefined && a.corners[i] === SAND) seen.add(v); }
    marks = Float32Array.from(seen).sort();
    marksOf.set(a, marks);
  }
  let lo = 0, hi = marks.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if ((marks[mid] ?? Infinity) < level) lo = mid + 1; else hi = mid; }
  return lo;
}

/** The last tide worked out for each World: by how far up the sand the sea has come and the Earth pillars standing. */
const lastTide = new WeakMap<World, { mark: number; dams: string; base: Area; area: Area }>();

/**
 * An area as the tide leaves it in this World: the sand the sea covers now is water. An area with no tide is
 * given back as it is. here.ts's `areaIn` calls this (which is why it is here, among the maps), so walking, spells and drawing all see the sea where it is.
 * It is asked many times a step, on every step wherever the mage is (stepTide), so while the sea's reach and the
 * pillars are as they were it hands back the last area and makes nothing.
 */
export function tideArea(world: World, base: Area): Area {
  if (!base.sea) return base;
  const actors = world.areas[base.id]?.actors, level = tideLevel(world.time.minutes, surgeOf(world)), mark = tideMark(base, level);
  let dams = '';
  if (actors) for (let i = 0; i < actors.length; i++) { const a = actors[i]; if (a && holdsWater(a)) dams += `${a.id}@${a.x},${a.y};`; }
  const last = lastTide.get(world);
  if (last && last.mark === mark && last.dams === dams && last.base === base) return last.area;
  const area = withSea(base, covered(base, level, damsOf(base, actors?.filter(holdsWater) ?? [])));
  lastTide.set(world, { mark, dams, base, area });
  return area;
}

/** The lowest ground a pillar standing at (x, y) holds: the least height of the corner points within DAM_REACH of it. */
export function lowestAt(a: Area, x: number, y: number): number {
  const r = Math.ceil(DAM_REACH / TILE), cx = Math.round(x / TILE), cy = Math.round(y / TILE);
  let low = Infinity;
  for (let ty = cy - r; ty <= cy + r; ty++) for (let tx = cx - r; tx <= cx + r; tx++) {
    if (tx < 0 || ty < 0 || tx > a.cols || ty > a.rows || Math.hypot(tx * TILE - x, ty * TILE - y) > DAM_REACH) continue;
    low = Math.min(low, a.sea?.[ty * (a.cols + 1) + tx] ?? Infinity);
  }
  return low;
}
