// Hit feel, the part that is only looks: the screen kick, the white flash and recoil of whoever was struck, impact
// sparks and damage numbers. A hit of the element a monster is weak to is a big gold number under a gold mark with
// a gold burst; one of an element it resists is a small grey number under a shield with a dull puff. Brought over from Spell VS Steel (its hitFeel.ts and docs/FX.md). The rules report
// 'hit' events with a tier and a direction (src/game/hitFeel.ts); everything here is drawn from those and is
// never saved. The hit pause itself is a rule: this file only knows whether the last step was frozen.
import { isFeatureEvent } from '../features/events';
import { featureBlow } from '../features/looks';
import type { Ctx } from '../engine/gfx';
import type { Actor } from '../game/actors';
import type { GameEvent } from '../game/events';
import { spawnFx, type Fx } from '../game/fx';
import type { ParticleFx } from './particleFx';
import { isBurstName } from './worldRecipes';
import type { Tier } from '../game/hitFeel';
import { CUT_TIER, FELL_TIER } from '../game/timber';
import { iconCentred, kitColor, label } from './ui';
import { isBoss, monsterRow } from '../game/data/monsters';
import { must } from '../must';

/** Screen kick in pixels by hit tier (light, solid, big, finishing), and how many steps it takes to settle. */
type PerTier = readonly [number, number, number, number];
const KICK: PerTier = [0, 3, 4.5, 6], KICK_STEPS = 14;
/** How far a struck actor is drawn knocked back, by tier, and how much of it is left each step. */
const RECOIL: PerTier = [2, 4, 6, 7], RECOIL_KEEP = 0.78;
/** Steps an actor shows white after a hit, by tier (the hit pause holds it longer). */
const FLASH: PerTier = [5, 8, 11, 14];
/** The size of a hit's number, by tier. */
const NUMBER_SIZE: PerTier = [16, 16, 24, 32];
/** How high above an actor's feet a hit lands. */
const BODY = 16;
/** How high above a tree's foot a cut lands. */
const TRUNK = 12;
const NUMBER_STEPS = 42;

interface Struck { flash: number; t: number; rx: number; ry: number }
interface Pop { text: string; x: number; y: number; t: number; tier: Tier; mine: boolean; side: number; weak: boolean; resisted?: boolean }
/** How much smaller a resisted hit's number is, and how much bigger a weak one's. */
const RESIST_SMALLER = 2, WEAK_BIGGER = 10;
/** How much higher a weak or a resisted hit's number starts, so that it and its mark stand clear of the health bar. */
const MARKED_HIGHER = 14;

/** Nothing struck it. */
const CALM = { x: 0, y: 0, flash: false } as const;

export class HitFeelView {
  /** Flash and recoil by actor id. */
  private struck = new Map<string, Struck>();
  private pops: Pop[] = [];
  private kick = 0;
  private kickT = KICK_STEPS;
  private dir = { x: 1, y: 0 };
  private frozen = false;
  private tick = 0;
  private scratch: HTMLCanvasElement | null = null;

