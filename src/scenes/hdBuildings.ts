// How each building's picture folds into a 3D shape on the HD stage (hdView.ts, `building`). A building's sprite
// shows its front wall below and its roof, seen from above, on top. On the stage the wall part stands up, the roof
// part leans back over the ground the building covers, and a strip of the wall is folded round each corner as a
// side wall, so a building has depth, turns with the camera's perspective and throws the shadow of its shape.
// Windows are listed so they can glow at night. All numbers are in the sprite's own pixels, measured by eye from
// the three-quarter art: a STAND-IN until buildings get models with their own wall and roof textures.

export interface BuildingShape {
  /** The row (from the sprite's top) where the roof ends and the standing front wall begins. */
  split: number;
  /** How far back the building goes, in map pixels. */
  depth: number;
  /** Half the width of the walls (the roof may hang over). */
  halfW: number;
  /** How wide a strip of the front wall, from each corner inward, is folded round as the side wall. */
  side: number;
  /** How high the side walls are, where that is not the front wall's height (a house whose gable faces the viewer). */
  eave?: number;
  /** Windows, as [x, y, w, h] on the sprite. */
  windows: Array<[number, number, number, number]>;
}

export const BUILDING_SHAPES: Readonly<Record<string, BuildingShape>> = {
  'props/inn.png': { split: 105, depth: 72, halfW: 100, side: 20, windows: [[30, 109, 32, 20], [159, 109, 32, 20], [32, 147, 32, 20], [155, 147, 32, 20]] },
  'props/cottage.png': { split: 115, depth: 62, halfW: 75, side: 14, windows: [[27, 121, 17, 21], [75, 100, 24, 21], [129, 121, 18, 21]] },
  'props/smithy.png': { split: 70, depth: 76, halfW: 95, side: 18, eave: 75, windows: [[100, 90, 24, 34]] },
  'props/farmhouse.png': { split: 63, depth: 66, halfW: 84, side: 18, eave: 65, windows: [[88, 95, 24, 20], [32, 154, 23, 21], [144, 154, 23, 21]] },
};
