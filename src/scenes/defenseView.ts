// How the defense night looks: the defenses standing in the town, a raised barrier (a dome of particles), the frost on a slowed monster, a
// frost ward's mud moat, the effects for what the defenses do, and the HUD's panel for the night (the inn's health
// bar, the wave and the gates it comes by, the boss's bar with what it is weak to and resists, and on the day
// itself how long until dusk). Reads the World and draws; only BarrierView remembers anything, and only looks. The
// sprites are laid out by assets/defenses/defenses.json.
import { assetData } from '../engine/assets';
import { cell, H, view, type Ctx } from '../engine/gfx';
import type { Actor } from '../game/actors';
import { STEP_HZ } from '../game/clock';
import { wardRow } from '../game/data/wards';
import { waveCount, wavesOf } from '../game/data/waves';
import { monsterRow, type MonsterRow } from '../game/data/monsters';
import { elementPip } from './monsterView';
import { heldItem } from '../game/bag';
import { TILE } from '../game/area';
import { bossActor, DEFENSE, DEFENSES_UNLOCK, innHealth, isBarrier, minutesToNight, mudOf, placeSpot, shieldHealth, TOWN, type Placed } from '../game/defense';
import { unlocked } from '../game/progress';
import type { GameEvent } from '../game/events';
import type { ParticleFx } from './particleFx';
import { clockText, ROUGH_MINUTES } from '../game/calendar';
import type { World } from '../game/world';
import { stateHere, stateIn } from '../game/here';
import type { HdView } from './hdView';
import type { HitFeelView } from './hitFeelView';
import { timeText } from './overlays/bench';
import { hudPart } from './hudParts';
import { drawBarFill, drawCharge } from './shieldView';
import { fitSize, icon, iconCentred, kitColor, label, panel, type Rect } from './ui';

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

