// The world's things as 3D figures (engine/figures.ts), for a pack that has them: buildings, trees and what stands
// about, modelled all the way round (art-src/forge/village.ts). A figure is named by the sprite it stands in for, so a
// thing whose pack has no figure is drawn as it always was. They stand upright, sway in the wind and lean when felled.
import { assetFigure } from '../engine/assets';
import type { Figure } from '../engine/figureFile';
import type { Prop } from '../game/area';
import { boneRows, type Pose } from './figurePose';
import type { Full3d } from '../engine/full3d';
import type { HdView } from './hdView';
import type { TreePose } from './timberView';

/** The figure that stands in for a sprite, or undefined where the worn packs have none. */
export function propFigure(sprite: string): Figure | undefined {
  if (!sprite) return undefined;
  let name = names.get(sprite);
  if (name === undefined) names.set(sprite, name = sprite.replace(/\.png$/, ''));
  return assetFigure(name);
}
/** A sprite's name without its ending, worked out once: this is asked for everything in view, every frame. */
const names = new Map<string, string>();

/** A number from 0 to 1 that is always the same for the same thing. */
function own(id: string): number { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return (h >>> 8) / 16777216; }
/** How far things of one kind are turned from each other, in degrees either way, and how much they differ in size. */
type Vary = readonly [RegExp, number, number];
const VARIES: Vary[] = [[/\/(tree|pine|bush|flowers)$/, 180, 0.09], [/\/barrel$/, 180, 0], [/\/rock$/, 38, 0.1], [/\/hay$/, 24, 0.03]];
/** Those lit from inside after dark, and those that always are. */
const ALWAYS = /hearth$|forge-hot$|lantern-lit$|mine-crystal/;

/** Which of those a figure is, looked up once. */
const kinds = new WeakMap<Figure, { vary: Vary | undefined; always: boolean }>();
function kindOf(f: Figure): { vary: Vary | undefined; always: boolean } {
  let k = kinds.get(f);
  if (!k) kinds.set(f, k = { vary: VARIES.find(v => v[0].test(f.name)), always: ALWAYS.test(f.name) });
  return k;
}

const rows = new Float32Array(20 * 12);
/** Draw one at its place. `night` is how dark it is (0 to 1), `time` in seconds, `up` holds it off the ground; `cut` is how a tree being felled stands. */
export function drawPropFigure(v: HdView, f: Figure, p: Pick<Prop, 'id' | 'x' | 'y'>, night: number, time: number, up = 0, cut?: TreePose): void {
  const { vary: kind, always } = kindOf(f), dice = own(p.id), yaw = kind ? (dice * 2 - 1) * kind[1] : 0, scale = 1 + (kind ? (dice * 7 % 1 * 2 - 1) * kind[2] : 0);
  const wind = Math.sin(time * 1.1 + p.x * 0.02 + p.y * 0.013) + 0.5 * Math.sin(time * 2.3 + p.x * 0.05), pose: Pose = {
    crown: { rz: wind * 0.9, rx: wind * 0.5 }, cloth: { rx: wind * 5 }, tail: { ry: Math.sin(time * 1.4 + dice * 9) * 14 },
  };
  if (cut) {
    // it hinges above its stump, to the side whichever way it is turned
    const a = -cut.lean * cut.side * 180 / Math.PI, t = yaw * Math.PI / 180;
    pose.trunk = { rz: a * Math.cos(t), rx: a * Math.sin(t) };
    const stump = propFigure(cut.stump);
    if (cut.down && stump) { boneRows(stump.bones, {}, yaw, rows); v.figure(stump, p.x, p.y, rows, 0, { upright: true, scale }); }
    if (cut.fade >= 1) return;
  }
  boneRows(f.bones, pose, yaw, rows);
  v.figure(f, p.x, p.y, rows, 0, { upright: true, scale, lift: up, fade: cut?.fade ?? 0, glow: always ? 1 : night > 0.05 ? Math.min(1, night * 1.6) : 0 });
}

/** Stand one in the full 3D stage's still scenery (engine/full3d.ts), where all of a kind are drawn at once and the wind is the stage's. `far` is the size of one beyond the map's edge. */
export function plantProp(s: Full3d, f: Figure, p: Pick<Prop, 'id' | 'x' | 'y'>, lift = 0, far = 0): void {
  const kind = VARIES.find(k => k[0].test(f.name)), dice = own(p.id);
  s.plant(f, p.x, p.y, Math.floor(own(`${p.id}#`) * 1000), {
    yaw: kind ? (dice * 2 - 1) * kind[1] * Math.PI / 180 : 0, size: (far || 1) * (1 + (kind ? (dice * 7 % 1 * 2 - 1) * kind[2] : 0)), lift, far: far > 0,
    alight: ALWAYS.test(f.name), sway: /\/(tree|pine)$/.test(f.name) ? 1 : /\/(bush|flowers|hay|washing)/.test(f.name) ? 2 : 0,
  });
}
