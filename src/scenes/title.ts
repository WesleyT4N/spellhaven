// The title screen: the first scene. It offers Continue when there is a save, and a new game, over the town at
// night: the camera drifts along the road, the windows glow, chimneys smoke, fireflies wander, and the logo bobs
// and twinkles. The town behind is a
// World of its own that is never stepped, so nothing in it moves and it makes no sound. The title has its own
// music (the `title` track), and its menu makes the menu sounds.
import { assetData, assetImage } from '../engine/assets';
import { cell, sprite, H, view, type Ctx } from '../engine/gfx';
import { areaH, areaW } from '../game/area';
import { clockText } from '../game/time';
import { areaHere, newWorld, type World } from '../game/world';
import { drawDaylight } from './day';
import { OptionsOverlay } from './overlays/options';
import { readControls, type UiInput } from './controls';
import { drawButtons, drawButtonText, menuInput } from './menu';
import { PlayScene } from './play';
import { loadGame, saveGame, savesKept } from './saving';
import { setScene, type Scene } from './scene';
import { titleSounds } from './sound';
import { label, type Rect } from './ui';

const LOGO = 'ui/title/logo.png', LOGO_SMOKE = 'ui/title/logo-smoke.png', LOGO_SPARKLES = 'ui/title/logo-sparkles.png', SHINE = 'ui/title/shine.png', SPARKLE = 'ui/title/sparkle.png', SMOKE = 'ui/title/smoke.png';
/** The smoke sheet: four 12px frames of a puff, thinning out. */
const PUFF = 12, PUFF_STEPS = 200, PUFF_EVERY = 66;
/** The sparkle sheet: four frames of an 11px star, small to big and back. */
const SPARK = 11, SPARK_FRAMES = 4;
/** The hour the town behind the title is tinted for. */
const NIGHT = 21.25 * 60;
/** Steps the camera takes to drift along the town and back. */
const DRIFT_STEPS = 60 * 80;
const FIREFLIES = 18;
/** Where the logo's loose pieces sit, from its top-left corner (written by scripts/title.py): boxes of x, y, w, h. */
type LogoParts = { smoke: [number, number, number, number]; sparkles: Array<[number, number, number, number]> };
/** Where extra stars twinkle around the logo, from its top-left corner. */
const TWINKLES: Array<[x: number, y: number]> = [[10, 30], [62, 150], [205, 12], [236, 128], [118, 156], [250, 84], [58, 4]];
/** Steps one of the logo's painted sparkles takes to shine, shrink, go out and come back. */
const SPARKLE_STEPS = 150;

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
  /** The options menu, while it is open over the title. */
  private options: OptionsOverlay | null = null;

  private labels(): string[] {
    const fresh = this.sure ? 'Replace the saved game?' : 'New game';
    return this.saved ? [`Continue: day ${this.saved.time.day}, ${clockText(this.saved.time.minutes, 10)}`, fresh, 'Options'] : [fresh, 'Options'];
  }
  private buttons(): Rect[] {
    const x = Math.round(view.w / 2) - 100;
    return this.labels().map((_, i) => ({ x, y: 218 + i * 36, w: 200, h: 28 }));
  }

  update(): void { this.step(readControls().ui); }

  /** One step of menu input. */
  step(ui: UiInput): void {
    this.t++;
    if (this.options) { titleSounds(false, false); if (this.options.update(ui) === 'close') this.options = null; return; }
    const before = this.menu.index;
    const chosen = menuInput(this.menu, ui, this.buttons());
    titleSounds(this.menu.index !== before, chosen !== null);
    const last = this.labels().length - 1; // Options; New game is the one before it
    if (this.menu.index !== before || (chosen !== null && chosen !== last - 1)) this.sure = false;
    if (chosen === null) return;
    if (chosen === last) { this.options = new OptionsOverlay(); return; }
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
    this.town.drawWorld(c, cam);
    drawDaylight(c, NIGHT);
    this.drawHomes(c, cam);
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
    // the logo bobs a pixel or two and twinkles, one star after another
    const logo = assetImage(LOGO), lw = logo?.width ?? 0;
    const lx = mid - Math.round(lw / 2), ly = 22 + Math.round(Math.sin(t / 70) * 2);
    sprite(c, LOGO, lx, ly);
    const parts = assetData<LogoParts>('ui/title/logo.json');
    if (parts) {
      // the wisp from the stovepipe sways: each row drifts sideways, more the higher it is, and its top thins in and out
      const [sx, sy, sw, sh] = parts.smoke;
      for (let y = 0; y < sh; y++) {
        const up = 1 - y / sh;
        c.globalAlpha = 1 - up * (0.35 + 0.3 * Math.sin(t / 45));
        cell(c, LOGO_SMOKE, 0, y, sw, 1, lx + sx + Math.round(Math.sin(t / 28 - y / 5) * 2.4 * up), ly + sy + y);
      }
      c.globalAlpha = 1;
      // puffs break off its top and rise
      for (let n = 0; n < 2; n++) {
        const age = (t + n * 95) % 190;
        const k = age / 190;
        c.globalAlpha = 0.7 * (1 - k);
        cell(c, SMOKE, Math.min(3, Math.floor(k * 4)) * PUFF, 0, PUFF, PUFF, lx + sx + 2 + Math.round(Math.sin(age / 24 + n * 2) * 3 - k * 4), ly + sy - 4 - Math.round(k * 26));
      }
      c.globalAlpha = 1;
      // each painted sparkle shines most of the time, then shrinks to its heart, goes out and comes back, in its own time
      parts.sparkles.forEach(([x, y, w, h], i) => {
        const at = (t + i * 53) % (SPARKLE_STEPS + i * 11);
        if (at < 10) return;
        const small = at < 22 || at > SPARKLE_STEPS + i * 11 - 12;
        const inset = small ? Math.floor((Math.min(w, h) - 1) / 2) - (Math.min(w, h) > 4 ? 1 : 0) : 0;
        const m = Math.max(0, inset);
        cell(c, LOGO_SPARKLES, x + m, y + m, w - m * 2, h - m * 2, lx + x + m, ly + y + m);
      });
    }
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
    TWINKLES.forEach(([x, y], i) => {
      const at = (t + i * 47) % 280;
      if (at < 32) this.spark(c, Math.floor(at / 8), lx + x, ly + y);
    });
    drawButtons(c, this.buttons(), this.menu.index);
    this.options?.draw(c);
  }

  drawText(c: Ctx): void {
    if (this.options) { this.options.drawText(c); return; }
    const mid = view.w / 2;
    drawButtonText(c, this.buttons(), this.labels(), this.menu.index);
    // only a warning goes here: where the page has no storage, a save lasts until the page closes
    if (!savesKept()) label(c, 'This page cannot keep a save: it lasts until the page closes', mid, H - 12, { align: 'center', outline: true, size: 14 });
  }
}
