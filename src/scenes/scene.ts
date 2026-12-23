// A scene is one screen of the game (the title screen, then the play scene). main.ts steps the active scene at a fixed
// rate and draws it once per frame.
import type { Ctx } from '../engine/gfx';

export interface Scene {
  /** Advance one fixed step (1 / STEP_HZ seconds). */
  update(): void;
  /** Draw the world and HUD sprites in game pixels (the layer is view.w by view.h). */
  draw(c: Ctx): void;
  /** Draw text straight onto the screen, at the screen's own resolution so it stays sharp. `scale` is screen
   *  pixels per game pixel; the context is already scaled, so coordinates are still game pixels. */
  drawText?(c: Ctx, scale: number): void;
  /** The part of the screen's width its world is shown in, in game pixels, when that is not all of it: the HD stage's
   *  canvas is laid over that part alone (the asset lab's test ground, between the panels). */
  worldPart?(): { x: number; w: number } | null;
  /** The page is being hidden or closed. The play scene saves here. */
  leave?(): void;
}

let scene: Scene | null = null;
export const setScene = (s: Scene): void => { scene = s; };
export const getScene = (): Scene | null => scene;

/** How the title screen is made. title.ts says, so that the play scene can go back to it without importing the screen that opens it. */
let makeTitle: (() => Scene) | null = null;
export const titleIs = (make: () => Scene): void => { makeTitle = make; };
/** Leave the scene showing for the title screen. */
export function toTitle(): void { if (makeTitle) setScene(makeTitle()); }
