// The title screen: the first scene. It offers Continue when there is a save, and a new game, over the town at
// night: the camera drifts along the road, fireflies wander, and the logo bobs and twinkles. The town behind is a
// World of its own that is never stepped, so nothing in it moves and it makes no sound.
import { assetImage } from '../engine/assets';
import { cell, sprite, H, view, type Ctx } from '../engine/gfx';
import { areaH, areaW } from '../game/area';
import { clockText } from '../game/time';
import { areaHere, newWorld, type World } from '../game/world';
import { drawDaylight } from './day';
import { readControls, type UiInput } from './controls';
import { drawButtons, drawButtonText, menuInput } from './menu';
import { PlayScene } from './play';
import { loadGame, saveGame, savesKept } from './saving';
import { setScene, type Scene } from './scene';
import { label, type Rect } from './ui';

const LOGO = 'ui/title/logo.png', SPARKLE = 'ui/title/sparkle.png';
/** The sparkle sheet: four frames of an 11px star, small to big and back. */
const SPARK = 11, SPARK_FRAMES = 4;
/** The hour the town behind the title is tinted for. */
const NIGHT = 22.5 * 60;
/** Steps the camera takes to drift along the town and back. */
const DRIFT_STEPS = 60 * 80;
const FIREFLIES = 18;
/** Where the logo twinkles, from its top-left corner. */
const TWINKLES: Array<[x: number, y: number]> = [[34, 44], [150, 14], [238, 14], [362, 58], [196, 126], [96, 100], [300, 104]];

export class TitleScene implements Scene {
  /** The town drawn behind the menu. Not the player's game: never stepped, never saved. */
  private town = new PlayScene(newWorld(7), { keep: false });
  /** Steps since the title opened: everything that moves here is worked out from it. */
  private t = 0;
  /** The saved game, if there is one this build can read. */
  private saved: World | null = loadGame();
  private menu = { index: 0 };
  /** New game was chosen once while a save exists: it asks again before replacing it. */
  private sure = false;

  private labels(): string[] {
    const fresh = this.sure ? 'Replace the saved game?' : 'New game';
    return this.saved ? [`Continue: day ${this.saved.time.day}, ${clockText(this.saved.time.minutes, 10)}`, fresh] : [fresh];
  }
  private buttons(): Rect[] {
    const x = Math.round(view.w / 2) - 100;
    return this.labels().map((_, i) => ({ x, y: 218 + i * 36, w: 200, h: 28 }));
  }

  update(): void { this.step(readControls().ui); }

  /** One step of menu input. */
  step(ui: UiInput): void {
    this.t++;
    const before = this.menu.index;
    const chosen = menuInput(this.menu, ui, this.buttons());
    if (this.menu.index !== before || (chosen !== null && chosen !== this.labels().length - 1)) this.sure = false;
    if (chosen === null) return;
    if (this.saved && chosen === 0) { setScene(new PlayScene(this.saved)); return; }
    if (this.saved && !this.sure) { this.sure = true; return; }
    // a new game is saved as it begins: the first morning
    const scene = new PlayScene();
    saveGame(scene.world);
    setScene(scene);
  }

  /** The camera over the town: it drifts slowly along the map and back, a pixel at a time. */
  private camera(): { x: number; y: number } {
    const area = areaHere(this.town.world);
    const k = 0.5 - 0.5 * Math.cos(this.t / DRIFT_STEPS * Math.PI * 2);
    return { x: Math.round(Math.max(0, areaW(area) - view.w) * k), y: Math.round(Math.max(0, areaH(area) - H) * 0.5) };
  }

  private spark(c: Ctx, frame: number, x: number, y: number): void {
    cell(c, SPARKLE, (frame % SPARK_FRAMES) * SPARK, 0, SPARK, SPARK, Math.round(x) - 5, Math.round(y) - 5);
  }

  draw(c: Ctx): void {
    const t = this.t, mid = Math.round(view.w / 2);
    this.town.drawWorld(c, this.camera());
    drawDaylight(c, NIGHT);
    // darker towards the top, so the logo stands clear of the roofs
    const shade = c.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, 'rgba(12, 8, 34, 0.78)');
    shade.addColorStop(0.45, 'rgba(12, 8, 34, 0.3)');
    shade.addColorStop(1, 'rgba(12, 8, 34, 0.5)');
    c.fillStyle = shade;
    c.fillRect(0, 0, view.w, H);
    // fireflies: each wanders on its own slow loop and blinks in and out
    for (let i = 0; i < FIREFLIES; i++) {
      const blink = Math.sin(t / (50 + i * 7) + i * 2.1);
      if (blink < -0.2) continue;
      const x = ((i * 97 + 40) % (view.w + 40)) - 20 + Math.sin(t / (140 + i * 13) + i) * 26;
      const y = 150 + ((i * 59) % (H - 170)) + Math.cos(t / (110 + i * 9) + i * 1.7) * 14;
      this.spark(c, blink > 0.75 ? 1 : 0, x, y);
    }
    // the logo bobs a pixel or two and twinkles, one star after another
    const logo = assetImage(LOGO), lw = logo?.width ?? 0;
    const lx = mid - Math.round(lw / 2), ly = 30 + Math.round(Math.sin(t / 70) * 2);
    sprite(c, LOGO, lx, ly);
    TWINKLES.forEach(([x, y], i) => {
      const at = (t + i * 47) % 280;
      if (at < 32) this.spark(c, Math.floor(at / 8), lx + x, ly + y);
    });
    drawButtons(c, this.buttons(), this.menu.index);
  }

  drawText(c: Ctx): void {
    const mid = view.w / 2;
    drawButtonText(c, this.buttons(), this.labels(), this.menu.index);
    // only a warning goes here: where the page has no storage, a save lasts until the page closes
    if (!savesKept()) label(c, 'This page cannot keep a save: it lasts until the page closes', mid, H - 12, { align: 'center', outline: true, size: 14 });
  }
}
