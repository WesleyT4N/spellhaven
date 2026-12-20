// How the defense night looks: the defenses standing in the town, a raised barrier (a model), the frost on a slowed monster, a
// frost ward's mud moat, the effects for what the defenses do, and the HUD's panel for the night (the inn's health
// bar, the wave, and on the day itself how long until dusk). Reads the World and draws; only BarrierView remembers anything, and only looks. The
// sprites are laid out by assets/defenses/defenses.json.
import { assetData, assetImage, assetModel } from '../engine/assets';
import { cell, H, view, type Ctx } from '../engine/gfx';
import { touchActive } from '../engine/input';
import type { Actor } from '../game/actors';
import { STEP_HZ } from '../game/clock';
import { wardRow } from '../game/data/wards';
import { waveCount } from '../game/data/waves';
import { heldItem } from '../game/bag';
import { TILE } from '../game/area';
import { DEFENSE, DEFENSES_UNLOCK, feetOf, INN_DOOR, innHealth, isDefenseActor, minutesToNight, mudOf, placeSpot, TOWN, type Placed } from '../game/defense';
import { unlocked } from '../game/progress';
import type { GameEvent } from '../game/events';
import type { ParticleFx } from './particleFx';
import { clockText } from '../game/calendar';
import type { World } from '../game/world';
import { stateHere, stateIn } from '../game/here';
import type { HdView } from './hdView';
import type { HitFeelView } from './hitFeelView';
import { timeText } from './overlays/bench';
import { kitColor, kitSprite, label, panel } from './ui';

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
  if (row.kind === 'barrier') {
    // a barrier is a wall across its square: the strip it will block, the way it is turned now
    const f = feetOf(row, world.defense.turn);
    c.globalAlpha = 0.55;
    c.fillRect(at.x - f.halfW, at.y - f.halfD, f.halfW * 2, f.halfD * 2);
  }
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

/** The picture a root barrier's models wear: a row for each of its three states (whole, gashed, gashed deep). */
const BARRIER = 'defenses/barrier.png';
/** How many frames a barrier takes to come up out of the ground, and to go back down into it. */
const RISE = 22, SINK = 26;
/** How far in front of the middle of its ground a barrier's trunk stands, in pixels. */
const TRUNK_FRONT = 4;

/** How far a barrier has been broken down: 0 whole, 1 torn, 2 nearly through. Each has its own model. */
/** The angle a raised barrier's model is turned by: a quarter turn when its wall runs north to south. */
const angleOf = (world: World, id: string): number => (world.defense.placed.find(p => p.id === id)?.turn ? Math.PI / 2 : 0);
type P3 = readonly [number, number, number];
/** A model's corners turned about its upright axis by `angle`, or nothing to do when it is not turned. */
function turned(angle: number): ((q: P3) => P3) | null {
  if (!angle) return null;
  const c = Math.cos(angle), s = Math.sin(angle);
  return q => [q[0] * c - q[1] * s, q[0] * s + q[1] * c, q[2]];
}
const wornOf = (a: Actor): 0 | 1 | 2 => (a.hp > a.maxHp * 0.66 ? 0 : a.hp > a.maxHp * 0.33 ? 1 : 2);

/**
 * The raised root barriers on the stage: each is a model in the round (assets/models/defenses/barrier.glb, made
 * by art-src/models/models.ts), one shape for each of its three states. This remembers only looks: how long ago
 * each one came up, so it grows out of the ground, and the ones that have just gone (broken through, or sunk back
 * at dawn), so they go down into it. Nothing here is saved.
 */
export class BarrierView {
  /** Frames since each barrier rose, by its id; one that was standing when the mage came in is not here. */
  private rising = new Map<string, number>();
  /** The barriers that stood last frame: where, and how worn. */
  private stood = new Map<string, { x: number; y: number; worn: 0 | 1 | 2; angle: number }>();
  /** The ones going down. */
  private sinking: Array<{ x: number; y: number; worn: 0 | 1 | 2; angle: number; t: number }> = [];
  private seen = false;

  onEvents(events: readonly GameEvent[]): void {
    for (const e of events) if (e.type === 'barrier-raised') this.rising.set(e.id, 0);
  }

