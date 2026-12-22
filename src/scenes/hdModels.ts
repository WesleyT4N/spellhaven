// The HD stage's models (hdView.ts, `model`): the buildings, trees and other props with real depth, and a box for
// each piece of furniture, built from flat faces that each wear a piece of the prop's own sprite. They are files,
// glTF binaries under assets/models/ named like their sprite, read at boot (engine/assets.ts, engine/modelFile.ts).
// Their source, the code that shapes and fits each one to its sprite, is art-src/models/models.ts; `npm run models`
// writes the files from it.
import { assetModel } from '../engine/assets';
import type { Model } from '../engine/modelFile';
import { shapeOf } from './shapes';

export type { Face, Model, UV, V } from '../engine/modelFile';

/** The model made for a sprite (its first shape), or undefined when it has none. */
export const modelOf = (path: string): Model | undefined => assetModel(path)?.shapes[0];

/** How high up its trunk a tree's model hinges when it is felled, by its sprite: the height of the stump it leaves. */
export const hingeOf = (path: string): number | undefined => assetModel(path)?.hinge;

/**
 * The model for a prop's sprite, or undefined if it stands as a card or lies flat (shapes.ts says which). `id`
 * chooses among the shapes of a kind that has several (trees), so a prop keeps its shape. `course` names the shape
 * instead, for the walls of a building going up (Prop.course).
 */
export function modelFor(path: string, id: string, course?: number): Model | undefined {
  const kind = shapeOf(path).shape;
  if (kind !== 'box' && kind !== 'model') return undefined;
  const shapes = assetModel(path)?.shapes;
  if (!shapes?.length) return undefined;
  if (course !== undefined) return shapes[Math.min(course, shapes.length - 1)];
  let n = 7;
  for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) >>> 0;
  return shapes[n % shapes.length];
}
