// How a tree looks while it is anything but whole: the cuts in its trunk, the shake as a cut lands, the fall, and the
// stump while it grows back. On the stage that is the tree's own model, bent, and dissolved once it lies on the ground.
//
// Which tree is shaking or falling is kept here, not in the World: it is looks only and is not saved. The rules say a
// cut landed or a tree came down (../rules/events.ts); everything else is read from the World each frame.
import { assetData } from '../../../engine/assets';
import type { Prop } from '../../../game/area';
import type { GameEvent } from '../../../game/events';
import type { World } from '../../../game/world';
import { hingeOf, modelFor, modelOf, type V } from '../../../scenes/hdModels';
import type { HdView } from '../../../scenes/hdView';
import type { ParticleFx } from '../../../scenes/particleFx';
import type { FeatureView, Thud } from '../../kinds';
import { treeRow } from '../rules/tables';
import { cutsIn, cuttable, FALL_STEPS, felled } from '../rules/timber';

/** A tree's layout file (assets/props/trees/<id>.json, built by scripts/treeart.py), what is used of it here. */
interface TreeArt { foot: { x: number; y: number }; cut1: { sheet: string }; cut2: { sheet: string }; stump: { file: string } }

/** Steps a tree shakes for as a cut lands, and from the felling stroke until it lies still and starts to dissolve, and how long that takes. */
const SHAKE_STEPS = 30, DOWN_STEPS = 60, FADE_STEPS = 30;
/** How far from the trunk the crown hits the ground, FALL_STEPS after the stroke, and how high above it its leaves fly up. */
export const CRASH_X = 62;
const CRASH_H = 14;
/** How far over a felled tree lies, in radians: not quite flat, since it rests on its crown. */
const LYING = 1.2;
/** How high above its foot a tree bends, where its model does not say. */
const HINGE = 12;

/** A tree that is shaking or coming down, and the side it leans to (1 east, -1 west). */
interface Playing { clip: 'shake' | 'fall'; t: number; x: number; y: number; side: 1 | -1 }

/** How far over it leans, in radians, `t` steps after the felling stroke: it tips slowly, then drops; where the crown lands it bounces once and settles. */
const falling = (t: number): number => (t < FALL_STEPS ? LYING * Math.pow(t / FALL_STEPS, 2.4) : LYING - 0.09 * Math.exp(-(t - FALL_STEPS) / 6) * Math.abs(Math.sin((t - FALL_STEPS) * 0.5)));
/** And `t` steps after a cut: it rocks away from the cut and back, harder the deeper the cut goes. */
const shaking = (t: number, cuts: number): number => -0.075 * (cuts >= 2 ? 1.5 : 1) * Math.exp(-t / 9) * Math.cos(t * 0.85);

export class TimberView implements FeatureView {
  /** By prop id. */
  private playing = new Map<string, Playing>();
  /** The sides crowns hit the ground on since `takeThud` was last asked. */
  private crashes: Array<1 | -1> = [];
  /** The World's step this last moved on with: it stands still in a cutscene, and a tree on its way down with it. */
  private at = -1;

  onEvents(events: readonly GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'tree-cut' || e.type === 'tree-felled') this.playing.set(e.prop, { clip: e.type === 'tree-cut' ? 'shake' : 'fall', t: 0, x: e.x, y: e.y, side: e.away });
    }
  }

  clear(): void { this.playing.clear(); this.crashes.length = 0; }

  step(world: World, parts: ParticleFx): void {
    if (world.step === this.at) return;
    this.at = world.step;
    for (const [id, p] of this.playing) {
      p.t++;
      if (p.clip === 'fall' && p.t === FALL_STEPS) {
        const x = p.x + p.side * CRASH_X;
        parts.burst('leaf-burst', x, p.y, CRASH_H);
        parts.burst('hit-ring', x, p.y);
        this.crashes.push(p.side);
      }
      if (p.t >= (p.clip === 'shake' ? SHAKE_STEPS : DOWN_STEPS + FADE_STEPS)) this.playing.delete(id);
    }
  }

  takeThud(): Thud | null {
    const side = this.crashes.shift();
    return side ? { tier: 2, sound: 'tree-crash', side } : null;
  }

  marks(): readonly [] { return []; }
  takeMemory(): null { return null; }

  /** Is this prop a tree that is not simply standing whole: cut, shaking, falling or a stump? */
  busy(p: Prop, world: World): boolean {
    const area = world.mage.area;
    return cuttable(area, p) && (this.playing.has(p.id) || felled(world, area, p) || cutsIn(world, area, p) > 0);
  }

  /** The tree with the cuts in its trunk, rocking at each one, then hinging over above the stump and dissolving where it lies. */
  draw(v: HdView, p: Prop, path: string, world: World): boolean {
    const art = p.tree ? assetData<TreeArt>(treeRow(p.tree).art) : undefined, model = modelFor(path, p.id), stump = art && modelOf(art.stump.file);
    if (!art || !model || !stump) return false;
    const area = world.mage.area, now = this.playing.get(p.id), fall = now?.clip === 'fall' ? now.t : null;
    const gone = fall === null && felled(world, area, p), down = gone || (fall !== null && fall >= FALL_STEPS);
    if (down) v.model(art.stump.file, p.x, p.y, stump);
    if (gone) return true;
    const cuts = fall === null ? cutsIn(world, area, p) : 2, side = now?.side ?? 1;
    const lean = fall !== null ? falling(fall) : now ? shaking(now.t, cuts) : 0;
    const hinge = hingeOf(path) ?? HINGE, c = Math.cos(lean), s = Math.sin(lean) * side;
    // (what lies on the ground stays above it)
    const turn = (q: V): V => (q[2] <= hinge ? q : [q[0] * c + (q[2] - hinge) * s, q[1], Math.max(down ? 1.5 : -99, hinge + (q[2] - hinge) * c - q[0] * s)]);
    v.model(path, p.x, p.y, model, {
      tex: cuts > 0 ? { path: (cuts >= 2 ? art.cut2 : art.cut1).sheet, dx: art.foot.x - p.foot.x, dy: art.foot.y - p.foot.y } : undefined,
      turn: lean ? turn : undefined, still: true, fade: Math.max(0, ((fall ?? 0) - DOWN_STEPS) / FADE_STEPS),
    });
    return true;
  }
}
