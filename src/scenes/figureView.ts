// Characters as live 3D figures: which figure, in what pose, facing which way. While a pack with figures is worn
// (engine/assets.ts), the play scene asks here first, and draws a character's sprites only if it has no figure.
// Everything is read from the World each frame but how far each one has turned, which is kept here so that they
// turn smoothly. Looks only: nothing here is saved.
import { assetFigure } from '../engine/assets';
import { tintOf } from '../engine/figures';
import type { Actor } from '../game/actors';
import type { World } from '../game/world';
import { drawHealth, drawHeldUp, mageNow, villagerNow, type MageMove } from './characterView';
import { boneRows, figurePose, YAW } from './figurePose';
import type { HdView } from './hdView';
import type { HitFeelView } from './hitFeelView';
import { drawMonster, monsterNow, remainsNow, type Remains } from './monsterView';

/** How much of the way left to turn is turned each frame: the mage answers at once, a monster swings round. */
const TURN = { mage: 0.42, villager: 0.2, monster: 0.16 };
const FLASH = tintOf('#fff6e6', 1), WARN = tintOf('#c8352f', 1);

/** Where one stood when last drawn, and the way it faces (`yaw`, degrees) and is turning to face (`to`). */
interface Seen { x: number; y: number; yaw: number; to: number; at: number }

export class FigureView {
  private seen = new Map<string, Seen>();
  private rows = new Float32Array(20 * 12);
  private tick = 0;

  /** Once a frame, before the first figure. */
  begin(): void {
    this.tick++;
    if (this.tick % 600 === 0) for (const [id, s] of this.seen) if (this.tick - s.at > 600) this.seen.delete(id);
  }

  /** The way `a` faces now, easing toward `to` (degrees), or toward the way it is moving when that is not given. */
  private turn(a: Actor, ease: number, to?: number): number {
    let s = this.seen.get(a.id);
    if (!s || this.tick - s.at > 30) this.seen.set(a.id, s = { x: a.x, y: a.y, yaw: to ?? 0, to: to ?? 0, at: this.tick });
    const dx = a.x - s.x, dy = a.y - s.y;
    if (to !== undefined) s.to = to; else if (Math.hypot(dx, dy) > 0.15) s.to = Math.atan2(dx, dy) * 180 / Math.PI;
    s.yaw += (((s.to - s.yaw) % 360 + 540) % 360 - 180) * ease;
    s.x = a.x; s.y = a.y; s.at = this.tick;
    return s.yaw;
  }

  /** The mage in full 3D, where he walks any way at all: he faces the way he really goes, and keeps it when he stops, as long as it is near one of the eight ways the rules know. */
  private stride(m: World['mage']): number {
    const dir = YAW[m.dir] ?? 0, was = this.seen.get(m.id)?.to, off = was === undefined ? 180 : Math.abs(((dir - was) % 360 + 540) % 360 - 180);
    return this.turn(m, 0.3, Math.hypot(m.vx, m.vy) > 0.35 ? Math.atan2(m.vx, m.vy) * 180 / Math.PI : off < 32 ? was : dir);
  }

  /** Draw an actor as its figure, with the bars and marks that go over it. False if it has none, and is its sprites. */
  actor(v: HdView, world: World, a: Actor, move: MageMove, feel: HitFeelView): boolean {
    const name = a === world.mage ? 'mage' : a.row, f = assetFigure(name);
    if (!f) return false;
    const r = feel.recoil(a.id), x = a.x + r.x, y = a.y + r.y, flash = r.flash ? FLASH : undefined, rows = this.rows;
    const over = { x: Math.round(a.x) - 64, y: Math.round(a.y) - 112, w: 128, h: 136 };
    if (a === world.mage) {
      const now = mageNow(world, move), m = world.mage, yaw = v.full ? this.stride(m) : this.turn(a, TURN.mage, YAW[a.dir] ?? 0);
      boneRows(f.bones, figurePose(name, now.clip, now.k), yaw, rows);
      v.figure(f, x, y, rows, a.feet.halfW, { tint: flash });
      // the dodge leaves two of him behind, thinning away
      if (now.clip === 'dodge') for (const [back, fade] of [[2.5, 0.55], [5, 0.78]] as const) v.figure(f, x - m.vx * back, y - m.vy * back, rows, 0, { fade, casts: false });
      const icon = now.carried;
      if (icon !== undefined) v.drawn(over, a.y + 1, g => drawHeldUp(g, world, icon, f.tall));
      return true;
    }
    if (a.kind === 'villager') {
      const now = villagerNow(world, a);
      boneRows(f.bones, figurePose(name, now.clip, now.k), this.turn(a, TURN.villager, YAW[a.dir] ?? 0), rows);
      v.figure(f, x, y, rows, a.feet.halfW, { tint: flash });
      if (a.hp < a.maxHp) v.drawn(over, a.y + 1, g => drawHealth(g, a));
      return true;
    }
    if (a.kind !== 'monster') return false;
    // a monster faces the way it goes, and what it is about to hit
    const now = monsterNow(world, a), aims = a.state === 'windup' || a.state === 'strike' || a.state === 'notice', at = world.monsters.brains[a.id]?.aim ?? world.mage;
    const yaw = this.turn(a, TURN.monster, aims ? Math.atan2(at.x - a.x, at.y - a.y) * 180 / Math.PI : undefined);
    boneRows(f.bones, figurePose(name, now.clip, now.k), yaw, rows);
    v.figure(f, x, y, rows, a.feet.halfW, { lift: now.hop, tint: flash ?? (now.warn > 0 ? [WARN[0], WARN[1], WARN[2], now.warn * 0.7] : undefined), glow: now.clip === 'doused' ? 0 : 1 });
    v.drawn(over, a.y + 1, g => drawMonster(g, world, a, feel, false));
    return true;
  }

  /** The monsters that have just died, falling where they stood. True if they are figures (else their sprites lie on the ground). */
  remains(v: HdView, list: readonly Remains[]): void {
    for (const r of list) {
      const f = assetFigure(r.row);
      if (!f) continue;
      // it falls the way it faced: whoever was last seen there
      const was = [...this.seen.values()].find(s => Math.hypot(s.x - r.x, s.y - r.y) < 10), now = remainsNow(r);
      boneRows(f.bones, figurePose(r.row, 'death', now.k), was?.yaw ?? 0, this.rows);
      if (now.fade < 1) v.figure(f, r.x, r.y, this.rows, 0, { fade: now.fade });
    }
  }
}