/** Under the characters: trap runes glowing on the ground (fewer embers as its bursts are used). A sleeping barrier's ring is particles (BarrierView). */
export function drawDefensesGround(c: Ctx, world: World): void {
  if (world.mage.area !== TOWN) return;
  for (const p of world.defense.placed) {
    const row = wardRow(p.ward);
    if (row?.kind === 'trap') drawLook(c, 'trap', p.x, p.y, world.step, row.charges - p.charges);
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

/** A raised barrier's dome, held as a steady effect, and its going out, by how worn it is (worldRecipes.ts). */
const DOME = ['dome-wall-0', 'dome-wall-1', 'dome-wall-2'] as const, FALL = ['dome-wall-fall-0', 'dome-wall-fall-1', 'dome-wall-fall-2'] as const;
/** How many frames a barrier's dome takes to open out as it rises: its health bar waits for it. */
const RISE = 22;
/** How far a barrier has been broken down: 0 whole, 1 worn, 2 nearly through. Each stage has one hoop fewer and a dimmer bubble. */
const wornOf = (a: Actor): 0 | 1 | 2 => (a.hp > a.maxHp * 0.66 ? 0 : a.hp > a.maxHp * 0.33 ? 1 : 2);

/**
 * The barriers on the stage. One is a dome of magic, drawn as toon particles held from `step`: asleep, a faint rune
 * ring on the ground; raised, the dome, by how worn it is. This remembers only looks: which ones have just come up
 * (their health bar waits for the dome to open), and the ones that stood last step, so that one that is gone
 * (broken through, or let down at dawn) goes out with a burst. Nothing here is saved.
 */
export class BarrierView {
  /** Frames since each barrier rose, by its id; one that was standing when the mage came in is not here. */
  private rising = new Map<string, number>();
  /** The barriers that stood last step: where, and how worn. */
  private stood = new Map<string, { x: number; y: number; worn: 0 | 1 | 2 }>();
  private seen = false;

  onEvents(events: readonly GameEvent[]): void {
    for (const e of events) if (e.type === 'barrier-raised') this.rising.set(e.id, 0);
  }

  /** Once a step: hold each sleeping barrier's ring and each raised one's dome, and let one that stood last step and is gone go out. */
  step(world: World, parts: ParticleFx): void {
    for (const [id, t] of this.rising) { if (t >= RISE) this.rising.delete(id); else this.rising.set(id, t + 1); }
    const here = world.mage.area === TOWN, now = here ? stateIn(world, TOWN).actors.filter(isBarrier) : [];
    if (here && this.seen) for (const [id, s] of this.stood) if (!now.some(a => a.id === id)) parts.burst(FALL[s.worn], s.x, s.y);
    this.stood.clear();
    for (const a of now) {
      const worn = wornOf(a);
      this.stood.set(a.id, { x: a.x, y: a.y, worn });
      // a stage of wear is another recipe, so the top hoop goes out
      parts.hold(`barrier:${a.id}:${worn}`, DOME[worn], a.x, a.y);
    }
    if (here) for (const p of world.defense.placed) if (wardRow(p.ward)?.kind === 'barrier' && !raised(world, p)) parts.hold(`barrier:${p.id}:asleep`, 'dome-asleep', p.x, p.y);
    this.seen = here;
  }

  /** One raised barrier's health bar, once it is hurt, over its dome. The inn's door and the shield over it draw nothing here (the shield is shieldView.ts's). */
  draw(v: HdView, a: Actor, feel: HitFeelView): void {
    if (!isBarrier(a) || a.hp >= a.maxHp || this.rising.has(a.id)) return;
    const hit = feel.recoil(a.id), x = Math.round(a.x) + hit.x, y = Math.round(a.y) + hit.y, bar = y - 44;
    v.drawn({ x: x - 14, y: bar - 2, w: 28, h: 9 }, y + 2, g => {
      g.fillStyle = kitColor('ink');
      g.fillRect(x - 13, bar, 26, 5);
      g.fillStyle = kitColor('good', '#2f8a4a');
      g.fillRect(x - 12, bar + 1, Math.ceil(24 * a.hp / a.maxHp), 3);
    }, { glow: 1 });
  }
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

/** Top middle; on a narrow screen it moves left, clear of the forecast beside the clock and of the touch menu buttons. */
const hudBox = (world?: World): { x: number; y: number; w: number; h: number } =>
  ({ x: Math.min(Math.round(view.w / 2) - 90, view.w - 375), y: 8, w: 180, h: 42 + (world && shieldHealth(world) ? SHIELD_ROW : 0) });
/** The room the shield's own bar takes in the panel, above the inn's, on a night that has one. */
const SHIELD_ROW = 12;
/** Where the health box at the top left ends, with a little air: nothing of the night's comes further left. */
const LEFT = 137;
/** The most room a tab beside the panel takes: all four gates. */
const TAB_W = 64;
/** On a narrow screen there is no room for a tab at the panel's left: it goes under the panel, or under the boss's bar. */
const tabUnder = (): boolean => hudBox().x - 3 - TAB_W < LEFT;
/** Where a tab `w` wide goes, when the panels over it end at `bottom`. */
function tabPlace(bottom: number): (w: number) => { x: number; y: number } {
  const b = hudBox();
  return w => (tabUnder() ? { x: Math.round(b.x + (b.w - w) / 2), y: bottom + 3 } : { x: b.x - w - 3, y: b.y });
}
/** Where the night's panel ends, with a boss's bar under it. */
const panelsBottom = (world: World): number => { const b = bossActor(world) ? bossBox(world) : hudBox(world); return b.y + b.h; };

/** The night's panel, top middle: the inn's health bar while the night is on; on its day, a note of when dusk comes. */
export function drawNightHud(c: Ctx, world: World): void {
  const inn = innHealth(world), shield = shieldHealth(world), b = hudBox(world);
  drawCharge(c, world, tabPlace(b.y + (minutesToNight(world) === null ? -3 : 22)));
  hudPart('night');
  if (inn) {
    panel(c, 'panel_parchment', b);
    if (shield) {
      // the shield's bar is as long as its share of what it can be, so a half-charged one is a short bar
      const w = Math.round((b.w - 36) * shield.max / (DEFENSE.shieldPerStone * world.floors.charge.length));
      iconCentred(c, 'mark_resist', b.x + 16, b.y + 29);
      panel(c, 'bar_frame_10', { x: b.x + 26, y: b.y + 24, w: w, h: 10 });
      drawBarFill(c, 'bar_fill_mana_6', b.x + 28, b.y + 26, w - 4, shield.hp / shield.max);
    }
    const y = b.y + b.h - 18, share = inn.hp / inn.max;
    panel(c, 'bar_frame_10', { x: b.x + 10, y, w: b.w - 20, h: 10 });
    drawBarFill(c, `bar_fill_${share > 0.5 ? 'good' : 'hp'}_6`, b.x + 12, y + 2, b.w - 24, share);
    drawBossBar(c, world);
    drawGates(c, world);
  } else if (minutesToNight(world) !== null) panel(c, 'panel_parchment_flat', { x: b.x, y: b.y, w: b.w, h: 22 });
}

/** The gates the wave now on comes by (the first wave's, before it), as arrows on a tab beside the panel: north points up. */
function drawGates(c: Ctx, world: World): void {
  const n = world.defense.night;
  if (!n || n.phase !== 'fight') return;
  hudPart('gates');
  const wave = Math.max(1, n.wave), gates = GATE_ORDER.filter(g => wavesOf(n.day).some(r => r.wave === wave && r.gate === g));
  const w = gates.length * 14 + 8, { x, y } = tabPlace(panelsBottom(world))(w);
  panel(c, 'panel_parchment_flat', { x, y, w, h: 22 });
  gates.forEach((g, i) => iconCentred(c, `gate_${g.charAt(0)}`, x + 11 + i * 14, y + 11));
}
const GATE_ORDER = ['west', 'north', 'south', 'east'];

/** The room all of the night's panels take, or the note about it on its day, with the tab if that is under them; null when there is none of it. */
export function nightPanels(world: World): Rect | null {
  const on = !!innHealth(world), b = hudBox();
  if (!on && minutesToNight(world) === null) return null;
  const x = bossActor(world) ? bossBox(world).x : b.x, end = on ? panelsBottom(world) : b.y + 22;
  return { x, y: b.y, w: b.x + b.w - x, h: end - b.y + (tabUnder() ? 25 : 0) };
}
/** A boss's bar sits under the night's panel, a little wider where there is room for it. */
function bossBox(world: World): { x: number; y: number; w: number; h: number } {
  const b = hudBox(world), x = Math.max(LEFT, b.x - 36);
  return { x, y: b.y + b.h + 3, w: b.x + b.w - x, h: 40 };
}

/**
 * The raid's boss, while it stands: its skull, its health, and at the right the element it is weak to under the
 * gold chevrons and the ones it resists under the shield. Its name is drawn by drawNightText.
 */
function drawBossBar(c: Ctx, world: World): void {
  const boss = bossActor(world);
  if (!boss) return;
  const b = bossBox(world), row = monsterRow(boss.row);
  hudPart('boss');
  drawBossPanel(c, b, boss.hp / boss.maxHp);
  bossPips(row, b, (name, x, y) => icon(c, name, x, y));
}
/** A boss's panel: its skull, room for its name, and its health along the foot. */
export function drawBossPanel(c: Ctx, b: Rect, share: number): void {
  panel(c, 'panel_parchment', b);
  icon(c, 'icon_boss', b.x + 9, b.y + 7);
  panel(c, 'bar_frame_10', { x: b.x + 10, y: b.y + 23, w: b.w - 20, h: 10 });
  drawBarFill(c, 'bar_fill_hp_6', b.x + 12, b.y + 25, b.w - 24, share);
}
/** Where the panel of a boss that comes with no raid goes: top middle, under the note about tonight's raid if there is one. */
export function bossRoom(world: World): Rect {
  const b = hudBox(), x = Math.max(LEFT, b.x - 36), note = nightPanels(world);
  return { x, y: note ? note.y + note.h + 3 : b.y, w: b.x + b.w - x, h: 40 };
}

/** The boss bar's pips, from the right: the shield and what it resists, then the chevrons and what it is weak to. Returns how far left they come. */
function bossPips(row: MonsterRow, b: Rect, draw: (name: string, x: number, y: number) => void): number {
  let x = b.x + b.w - 10;
  for (const tag of [...row.resists].reverse()) { const pip = elementPip(tag); if (pip) { x -= 10; draw(pip, x, b.y + 8); } }
  if (row.resists.length) { x -= 12; draw('mark_resist', x, b.y + 7); x -= 7; }
  const weak = elementPip(row.weak);
  if (weak) { x -= 10; draw(weak, x, b.y + 8); x -= 12; draw('mark_weak', x, b.y + 7); }
  return x;
}

export function drawNightText(c: Ctx, world: World): void {
  const n = world.defense.night, b = hudBox(), mid = b.x + b.w / 2, left = minutesToNight(world);
  hudPart('night');
  if (n) {
    label(c, 'The inn', b.x + 10, b.y + 18);
    label(c, n.wave ? `Wave ${n.wave} of ${waveCount(n.day)}` : 'Night falls', b.x + b.w - 10, b.y + 18, { align: 'right', color: 'text_muted' });
    const boss = bossActor(world);
    if (boss) { hudPart('boss'); const bb = bossBox(world), row = monsterRow(boss.row), from = bb.x + 27; label(c, row.name, from, bb.y + 18, { size: fitSize(c, row.name, bossPips(row, bb, () => {}) - 4 - from, 16) }); }
    if (n.phase !== 'fight') {
      hudPart('banner');
      label(c, n.phase === 'won' ? 'The inn held!' : 'The inn has fallen', view.w / 2, H / 2 - 24, { size: 48, align: 'center', outline: true, color: n.phase === 'won' ? 'highlight' : 'hp' });
      label(c, n.phase === 'won' ? 'The monsters slink back into the woods.' : 'The night is lost.', view.w / 2, H / 2, { align: 'center', outline: true });
    }
  } else if (left !== null) {
    const note = world.time.minutes >= DEFENSE.bell ? `Night falls in ${timeText(left, ROUGH_MINUTES)}` : `Monsters come at ${clockText(DEFENSE.start)}`;
    label(c, note, mid, b.y + 15, { align: 'center', size: fitSize(c, note, b.w - 18, 16) });
  }
}
