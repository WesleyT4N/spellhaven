// The shape every prop sprite takes on the HD stage, from assets/props/shapes.json: the one place a new prop's art
// is told how to stand. Each sprite (by its path without ".png") has one entry:
//
//   flat   it lies on the ground (a rug, a garden plot) and throws no shadow
//   card   it stands as an upright picture (a lamp post, a sign, a potted plant): right for thin and small things
//   box    it has real depth: the stage builds a box fitted to the sprite, `depth` pixels deep (`side` when the
//          furniture is turned east or west). The sprite's top `depth` rows are its top, the rest its front.
//          Facing south it can say more: `back` rows above the top stand upright at its far edge (a headboard,
//          a chair's back, the bottles on a table), `sides` gives a solid thing side walls, `legs` shows a
//          table's far legs
//   model  it has a model made by hand in hdModels.ts (buildings, trees, the well)
//   decal  a picture laid over another prop (a window on a wall, runes on a door): upright, no shadow
//
// A sprite turned another way (`-e`, `-n`, `-w`) uses the entry of the one facing south. tests/shapes.ts fails if
// a prop sprite has no entry, so new art cannot reach the game without one.
import SHAPES from '../../assets/props/shapes.json';

export type ShapeKind = 'flat' | 'card' | 'box' | 'model' | 'decal';
export interface Shape { shape: ShapeKind; depth?: number; side?: number; back?: number; sides?: boolean; legs?: boolean }

const ALL = SHAPES as Record<string, Shape>;
const TURNED = /-(e|n|w)$/;

/** Every entry, by sprite path without ".png". */
export const shapes = (): Readonly<Record<string, Shape>> => ALL;

/** The entry for a sprite path, or undefined if it has none. */
export function shapeEntry(path: string): Shape | undefined {
  const key = path.replace(/\.png$/, '');
  return ALL[key] ?? ALL[key.replace(TURNED, '')];
}

/** The shape of a sprite on the stage. One with no entry stands as a card. */
export const shapeOf = (path: string): Shape => shapeEntry(path) ?? { shape: 'card' };

/** How deep a box-shaped sprite is, as it is turned now. */
export function depthOf(path: string): number {
  const s = shapeOf(path), side = /-(e|w)\.png$/.test(path);
  return (side ? s.side : undefined) ?? s.depth ?? 0;
}

/** Does it lie on the ground or on another prop, throwing no shadow? */
export const liesFlat = (path: string): boolean => { const s = shapeOf(path).shape; return s === 'flat' || s === 'decal' || path === 'props/tower-room.png'; };
