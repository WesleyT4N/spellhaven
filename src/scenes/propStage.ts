// How a prop stands on the HD stage (hdView.ts): which sprite it shows now, the shape shapes.json gives that sprite,
// the light it gives, and a tree on its way down. The world stage says which props are here and which of them stand still
// (worldStage.ts, `drawStills`); a new prop that lights up gets its light here. What burns, smokes or drips is propFx.ts's.
import type { Prop } from '../game/area';
import { plantRow } from '../game/data/plants';
import { ripe } from '../game/gather';
import { hasUpgrade } from '../game/upgrades';
import type { World } from '../game/world';
import { ROOM_PROP } from './furnitureView';
import { hingeOf, modelFor, modelOf, type V } from './hdModels';
import { nightOf, type HdView } from './hdView';
import { stagedSprite } from './requestView';
import { shapeOf } from './shapes';
import type { TreePose } from './timberView';
import { benchSprite, daylight, drawOnProp } from './towerView';

/** The sprite a prop shows now; '' for nothing. A gathering spot shows its plant, or what is left while it grows back; a crop (gardenView.ts) comes with its own. Anything else has one sprite, or one for each stage a request puts it in. */
export function propSprite(world: World, p: Prop): string {
  if (p.use === 'bench') return benchSprite(world, p);
  if (p.upgrade) return hasUpgrade(world, p.upgrade) ? p.sprite : '';
  if (!p.plant) return stagedSprite(world, world.mage.area, p);
  const row = plantRow(p.plant);
  return ripe(world, world.mage.area, p) ? row.sprite : row.picked;
}

/**
 * A prop's shape on the HD stage, as shapes.json gives its sprite: a model, a box fitted to it, an upright card, or
 * lying flat, with the dark where it meets the ground. Nothing in it changes from frame to frame (a prop that stands
 * still is drawn once into the still scenery with it). `up` holds it off the ground. Gives its model's ink id, or 0.
 */
export function propShape(v: HdView, p: Prop, path: string, up = 0): number {
  if (!path) return 0;
  const kind = shapeOf(path).shape, flatProp = kind === 'flat', model = modelFor(path, p.id, p.course);
  let id = 0;
  if (model) id = v.model(path, p.x, p.y, model, { lift: up });
  else {
    const lit = /lantern-lit|forge-hot|hearth\.png/.test(path);
    const sway = /tree|pine|bush|flowers|dune-grass|hay|weeds/.test(path) ? (/tree|pine/.test(path) ? 1.3 : 0.6) : 0;
    // a picture that hangs above its ground line (a piece on the tower's spire) is held up by the gap under it, or
    // the card would stand it on the ground
    const above = flatProp ? 0 : Math.max(0, p.foot.y - p.h);
    v.sprite(path, p.x - p.foot.x, p.y - p.foot.y + above, flatProp ? p.y - p.foot.y - 4 : p.y, { shadow: kind === 'card', sway, glow: lit ? 0.5 : 0, lift: up + above });
  }
  // where it meets the ground: dark under the whole footprint of something big, a soft oval under something small
  if (kind !== 'flat' && kind !== 'decal' && p.solid && !up) {
    if (p.solid.halfW >= 20) v.contact(p.x - p.solid.halfW - 4, p.y - p.solid.up - 3, p.x + p.solid.halfW + 4, p.y + p.solid.down + 6);
    else v.blob(p.x, p.y - (p.solid.up - p.solid.down) / 4, p.solid.halfW);
  }
  return id;
}

type Glow = 'lamp' | 'fire' | 'mouth' | 'crystal' | '';
/** Which light a sprite gives, by its name: worked out once for each sprite, since every prop in sight asks each frame. */
const glows = new Map<string, Glow>();
function glowOf(path: string): Glow {
  let g = glows.get(path);
  if (g === undefined) {
    g = /lamp\.png|lantern-lit/.test(path) ? 'lamp' : /forge-hot|hearth\.png/.test(path) ? 'fire' : path === 'props/mine-mouth.png' ? 'mouth' : path.startsWith('props/mine-crystal') ? 'crystal' : '';
    glows.set(path, g);
  }
  return g;
}
/** How a flame at this prop flickers now, about 1. */
const flicker = (world: World, p: Prop): number => 1 + 0.08 * Math.sin(world.step * 0.31 + p.x) + 0.05 * Math.sin(world.step * 0.83 + p.y);

/**
 * What a prop adds each frame on top of its shape: the light it gives if it is a lamp, a fire or a house at night,
 * its lit windows (`id` is its model's ink id) and what plays over it in the tower's room. What burns, smokes or
 * drips on it is held from the step (WorldLooks.holdSteady).
 */
