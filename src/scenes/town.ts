// The town scene: the first playable screen. Draws the ground, everything standing on it and the mage, with a
// camera that follows him, plus a first slice of the parchment HUD.
import { assetData, assetImage } from '../engine/assets';
import { cell, nineSlice, sprite, view, H, TILE, type Ctx, type Slice } from '../engine/gfx';
import { castTapped, moveAxis, stick, touchActive, wasPressed } from '../engine/input';
import { DEV_TOOLS } from '../flags';
import { newMage, stepMage, STEP_HZ, type Dir, type Mage } from '../game/mage';
import { COLS, FEET, MAP_H, MAP_W, ROWS, things, tileAt, type Thing } from '../game/town';
import type { Scene } from './scene';

/** assets/characters/mage/mage.json */
interface MageSheet {
  cell: number;
  foot: { x: number; y: number };
  idle: { sheet: string; cell: number; columns: Dir[] };
  rows: Dir[];
  walk: Clip; cast: Clip;
}
interface Clip { sheet: string; frames: number; fps: number }

/** assets/ui/kit.json: the UI kit's colours and 9-slice margins. */
interface Kit {
  colors: Record<string, string>;
  sprites: Record<string, { w: number; h: number; slice?: Slice }>;
}

const kitSprite = (name: string): string => `ui/kit/${name}.png`;

export class TownScene implements Scene {
  private mage: Mage = newMage();
  private sheet = assetData<MageSheet>('characters/mage/mage.json');
  private kit = assetData<Kit>('ui/kit.json');
  private showSolids = false;
  // Placeholder numbers so the bars have something to show; health and mana are not in the game yet.
  private hp = 0.8;
  private mana = 0.55;

  update(): void {
    if (DEV_TOOLS && wasPressed('Backquote')) this.showSolids = !this.showSolids;
    const axis = moveAxis();
    stepMage(this.mage, { x: axis.x, y: axis.y, cast: wasPressed('Space') || castTapped() });
  }

  /** The top-left corner of the screen in map pixels: centred on the mage, stopped at the map's edges. */
  private camera(): { x: number; y: number } {
    const clamp = (v: number, max: number): number => Math.round(Math.max(0, Math.min(max, v)));
    return { x: clamp(this.mage.x - view.w / 2, MAP_W - view.w), y: clamp(this.mage.y - H / 2, MAP_H - H) };
  }

  draw(c: Ctx): void {
    const cam = this.camera();
    c.save();
    c.translate(-cam.x, -cam.y);
    this.drawGround(c, cam);
    // things further down the screen draw later, so the mage can walk behind a hut and in front of it
    const order: Array<Thing | 'mage'> = [...things, 'mage'];
    const yOf = (t: Thing | 'mage'): number => (t === 'mage' ? this.mage.y : t.y);
    order.sort((a, b) => yOf(a) - yOf(b));
    for (const t of order) {
      if (t === 'mage') this.drawMage(c);
      else sprite(c, t.sprite, t.x - t.foot.x, t.y - t.foot.y);
    }
    if (this.showSolids) this.drawSolids(c);
    c.restore();
    this.drawHud(c);
  }

  private drawGround(c: Ctx, cam: { x: number; y: number }): void {
    const x0 = Math.max(0, Math.floor(cam.x / TILE)), x1 = Math.min(COLS - 1, Math.floor((cam.x + view.w) / TILE));
    const y0 = Math.max(0, Math.floor(cam.y / TILE)), y1 = Math.min(ROWS - 1, Math.floor((cam.y + H) / TILE));
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      // plain grass is tile 0 of every atlas; the cobble one is used for it
      const t = tileAt(tx, ty) ?? { terrain: 'cobble', index: 0 };
      cell(c, `tiles/${t.terrain}.png`, (t.index % 4) * TILE, Math.floor(t.index / 4) * TILE, TILE, TILE, tx * TILE, ty * TILE);
    }
  }

  private drawMage(c: Ctx): void {
    const s = this.sheet, m = this.mage;
    if (!s) return;
    const x = m.x - s.foot.x, y = m.y - s.foot.y;
    if (m.state === 'idle') {
      const pad = (s.cell - s.idle.cell) / 2;
      cell(c, s.idle.sheet, s.idle.columns.indexOf(m.dir) * s.idle.cell, 0, s.idle.cell, s.idle.cell, x + pad, y + pad);
      return;
    }
    const clip = s[m.state];
    const frame = Math.floor(m.t * clip.fps / STEP_HZ) % clip.frames;
    cell(c, clip.sheet, frame * s.cell, s.rows.indexOf(m.dir) * s.cell, s.cell, s.cell, x, y);
  }

  /** Dev overlay (` key): what blocks walking, and the mage's feet. */
  private drawSolids(c: Ctx): void {
    c.fillStyle = 'rgba(200, 53, 47, 0.45)';
    for (const t of things) if (t.solid) c.fillRect(t.x - t.solid.halfW, t.y - t.solid.up, t.solid.halfW * 2, t.solid.up + t.solid.down);
    c.fillStyle = 'rgba(255, 227, 122, 0.8)';
    c.fillRect(this.mage.x - FEET.halfW, this.mage.y - FEET.halfD, FEET.halfW * 2, FEET.halfD * 2);
  }

  private drawHud(c: Ctx): void {
    const k = this.kit;
    if (!k) return;
    const slice = (name: string): Slice => k.sprites[name].slice!;
    // health and mana, top left
    nineSlice(c, kitSprite('panel_parchment'), slice('panel_parchment'), 8, 8, 126, 42);
    const bar = (icon: string, fill: string, y: number, amount: number): void => {
      sprite(c, kitSprite(icon), 17, y + 1);
      nineSlice(c, kitSprite('bar_frame_10'), slice('bar_frame_10'), 30, y, 92, 10);
      const w = Math.round(88 * amount);
      c.drawImage(assetImageOrThrow(kitSprite(fill)), 0, 0, 4, 6, 32, y + 2, w, 6);
    };
    bar('icon_heart', 'bar_fill_hp_6', 16, this.hp);
    bar('icon_mana_drop', 'bar_fill_mana_6', 29, this.mana);

    if (!touchActive()) return;
    // touch controls: the walk stick bottom left, the cast button bottom right
    const bx = 24, by = H - 83 - 16;
    sprite(c, kitSprite('touch_stick_base'), bx, by);
    const axis = stick.id >= 0 ? moveAxis() : { x: 0, y: 0 };
    sprite(c, kitSprite('touch_stick_knob'), bx + 22 + axis.x * 14, by + 22 + axis.y * 14);
    sprite(c, kitSprite('touch_cast'), view.w - 61 - 24, H - 63 - 24);
  }

  drawText(c: Ctx): void {
    if (touchActive()) return;
    const k = this.kit;
    c.font = '16px "Jersey 10", monospace';
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.lineJoin = 'round';
    c.lineWidth = 3;
    c.strokeStyle = k?.colors.ink ?? '#000';
    c.fillStyle = k?.colors.cream ?? '#fff';
    const hint = 'WASD or arrows: walk     Space: cast';
    c.strokeText(hint, view.w / 2, H - 10);
    c.fillText(hint, view.w / 2, H - 10);
  }
}

/** An image the HUD can't do without. */
function assetImageOrThrow(path: string): HTMLImageElement {
  const img = assetImage(path);
  if (!img) throw new Error(`missing asset ${path}`);
  return img;
}
