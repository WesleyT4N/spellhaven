// How the defense night looks: the defenses standing in the town, a raised barrier, the frost on a slowed monster, a
// frost ward's mud moat, the effects for what the defenses do, and the HUD's panel for the night (the inn's health
// bar, the wave and the gates it comes by, the boss's bar with what it is weak to and resists, and on the day
// itself how long until dusk). Reads the World and draws; it holds no state. The
// sprites are laid out by assets/defenses/defenses.json.
import { assetData, assetImage } from '../engine/assets';
import { cell, H, view, type Ctx } from '../engine/gfx';
import { touchActive } from '../engine/input';
import type { Actor } from '../game/actors';
import { STEP_HZ } from '../game/clock';
import { wardRow } from '../game/data/wards';
import { waveCount, wavesOf } from '../game/data/waves';
import { monsterRow } from '../game/data/monsters';
import { elementPip } from './monsterView';
import { heldItem } from '../game/bag';
import { TILE } from '../game/area';
import { bossActor, DEFENSE, DEFENSES_UNLOCK, INN_DOOR, innHealth, minutesToNight, mudOf, placeSpot, TOWN, type Placed } from '../game/defense';
import { unlocked } from '../game/progress';
import type { GameEvent } from '../game/events';
import type { ParticleFx } from './particleFx';
import { clockText, ROUGH_MINUTES } from '../game/calendar';
import type { World } from '../game/world';
import { stateHere, stateIn } from '../game/here';
import type { HdView } from './hdView';
import { timeText } from './overlays/bench';
import { icon, iconCentred, kitColor, kitSprite, label, panel } from './ui';

/** assets/defenses/defenses.json: one strip of frames per look; a sheet with `rows` has one row per state. */
interface Look { file: string; w: number; h: number; frames: number; fps: number; foot: [number, number]; rows?: number }
interface DefenseSheet { sprites: Record<string, Look> }
const look = (name: string): Look | undefined => assetData<DefenseSheet>('defenses/defenses.json')?.sprites[name];

function drawLook(c: Ctx, name: string, x: number, y: number, t: number, row = 0): void {
  const s = look(name);
  if (!s) return;
  const frame = Math.floor(t * s.fps / STEP_HZ) % s.frames;
  cell(c, s.file, frame * s.w, Math.min(row, (s.rows ?? 1) - 1) * s.h, s.w, s.h, Math.round(x) - s.foot[0], Math.round(y) - s.foot[1]);
}

const raised = (world: World, p: Placed): boolean => stateIn(world, TOWN).actors.some(a => a.id === p.id);

/** Under the characters: trap runes glowing on the ground (fewer embers as its bursts are used), and barriers still asleep. */
export function drawDefensesGround(c: Ctx, world: World): void {
  if (world.mage.area !== TOWN) return;
  for (const p of world.defense.placed) {
    const row = wardRow(p.ward);
    if (row?.kind === 'trap') drawLook(c, 'trap', p.x, p.y, world.step, row.charges - p.charges);
    else if (row?.kind === 'barrier' && !raised(world, p)) drawLook(c, 'barrier-seed', p.x, p.y, world.step);
  }
}

/** With a defense in hand in the town: the square of ground it would take, pale where it can go and red where it cannot. */
export function drawPlaceGhost(c: Ctx, world: World): void {
  const row = wardRow(heldItem(world) ?? '');
  if (!row || world.mage.area !== TOWN || !unlocked(world, DEFENSES_UNLOCK)) return;
  // the whole tiles it will take: placing snaps to the tile grid
  const at = placeSpot(world, row), half = row.size * TILE / 2;
  const x = at.x - half, y = at.y - half, w = half * 2, h = half * 2;
  // pale where it can go (green would be lost on the grass), red where it cannot
  c.fillStyle = at.ok ? kitColor('cream', '#fff6e6') : kitColor('hp', '#c8352f');
  c.globalAlpha = 0.22;
  c.fillRect(x, y, w, h);
  c.globalAlpha = 0.8;
  c.fillRect(x, y, w, 2); c.fillRect(x, y + h - 2, w, 2); c.fillRect(x, y, 2, h); c.fillRect(x + w - 2, y, 2, h);
  c.globalAlpha = 1;
}

/** The frost wards, which stand up and so are drawn in order with the characters. */
export function wardsStanding(world: World): Placed[] {
  return world.mage.area === TOWN ? world.defense.placed.filter(p => wardRow(p.ward)?.kind === 'ward') : [];
}
/**
 * One frost ward on the stage: bright, or dim once most of its pulses are spent. Its frames come from the fixed atlas,
 * so its glint is not drawn and sent to the graphics card again every frame (ten defenses in town made the game lag).
 */
