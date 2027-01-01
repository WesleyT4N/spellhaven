// The living ground: tall grass that burns and lets fire run through it, ditches dug with earth spells, and water
// that finds its own way along them. Nothing here knows what it is for: a ditch that reaches Tobin's plots waters them, a fire
// that reaches a bale of hay lights it, and a burned strip or a wet one stops the next fire, all by the same rules.
//
// The ground is cut into cells of LAND.cell pixels (half a tile). A cell nothing has happened to is not stored: an
// AreaLand holds only what changed, by cell number (row * columns + column). Where tall grass grows is fixed data
// (data/land.ts), and a cell of it is fuel until it burns, is dug up or is too damp.
//
// Spells reach the ground the way they reach a garden plot: through the step's 'spell-cast', 'shot-burst' and
// 'wall-raised' events. An earth bolt also digs under itself as it flies.
import { alive, isPillar, type Actor } from './actors';
import { cornerAt, spotHash, terrainAtPx, TILE, type Area, type Prop } from './area';
import { steepIn } from './height';
import { areaOf } from './areas';
import { LAND, LAND_AREAS, TALL_GRASS } from './data/land';
import { spellRow, type SpellRow } from './data/spells';
import { monsterRow } from './data/monsters';
import { landEffect, type Tag } from './effects';
import type { GameEvent } from './events';
import { areaHere, builtArea, stateHere } from './here';
import { rand } from './rng';
import { fireRuns, raining } from './sky';
import { propStateOf, stateOf } from './states';
import type { World } from './world';

/** What has happened to the ground of one area, each table by cell number. */
export interface AreaLand {
  /** Burning cells: steps of fire left. */
  fire: Record<string, number>;
  /** Burned ground: the day it burned. */
  ash: Record<string, number>;
  /** Dug ditches: how much water stands in each, 0 when dry. */
  ditch: Record<string, number>;
  /** Ground a water spell wetted: the world's step it is dry again. */
  damp: Record<string, number>;
  /** Wildflowers come up on watered ash: the step they sprouted. */
  bloom: Record<string, number>;
}
export interface LandState {
  areas: Record<string, AreaLand>;
  /** The breeze a wind spell left, as a unit vector, and the step it dies down. */
  breeze: { x: number; y: number; until: number };
  /** The day the ground was last brought up to. */
  day: number;
}
export const newLand = (): LandState => ({ areas: {}, breeze: { x: 0, y: 0, until: 0 }, day: 1 });

const isLandArea = (id: string): boolean => LAND_AREAS.some(a => a === id);
const colsOf = (a: Area): number => a.cols * TILE / LAND.cell;
const rowsOf = (a: Area): number => a.rows * TILE / LAND.cell;
/** The cell under a point of an area, or -1 off the map. */
export function landCell(a: Area, x: number, y: number): number {
  const cx = Math.floor(x / LAND.cell), cy = Math.floor(y / LAND.cell);
  return cx < 0 || cy < 0 || cx >= colsOf(a) || cy >= rowsOf(a) ? -1 : cy * colsOf(a) + cx;
}
/** The middle of a cell, in map pixels. */
export const cellMiddle = (a: Area, i: number): { x: number; y: number } =>
  ({ x: (i % colsOf(a) + 0.5) * LAND.cell, y: (Math.floor(i / colsOf(a)) + 0.5) * LAND.cell });
/** The cell `dx`, `dy` cells from another, or -1 off the map. */
export function cellBeside(a: Area, i: number, dx: number, dy: number): number {
  const cols = colsOf(a), cx = i % cols + dx, cy = Math.floor(i / cols) + dy;
  return cx < 0 || cy < 0 || cx >= cols || cy >= rowsOf(a) ? -1 : cy * cols + cx;
}
export const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
const ROUND = [...SIDES, ...CORNERS] as const;