  /** Once a step: the ones coming up come up further, and one that stood last step and is gone starts to go down. */
  step(world: World): void {
    for (const [id, t] of this.rising) { if (t >= RISE) this.rising.delete(id); else this.rising.set(id, t + 1); }
    this.sinking = this.sinking.filter(s => ++s.t < SINK);
    const here = world.mage.area === TOWN, now = here ? stateIn(world, TOWN).actors.filter(a => isDefenseActor(a) && a.id !== INN_DOOR.id) : [];
    if (here && this.seen) for (const [id, s] of this.stood) if (!now.some(a => a.id === id)) this.sinking.push({ ...s, t: 0 });
    const was = new Map(this.stood);
    this.stood.clear();
    for (const a of now) this.stood.set(a.id, { x: a.x, y: a.y, worn: wornOf(a), angle: was.get(a.id)?.angle ?? angleOf(world, a.id) });
    if (!here) this.sinking.length = 0;
    this.seen = here;
  }

  /** One raised barrier: its model for how worn it is, knocked and lit by a blow, with its health bar once it is hurt. The inn's door draws nothing. */
  draw(v: HdView, a: Actor, feel: HitFeelView): void {
    if (a.id === INN_DOOR.id) return;
    const worn = wornOf(a), m = assetModel(BARRIER)?.shapes[worn], s = look('barrier');
    if (!m || !s) return;
    const hit = feel.recoil(a.id), x = Math.round(a.x) + hit.x, y = Math.round(a.y) + TRUNK_FRONT + hit.y, t = this.rising.get(a.id);
    // coming up: thin and low at first, then to its full height with a little spring
    const k = t === undefined ? 1 : t / RISE, up = k >= 1 ? 1 : 1 - (1 - k) * (1 - k) * (1 - 0.35 * Math.sin(k * Math.PI)), wide = 0.55 + 0.45 * up;
    const spin = turned(this.stood.get(a.id)?.angle ?? 0);
    v.model(BARRIER, x, y, m, { tex: { path: BARRIER, dx: 0, dy: worn * s.h }, turn: up < 1 || spin ? q => { const r = spin ? spin(q) : q; return [r[0] * wide, r[1] * wide, r[2] * up]; } : undefined, glow: hit.flash ? 0.9 : 0 });
    v.blob(x, y - 2, 20 * wide);
    const bar = y - (worn === 2 ? 58 : 94); // over its crown, or over the break once it has snapped
    if (a.hp < a.maxHp && up >= 1) v.drawn({ x: x - 14, y: y - 100, w: 28, h: 104 }, y + 2, g => {
      g.fillStyle = kitColor('ink');
      g.fillRect(x - 13, bar, 26, 5);
      g.fillStyle = kitColor('good', '#2f8a4a');
      g.fillRect(x - 12, bar + 1, Math.ceil(24 * a.hp / a.maxHp), 3);
    }, { glow: 1 });
  }

  /** The barriers going back into the ground: each sinks, thins and fades where it stood. */
  drawSinking(v: HdView): void {
    const s = look('barrier');
    if (!s) return;
    for (const b of this.sinking) {
      const m = assetModel(BARRIER)?.shapes[b.worn], k = b.t / SINK, up = 1 - k * k;
      if (m) v.model(BARRIER, Math.round(b.x), Math.round(b.y) + TRUNK_FRONT, m, { tex: { path: BARRIER, dx: 0, dy: b.worn * s.h }, turn: q => { const spin = turned(b.angle), r = spin ? spin(q) : q; return [r[0] * (0.7 + 0.3 * up), r[1] * (0.7 + 0.3 * up), r[2] * up]; }, still: true, fade: Math.max(0, k * 1.6 - 0.6) });
    }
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
    else if (e.type === 'monster-arrived') parts.burst('gate-smoke', e.x, e.y);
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
  } else if (minutesToNight(world) !== null) panel(c, 'panel_parchment_flat', { x: b.x, y: b.y, w: b.w, h: 22 });
}

export function drawNightText(c: Ctx, world: World): void {
  const n = world.defense.night, b = hudBox(), mid = b.x + b.w / 2, left = minutesToNight(world);
  if (n) {
    label(c, 'The inn', b.x + 10, b.y + 18);
    label(c, n.wave ? `Wave ${n.wave} of ${waveCount(n.day)}` : 'Night falls', b.x + b.w - 10, b.y + 18, { align: 'right', color: 'text_muted' });
    if (n.phase !== 'fight') {
      label(c, n.phase === 'won' ? 'The inn held!' : 'The inn has fallen', view.w / 2, H / 2 - 24, { size: 48, align: 'center', outline: true, color: n.phase === 'won' ? 'highlight' : 'hp' });
      label(c, n.phase === 'won' ? 'The monsters slink back into the woods.' : 'The night is lost.', view.w / 2, H / 2, { align: 'center', outline: true });
    }
  } else if (left !== null) {
    label(c, world.time.minutes >= DEFENSE.bell ? `Night falls in ${timeText(left)}` : `Monsters come at ${clockText(DEFENSE.start)}`, mid, b.y + 15, { align: 'center' });
  }
}
