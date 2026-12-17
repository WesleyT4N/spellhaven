// How wood cutting looks. A whole tree is its prop's own picture; this file draws the rest: the cuts in its trunk,
// the shake as a cut lands, the fall, and the stump while it grows back. Each tree's clips come from its layout
// file (assets/props/trees/<id>.json, built by scripts/treeart.py). The art faces a tree that falls east and is
// mirrored for one that falls west.
//
// Which clip a tree is playing is kept here, not in the World: it is looks only and is not saved. The rules say a
// cut landed or a tree came down ('tree-cut', 'tree-felled'); everything else is read from the World each frame.
// The white flash, the recoil, the screen kick and the hit pause are hit feel's (hitFeelView.ts), the same as a
// blow in a fight.
import { assetData } from '../engine/assets';
import { cell, sprite, type Ctx } from '../engine/gfx';
import type { Prop } from '../game/area';
import { STEP_HZ } from '../game/clock';
import { treeRow } from '../game/data/trees';
import type { GameEvent } from '../game/events';
import { spawnFx, type Fx } from '../game/fx';
import { cutsIn, cuttable, felled } from '../game/timber';
import type { World } from '../game/world';
import { areaHere } from '../game/here';
import { must } from '../must';

interface Clip { sheet: string; frames: number; fps: number }
/** A tree's layout file. */
interface TreeArt {
  cell: number;
  foot: { x: number; y: number };
  cut1: Clip; cut2: Clip; shake1: Clip; shake2: Clip; fall: Clip;
  stump: { file: string; foot: { x: number; y: number } };
}

/** Steps the fallen tree blinks out for once the fall has played, leaving its stump. */
export const FADE_STEPS = 30;
/** How high above the ground a cut lands in the trunk, and where the middle of the crown is, for the effects. */
const CUT_H = 12, CROWN_H = 50;
/** The fall's frame on which the crown hits the ground, and how far from the trunk. */
export const CRASH_FRAME = 7, CRASH_X = 62;

/** How far over a felled tree lies, in radians: not quite flat, since it rests on its crown. */
const LYING = 1.2;
/** A tree on a 3D stage: see `TimberView.pose`. */
export interface TreePose { tex?: { path: string; dx: number; dy: number }; side: 1 | -1; lean: number; fade: number; stump: string; down: boolean }

/** A tree that is shaking or coming down. */
interface Playing { clip: 'shake' | 'fall'; t: number; cuts: number; x: number; y: number; crashed?: boolean }

const artOf = (prop: Prop): TreeArt | undefined => (prop.tree ? assetData<TreeArt>(treeRow(prop.tree).art) : undefined);
/** How many steps a clip takes to play through. */
export const clipSteps = (clip: { frames: number; fps: number }): number => Math.round(clip.frames * STEP_HZ / clip.fps);

export class TimberView {
  /** By prop id: what it is playing, and which way it leans (1 east, -1 west; the side it was last cut from decides). */
  private playing = new Map<string, Playing>();
  private side = new Map<string, 1 | -1>();

  /** Start what a step's events call for. */
  onEvents(events: readonly GameEvent[], fx: Fx[]): void {
    for (const e of events) {
      if (e.type === 'tree-cut') {
        this.side.set(e.prop, e.away);
        this.playing.set(e.prop, { clip: 'shake', t: 0, cuts: e.cuts, x: e.x, y: e.y });
        spawnFx(fx, 'wood-chips', e.x, e.y - CUT_H, { flip: e.away < 0 });
        spawnFx(fx, 'leaf-burst', e.x, e.y - CROWN_H);
      } else if (e.type === 'tree-felled') {
        this.side.set(e.prop, e.away);
        this.playing.set(e.prop, { clip: 'fall', t: 0, cuts: 0, x: e.x, y: e.y });
        spawnFx(fx, 'wood-chips', e.x, e.y - CUT_H, { flip: e.away < 0 });
      } else if (e.type === 'area-changed') this.clear();
    }
  }

  clear(): void { this.playing.clear(); this.side.clear(); }

  /** Advance one step (not while a hit pause holds the world): clips play on, and a crown that lands throws up its leaves. */
  step(world: World, fx: Fx[]): void {
    for (const [id, p] of this.playing) {
      p.t++;
      const prop = this.propOf(world, id), art = prop && artOf(prop);
      if (!prop || !art) { this.playing.delete(id); continue; }
      const side = this.side.get(id) ?? 1;
      if (p.clip === 'shake') {
        if (p.t >= clipSteps(art[p.cuts >= 2 ? 'shake2' : 'shake1'])) this.playing.delete(id);
        continue;
      }
      if (!p.crashed && p.t >= CRASH_FRAME * STEP_HZ / art.fall.fps) {
        p.crashed = true;
        spawnFx(fx, 'leaf-burst', p.x + side * CRASH_X, p.y - 14);
        spawnFx(fx, 'hit-ring', p.x + side * CRASH_X, p.y);
        this.crashes.push({ x: p.x + side * CRASH_X, y: p.y, side });
      }
      if (p.t >= clipSteps(art.fall) + FADE_STEPS) this.playing.delete(id);
    }
  }