/** The ground a prop blocks, out from its spot: one with no footprint is judged by its spot, and one painted into the ground (Tobin's plots) by the tile it fills. */
function footOf(p: Prop): { halfW: number; up: number; down: number } {
  return p.solid ?? (isPlot(p) ? { halfW: TILE / 2, up: TILE / 2, down: TILE / 2 } : { halfW: 6, up: 6, down: 2 });
}
/** Does that ground come within `pad` pixels of a point? */
function propNear(p: Prop, x: number, y: number, pad: number): boolean {
  const { halfW, up, down } = footOf(p);
  const dx = Math.max(0, Math.abs(x - p.x) - halfW), dy = y < p.y ? Math.max(0, p.y - up - y) : Math.max(0, y - p.y - down);
  return Math.hypot(dx, dy) <= pad;
}
const isPlot = (p: Prop): boolean => p.sprite.startsWith('props/plot-soil');

/** The cells of an area that something solid, or one of Tobin's plots, stands on (1 or 0 by cell number). Each prop marks the few cells round it. */
function builtOn(a: Area): Uint8Array {
  const cols = colsOf(a), rows = rowsOf(a), cell = LAND.cell, out = new Uint8Array(cols * rows);
  for (const p of a.props) {
    const plot = isPlot(p);
    if (!p.solid && !plot) continue;
    const pad = cell / 2 - (plot ? 1 : 2), { halfW, up, down } = footOf(p);
    const cx1 = Math.min(cols - 1, Math.floor((p.x + halfW + pad) / cell)), cy1 = Math.min(rows - 1, Math.floor((p.y + down + pad) / cell));
    for (let cy = Math.max(0, Math.floor((p.y - up - pad) / cell)); cy <= cy1; cy++) for (let cx = Math.max(0, Math.floor((p.x - halfW - pad) / cell)); cx <= cx1; cx++) {
      if (propNear(p, (cx + 0.5) * cell, (cy + 0.5) * cell, pad)) out[cy * cols + cx] = 1;
    }
  }
  return out;
}

/** What an area's ground can do, worked out once from its map: which cells grow tall grass, which can be dug, which are open water. */
interface Lay { tall: Uint8Array; dig: Uint8Array; water: Uint8Array; answers: readonly Prop[] }
/** Kept per state of the area: a building that goes up in a growing town (features/growing/) takes the ground it stands on. */
const lays = new WeakMap<Area, Lay>();
function layOf(a: Area): Lay {
  const had = lays.get(a);
  if (had) return had;
  const id = a.id, n = colsOf(a) * rowsOf(a), lay: Lay = { tall: new Uint8Array(n), dig: new Uint8Array(n), water: new Uint8Array(n), answers: a.props.filter(p => p.catches ?? p.stages) };
  const built = builtOn(a);
  for (let i = 0; i < n; i++) {
    const { x, y } = cellMiddle(a, i), ground = terrainAtPx(a, x, y);
    if (ground === 'water') { lay.water[i] = 1; continue; }
    if (ground === 'cobble' || ground === 'planks' || ground === 'stone' || ground === 'rock') continue;
    if (steepIn(a, x - LAND.cell / 2, y - LAND.cell / 2, x + LAND.cell / 2, y + LAND.cell / 2)) continue;
    if (a.exits.some(e => x >= e.x0 - TILE && x <= e.x1 + TILE && y >= e.y0 - TILE && y <= e.y1 + TILE)) continue;
    if (built[i]) continue;
    lay.dig[i] = 1;
    // tall grass: all of the cell on grass (its tile's corners), inside one of the patches, whose rim is ragged
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (![[0, 0], [1, 0], [0, 1], [1, 1]].every(([dx = 0, dy = 0]) => cornerAt(a, tx + dx, ty + dy) === 'grass')) continue;
    if ((TALL_GRASS[id] ?? []).some(p => ((x / TILE - p.x) / p.rx) ** 2 + ((y / TILE - p.y) / p.ry) ** 2 <= 1 + (spotHash(i, i >> 3, 71) - 0.5) * 0.35)) lay.tall[i] = 1;
  }
  lays.set(a, lay);
  return lay;
}
/** Which cells of an area, as its buildings stand, grow tall grass when nothing has happened to them (1 or 0 by cell number); null for an area with none. */
export const tallMask = (a: Area): Uint8Array | null => (isLandArea(a.id) ? layOf(a).tall : null);

/** Is this cell open water (a pond)? */
export const openWater = (id: string, i: number): boolean => isLandArea(id) && layOf(areaOf(id)).water[i] === 1;

