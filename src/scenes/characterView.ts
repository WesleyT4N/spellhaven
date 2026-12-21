// Drawing the mage and the villagers: the mage has a clip per action (assets/characters/mage/mage.json), a villager
// stands or walks (assets/villagers/villagers.json), and anything without a sheet is its one frame. Everything is
// read from the World each frame, except how the mage moved this step, which the play scene works out and passes in.
import { assetData, assetImage } from '../engine/assets';
import { cell, sprite, type Ctx } from '../engine/gfx';
import type { Actor, Dir } from '../game/actors';
import { heldItem } from '../game/bag';
import { STEP_HZ } from '../game/clock';
import { itemRow, STAFF } from '../game/data/items';
import { MONSTERS } from '../game/data/monsters';
import { spellRow } from '../game/data/spells';
import { VILLAGERS } from '../game/data/villagers';
import { HIT_FEEL, isDown } from '../game/hitFeel';
import type { World } from '../game/world';
import { kitColor, kitSprite } from './ui';

/** assets/characters/mage/mage.json */
interface MageSheet {
  cell: number;
  foot: { x: number; y: number };
  /** How much larger (or smaller) than his art he is drawn, around his feet. */
  scale?: number;
  idle: { sheet: string; cell: number; columns: Dir[] };
  rows: Dir[];
  walk: Clip; dodge: Clip; knockout: Clip;
  /** With something other than the staff in hand: no staff, hands up, and the item drawn over his head. */
  carryIdle: { sheet: string; cell: number; columns: Dir[] }; carryWalk: Clip; carryAt: { y: number };
  /** Floating a piece of furniture in front of him (furniture.ts): no staff, both arms held out toward it. */
  levitateIdle: { sheet: string; cell: number; columns: Dir[] }; levitateWalk: Clip;
  /** Eating or drinking. */
  consume: Clip;
  /** One clip per casting action: the throw for a shot, the raised staff for a spray or a ring, and the shuffle. */
  cast: Clip; channel: Clip; wallCast: Clip; castWalk: Clip; castStrafe: Clip; guardStep: Clip;
}
interface Clip { sheet: string; frames: number; fps: number; /** Play once and stay on the last frame. */ hold?: boolean }

/** assets/villagers/villagers.json: the layout every villager's folder shares. */
interface VillagerSheet {
  cell: number;
  foot: { x: number; y: number };
  idle: { file: string; cell: number; columns: Dir[] };
  rows: Dir[];
  walk: { file: string; frames: number; fps: number };
}

/** Monsters are one 48px frame each for now, with their feet at this point. */
const STANDEE_FOOT = { x: 24, y: 43 };
const SPRITES: Record<string, string> = Object.fromEntries(MONSTERS.map(r => [r.id, r.sprite]));
const VILLAGER_ART: Record<string, string> = Object.fromEntries(VILLAGERS.map(r => [r.id, r.sprite]));

const mageSheet = (): MageSheet | undefined => assetData<MageSheet>('characters/mage/mage.json');

/** How much larger (or smaller) than his art the mage is drawn: what lifts things that sit on his head or mouth. */
export const mageScale = (): number => mageSheet()?.scale ?? 1;
const villagerSheet = (): VillagerSheet | undefined => assetData<VillagerSheet>('villagers/villagers.json');

/** How the mage moved this step, which picks between clips the World's state alone cannot tell apart. */
export interface MageMove {
  /** During a cast: the way he faces (cast-walk clip), any other way (the sidestep clip) or not at all. */
  shuffling: 'forward' | 'strafe' | null;
  /** He moved while locked onto a foe, and not toward it: the guard-step clip plays in place of the walk. */
  guarding: boolean;
}

