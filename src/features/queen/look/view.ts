// What the duel shows from frame to frame (../rules/duel.ts): her four stones going round her, the lit one hung over her head in
// a ring that runs out as her spell comes, the body of her wave and the spikes out of the floor (drawn out of toon shapes, with
// particles for the rest, look.ts), the barrier over the way out, the light of the braziers, her health at the top of the screen, and
// the first time they meet, the scene in which she asks for her tower. The camera leans from the mage toward her while they
// fight. The World says what there is; this holds only what is showing, and is not saved.
import { assetImage } from '../../../engine/assets';
import { cell, view, type Ctx } from '../../../engine/gfx';
import { monsterRow } from '../../../game/data/monsters';
import type { GameEvent } from '../../../game/events';
import { lines } from '../../../game/script';
import type { World } from '../../../game/world';
import { bossRoom, drawBossPanel } from '../../../scenes/defenseView';
import type { HdView } from '../../../scenes/hdView';
import { hudPart } from '../../../scenes/hudParts';
import { drawMonsterClip } from '../../../scenes/monsterView';
import type { MemoryScene } from '../../../scenes/overlays/cutscene';
import type { ParticleFx } from '../../../scenes/particleFx';
import type { Mark } from '../../../scenes/requestView';
import { fitSize, icon, kitColor, label, type Rect } from '../../../scenes/ui';
import type { FeatureView } from '../../kinds';
import { herself } from '../rules/duel';
import { DOOR, HALL, hallOpen, ROOM } from '../rules/hall';
import { doorShut, isOpen, stageOf } from '../rules/reading';
import { QUEEN, QUEEN_ROW, SPIKES, STAGES, STONES, WAVE, type Element } from '../rules/tables';
import { BALL_H, STONE_H } from './look';

/** Her row of assets/audio/voices.json. */
export const QUEEN_VOICE = QUEEN;

const GATHER = { fire: 'queen-gather-fire', water: 'queen-gather-water', earth: 'queen-gather-earth', wind: 'queen-gather-wind' } as const;
const RUNE: Record<Element, string> = { fire: 'rune_ember_20', water: 'rune_tide_20', earth: 'rune_root_20', wind: 'rune_gale_20' };
const COLOR: Record<Element, string> = { fire: '#f26b3a', water: '#5ab6e8', earth: '#6fc45a', wind: '#e4f4f6' };
const GLOW: Record<Element, readonly [number, number, number]> = { fire: [1.3, 0.6, 0.25], water: [0.35, 0.8, 1.3], earth: [0.5, 1.1, 0.4], wind: [0.9, 1.1, 1.2] };

/** The stones: half their size, how wide and how deep the round they go is, how high the woken and the sleeping ones hang, and how quickly one gets to where it should be. */
const HALF = 16, ROUND = { x: 46, y: 16 }, HIGH = 44, LOW = 20, KEEN = 0.13;
/** Steps the spikes take to come up, until they sink, and until they are gone. */
const UP = 5, HOLD = 26, SUNK = 42;
/** Where each stands in its patch, and how big it is: a share of the patch's radius each way, and pixels. */
const SPIKE: ReadonlyArray<readonly [dx: number, dy: number, tall: number]> = [[0, 0, 19], [-0.55, 0.15, 14], [0.55, 0.1, 15], [-0.25, -0.5, 13], [0.35, -0.5, 12], [-0.2, 0.55, 12], [0.3, 0.6, 11]];
/** Steps after the door shuts before she begins to speak. */
const WAIT = 24;
/** How near the edges of the screen the camera's lean may bring the mage, in pixels: at the sides, and at the foot, where the bars are. */
const EDGE = { side: 120, top: 100, foot: 104 };

interface Stone { x: number; y: number; h: number; split: boolean }
type Rgb = readonly [number, number, number];
const SEA: Rgb = [0.18, 0.44, 0.75], CREST: Rgb = [0.72, 0.9, 0.98], ROCK: Rgb = [0.78, 0.62, 0.56], GALE: Rgb = [0.86, 0.96, 0.98];
/** A whirlwind: how many pieces each of its bands is drawn in, how many times it goes round, how high it stands, and how wide it is at its foot and its top. */
const GUST = { pieces: 34, turns: 3.2, tall: 46, foot: 3, top: 17 };

export class QueenView implements FeatureView {
  private stones: Stone[] = [];
  private spikes: Array<{ x: number; y: number; t: number }> = [];
  private meets: { actor: string; x: number; y: number; t: number } | null = null;
  /** How far the camera leans from the mage. */
  private lean = { x: 0, y: 0 };
  private seen = { x: 0, y: 0 };
  private band = new Float64Array(GUST.pieces * 3);
  /** Steps she has been talking for: the World stands still meanwhile, but her stones go on round. */
  private talk = 0;