/** What has happened to an area's ground, if anything has. */
export const landIn = (world: World, id: string): AreaLand | undefined => world.land.areas[id];
const makeLand = (world: World, id: string): AreaLand => world.land.areas[id] ??= { fire: {}, ash: {}, ditch: {}, damp: {}, bloom: {} };

/** Is tall grass standing on this cell now (burning or not)? `tall` is the area's `tallMask`, for whoever asks about many cells. */
export function tallAt(world: World, id: string, i: number, tall = tallMask(builtArea(world, id))): boolean {
  const land = landIn(world, id);
  return tall?.[i] === 1 && land?.ash[i] === undefined && land?.ditch[i] === undefined;
}
/** Is this cell too damp to burn: wetted by a spell, or beside open water or a ditch with water in it? */
export function dampAt(world: World, id: string, i: number): boolean {
  const land = landIn(world, id), a = areaOf(id);
  if ((land?.damp[i] ?? 0) > world.step) return true;
  const water = layOf(a).water;
  return ROUND.some(([dx, dy]) => { const o = cellBeside(a, i, dx, dy); return o >= 0 && (water[o] === 1 || (land?.ditch[o] ?? 0) > 0); });
}
/** Can this cell catch fire now? What is quick to know is asked first: a running fire asks this of every cell round it, many times a second. */
const fuel = (world: World, id: string, i: number, tall?: Uint8Array | null): boolean =>
  i >= 0 && landIn(world, id)?.fire[i] === undefined && tallAt(world, id, i, tall) && !dampAt(world, id, i);

/** Is the ground at a point of the mage's area on fire? */
export function burningAt(world: World, x: number, y: number): boolean {
  const land = landIn(world, world.mage.area);
  return land?.fire[landCell(areaOf(world.mage.area), x, y)] !== undefined;
}
/** Is there water standing in a ditch at a point of the mage's area? */
export function wadingAt(world: World, x: number, y: number): boolean {
  const land = landIn(world, world.mage.area);
  return (land?.ditch[landCell(areaOf(world.mage.area), x, y)] ?? 0) > 0;
}
/** Would this monster balk at walking to (x, y)? Flames stop every monster that does not resist fire, unless it already stands in them. */
export const balksAt = (world: World, a: Actor, x: number, y: number): boolean =>
  a.kind === 'monster' && burningAt(world, x, y) && !burningAt(world, a.x, a.y) && !monsterRow(a.row).resists.includes('fire');
/** How fast a monster goes over the ground it is on, as a share of its usual speed: slowly through a ditch of water. */
export const footing = (world: World, a: Actor): number => (a.kind === 'monster' && wadingAt(world, a.x, a.y) ? LAND.wade : 1);

// --- what spells do to the ground ----------------------------------------------------------------------------

/** Does a spell carry an element that acts on the ground (one that reacts: Steam's fire and Magma's earth do not)? */
const carries = (s: SpellRow, tag: Tag): boolean => s.effects.some(e => e.tag === tag && e.react !== false);

/** Set a cell of tall grass alight. True if it caught. */
export function light(world: World, events: GameEvent[], id: string, i: number, quiet = false): boolean {
  if (!fuel(world, id, i)) return false;
  makeLand(world, id).fire[i] = LAND.burn;
  events.push({ type: 'land-lit', ...cellMiddle(areaOf(id), i), ...(quiet ? { quiet } : {}) });
  return true;
}

/** Wet a cell: its fire goes out, a ditch takes the water, ash comes up in flowers, and it will not burn for a while. */
export function wet(world: World, events: GameEvent[], id: string, i: number, quiet = false): void {
  if (i < 0 || openWater(id, i)) return;
  const land = makeLand(world, id), at = { ...cellMiddle(areaOf(id), i), ...(quiet ? { quiet } : {}) };
  if (land.fire[i] !== undefined) {
    delete land.fire[i];
    land.ash[i] = world.time.day;
    events.push({ type: 'land-doused', ...at });
  } else if (land.ash[i] !== undefined && land.bloom[i] === undefined) {
    land.bloom[i] = world.step;
    events.push({ type: 'land-bloomed', ...at });
    // the wet creeps into the ash round it, and flowers follow a moment later
    for (const [dx, dy] of ROUND) {
      const o = cellBeside(areaOf(id), i, dx, dy);
      if (o >= 0 && land.ash[o] !== undefined && land.bloom[o] === undefined) land.bloom[o] = world.step + LAND.creep;
    }
  }
  const had = land.ditch[i];
  if (had !== undefined) {
    if (had <= 0) events.push({ type: 'land-flowed', ...at });
    land.ditch[i] = Math.max(had, LAND.pour);
  } else land.damp[i] = world.step + LAND.damp;
}