  /**
   * Start what a step's events call for: sparks and glints as toon particles (`parts`), the notice mark as a sheet
   * (`fx`). `mage` is the mage's actor id: his hits are the ones that kick the screen.
   */
  onEvents(events: readonly GameEvent[], fx: Fx[], parts: ParticleFx, mage: string): void {
    const clinked = new Set<string>();
    for (const e of events) {
      // a hit that bounced off a shell: one glint, however many effects the spell carried, and no number
      if (e.type === 'hit-blocked') { if (!clinked.has(e.actor)) parts.burst('shell-clink', e.x, e.y, BODY); clinked.add(e.actor); continue; }
      if (e.type === 'hit') {
        const tier = e.tier;
        this.struck.set(e.actor, { flash: FLASH[tier], t: 0, rx: e.dx * RECOIL[tier], ry: e.dy * RECOIL[tier] });
        // the spark: a tick for a light hit, the element's burst for the rest, and a ground ring under a big one
        const spark = `hit-spark-${e.tag}`;
        if (e.resisted) parts.burst('resist-clink', e.x + e.dx * 3, e.y + e.dy * 3, BODY);
        else parts.burst((tier === 0 && !e.weak) || !isBurstName(spark) ? 'hit-light' : spark, e.x + e.dx * 3, e.y + e.dy * 3, BODY);
        if (e.weak && !e.dot) parts.burst('weak-burst', e.x, e.y, BODY);
        if (tier >= 2) parts.burst('hit-ring', e.x, e.y);
        // a second number on the same actor in quick succession starts higher, so the two can both be read
        const crowd = this.pops.filter(p => p.t < 20 && Math.abs(p.x - e.x) < 16).length;
        this.pops.push({ text: String(Math.round(e.amount)), x: e.x, y: e.y - 40 - crowd * 14 - ((e.weak || e.resisted) && !e.dot ? MARKED_HIGHER : 0), t: 0, tier, mine: e.actor === mage, weak: !!e.weak && !e.dot, resisted: !!e.resisted && !e.dot, side: e.dx || (this.pops.length % 2 ? 1 : -1) });
        if (e.actor !== mage && e.source !== mage) continue;
        // a light hit does not kick, but it still sets which way the pause shudders
        if (e.dx || e.dy) { if (tier > 0 || this.kickT >= KICK_STEPS) this.dir = { x: e.dx, y: e.dy }; }
        if (tier > 0 && (KICK[tier] >= this.kick || this.kickT > KICK_STEPS / 2)) { this.kick = KICK[tier]; this.kickT = 0; }
      } else if (e.type === 'tree-cut' || e.type === 'tree-felled') {
        // the wind biting into a tree lands like a blow: the tree flashes and rocks away, sparks fly from the cut, the cuts
        // so far pop up like a damage number, and the mage's own cut kicks the screen
        const tier: Tier = e.type === 'tree-felled' ? FELL_TIER : CUT_TIER;
        this.struck.set(e.prop, { flash: FLASH[tier], t: 0, rx: e.away * RECOIL[tier], ry: 0 });
        parts.burst('hit-spark-wind', e.x - e.away * 4, e.y, TRUNK);
        if (e.type === 'tree-cut') this.pops.push({ text: `${e.cuts}/${e.of}`, x: e.x, y: e.y - 44, t: 0, tier, mine: false, weak: false, side: e.away });
        if (e.pause > 0 || tier >= 2) this.jolt(e.away, 0, tier);
      } else if (isFeatureEvent(e)) {
        // a feature's own blow (a rock breaking in the mine) lands like a cut: what it says pops up like a damage number, and the screen kicks
        const b = featureBlow(e);
        if (b?.pop !== undefined) this.pops.push({ text: b.pop, x: b.x, y: b.y, t: 0, tier: b.tier, mine: false, weak: false, side: this.pops.length % 2 ? 1 : -1 });
        if (b?.kicks) this.jolt(b.dx, b.dy, b.tier);
      } else if (e.type === 'monster-noticed') spawnFx(fx, 'notice-mark', e.x, e.y - 44);
      else if (e.type === 'spit-landed') { if (e.radius > 22) { parts.burst('boulder-break', e.x, e.y, 2); this.thud(0, 1, 1); } else if (!e.hit) parts.burst('hit-light', e.x, e.y, 2); }
      // a Balm Toad's croak, and each monster it mended; a boss's howl; a boss's slam landing
      else if (e.type === 'monster-mended') parts.burst('mend-pulse', e.x, e.y);
      else if (e.type === 'actor-healed' && e.actor !== mage && e.source !== e.actor) parts.burst('mend-motes', e.x, e.y, BODY);
      else if (e.type === 'monster-called') parts.burst('boss-call', e.x, e.y);
      else if (e.type === 'monster-strike' && isBoss(e.row) && e.ax !== undefined && e.ay !== undefined) { parts.burst('boss-slam', e.ax, e.ay); this.thud(0, 1, 2); }
      else if (e.type === 'boss-arrived') { parts.burst('boss-arrive', e.x, e.y); this.thud(0, 1, 2); }
      else if (e.type === 'actor-died' && e.kind === 'monster' && isBoss(e.row) && !monsterRow(e.row).own) parts.burst('boss-fall', e.x, e.y);
      else if (e.type === 'area-changed') this.clear();
    }
  }

  /** Kick the screen that way for something struck that is not an actor: a kick still settling from a harder blow keeps its strength. */
  private jolt(dx: number, dy: number, tier: Tier): void {
    this.dir = { x: dx, y: dy };
    this.kick = Math.max(this.kickT < KICK_STEPS ? this.kick : 0, KICK[tier]); this.kickT = 0;
  }

  /** A thud that is nobody's blow (a felled tree's crown hitting the ground): kick the screen that way. */
  thud(dx: number, dy: number, tier: Tier): void {
    this.dir = { x: dx, y: dy };
    this.kick = KICK[tier]; this.kickT = 0;
  }

  clear(): void { this.struck.clear(); this.pops.length = 0; this.kick = 0; this.kickT = KICK_STEPS; }

  /** Advance one step. While the world is frozen in a hit pause the flashes and the kick hold; the numbers keep rising. */
  step(frozen: boolean): void {
    this.frozen = frozen;
    this.tick++;
    for (let i = this.pops.length - 1; i >= 0; i--) { const p = this.pops[i]; if (p && ++p.t >= NUMBER_STEPS) this.pops.splice(i, 1); }
    if (frozen) return;
    if (this.kickT < KICK_STEPS) this.kickT++;
    for (const [id, s] of this.struck) {
      s.t++;
      s.rx *= RECOIL_KEEP; s.ry *= RECOIL_KEEP;
      if (--s.flash <= 0 && Math.hypot(s.rx, s.ry) < 0.5) this.struck.delete(id);
    }
  }