  clear(): void { this.stones = []; this.spikes = []; this.meets = null; this.lean = { x: 0, y: 0 }; this.talk = 0; }

  onEvents(events: readonly GameEvent[], parts: ParticleFx, world: World): void {
    for (const e of events) {
      if (e.type === 'queen-asks' && e.first) { const her = herself(world); if (her) this.meets = { actor: her.id, x: e.x, y: e.y, t: 0 }; }
      else if (e.type === 'queen-spikes') this.spikes.push({ x: e.x, y: e.y, t: 0 });
      else if (e.type === 'stone-cracked') {
        const s = this.stones[STONES.indexOf(e.element)];
        if (s) { s.split = true; parts.burst('queen-crack', s.x, s.y + 2, s.h); }
      }
    }
  }

  step(world: World, parts: ParticleFx): void {
    if (this.meets) this.meets.t++;
    this.spikes = this.spikes.filter(s => ++s.t < SUNK);
    this.leanOn(world);
    if (world.mage.area !== HALL) return;
    this.moveStones(world);
    const d = world.duel, lit = litStone(world), s = lit && this.stones[STONES.indexOf(lit)], her = herself(world);
    if (lit && s) parts.hold(`queen:gather:${lit}`, GATHER[lit], s.x, s.y + 2, s.h);
    if (her && isOpen(world)) parts.hold('queen:open', 'queen-open', her.x, her.y);
    if (doorShut(world)) for (let i = -2; i <= 2; i++) parts.hold(`hall:curtain:${i}`, 'hall-curtain', DOOR.x + i * DOOR.halfW * 0.42, DOOR.y);
    for (const p of d.phase === 'fight' ? d.spells : []) {
      switch (p.kind) {
        case 'ball': parts.hold(`queen:${p.n}`, 'queen-ball', p.x, p.y, BALL_H); break;
        case 'mark': parts.hold(`queen:${p.n}`, 'queen-mark', p.x, p.y); break;
        case 'whirl': parts.hold(`queen:${p.n}`, 'queen-whirl', p.x, p.y); break;
        case 'wave': for (let y = ROOM.y0 + 18; y < ROOM.y1; y += 36) if (Math.abs(y - p.gap) > WAVE.gap + 16) parts.hold(`queen:${p.n}:${y}`, 'queen-wave', p.x, y); break;
        case 'marks': break;
      }
    }
  }

  /** Every stone a little nearer to where it should be: on its way round her, low and slow while it sleeps, or over her head while it is lit. */
  private moveStones(world: World): void {
    const d = world.duel, her = herself(world), lit = litStone(world);
    // once she has fallen they hang about the place, until they are gone with her
    const mid = her ?? (d.phase === 'over' && d.t < STONES_GONE ? d.to : null);
    if (!mid) { this.stones = []; return; }
    const fresh = this.stones.length === 0, awake = d.phase === 'waits' || d.phase === 'asks' ? [] : STAGES[d.stage]?.stones ?? [];
    STONES.forEach((el, i) => {
      const on = awake.includes(el) && d.phase === 'fight', a = (world.step + this.talk) * 0.021 + i * Math.PI / 2, bob = Math.sin((world.step + this.talk) * 0.05 + i * 1.7) * 3;
      const down = isOpen(world) || d.phase === 'over', s = this.stones[i] ??= { x: mid.x, y: mid.y, h: LOW, split: false };
      const to = lit === el ? { x: mid.x, y: mid.y + 3, h: STONE_H } : { x: mid.x + Math.cos(a) * ROUND.x, y: mid.y + Math.sin(a) * ROUND.y, h: (on && !down ? HIGH : LOW) + HALF + bob };
      // a split one drops to the floor and stays there
      if (s.split) { s.h = Math.max(HALF - 6, s.h - 2.4); return; }
      const k = fresh ? 1 : KEEN;
      s.x += (to.x - s.x) * k; s.y += (to.y - s.y) * k; s.h += (to.h - s.h) * k;
    });
  }

  /** The camera goes part of the way from the mage to her while they fight, as far as keeps him well on the screen. */
  private leanOn(world: World): void {
    const her = world.mage.area === HALL && doorShut(world) ? herself(world) : undefined, m = world.mage;
    const hold = (v: number, low: number, high: number): number => Math.max(-Math.max(0, low), Math.min(Math.max(0, high), v));
    const to = her ? { x: hold((her.x - m.x) * 0.5, view.w / 2 - EDGE.side, view.w / 2 - EDGE.side), y: hold((her.y - 60 - m.y) * 0.62, SCREEN_H / 2 - EDGE.foot, SCREEN_H / 2 - EDGE.top) } : { x: 0, y: 0 };
    this.lean.x += (to.x - this.lean.x) * 0.05; this.lean.y += (to.y - this.lean.y) * 0.05;
    this.seen = { x: m.x, y: m.y };
  }
  gaze(): { x: number; y: number; k: number } | null {
    const { x, y } = this.lean;
    return Math.hypot(x, y) < 1 ? null : { x: this.seen.x + x, y: this.seen.y + y, k: 1 };
  }