/** The step of a bolt's flight it starts marking the ground at, so a furrow opens a stride ahead of him and not under his feet. */
const BOLT_FROM = 4;

/** Dig a run of cells into a ditch. If every one of them that can be dug already is, the earth fills them in again instead (a bolt's `furrow`, dug bit by bit as it flies, never does). */
function dig(world: World, events: GameEvent[], id: string, cells: readonly number[], furrow?: { t: number }): void {
  const lay = layOf(builtArea(world, id)), can = [...new Set(cells)].filter(i => i >= 0 && lay.dig[i] === 1);
  if (!can.length) return;
  const land = makeLand(world, id), a = areaOf(id);
  if (!furrow && can.every(i => land.ditch[i] !== undefined)) { fill(world, events, id, can); return; }
  let room = LAND.ditches - Object.keys(land.ditch).length;
  let quiet = furrow ? furrow.t > BOLT_FROM + 4 : false;
  for (const i of can) {
    if (land.ditch[i] !== undefined || room-- <= 0) continue;
    land.ditch[i] = 0;
    delete land.fire[i]; delete land.ash[i]; delete land.bloom[i]; delete land.damp[i];
    events.push({ type: 'land-dug', ...cellMiddle(a, i), ...(quiet ? { quiet } : {}) });
    quiet = true;
  }
}
/** Fill ditches in: bare earth is left, which burns no more than ash does and grows over with it. */
function fill(world: World, events: GameEvent[], id: string, cells: readonly number[]): void {
  const land = makeLand(world, id);
  for (const i of cells) {
    if (land.ditch[i] === undefined) continue;
    delete land.ditch[i];
    events.push({ type: 'land-filled', ...cellMiddle(areaOf(id), i) });
  }
}

/**
 * A building of the growing town went up (features/growing/): what was dug, burning or burned on the ground it takes is gone, and
 * the dry furrows his earth spells left in front of it, up to `round` pixels from its door, are raked over. A ditch with water in it stays.
 */
export function clearLand(world: World, id: string, at: { x: number; y: number }, round = 0): void {
  const land = landIn(world, id);
  if (!land) return;
  const a = builtArea(world, id), lay = layOf(a);
  for (const table of [land.fire, land.ash, land.ditch, land.damp, land.bloom]) for (const key of Object.keys(table)) if (lay.dig[Number(key)] !== 1) delete table[key];
  for (const [key, water] of Object.entries(land.ditch)) {
    const c = cellMiddle(a, Number(key));
    if (water <= 0 && Math.hypot(c.x - at.x, c.y - at.y) <= round) delete land.ditch[key];
  }
}

/** The cells a line from one point to another runs through, each sharing a side with the last, so water can follow it round a slant. */
export function cellsAlong(a: Area, x0: number, y0: number, x1: number, y1: number): number[] {
  const out: number[] = [], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 3));
  let px = Math.floor(x0 / LAND.cell), py = Math.floor(y0 / LAND.cell);
  for (let k = 0; k <= n; k++) {
    const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n, cx = Math.floor(x / LAND.cell), cy = Math.floor(y / LAND.cell);
    if (cx !== px && cy !== py) out.push(landCell(a, cx * LAND.cell, py * LAND.cell));
    out.push(landCell(a, x, y));
    px = cx; py = cy;
  }
  return [...new Set(out)];
}
/** The cells whose middles lie within `r` pixels of a point, the one under it always among them. */
function cellsRound(a: Area, x: number, y: number, r: number): number[] {
  const out = new Set([landCell(a, x, y)]);
  for (let cy = Math.floor((y - r) / LAND.cell); cy <= Math.floor((y + r) / LAND.cell); cy++) for (let cx = Math.floor((x - r) / LAND.cell); cx <= Math.floor((x + r) / LAND.cell); cx++) {
    const mx = (cx + 0.5) * LAND.cell, my = (cy + 0.5) * LAND.cell;
    if (Math.hypot(mx - x, my - y) <= r) out.add(landCell(a, mx, my));
  }
  out.delete(-1);
  return [...out];
}

