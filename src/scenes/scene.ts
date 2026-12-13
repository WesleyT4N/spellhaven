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
  /** The page is being hidden or closed. The play scene saves here. */
  leave?(): void;
}

let scene: Scene | null = null;
export const setScene = (s: Scene): void => { scene = s; };
export const getScene = (): Scene | null => scene;