type MageClip = 'knockout' | 'levitateIdle' | 'carryIdle' | 'idle' | 'levitateWalk' | 'carryWalk' | 'guardStep' | 'walk' | 'dodge' | 'consume' | 'castWalk' | 'castStrafe' | 'cast' | 'wallCast' | 'channel';
/** Steps a figure takes over one breath, standing still. */
const BREATH = 170;
/** The icon of the item he holds up in place of the staff, if he does. */
function carriedBy(world: World): string | undefined {
  const held = heldItem(world);
  return !world.tower.held && held && held !== STAFF ? itemRow(held)?.icon : undefined;
}
/** Which clip the mage is in and how far through it (0 to 1), for a live figure: the same choices as `drawMage`, unbroken into frames. */
export function mageNow(world: World, move: MageMove): { clip: MageClip; k: number; carried?: string } {
  const s = mageSheet(), m = world.mage, floats = !!world.tower.held, carried = carriedBy(world);
  if (!s) return { clip: 'idle', k: 0 };
  if (isDown(world)) return { clip: 'knockout', k: Math.min(1, ((world.monsters.feel.downFor ?? HIT_FEEL.down) - world.monsters.feel.down) * s.knockout.fps / STEP_HZ / s.knockout.frames) };
  if (m.state === 'idle') return { clip: floats ? 'levitateIdle' : carried ? 'carryIdle' : 'idle', k: world.step / BREATH % 1, carried };
  const shape = m.casting ? spellRow(m.casting).shape.kind : undefined;
  const clip: Exclude<MageClip, 'knockout' | 'levitateIdle' | 'carryIdle' | 'idle'> = m.state === 'walk' ? (floats ? 'levitateWalk' : carried ? 'carryWalk' : move.guarding ? 'guardStep' : 'walk') : m.state === 'dodge' ? 'dodge' : m.state === 'use' ? 'consume'
    : move.shuffling === 'forward' ? 'castWalk' : move.shuffling === 'strafe' ? 'castStrafe' : shape === 'bolt' ? 'cast' : shape === 'wall' ? 'wallCast' : 'channel';
  const c = s[clip], through = m.t * c.fps / STEP_HZ / c.frames;
  return { clip, k: clip === 'dodge' || clip === 'consume' || c.hold ? Math.min(1, through) : through % 1, carried: m.state === 'walk' ? carried : undefined };
}
/** The item he holds up, alone, its foot `up` pixels over his feet: for over a live figure. */
export function drawHeldUp(c: Ctx, world: World, icon: string, up: number): void {
  const img = assetImage(kitSprite(icon)), m = world.mage;
  if (img) c.drawImage(img, Math.round(m.x - img.width), Math.round(m.y - up - img.height * 2), img.width * 2, img.height * 2);
}

/** The mage: the clip for what he is doing, in the row for the way he faces. */
export function drawMage(c: Ctx, world: World, move: MageMove): void {
  const s = mageSheet(), m = world.mage;
  if (!s) return;
  // drawn at his scale around his feet: every cell's corner and size is scaled, the feet stay where they are
  const k = s.scale ?? 1, x = Math.round(m.x) - Math.round(s.foot.x * k), y = Math.round(m.y) - Math.round(s.foot.y * k);
  if (isDown(world)) {
    // knocked out: he falls the way he was facing, once, and lies there until he wakes
    const clip = s.knockout, fallen = (world.monsters.feel.downFor ?? HIT_FEEL.down) - world.monsters.feel.down;
    cell(c, clip.sheet, Math.min(clip.frames - 1, Math.floor(fallen * clip.fps / STEP_HZ)) * s.cell, s.rows.indexOf(m.dir) * s.cell, s.cell, s.cell, x, y, k);
    return;
  }
  // with an item in hand instead of the staff he holds it up over his head, standing and walking
  // floating a piece of furniture he holds nothing: both arms are out toward it, standing and walking
  const floats = world.tower.held !== null && world.tower.held !== undefined;
  const held = heldItem(world), carried = !floats && held && held !== STAFF ? itemRow(held) : undefined;
  if (m.state === 'idle') {
    const idle = floats ? s.levitateIdle : carried ? s.carryIdle : s.idle, pad = (s.cell - idle.cell) / 2;
    cell(c, idle.sheet, idle.columns.indexOf(m.dir) * idle.cell, 0, idle.cell, idle.cell, x + Math.round(pad * k), y + Math.round(pad * k), k);
    if (carried) drawCarried(c, world, s, carried.icon, 0);
    return;
  }
  // each action has its own clip: walking, carrying, sidestepping round a locked target, the dodge step, walking or sidestepping through a cast, throwing a shot, raising the staff, driving it into the ground for a wall
  const clip = m.state === 'walk' ? (floats ? s.levitateWalk : carried ? s.carryWalk : move.guarding ? s.guardStep : s.walk) : m.state === 'dodge' ? s.dodge : m.state === 'use' ? s.consume
    : move.shuffling === 'forward' ? s.castWalk : move.shuffling === 'strafe' ? s.castStrafe
    : m.casting && spellRow(m.casting).shape.kind === 'bolt' ? s.cast : m.casting && spellRow(m.casting).shape.kind === 'wall' ? s.wallCast : s.channel;
  // walking and the casts loop; the dodge and the channel play once and hold their last frame
  const at = Math.floor(m.t * clip.fps / STEP_HZ);
  const frame = m.state === 'dodge' || m.state === 'use' || clip.hold ? Math.min(at, clip.frames - 1) : at % clip.frames;
  const row = s.rows.indexOf(m.dir) * s.cell;
  if (m.state === 'dodge') {
    // a trail: two fading copies of him where he was a few steps ago
    for (const [back, alpha] of [[5, 0.2], [2.5, 0.4]] as const) {
      c.globalAlpha = alpha;
      cell(c, clip.sheet, frame * s.cell, row, s.cell, s.cell, x - m.vx * back, y - m.vy * back, k);
    }
    c.globalAlpha = 1;
  }
  cell(c, clip.sheet, frame * s.cell, row, s.cell, s.cell, x, y, k);
  // the item bobs a pixel with his steps
  if (carried && m.state === 'walk') drawCarried(c, world, s, carried.icon, frame % 3 === 1 ? -1 : 0);
}