/** Wind over some cells: what burns there throws its flames on ahead, the way (vx, vy) blows, and a breeze is left that carries the fire on. */
function blow(world: World, events: GameEvent[], id: string, cells: readonly number[], way: (x: number, y: number) => { x: number; y: number }): void {
  const land = makeLand(world, id), a = areaOf(id);
  for (const i of cells) {
    delete land.damp[i];
    if (land.fire[i] === undefined) continue;
    const at = cellMiddle(a, i), v = way(at.x, at.y);
    for (let k = 1; k <= LAND.gust; k++) light(world, events, id, landCell(a, at.x + v.x * k * LAND.cell, at.y + v.y * k * LAND.cell));
  }
}

/** The mage's spells that reached the ground this step. */
function readSpells(world: World, events: GameEvent[], id: string): void {
  const a = areaOf(id), mage = world.mage.id;
  const act = (s: SpellRow, cells: readonly number[], way: (x: number, y: number) => { x: number; y: number }, quiet = false): void => {
    // water first, so a spell of water and another element does not light what it wets
    if (carries(s, 'water')) for (const i of cells) wet(world, events, id, i, quiet);
    else if (carries(s, 'fire')) for (const i of cells) light(world, events, id, i, quiet);
    if (carries(s, 'wind')) {
      blow(world, events, id, cells, way);
      const v = way(world.mage.x, world.mage.y);
      if (v.x || v.y) world.land.breeze = { ...v, until: world.step + LAND.breezeSteps };
    }
  };
  // a bolt marks the ground it flies over: earth ploughs a furrow, fire draws a burning line, water a damp one, and wind carries flames along
  for (const s of world.spells.shots) {
    if (s.source.id !== mage || s.t < BOLT_FROM) continue;
    const row = spellRow(s.spell), under = cellsAlong(a, s.x - s.vx, s.y - s.vy, s.x, s.y), d = Math.hypot(s.vx, s.vy) || 1;
    // heard once as its line of fire begins, and now and then as water goes over
    const quiet = carries(row, 'fire') ? burningAt(world, s.x - s.vx * 4, s.y - s.vy * 4) : world.step % 12 !== 0;
    act(row, under, () => ({ x: s.vx / d, y: s.vy / d }), quiet);
    if (carries(row, 'earth')) dig(world, events, id, under, s);
  }
  // only what was reported before this line: what the ground does below adds to the same list
  for (const e of events.slice()) {
    if (e.type === 'shot-burst') {
      const s = spellRow(e.spell), dx = e.x - world.mage.x, dy = e.y - world.mage.y, d = Math.hypot(dx, dy) || 1;
      act(s, cellsRound(a, e.x, e.y, LAND.splash), () => ({ x: dx / d, y: dy / d }));
    } else if (e.type === 'spell-cast' && e.at && e.actor === mage) {
      const s = spellRow(e.spell), shape = s.shape, dx = e.at.x - e.x, dy = e.at.y - e.y, d = Math.hypot(dx, dy) || 1, v = { x: dx / d, y: dy / d };
      if (shape.kind === 'ring') {
        // a ring blows and burns outward from the mage, and digs a moat round him
        act(s, cellsRound(a, e.x, e.y, shape.radius), (x, y) => { const l = Math.hypot(x - e.x, y - e.y); return l < 1 ? { x: 0, y: 0 } : { x: (x - e.x) / l, y: (y - e.y) / l }; });
        if (carries(s, 'earth')) {
          const round: number[] = [], n = 48;
          for (let k = 0; k < n; k++) {
            const t0 = k / n * Math.PI * 2, t1 = (k + 1) / n * Math.PI * 2, r = shape.radius;
            round.push(...cellsAlong(a, e.x + Math.cos(t0) * r, e.y + Math.sin(t0) * r, e.x + Math.cos(t1) * r, e.y + Math.sin(t1) * r));
          }
          dig(world, events, id, round);
        }
      } else if (shape.kind === 'wall') {
        const half = shape.len / 2, line = cellsAlong(a, e.at.x - v.y * half, e.at.y + v.x * half, e.at.x + v.y * half, e.at.y - v.x * half);
        act(s, line, () => v);
        // an earth wall comes down into any ditch under it and fills it for good; any other only dams it while it stands (`flow`)
        if (carries(s, 'earth')) fill(world, events, id, line);
      } else {
        act(s, cellsRound(a, e.at.x, e.at.y, e.at.radius), () => v);
        // a spray of earth digs a trench ahead of him, from his toes to the far side of its patch
        if (carries(s, 'earth')) dig(world, events, id, cellsAlong(a, e.x + v.x * 18, e.y + v.y * 18, e.x + v.x * (d + e.at.radius), e.y + v.y * (d + e.at.radius)));
      }
    }
  }
}