export function wardHd(v: HdView, world: World, p: Placed): void {
  const row = wardRow(p.ward), s = look('ward');
  if (!s) return;
  const frame = Math.floor(world.step * s.fps / STEP_HZ) % s.frames, dim = row && p.charges * 3 <= row.charges ? 1 : 0;
  v.frame(s.file, frame * s.w, Math.min(dim, (s.rows ?? 1) - 1) * s.h, s.w, s.h, Math.round(p.x) - s.foot[0], Math.round(p.y) - s.foot[1], p.y, { shadow: true, glow: 0.6 });
}

/** A raised barrier, with a health bar once it is hurt. The inn's door is part of the inn's picture: nothing is drawn for it. */
export function drawDefenseActor(c: Ctx, a: Actor): void {
  if (a.id === INN_DOOR.id) return;
  const name = 'barrier', s = look(name);
  // the roots thin out as it is broken down: whole, cracked, nearly through
  const worn = a.hp > a.maxHp * 0.66 ? 0 : a.hp > a.maxHp * 0.33 ? 1 : 2;
  drawLook(c, name, a.x, a.y + a.feet.halfD, 0, worn);
  if (a.hp >= a.maxHp || !s) return;
  const x = Math.round(a.x) - 12, y = Math.round(a.y + a.feet.halfD) - s.foot[1] - 5;
  c.fillStyle = kitColor('ink');
  c.fillRect(x - 1, y - 1, 26, 5);
  c.fillStyle = kitColor('good', '#2f8a4a');
  c.fillRect(x, y, Math.ceil(24 * a.hp / a.maxHp), 3);
}

/**
 * A raised barrier on the stage from the fixed atlas, like a ward (wardHd), while it is whole and not struck: then
 * it looks just as drawDefenseActor would paint it. False if it is hurt or reeling, for the play scene to draw it
 * with its health bar and its hit feel. The inn's door draws nothing.
 */
export function barrierHd(v: HdView, a: Actor, still: boolean): boolean {
  if (a.id === INN_DOOR.id) return true;
  const s = look('barrier');
  if (!s || !still || a.hp < a.maxHp) return false;
  v.frame(s.file, 0, 0, s.w, s.h, Math.round(a.x) - s.foot[0], Math.round(a.y + a.feet.halfD) - s.foot[1], a.y, { shadow: true });
  return true;
}

/** Frost clinging to every monster a ward has slowed: toon particles, held for as long as it is slowed. */
export function slowedFx(parts: ParticleFx, world: World): void {
  for (const a of stateHere(world).actors) {
    if (a.kind === 'monster' && world.monsters.brains[a.id]?.slow) parts.hold(`slowed:${a.id}`, 'slowed', a.x, a.y);
  }
}

/** The mud moat round each frost ward whose ground an earth spell has churned, held for as long as it is wet. */
export function moatFx(parts: ParticleFx, world: World): void {
  if (world.mage.area !== TOWN) return;
  for (const p of world.defense.placed) if (mudOf(p) > 0) parts.hold(`moat:${p.id}`, 'moat-mud', p.x, p.y);
}

/** Start the effects a step's events call for. */
export function defenseFx(parts: ParticleFx, events: readonly GameEvent[]): void {
  for (const e of events) {
    if (e.type === 'defense-placed') parts.burst('ward-set', e.x, e.y);
    else if (e.type === 'defense-lifted') parts.burst('death-puff', e.x, e.y);
    else if (e.type === 'defense-fired') parts.burst(e.ward === 'trap' ? 'trap-burst' : 'ward-pulse', e.x, e.y);
    else if (e.type === 'defense-spent') parts.burst('death-puff', e.x, e.y);
    else if (e.type === 'barrier-raised') parts.burst('barrier-rise', e.x, e.y);
    else if (e.type === 'barrier-broken') parts.burst('barrier-break', e.x, e.y);
    else if (e.type === 'moat-made') parts.burst('moat-churn', e.x, e.y);
    else if (e.type === 'moat-dried') parts.burst('moat-dry', e.x, e.y);
    else if (e.type === 'monster-arrived') parts.burst(e.gate === 'called' ? 'call-rise' : 'gate-smoke', e.x, e.y);
    else if (e.type === 'monster-fled') parts.burst('gate-smoke', e.x, e.y);
  }
}

// --- the HUD -------------------------------------------------------------------------------------------------

/** Top middle; with touch buttons on screen it moves left on a narrow screen, clear of the menu buttons. */
const hudBox = (): { x: number; y: number; w: number; h: number } =>
  ({ x: Math.min(Math.round(view.w / 2) - 90, touchActive() ? view.w - 375 : Infinity), y: 8, w: 180, h: 42 });