/** The item in his hands, over his head: its icon at the size the hotbar shows it, resting on the tip of his hat. */
function drawCarried(c: Ctx, world: World, s: MageSheet, icon: string, bob: number): void {
  const img = assetImage(kitSprite(icon)), m = world.mage;
  if (img) c.drawImage(img, Math.round(m.x - img.width), Math.round(m.y - s.carryAt.y * (s.scale ?? 1) - img.height * 2) + bob, img.width * 2, img.height * 2);
}

/** A villager: the frame for their facing while they stand, their walk clip while they walk. */
function drawVillager(c: Ctx, a: Actor, s: VillagerSheet): void {
  const folder = VILLAGER_ART[a.row], x = a.x - s.foot.x, y = a.y - s.foot.y;
  if (a.state === 'walk') {
    const frame = Math.floor(a.t * s.walk.fps / STEP_HZ) % s.walk.frames;
    cell(c, `${folder}/${s.walk.file}`, frame * s.cell, s.rows.indexOf(a.dir) * s.cell, s.cell, s.cell, x, y);
  } else {
    const pad = (s.cell - s.idle.cell) / 2;
    cell(c, `${folder}/${s.idle.file}`, s.idle.columns.indexOf(a.dir) * s.idle.cell, 0, s.idle.cell, s.idle.cell, x + pad, y + pad);
  }
}

/** A villager's (or a sheetless monster's) sprite alone: what throws its shadow. */
export function drawBody(c: Ctx, a: Actor): void {
  const s = a.kind === 'villager' ? villagerSheet() : undefined;
  if (s) drawVillager(c, a, s);
  else sprite(c, SPRITES[a.row] ?? '', a.x - STANDEE_FOOT.x, a.y - STANDEE_FOOT.y);
}

/** A villager or monster, with a small health bar over it once it is hurt. Monsters are one frame each. */
export function drawStandee(c: Ctx, a: Actor): void {
  drawBody(c, a);
  drawHealth(c, a);
}
/** How far through its walk (0 to 1) a villager is, or through a breath if it stands, for a live figure. */
export function villagerNow(world: World, a: Actor): { clip: 'walk' | 'idle'; k: number } {
  const w = villagerSheet()?.walk;
  return a.state === 'walk' && w ? { clip: 'walk', k: a.t * w.fps / STEP_HZ / w.frames % 1 } : { clip: 'idle', k: (world.step / BREATH + a.x * 0.013) % 1 };
}
/** The small health bar over a hurt villager. */
export function drawHealth(c: Ctx, a: Actor): void {
  if (a.hp >= a.maxHp) return;
  const x = Math.round(a.x) - 12, y = Math.round(a.y) - STANDEE_FOOT.y - 4;
  c.fillStyle = kitColor('ink');
  c.fillRect(x - 1, y - 1, 26, 5);
  c.fillStyle = kitColor('hp', '#c00');
  c.fillRect(x, y, Math.ceil(24 * a.hp / a.maxHp), 3);
}