// --- fire and water by themselves ----------------------------------------------------------------------------

/** Fire landing on (or water reaching) whatever answers to it near a cell: the same effect a spell lands, in the mage's name. */
function reachProps(world: World, events: GameEvent[], id: string, i: number, tag: 'fire' | 'water'): void {
  const at = cellMiddle(areaOf(id), i);
  for (const p of layOf(builtArea(world, id)).answers) {
    if (!propNear(p, at.x, at.y, tag === 'fire' ? LAND.touch - LAND.cell / 2 : LAND.drink)) continue;
    // fire only lights what is not burning yet; a ditch only waters what is planted
    if (tag === 'fire' ? p.catches && propStateOf(world, id, p.id) !== null : !isPlot(p)) continue;
    landEffect(world, events, { tag }, { id: world.mage.id, team: world.mage.team }, { kind: 'prop', id: p.id }, p.x, p.y);
  }
}

/** A wind over the whole area, in tiles a second. */
export interface Wind { x: number; y: number }
const CALM: Wind = { x: 0, y: 0 };
/** What moves the air over a fire now: the breeze a wind spell left and any wind of the day's, together never stronger than the spell's own. */
function airOver(world: World, wind: Wind): Wind {
  const b = world.land.breeze, on = b.until > world.step ? 1 : 0;
  const x = b.x * on + wind.x / LAND.windFull, y = b.y * on + wind.y / LAND.windFull, l = Math.max(1, Math.hypot(x, y));
  return { x: x / l, y: y / l };
}

/** The fire's own step: cells burn down, light the ones beside them, and catch hold of props close by. */
function stepFire(world: World, events: GameEvent[], id: string, land: AreaLand, wind: Wind): void {
  if (world.step % LAND.tick !== 0) return;
  const a = areaOf(id), b = airOver(world, wind);
  const runs = fireRuns(world); // it hardly spreads in the rain
  const chance = (base: number, dx: number, dy: number): number => base * runs * Math.max(0, 1 + LAND.breeze * (dx * b.x + dy * b.y) / Math.hypot(dx, dy));
  // what stands burning on or beside tall grass lights it: a bale of hay, a Bramble Imp running through
  for (const p of layOf(builtArea(world, id)).answers) {
    if (!p.catches || propStateOf(world, id, p.id) !== 'burning') continue;
    for (const i of cellsRound(a, p.x, p.y - 4, LAND.touch)) if (rand(world.rng) < LAND.spread) light(world, events, id, i, true);
  }
  for (const o of stateHere(world).actors) if (alive(o) && stateOf(world, o.id) === 'burning') light(world, events, id, landCell(a, o.x, o.y), true);
  let tall = tallMask(builtArea(world, id));
  for (const key of Object.keys(land.fire)) {
    const i = Number(key), left = (land.fire[key] ?? 0) - LAND.tick;
    // the first look after a cell caught: whatever answers to fire beside it is in the flames now
    if (left === LAND.burn - LAND.tick) { reachProps(world, events, id, i, 'fire'); tall = tallMask(builtArea(world, id)); }
    for (const [dx, dy] of SIDES) { const o = cellBeside(a, i, dx, dy); if (fuel(world, id, o, tall) && rand(world.rng) < chance(LAND.spread, dx, dy)) light(world, events, id, o, true); }
    for (const [dx, dy] of CORNERS) { const o = cellBeside(a, i, dx, dy); if (fuel(world, id, o, tall) && rand(world.rng) < chance(LAND.spreadCorner, dx, dy)) light(world, events, id, o, true); }
    if (left > 0) land.fire[key] = left;
    else { delete land.fire[key]; land.ash[key] = world.time.day; }
  }
}

