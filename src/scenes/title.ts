// The title screen: the first scene. It offers Continue when there is a save, and a new game, over the town at
// night: the camera drifts along the road, the windows glow, chimneys smoke, fireflies wander, and the logo
// twinkles. The town behind is a
// World of its own that is never stepped, so nothing in it moves and it makes no sound. The title has its own
// music (the `title` track), and its menu makes the menu sounds.
import { assetImage } from '../engine/assets';
import { cell, sprite, H, view, type Ctx } from '../engine/gfx';
import { areaH, areaW } from '../game/area';
import { clockText } from '../game/time';
import { areaHere, newWorld, type World } from '../game/world';
import { drawDaylight } from './day';
import { devSeam } from './devSeam';
import { OptionsOverlay } from './overlays/options';
import type { Overlay } from './overlays/overlay';
import { readControls, type UiInput } from './controls';
import { drawButtons, drawButtonText, menuInput } from './menu';
import { PlayScene } from './play';
import { loadGame, saveGame, savesKept } from './saving';
import { setScene, type Scene } from './scene';
import { titleSounds } from './sound';
import { label, type Rect } from './ui';

const LOGO = 'ui/title/logo.png', SPARKLE_BLUE = 'ui/title/sparkle-blue.png', SHINE = 'ui/title/shine.png', SPARKLE = 'ui/title/sparkle.png', SMOKE = 'ui/title/smoke.png';
/** The smoke sheet: four 12px frames of a puff, thinning out. */
const PUFF = 12, PUFF_STEPS = 200, PUFF_EVERY = 66;
/** The sparkle sheet: four frames of an 11px star, small to big and back. */
const SPARK = 11, SPARK_FRAMES = 4;
/** The hour the town behind the title is tinted for. */
const NIGHT = 21.25 * 60;
/** Steps the camera takes to drift along the town and back. */
const DRIFT_STEPS = 60 * 80;
const FIREFLIES = 18;
/** Spots around the logo where a sparkle can appear, from its top-left corner. */
const SPARKLE_SPOTS: Array<[x: number, y: number]> = [
  [4, 6], [40, 0], [70, 14], [110, 20], [160, 16], [214, 18], [250, 30], [252, 112], [200, 116], [150, 118],
  [100, 114], [66, 122], [2, 70], [4, 118], [128, 8], [236, 6],
];
/** Sparkles twinkling around the logo at once, and the steps one takes to open and close. */
const LOGO_SPARKLES = 5, SPARKLE_STEPS = 40;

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
  /** The menu open over the title: the options, or the dev build's "Jump to" (devSeam.ts). */
  private options: Overlay | null = null;

  /** The buttons, top to bottom. "Jump to" is the dev build's. */
  private rows(): Array<'continue' | 'new' | 'jump' | 'options'> {
    return [...(this.saved ? ['continue' as const] : []), 'new', ...(devSeam.jump ? ['jump' as const] : []), 'options'];
  }
  private labels(): string[] {
    return this.rows().map(row => row === 'continue' ? `Continue: day ${this.saved!.time.day}, ${clockText(this.saved!.time.minutes, 10)}`
      : row === 'new' ? (this.sure ? 'Replace the saved game?' : 'New game') : row === 'jump' ? 'Jump to' : 'Options');
  }
  private buttons(): Rect[] {
    const x = Math.round(view.w / 2) - 100;
    return this.labels().map((_, i) => ({ x, y: 218 + i * 36, w: 200, h: 28 }));
  }

  update(): void { this.step(readControls().ui); }

  /** One step of menu input. */
  step(ui: UiInput): void {
    this.t++;
    if (this.options) {
      const closed = this.options.update(ui) === 'close';
      if (closed) this.options = null;
      titleSounds(ui, closed ? 'closed' : 'open');
      return;
    }
    const before = this.menu.index;
    const index = menuInput(this.menu, ui, this.buttons());
    const chosen = index === null ? null : this.rows()[index];
    if (this.menu.index !== before || (chosen !== null && chosen !== 'new')) this.sure = false;
    // Options and Jump to open a menu on top; starting a game leaves this one; the "replace?" question stays, like no choice at all
    const asks = chosen === 'new' && this.saved !== null && !this.sure;
    titleSounds(ui, chosen === null || asks ? 'open' : chosen === 'options' || chosen === 'jump' ? 'opened' : 'closed');
    if (chosen === null) return;
    if (chosen === 'options') { this.options = new OptionsOverlay(); return; }
    // a jump point is played like any game: it saves as it goes, in the one slot
    if (chosen === 'jump') { this.options = devSeam.jump!(world => setScene(new PlayScene(world))); return; }
    if (chosen === 'continue') { setScene(new PlayScene(this.saved!)); return; }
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

  /** Every building is lit from inside: warm light spills from its door and windows, and its chimney smokes. */
  private drawHomes(c: Ctx, cam: { x: number; y: number }): void {
    const t = this.t;
    c.save();
    c.translate(-cam.x, -cam.y);
    areaHere(this.town.world).props.forEach((p, i) => {
      if (!p.solid || p.w < 96) return;
      // the light: brightest at the door, flickering a little, each home in its own time
      const flicker = 0.5 + 0.05 * Math.sin(t / 23 + i * 1.9) + 0.03 * Math.sin(t / 7 + i);
      const lights: Array<[number, number, number]> = [[p.x, p.y - 26, Math.round(p.w * 0.5)], [p.x, p.y - p.h * 0.55, Math.round(p.w * 0.3)]];
      c.globalCompositeOperation = 'lighter';
      for (const [x, y, r] of lights) {
        const g = c.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, `rgba(255, 190, 96, ${flicker})`);
        g.addColorStop(0.5, `rgba(255, 150, 70, ${flicker * 0.4})`);
        g.addColorStop(1, 'rgba(255, 140, 60, 0)');
        c.fillStyle = g;
        c.fillRect(x - r, y - r, r * 2, r * 2);
      }
      c.globalCompositeOperation = 'source-over';
      // smoke: a puff leaves the chimney now and then, rises, drifts and thins
      for (let n = 0; n < Math.ceil(PUFF_STEPS / PUFF_EVERY); n++) {
        const age = (t + i * 23 + n * PUFF_EVERY) % (Math.ceil(PUFF_STEPS / PUFF_EVERY) * PUFF_EVERY);
        if (age >= PUFF_STEPS) continue;
        const k = age / PUFF_STEPS;
        cell(c, SMOKE, Math.min(3, Math.floor(k * 4)) * PUFF, 0, PUFF, PUFF, Math.round(p.x + p.w * 0.2 + k * 14 + Math.sin(age / 26 + n) * 3) - 6, Math.round(p.y - p.h * 0.8 - k * 40) - 6);
      }
    });
    c.restore();
  }

  private spark(c: Ctx, frame: number, x: number, y: number): void {
    cell(c, SPARKLE, (frame % SPARK_FRAMES) * SPARK, 0, SPARK, SPARK, Math.round(x) - 5, Math.round(y) - 5);
  }

  draw(c: Ctx): void {
    const t = this.t, mid = Math.round(view.w / 2);
    const cam = this.camera();
    // on the HD stage the town is lit for the night there, windows and all; flat, it is tinted and its windows painted on
    this.town.world.time.minutes = NIGHT;
    if (!this.town.drawStage(c, cam)) {
      this.town.drawWorld(c, cam);
      drawDaylight(c, NIGHT);
      this.drawHomes(c, cam);
    }
    // darker towards the top, so the logo stands clear of the roofs
    const shade = c.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, 'rgba(20, 10, 36, 0.6)');
    shade.addColorStop(0.45, 'rgba(20, 10, 36, 0.12)');
    shade.addColorStop(1, 'rgba(20, 10, 36, 0.35)');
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
    // the logo sits still; sparkles come and go around it
    const logo = assetImage(LOGO), lw = logo?.width ?? 0;
    const lx = mid - Math.round(lw / 2), ly = 43;
    sprite(c, LOGO, lx, ly);
    // a shimmer crosses the letters now and then: a slanted band of the letters-only sheet, brightest in its middle
    const sweep = t % 300, lh = logo?.height ?? 0;
    if (sweep < 90) {
      const at = -30 + (lw + 60) * sweep / 90;
      for (let y = 0; y < lh; y += 4) for (const [dx, w, a] of [[-10, 6, 0.25], [-4, 8, 0.6], [4, 6, 0.25]] as const) {
        const x = Math.round(at + dx - y * 0.35);
        if (x < 0 || x + w > lw) continue;
        c.globalAlpha = a;
        cell(c, SHINE, x, y, w, 4, lx + x, ly + y);
      }
      c.globalAlpha = 1;
    }
    // sparkles: each opens and closes at one spot, rests a while, then picks another spot, gold or blue
    for (let i = 0; i < LOGO_SPARKLES; i++) {
      const every = 70 + i * 9, turn = Math.floor((t + i * 31) / every), at = (t + i * 31) % every;
      if (at >= SPARKLE_STEPS) continue;
      const [x, y] = SPARKLE_SPOTS[(turn * 7 + i * 5) % SPARKLE_SPOTS.length];
      const frame = Math.floor(at / (SPARKLE_STEPS / 5));  // small, mid, big, mid, small
      cell(c, (turn + i) % 3 === 0 ? SPARKLE : SPARKLE_BLUE, [0, 1, 2, 1, 0][frame] * SPARK, 0, SPARK, SPARK, lx + x - 5, ly + y - 5);
    }
    drawButtons(c, this.buttons(), this.menu.index);
    this.options?.draw(c);
  }

  drawText(c: Ctx): void {
    if (this.options) { this.options.drawText?.(c); return; }
    const mid = view.w / 2;
    drawButtonText(c, this.buttons(), this.labels(), this.menu.index);
    // only a warning goes here: where the page has no storage, a save lasts until the page closes
    if (!savesKept()) label(c, 'This page cannot keep a save: it lasts until the page closes', mid, H - 12, { align: 'center', outline: true, size: 14 });
  }
}
