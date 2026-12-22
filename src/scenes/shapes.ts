// The shape every prop sprite takes on the HD stage, from assets/props/shapes.json: the one place a new prop's art
// is told how to stand. Each sprite (by its path without ".png") has one entry:
//
//   flat   it lies on the ground (a rug, cabbages) and throws no shadow
//   ground it is painted into the ground itself, under everything, with no outline from the stage's ink: the soil of a plot,
//          the mage's own and Tobin's alike (drawn with gardenView.ts's drawPlots)
//   card   it stands as an upright picture (a lamp post, a sign): right for thin and small things
//   box    it has real depth: the stage builds a box fitted to the sprite, `depth` pixels deep (`side` when the
//          furniture is turned east or west). The sprite's top `depth` rows are its top, the rest its front.
//          It can say more: `back` rows above the top stand upright at its far edge (a headboard, a chair's
//          back, the bottles on a table), `sides` gives a solid thing side walls, `legs` shows a table's far legs.
//          Those three belong to one picture, so a turned sprite has them only from an entry of its own
//   model  it has a model made by hand in hdModels.ts (buildings, trees, the well)
//   decal  a picture laid over another prop (a window on a wall, runes on a door): upright, no shadow
//
// A sprite turned another way (`-e`, `-n`, `-w`) uses its own entry if it has one (`-w` may share `-e`'s, its
// mirror), else the entry of the one facing south. tests/shapes.ts fails if
// a prop sprite has no entry, so new art cannot reach the game without one.
import SHAPES from '../../assets/props/shapes.json';
import { oneOf } from '../guards';

const KINDS = ['flat', 'ground', 'card', 'box', 'model', 'decal'] as const;
export type ShapeKind = typeof KINDS[number];
export interface Shape { shape: ShapeKind; depth?: number; side?: number; back?: number; sides?: boolean; legs?: boolean }

// shapes.json gives each kind as a plain string, so each is checked against the kinds here as the game loads
const ALL: Record<string, Shape> = {};
for (const [path, entry] of Object.entries(SHAPES)) {
  const kind = entry.shape;
  if (!oneOf(KINDS, kind)) throw new Error(`assets/props/shapes.json: "${path}" has no shape called "${kind}"`);
  ALL[path] = { ...entry, shape: kind };
}
const TURNED = /-(e|n|w)$/;

/** Every entry, by sprite path without ".png". */
export const shapes = (): Readonly<Record<string, Shape>> => ALL;

// the table never changes once loaded, and the stage asks for the same few dozen sprites many times a frame: each
// path's answer is worked out once, so a frame makes no strings to look one up
const found = new Map<string, Shape | undefined>();

/** The entry for a sprite path, or undefined if it has none. */
export function shapeEntry(path: string): Shape | undefined {
  if (found.has(path)) return found.get(path);
  const key = path.replace(/\.png$/, '');
  const entry = ALL[key] ?? ALL[key.replace(/-w$/, '-e')] ?? ALL[key.replace(TURNED, '')];
  found.set(path, entry);
  return entry;
}

/** Is the entry this sprite uses written for the way it is turned (its own, or its mirror's), not borrowed from the one facing south? */
export function ownShape(path: string): boolean {
  const key = path.replace(/\.png$/, '');
  return !TURNED.test(key) || key in ALL || key.replace(/-w$/, '-e') in ALL;
}

/** The shape of a sprite on the stage. One with no entry stands as a card. */
export const shapeOf = (path: string): Shape => shapeEntry(path) ?? CARD;
const CARD: Shape = { shape: 'card' };

/** How deep a box-shaped sprite is, as it is turned now. */
export function depthOf(path: string): number {
  const s = shapeOf(path), side = /-(e|w)\.png$/.test(path) && !ownShape(path);
  return (side ? s.side : undefined) ?? s.depth ?? 0;
}

/** Does it lie on the ground or on another prop, throwing no shadow? */
export const liesFlat = (path: string): boolean => { const s = shapeOf(path).shape; return s === 'flat' || s === 'ground' || s === 'decal' || path === 'props/tower-room.png' || path === 'props/tower-room-ruin.png' || path === 'props/tower-top-room.png' || path === 'props/tower-workshop-room.png'; };

/** Is it painted into the ground, drawn with the ground rather than as a prop on the stage? */
export const inGround = (path: string): boolean => shapeOf(path).shape === 'ground';