  /** The crowns that hit the ground since this was last asked, for the screen kick and the thud. */
  private crashes: Array<{ x: number; y: number; side: 1 | -1 }> = [];
  takeCrashes(): Array<{ x: number; y: number; side: 1 | -1 }> { const out = this.crashes; this.crashes = []; return out; }

  private propOf(world: World, id: string): Prop | undefined {
    return areaHere(world).props.find(p => p.id === id);
  }

  /** Is this prop a tree that `draw` would draw (cut, shaking, falling or a stump), not simply its own picture? */
  busy(world: World, area: string, p: Prop): boolean {
    if (!cuttable(area, p) || !artOf(p)) return false;
    return this.playing.has(p.id) || felled(world, area, p) || cutsIn(world, area, p) > 0;
  }

  /**
   * The same story for a stage that stands trees up as 3D models (hdView.ts), which bends the model instead of
   * playing the drawn clips: how many cuts show in the trunk and the picture that has them, how far it leans over
   * (radians, toward `side`), how far the fallen tree has dissolved, and whether only the stump is left. Null for
   * a tree that is simply standing whole.
   */
  pose(world: World, area: string, p: Prop): TreePose | null {
    if (!this.busy(world, area, p)) return null;
    const art = must(artOf(p), `the tree art of ${p.id}`), side = this.side.get(p.id) ?? 1, playing = this.playing.get(p.id), cuts = cutsIn(world, area, p);
    const sheet = (n: number): TreePose['tex'] => (n > 0 ? { path: (n >= 2 ? art.cut2 : art.cut1).sheet, dx: art.foot.x - p.foot.x, dy: art.foot.y - p.foot.y } : undefined);
    const base = { side, lean: 0, fade: 0, stump: art.stump.file, down: false };
    if (playing?.clip === 'fall') {
      const steps = clipSteps(art.fall), crash = CRASH_FRAME * STEP_HZ / art.fall.fps, t = playing.t;
      // it tips slowly, then drops; where the crown lands it bounces once and settles
      const lean = t < crash ? LYING * Math.pow(t / crash, 2.4) : LYING - 0.09 * Math.exp(-(t - crash) / 6) * Math.abs(Math.sin((t - crash) * 0.5));
      return { ...base, tex: sheet(2), lean, fade: Math.max(0, (t - steps) / FADE_STEPS), down: t >= crash };
    }
    if (felled(world, area, p)) return { ...base, down: true, fade: 1 };
    if (playing?.clip === 'shake') {
      const t = playing.t, hard = cuts >= 2 ? 1.5 : 1;
      return { ...base, tex: sheet(cuts), lean: -0.075 * hard * Math.exp(-t / 9) * Math.cos(t * 0.85) };
    }
    return { ...base, tex: sheet(cuts) };
  }

  /**
   * Draw a tree that is not simply standing whole, and say so: true when it drew, false when the prop's own picture
   * is the one to draw (a whole tree, a tree where none can be cut, anything that is not a tree).
   */
  draw(c: Ctx, world: World, area: string, p: Prop): boolean {
    if (!cuttable(area, p)) return false;
    const art = artOf(p);
    if (!art) return false;
    const side = this.side.get(p.id) ?? 1, playing = this.playing.get(p.id);
    const stump = (): void => {
      const s = art.stump;
      if (side > 0) sprite(c, s.file, p.x - s.foot.x, p.y - s.foot.y);
      else this.mirrored(c, p, g => sprite(g, s.file, -s.foot.x, -s.foot.y));
    };
    const frame = (clip: Clip, f: number): void => {
      const i = Math.max(0, Math.min(clip.frames - 1, f));
      if (side > 0) cell(c, clip.sheet, i * art.cell, 0, art.cell, art.cell, p.x - art.foot.x, p.y - art.foot.y);
      else this.mirrored(c, p, g => cell(g, clip.sheet, i * art.cell, 0, art.cell, art.cell, -art.foot.x, -art.foot.y));
    };
    if (playing?.clip === 'fall') {
      const steps = clipSteps(art.fall);
      if (playing.t < steps) frame(art.fall, Math.floor(playing.t * art.fall.fps / STEP_HZ));
      else {
        // down: the stump stays, and what lies beside it blinks away
        stump();
        if (Math.floor((playing.t - steps) / 3) % 2 === 0) frame(art.fall, art.fall.frames - 1);
      }
      return true;
    }
    if (felled(world, area, p)) { stump(); return true; }
    const cuts = cutsIn(world, area, p);
    if (playing?.clip === 'shake') {
      const clip = cuts >= 2 ? art.shake2 : art.shake1;
      frame(clip, Math.floor(playing.t * clip.fps / STEP_HZ));
      return true;
    }
    if (cuts <= 0) return false;
    frame(cuts >= 2 ? art.cut2 : art.cut1, 0);
    return true;
  }

  /** Draw through `draw` flipped left to right about the tree's foot, which `draw` sees as (0, 0). */
  private mirrored(c: Ctx, p: Prop, draw: (c: Ctx) => void): void {
    c.save();
    c.translate(Math.round(p.x), Math.round(p.y));
    c.scale(-1, 1);
    draw(c);
    c.restore();
  }
}
