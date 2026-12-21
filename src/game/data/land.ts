// Where tall dry grass grows, and the numbers the living ground runs on (land.ts). Every number and every patch here
// is a placeholder.
import { STEP_HZ } from '../clock';

/** The areas whose ground burns, floods and can be dug. */
export const LAND_AREAS = ['town', 'forest'] as const;

/** A rounded patch of tall grass, in tiles: its middle and how far it reaches each way. */
export interface Patch { x: number; y: number; rx: number; ry: number }

/** The patches of tall grass by area. Only open ground inside them grows it (land.ts, `tallMask`). */
export const TALL_GRASS: Readonly<Record<string, readonly Patch[]>> = {
  town: [
    // the meadow north of Tobin's fence, and a strip of it running down past his field to the hay
    { x: 7.5, y: 17.3, rx: 7.2, ry: 2.1 }, { x: 13.2, y: 18.2, rx: 3.6, ry: 1.7 }, { x: 11.6, y: 20.6, rx: 1.1, ry: 2 },
    { x: 13.2, y: 26.2, rx: 2.4, ry: 1.3 },
    // both sides of the road the raids come in by
    { x: 40.6, y: 15.4, rx: 4.4, ry: 1.8 }, { x: 43.4, y: 9.6, rx: 1.9, ry: 1.2 },
  ],
  forest: [
    // the far clearing, where the monsters are, and a run of it along the path
    { x: 33.2, y: 9.2, rx: 4.4, ry: 2.6 }, { x: 33.6, y: 14.6, rx: 4.2, ry: 2.4 }, { x: 26.6, y: 13.1, rx: 3.6, ry: 1.2 },
    { x: 9.4, y: 15.6, rx: 2.4, ry: 1.9 },
  ],
};

export const LAND = {
  /** The side of one cell of the ground, in pixels: half a tile. */
  cell: 16,
  /** How long a cell burns, in steps, and how often the fire looks round for more. */
  burn: Math.round(2.6 * STEP_HZ), tick: 6,
  /** The chance at each look that a burning cell lights the one beside it, and the one across its corner. */
  spread: 0.13, spreadCorner: 0.05,
  /** What a breeze does to those chances: downwind they grow by this many times, and upwind they fall to nothing. */
  breeze: 3,
  /** The wind over a whole area, in tiles a second, that carries a fire as hard as a wind spell's breeze does. */
  windFull: 3,
  /** How long a wind spell leaves a breeze blowing, in steps, and how many cells its gust throws flames ahead. */
  breezeSteps: 4 * STEP_HZ, gust: 4,
  /** How many days burned ground takes to grow back. */
  regrow: 3,
  /** The most water a ditch holds (beside a pond), so how many cells it runs from one; how much a water spell pours in. */
  full: 60, pour: 12,
  /** How often water moves on one cell, in steps. */
  flow: 5,
  /** How often water with no pond behind it sinks by one, in steps (a multiple of `flow`): a poured moat lasts twelve of these. */
  sink: 150,
  /** How long ground a water spell wetted stays too damp to burn, in steps. */
  damp: 25 * STEP_HZ,
  /** How much later than a watered cell of ash the ones round it flower, in steps. */
  creep: 40,
  /** How far round a bolt's landing it wets, lights or blows, in pixels. */
  splash: 20,
  /** The most ditch cells one area holds. */
  ditches: 500,
  /** What standing in fire costs a monster, and how often, in steps. */
  scorch: 4, scorchEvery: 30,
  /** How fast a monster wades through a ditch with water in it, against its usual speed. */
  wade: 0.45,
  /** How far from the middle of a burning cell a prop catches it, and from a ditch's a plot drinks, in pixels. */
  touch: 24, drink: 26,
  /** How often a ditch waters what stands beside it, in steps. */
  drinkEvery: 90,
} as const;