/** The night's panel, top middle: the inn's health bar while the night is on; on its day, a note of when dusk comes. */
export function drawNightHud(c: Ctx, world: World): void {
  const inn = innHealth(world), b = hudBox();
  if (inn) {
    panel(c, 'panel_parchment', b);
    panel(c, 'bar_frame_10', { x: b.x + 10, y: b.y + 24, w: b.w - 20, h: 10 });
    const share = Math.max(0, Math.min(1, inn.hp / inn.max));
    const img = assetImage(kitSprite(`bar_fill_${share > 0.5 ? 'good' : 'hp'}_6`)), w = Math.round((b.w - 24) * share);
    if (img && w > 0) c.drawImage(img, 0, 0, 4, 6, b.x + 12, b.y + 26, w, 6);
    drawGates(c, world, b);
    drawBossBar(c, world);
  } else if (minutesToNight(world) !== null) panel(c, 'panel_parchment_flat', { x: b.x, y: b.y, w: b.w, h: 22 });
}

/** The gates the wave now on comes by (the first wave's, before it), as arrows on a tab at the panel's left: north points up. */
function drawGates(c: Ctx, world: World, b: { x: number; y: number }): void {
  const n = world.defense.night;
  if (!n || n.phase !== 'fight') return;
  const wave = Math.max(1, n.wave), gates = GATE_ORDER.filter(g => wavesOf(n.day).some(r => r.wave === wave && r.gate === g));
  const w = gates.length * 14 + 8, x = b.x - w - 3;
  panel(c, 'panel_parchment_flat', { x, y: b.y, w, h: 22 });
  gates.forEach((g, i) => iconCentred(c, `gate_${g.charAt(0)}`, x + 11 + i * 14, b.y + 11));
}
const GATE_ORDER = ['west', 'north', 'south', 'east'];

/** How far a boss's bar pushes down what is written under the night's panel (the toasts). */
export const BOSS_BAR_H = 44;
/** A boss's bar sits under the night's panel, a little wider. */
const bossBox = (): { x: number; y: number; w: number; h: number } => { const b = hudBox(); return { x: b.x - 36, y: b.y + b.h + 3, w: b.w + 36, h: 40 }; };

/**
 * The raid's boss, while it stands: its skull, its health, and at the right the element it is weak to under the
 * gold chevrons and the ones it resists under the shield. Its name is drawn by drawNightText.
 */
function drawBossBar(c: Ctx, world: World): void {
  const boss = bossActor(world);
  if (!boss) return;
  const b = bossBox(), row = monsterRow(boss.row);
  panel(c, 'panel_parchment', b);
  icon(c, 'icon_boss', b.x + 9, b.y + 7);
  // from the right: the shield and what it resists, then the chevrons and what it is weak to
  let x = b.x + b.w - 10;
  for (const tag of [...row.resists].reverse()) { const pip = elementPip(tag); if (pip) { x -= 10; icon(c, pip, x, b.y + 8); } }
  if (row.resists.length) { x -= 12; icon(c, 'mark_resist', x, b.y + 7); x -= 7; }
  const weak = elementPip(row.weak);
  if (weak) { x -= 10; icon(c, weak, x, b.y + 8); x -= 12; icon(c, 'mark_weak', x, b.y + 7); }
  panel(c, 'bar_frame_10', { x: b.x + 10, y: b.y + 23, w: b.w - 20, h: 10 });
  const img = assetImage(kitSprite('bar_fill_hp_6')), w = Math.round((b.w - 24) * Math.max(0, Math.min(1, boss.hp / boss.maxHp)));
  if (img && w > 0) c.drawImage(img, 0, 0, 4, 6, b.x + 12, b.y + 25, w, 6);
}

export function drawNightText(c: Ctx, world: World): void {
  const n = world.defense.night, b = hudBox(), mid = b.x + b.w / 2, left = minutesToNight(world);
  if (n) {
    label(c, 'The inn', b.x + 10, b.y + 18);
    label(c, n.wave ? `Wave ${n.wave} of ${waveCount(n.day)}` : 'Night falls', b.x + b.w - 10, b.y + 18, { align: 'right', color: 'text_muted' });
    const boss = bossActor(world);
    if (boss) { const bb = bossBox(); label(c, monsterRow(boss.row).name, bb.x + 27, bb.y + 18); }
    if (n.phase !== 'fight') {
      label(c, n.phase === 'won' ? 'The inn held!' : 'The inn has fallen', view.w / 2, H / 2 - 24, { size: 48, align: 'center', outline: true, color: n.phase === 'won' ? 'highlight' : 'hp' });
      label(c, n.phase === 'won' ? 'The monsters slink back into the woods.' : 'The night is lost.', view.w / 2, H / 2, { align: 'center', outline: true });
    }
  } else if (left !== null) {
    label(c, world.time.minutes >= DEFENSE.bell ? `Night falls in ${timeText(left, ROUGH_MINUTES)}` : `Monsters come at ${clockText(DEFENSE.start)}`, mid, b.y + 15, { align: 'center' });
  }
}