export function propLights(v: HdView, world: World, p: Prop, path: string, night: number, id: number): void {
  if (!path) return;
  const model = shapeOf(path).shape === 'model' ? modelFor(path, p.id) : undefined;
  if (model && model.windows.length) {
    v.windows(path, p.x, p.y, model, night, id);
    // the light of its windows spills out in front
    if (night > 0.05 && model.windows.length > 1) v.light(p.x, p.y + 18, 24, 150, 0.8 * night, 0.57 * night, 0.28 * night);
  }
  // what plays over a prop of the tower's room: the sky in the windows on the back wall, the fire in the fireplace
  if (p.id === ROOM_PROP) {
    // a room is lit by what is in it: daylight (or the moon) falls in a pool under each window
    const dusk = nightOf(world.time.minutes), day = 1 - dusk;
    const { at, wide, k } = daylight(world);
    for (const x of at) v.light(x, 104, 26, wide, k * (0.75 * day + 0.16 * dusk), k * (0.7 * day + 0.2 * dusk), k * (0.56 * day + 0.36 * dusk));
  } else if (p.id === 'fireplace') {
    // and by the fire, which carries the room after dark
    const k = (0.75 + 0.5 * nightOf(world.time.minutes)) * (1 + 0.08 * Math.sin(world.step * 0.31) + 0.05 * Math.sin(world.step * 0.83));
    v.light(p.x, p.y + 16, 16, 170, 1.5 * k, 0.78 * k, 0.3 * k, { x: p.x, y: p.y, r: 36 });
    v.halo(p.x, p.y + 2, 18, 24, 0.7 * k, 0.32 * k, 0.1 * k);
  } else if (p.id === 'stove') {
    // so by the workshop's stove, which is smaller
    const k = (0.6 + 0.6 * nightOf(world.time.minutes)) * (1 + 0.08 * Math.sin(world.step * 0.29) + 0.05 * Math.sin(world.step * 0.79));
    v.light(p.x - 14, p.y + 40, 34, 210, 1.15 * k, 0.68 * k, 0.32 * k, { x: p.x, y: p.y, r: 26 });
    v.halo(p.x, p.y + 2, 14, 18, 0.6 * k, 0.28 * k, 0.1 * k);
  } else if (p.upgrade === 'crystal' && world.mage.area === 'tower') {
    // the mana crystal on its stand gives off a soft violet light, slowly breathing
    const k = 0.9 + 0.1 * Math.sin(world.step * 0.05);
    v.light(p.x, p.y + 6, 30, 70, 0.75 * k, 0.35 * k, 1.1 * k);
  } else if (p.id === 'stormglass') {
    // the stormglass lights the top floor after dark, slowly breathing too
    const k = (0.25 + 0.75 * nightOf(world.time.minutes)) * (0.92 + 0.08 * Math.sin(world.step * 0.04));
    v.light(p.x, p.y + 12, 34, 130, 0.75 * k, 0.8 * k, 1.05 * k, { x: p.x, y: p.y, r: 30 });
  }
  if (p.id === ROOM_PROP) v.drawn({ x: 0, y: 0, w: p.w, h: 64 }, 64.4, g => drawOnProp(g, world, p), { glow: 0.7 });
  const glow = glowOf(path);
  if (glow === 'lamp' && night > 0.05) {
    const k = night * flicker(world, p), top = p.foot.y - 8;
    v.light(p.x, p.y + 6, top, 190, 1.55 * k, 1.04 * k, 0.46 * k, { x: p.x, y: p.y, r: 12 });
    v.halo(p.x, p.y + 1, top, 22, 0.6 * k, 0.4 * k, 0.17 * k);
    v.halo(p.x, p.y + 1, top, 6, 1.2 * k, 1.0 * k, 0.6 * k);
  } else if (glow === 'fire') {
    const k = (0.45 + 0.55 * night) * flicker(world, p);
    v.light(p.x, p.y + 6, 14, 120, 1.5 * k, 0.75 * k, 0.3 * k, night > 0.05 ? { x: p.x, y: p.y, r: 28 } : undefined);
    v.halo(p.x, p.y + 1, 16, 26, 0.7 * k, 0.32 * k, 0.1 * k);
  } else if (glow === 'mouth' && night > 0.05) {
    // the lantern hanging from the timbers of the mine's mouth
    const k = night * flicker(world, p), x = p.x + 20, h = 37;
    v.light(x, p.y + 12, h, 150, 1.35 * k, 0.88 * k, 0.38 * k);
    v.halo(x, p.y + 6, h, 18, 0.6 * k, 0.4 * k, 0.17 * k);
    v.halo(x, p.y + 6, h, 5, 1.1 * k, 0.9 * k, 0.5 * k);
  } else if (glow === 'crystal') {
    // a crystal in the mine glows a cold blue, slowly breathing
    const k = 0.85 + 0.15 * Math.sin(world.step * 0.04 + p.x);
    v.light(p.x, p.y + 4, 14, 80, 0.35 * k, 0.7 * k, 1.25 * k);
  } else if (!model && p.solid && p.solid.halfW >= 60 && night > 0.05) {
    // a house at night: the light of its windows spills out at the door
    v.light(p.x, p.y + 14, 20, 130, 0.75 * night, 0.55 * night, 0.28 * night);
  }
}

/** A tree being cut: its model with the cuts in its trunk, rocking at each one, then hinging over above the stump and dissolving where it lies. False if there is no model to do it with. */
export function cutTree(v: HdView, path: string, p: Prop, pose: TreePose): boolean {
  if (!path) return true;
  const model = modelFor(path, p.id), stump = modelOf(pose.stump);
  if (!model || !stump) return false;
  const hinge = hingeOf(path) ?? 12, c = Math.cos(pose.lean), s = Math.sin(pose.lean) * pose.side;
  const turn = (q: V): V => (q[2] <= hinge ? q : [q[0] * c + (q[2] - hinge) * s, q[1], Math.max(pose.down ? 1.5 : -99, hinge + (q[2] - hinge) * c - q[0] * s)]);
  if (pose.down) v.model(pose.stump, p.x, p.y, stump);
  if (pose.fade < 1) v.model(path, p.x, p.y, model, { tex: pose.tex, turn: pose.lean ? turn : undefined, still: true, fade: pose.fade });
  return true;
}