  takeMemory(): MemoryScene | null {
    const m = this.meets;
    if (!m || m.t < WAIT) return null;
    this.meets = null;
    return {
      actor: m.actor, tall: 44, x: m.x, y: m.y, lines: lines('queen.asks'), name: QUEEN_ROW.name, speaker: QUEEN_VOICE, face: queenFace, back: QUEEN_BACK,
      draw: (c, g) => { this.talk++; drawMonsterClip(c, QUEEN, g.talking ? 'talk' : 'idle', g.talking ? g.been : g.t, g.x, g.y); },
    };
  }

  /** The ring round a lit stone: how long until her spell comes. */
  marks(world: World): Mark[] {
    const lit = litStone(world), s = lit && this.stones[STONES.indexOf(lit)], d = world.duel;
    if (!lit || !s) return [];
    const left = d.act === 'warn' ? 1 - d.actT / stageOf(world).warn : 0, x = Math.round(s.x), y = Math.round(s.y - s.h);
    return [{ x, y: Math.round(s.y), draw: c => ring(c, x, y, 24, left, COLOR[lit], 3) }];
  }

  stage(v: HdView, world: World): void {
    if (world.mage.area !== HALL) return;
    const lit = litStone(world), d = world.duel, fight = d.phase === 'fight', awake: readonly Element[] = fight ? STAGES[d.stage]?.stones ?? [] : [];
    STONES.forEach((el, i) => {
      const s = this.stones[i];
      if (!s) return;
      const on = lit === el, path = `monsters/mage-queen/stone-${el}${s.split ? '-split' : on ? '-lit' : ''}.png`, y = Math.round(s.y);
      v.sprite(path, s.x - HALF, y - HALF * 2, y, { lift: Math.round(s.h - HALF), glow: on ? 1 : awake.includes(el) && !isOpen(world) ? 0.45 : 0.12, shadow: true });
      if (on) { const [r, g, b] = GLOW[el]; v.halo(s.x, s.y + 1, s.h, 70, r * 0.5, g * 0.5, b * 0.5); }
    });
    for (const p of fight ? d.spells : []) {
      if (p.kind === 'wave') wave(v, p.x, p.gap, p.dir, world.step);
      else if (p.kind === 'whirl') this.whirl(v, p.x, p.y, world.step + p.n * 9);
    }
    for (const s of this.spikes) {
      const k = s.t < UP ? s.t / UP : s.t < HOLD ? 1 : 1 - (s.t - HOLD) / (SUNK - HOLD);
      SPIKE.forEach(([dx, dy, tall], i) => {
        const t = 0.8 + (i % 3) * 0.14;
        v.toon.mesh('flame', s.x + dx * SPIKES.radius, s.y + dy * SPIKES.radius * 0.8, tall * (k - 0.9), 0, dx * 0.16, 0, 1, 6.5, 6.5, tall, ROCK[0] * t, ROCK[1] * t, ROCK[2] * t, 0.25);
      });
    }
  }

  /** One of her whirlwinds: two bands of wind wound up into a funnel, wide at the top, that spins and sways. */
  private whirl(v: HdView, x: number, y: number, t: number): void {
    for (const half of [0, Math.PI]) {
      for (let i = 0; i < GUST.pieces; i++) {
        const k = i / (GUST.pieces - 1), a = half + k * GUST.turns * Math.PI * 2 - t * 0.3, r = GUST.foot + (GUST.top - GUST.foot) * k ** 1.3, sway = Math.sin(t * 0.07 + k * 2.4) * 5 * k;
        this.band[i * 3] = x + sway + Math.cos(a) * r; this.band[i * 3 + 1] = y + Math.sin(a) * r; this.band[i * 3 + 2] = 2 + k * GUST.tall;
      }
      v.toon.trail(this.band, GUST.pieces, half ? 2.6 : 4, GALE[0], GALE[1], GALE[2], 1, 0.8);
    }
  }

  lights(v: HdView, world: World): void {
    if (world.mage.area !== HALL) return;
    // the fires in the braziers, and a little blue light on the throne
    hallOpen.props.forEach((p, i) => {
      if (!p.sprite.endsWith('brazier.png')) return;
      const k = 1 + 0.05 * Math.sin(world.step * 0.17 + i * 2) + 0.03 * Math.sin(world.step * 0.41 + i);
      v.light(p.x, p.y + 6, 54, 230, 1.25 * k, 0.74 * k, 0.4 * k);
      v.halo(p.x, p.y - 8, 36, 40, 0.5 * k, 0.26 * k, 0.1 * k);
    });
  }

