// A look in on somewhere else while the mage is far away: the town on the night the queen attacks (features/siege/). What is
// seen is a World of its own, a stand-in that a feature makes from the real one (`Vision`), and it really runs: its monsters
// walk, its shield takes their blows, its sounds are heard. It is shown by a play scene of its own, so it looks as the game
// does, with a cutscene in it (cutscene.ts) for the camera and the lines. It comes up from black and goes back to black.
//
// The real World waits underneath, as under any overlay, and is not drawn. The stand-in is thrown away afterwards: nothing that
// happens in it is so.
import type { Ctx } from '../../engine/gfx';
import { IDLE, type Intent } from '../../game/intent';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import type { Shot } from '../shots';
import type { SoundName } from '../sound';
import type { BurstName, SteadyName } from '../worldRecipes';
import { CutsceneOverlay, type CutHost } from './cutscene';
import type { Overlay, OverlayStack } from './overlay';

/** What a vision may do besides changing its stand-in World: play a sound, or an effect at a place on its map, once or for as long as it is asked for. */
export interface Stagehand { sound(name: SoundName): void; burst(name: BurstName, x: number, y: number): void; hold(key: string, name: SteadyName, x: number, y: number): void }

export interface Vision {
  /** The stand-in: its mage stands where nothing can come of it, and is not drawn. */
  world: World;
  lines: readonly string[];
  /** The shot each line is read over. */
  shots: readonly Shot[];
  /** Called before each step of the stand-in, with the line that is up (from 0) and the steps since it came up: what is staged in it. */
  play(world: World, line: number, t: number, hand: Stagehand): void;
}

/** The play scene that shows the stand-in. */
export interface VisionScene extends CutHost {
  readonly world: World;
  readonly overlays: OverlayStack;
  readonly sound: { play(name: SoundName): void; inMenu(world: World, ui: UiInput, closed: boolean): void };
  readonly looks: { readonly particles: { burst(name: BurstName, x: number, y: number): void; hold(key: string, name: SteadyName, x: number, y: number): void } };
  advance(intent: Intent): unknown;
  draw(c: Ctx): void;
  drawText(c: Ctx): void;
}

export class VisionOverlay implements Overlay {
  readonly covers = true;
  private film: CutsceneOverlay;
  private line = 0;
  /** Steps since the line came up. */
  private t = 0;
  private hand: Stagehand;

  constructor(private scene: VisionScene, private vision: Vision) {
    this.film = new CutsceneOverlay(scene, { lines: vision.lines, shots: vision.shots, opens: 'dark', vision: true });
    this.hand = { sound: name => scene.sound.play(name), burst: (name, x, y) => scene.looks.particles.burst(name, x, y), hold: (key, name, x, y) => scene.looks.particles.hold(key, name, x, y) };
    scene.overlays.push(this.film);
  }

  update(ui: UiInput): 'close' | void {
    const s = this.scene, over = this.film.update(ui);
    if (this.film.at !== this.line) { this.line = this.film.at; this.t = 0; }
    this.vision.play(s.world, this.line, this.t++, this.hand);
    s.advance(IDLE);
    // whatever the stand-in's own story or day would have opened stays shut
    while (s.overlays.count > 1) s.overlays.pop();
    s.sound.inMenu(s.world, ui, over === 'close');
    return over;
  }

  draw(c: Ctx): void { this.scene.draw(c); }
  drawText(c: Ctx): void { this.scene.drawText(c); }
}
