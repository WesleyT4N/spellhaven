// The title screen: the first scene. It offers Continue when there is a save, and a new game. The look is a
// stand-in (the tower on a night sky, in the kit's colours) until the title screen is designed.
import { sprite, H, view, type Ctx } from '../engine/gfx';
import { clockText } from '../game/time';
import type { World } from '../game/world';
import { readControls, type UiInput } from './controls';
import { drawButtons, drawButtonText, menuInput } from './menu';
import { PlayScene } from './play';
import { loadGame, saveGame, savesKept } from './saving';
import { setScene, type Scene } from './scene';
import { label, type Rect } from './ui';

export class TitleScene implements Scene {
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

  draw(c: Ctx): void {
    c.fillStyle = '#1b1c3c';
    c.fillRect(0, 0, view.w, H);
    c.fillStyle = '#24275a';
    c.fillRect(0, 150, view.w, 110);
    c.fillStyle = '#2f3370';
    c.fillRect(0, 260, view.w, 60);
    c.fillStyle = '#16301f';
    c.fillRect(0, 320, view.w, H - 320);
    // a few stars, always in the same places
    c.fillStyle = '#fff6e6';
    for (let i = 0; i < 40; i++) c.fillRect((i * 173 + 31) % view.w, (i * 97 + 13) % 200, 1 + (i % 5 === 0 ? 1 : 0), 1);
    sprite(c, 'props/tower.png', Math.round(view.w / 2) - 268, 176);
    sprite(c, 'props/tree.png', Math.round(view.w / 2) + 190, 254);
    drawButtons(c, this.buttons(), this.menu.index);
  }

  drawText(c: Ctx): void {
    const mid = view.w / 2;
    label(c, 'Runestead', mid, 120, { size: 96, align: 'center', outline: true, color: 'highlight' });
    label(c, 'The town needs a mage', mid, 150, { size: 20, align: 'center', outline: true });
    drawButtonText(c, this.buttons(), this.labels(), this.menu.index);
    label(c, savesKept() ? 'The game saves each morning and when you leave' : 'This page cannot keep a save: it lasts until the page closes',
      mid, H - 12, { align: 'center', outline: true, size: 14 });
  }
}