  // --- the HUD: her name and her health, with a notch where each stage begins, and the stone that is lit ---
  private bar(world: World): Rect | null { return world.mage.area === HALL && world.duel.phase === 'fight' ? bossRoom(world) : null; }
  hudRoom(world: World): Rect | null { const b = this.bar(world); return b && { ...b, h: b.h + BADGE * 2 }; }
  hud(c: Ctx, world: World): void {
    const b = this.bar(world), her = herself(world);
    if (!b || !her) return;
    hudPart('queen');
    drawBossPanel(c, b, her.hp / her.maxHp);
    c.fillStyle = kitColor('ink');
    for (const s of STAGES) if (s.under < 1) c.fillRect(Math.round(b.x + 12 + (b.w - 24) * s.under), b.y + 24, 1, 8);
    const lit = litStone(world), d = world.duel;
    // it hangs from the middle of the panel, for when she is off the screen or behind something
    if (lit) {
      const x = Math.round(b.x + b.w / 2), y = b.y + b.h + BADGE - 3;
      c.fillStyle = kitColor('ink');
      c.beginPath(); c.arc(x, y, BADGE, 0, Math.PI * 2); c.fill();
      ring(c, x, y, BADGE - 2, d.act === 'warn' ? 1 - d.actT / stageOf(world).warn : 0, COLOR[lit], 3);
      icon(c, RUNE[lit], x - 10, y - 10);
    }
  }
  hudText(c: Ctx, world: World): void {
    const b = this.bar(world);
    if (!b) return;
    hudPart('queen');
    const name = monsterRow(QUEEN).name;
    label(c, name, b.x + 27, b.y + 18, { size: fitSize(c, name, b.w - 27 - 12, 16) });
  }
}

const SCREEN_H = 384;
/** Half the badge under her health that shows which stone is lit. */
const BADGE = 17;
/** Steps after her end when what is left of her stones is gone too. */
const STONES_GONE = 200;

/** The stone that is lit: from the start of the warning until her spell has left her. */
function litStone(world: World): Element | null {
  const d = world.duel;
  return world.mage.area === HALL && d.phase === 'fight' && (d.act === 'warn' || d.act === 'cast') ? d.element : null;
}

/** A ring that runs out clockwise from the top: `left` of it, 1 to 0, on a dark band; nothing once it has run out. */
function ring(c: Ctx, x: number, y: number, r: number, left: number, color: string, w: number): void {
  if (left <= 0) return;
  c.lineWidth = w + 2; c.strokeStyle = kitColor('ink');
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
  c.lineWidth = w; c.strokeStyle = color;
  c.beginPath(); c.arc(x, y, r, -Math.PI / 2 + Math.PI * 2 * (1 - Math.min(1, left)), Math.PI * 1.5); c.stroke();
}

/** Her wave's body: a bank of water across the hall with a crest rolling over its front, lower at the two ends of the gap and where it comes in and goes out. */
function wave(v: HdView, x: number, gap: number, dir: 1 | -1, step: number): void {
  const edge = Math.min(1, Math.max(0, x - ROOM.x0) / 50, Math.max(0, ROOM.x1 - x) / 50);
  for (let y = ROOM.y0 + 5, i = 0; y < ROOM.y1; y += 10, i++) {
    const beside = Math.abs(y - gap) - WAVE.gap;
    if (beside < 0) continue;
    const k = Math.min(edge, 0.35 + beside / 26), roll = Math.sin(step * 0.16 + i * 0.8) * 0.6 + Math.sin(step * 0.11 - i * 1.9) * 0.6, tall = (17 + roll * 4) * k;
    if (k <= 0.05) continue;
    v.toon.mesh('core', x - dir * 5, y, tall * 0.35, 0, 0, 0, 1, 11 * k, 8, tall, SEA[0], SEA[1], SEA[2], 0.35);
    v.toon.mesh('core', x + dir * (4 + roll * 2.5), y + 1, tall * 0.95, 0, 0, 0, 1, 7 * k, 7, 6 * k, CREST[0], CREST[1], CREST[2], 0.5);
  }
}

/** What is behind her in the talk box's portrait: her hall's dusky stone, since there is no sky down there. */
export const QUEEN_BACK = '#54466b';
/** Her face for the talk box: the top of her standing picture, 48 by 48. */
export function queenFace(c: Ctx, x: number, y: number): void {
  if (assetImage('monsters/mage-queen/idle.png')) cell(c, 'monsters/mage-queen/idle.png', 33, 9, 48, 48, x, y);
}