  /** How far to shift the world on screen this frame: the kick settling, or a one-pixel shudder during a hit pause. */
  offset(): { x: number; y: number } {
    if (this.frozen) {
      const side = this.tick % 2 ? 1 : -1;
      return { x: Math.round(side * (Math.abs(this.dir.x) >= Math.abs(this.dir.y) ? 1 : 0)), y: Math.round(side * (Math.abs(this.dir.x) >= Math.abs(this.dir.y) ? 0 : 1)) };
    }
    if (this.kickT >= KICK_STEPS) return { x: 0, y: 0 };
    // push, rebound, settle: the sign flips every two steps while the size dies away
    const a = this.kick * (1 - this.kickT / KICK_STEPS) * (Math.floor(this.kickT / 2) % 2 ? -0.5 : 1);
    return { x: Math.round(a * this.dir.x), y: Math.round(a * this.dir.y) };
  }

  /** Is this actor showing white right now? Solid at first, then blinking out. */
  private white(id: string): boolean {
    const s = this.struck.get(id);
    return !!s && s.flash > 0 && (s.t < 5 || Math.floor(s.t / 3) % 2 === 0);
  }

  /** For what is not drawn through `actor` (a barrier's health bar over its dome): how far a blow has knocked it, in whole pixels, and whether it flashes from one now. */
  recoil(id: string): { x: number; y: number; flash: boolean } {
    const s = this.struck.get(id);
    return s ? { x: Math.round(s.rx), y: Math.round(s.ry), flash: this.white(id) } : CALM;
  }

  /**
   * Draw an actor through `draw`, shifted by its recoil, and white if it was just struck. `glow` (0 to 1) lays a
   * steady red over it instead, as strong as asked: a monster's wind-up builds it up. `draw` must draw with the
   * context it is given: the coloured copy goes through a scratch canvas.
   */
  actor(c: Ctx, a: Pick<Actor, 'id' | 'x' | 'y'>, draw: (c: Ctx) => void, glow = 0): void {
    const s = this.struck.get(a.id);
    const rx = s ? Math.round(s.rx) : 0, ry = s ? Math.round(s.ry) : 0;
    c.save();
    c.translate(rx, ry);
    draw(c);
    const white = this.white(a.id);
    if (white || glow > 0) {
      // draw it again on its own canvas, turn every pixel it covers one colour, and lay that over it
      const S = 144, ox = Math.round(a.x) - S / 2, oy = Math.round(a.y) - S + 32;
      const sc = this.scratch ??= Object.assign(document.createElement('canvas'), { width: S, height: S });
      const g = must(sc.getContext('2d'), 'a 2D canvas');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, S, S);
      g.translate(-ox, -oy);
      draw(g);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = white ? '#fff6e6' : kitColor('hp', '#c8352f');
      g.fillRect(0, 0, S, S);
      c.globalAlpha = white ? 1 : Math.min(1, glow);
      c.drawImage(sc, ox, oy);
      c.globalAlpha = 1;
    }
    c.restore();
  }

  /** The damage numbers, in the UI font. Call from drawText with the camera's corner. Bigger hits are bigger numbers. */
  drawText(c: Ctx, cam: { x: number; y: number }, at?: (x: number, y: number, by?: number) => { x: number; y: number }): void {
    for (const p of this.pops) {
      const k = p.t / NUMBER_STEPS;
      // pop up fast, hang, and drift to the side the hit went
      const rise = 18 * (1 - (1 - Math.min(1, k * 2.2)) ** 3);
      const size = NUMBER_SIZE[p.tier] + (p.weak ? WEAK_BIGGER : p.resisted ? -RESIST_SMALLER : 0) + (p.t < 4 ? 8 : 0);
      if (k > 0.8 && p.t % 2) continue;
      const q = at ? at(p.x + p.side * 10 * k, p.y - rise, p.y) : { x: p.x - cam.x + p.side * 10 * k, y: p.y - cam.y - rise };
      label(c, p.text, Math.round(q.x), Math.round(q.y), { size, align: 'center', outline: true, color: p.mine ? 'hp' : p.resisted ? 'resisted' : p.tier >= 2 || p.weak ? 'highlight' : 'cream' });
      // the mark over the number says why it is big or small: gold chevrons for the weak element, a shield for a resisted one
      if (p.weak || p.resisted) iconCentred(c, p.weak ? 'mark_weak' : 'mark_resist', Math.round(q.x), Math.round(q.y) - size + (p.weak ? 2 : -4), 2);
    }
  }
}