/** The water's own step: each ditch cell takes one less than the fullest beside it, so it runs out from a pond, and sinks away when it is cut off. */
function stepWater(world: World, events: GameEvent[], id: string, land: AreaLand): void {
  const a = areaOf(id), lay = layOf(a), keys = Object.keys(land.ditch);
  if (!keys.length) return;
  if (world.step % LAND.flow === 0) {
    const dammed = new Set(stateHere(world).actors.filter(o => isPillar(o) && alive(o)).map(o => landCell(a, o.x, o.y)));
    const next: Array<[string, number]> = [], sinks = world.step % LAND.sink === 0;
    for (const key of keys) {
      const i = Number(key), had = land.ditch[key] ?? 0;
      let best = raining(world) ? LAND.pour : 0; // rain stands in every ditch
      if (!dammed.has(i)) for (const [dx, dy] of SIDES) {
        const o = cellBeside(a, i, dx, dy);
        if (o < 0) continue;
        best = Math.max(best, lay.water[o] === 1 ? LAND.full : (dammed.has(o) ? 0 : land.ditch[o] ?? 0) - 1);
      }
      // what stands in a ditch cut off from open water sinks away slowly, so a moat filled by a spell lasts a while
      if (!dammed.has(i) && best < had && had <= LAND.pour) best = sinks ? had - 1 : had;
      if (best !== had) next.push([key, best]);
    }
    for (const [key, level] of next) {
      if ((land.ditch[key] ?? 0) <= 0 && level > 0) {
        events.push({ type: 'land-flowed', ...cellMiddle(a, Number(key)), ...(level < LAND.full ? { quiet: true } : {}) });
        reachProps(world, events, id, Number(key), 'water');
      }
      land.ditch[key] = level;
    }
  }
  if (world.step % LAND.drinkEvery === 0) for (const key of keys) if ((land.ditch[key] ?? 0) > 0) reachProps(world, events, id, Number(key), 'water');
}

/** Monsters of the wild standing in flames are scorched, and in a ditch of water soaked. */
function stepFeet(world: World, events: GameEvent[]): void {
  if (world.step % LAND.scorchEvery !== 0) return;
  const by = { id: world.mage.id, team: world.mage.team };
  for (const a of [...stateHere(world).actors]) {
    if (a.kind !== 'monster' || a.team !== 'wild' || !alive(a)) continue;
    if (burningAt(world, a.x, a.y)) landEffect(world, events, { tag: 'fire', damage: LAND.scorch }, by, { kind: 'actor', id: a.id }, a.x, a.y);
    else if (wadingAt(world, a.x, a.y) && stateOf(world, a.id) !== 'wet') landEffect(world, events, { tag: 'water' }, by, { kind: 'actor', id: a.id }, a.x, a.y);
  }
}

/** Burned ground grows back after LAND.regrow days, and nothing is left burning or damp by a new morning. */
function growBack(world: World): void {
  world.land.day = world.time.day;
  for (const land of Object.values(world.land.areas)) {
    for (const key of Object.keys(land.fire)) land.ash[key] = world.time.day - 1;
    land.fire = {}; land.damp = {};
    for (const [key, day] of Object.entries(land.ash)) if (world.time.day - day >= LAND.regrow) { delete land.ash[key]; delete land.bloom[key]; }
  }
}

/** Called once per step by stepWorld, after the spells and before the monsters, so what the ground does to them is read this step. `wind` is the day's, if there is any. */
export function stepLand(world: World, events: GameEvent[], wind: Wind = CALM): void {
  if (world.time.day !== world.land.day) growBack(world);
  const id = world.mage.area;
  if (!isLandArea(id) || areaHere(world).id !== id) return;
  readSpells(world, events, id);
  const land = landIn(world, id);
  // a burning thing can light the first cell of an area nothing has happened to yet
  if (!land) { if (Object.keys(world.states.actors).length || Object.keys(world.states.props).length) stepFire(world, events, id, makeLand(world, id), wind); return; }
  stepFire(world, events, id, land, wind);
  stepWater(world, events, id, land);
  stepFeet(world, events);
}
