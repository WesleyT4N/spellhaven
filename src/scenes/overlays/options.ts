// The options menu: three volumes, how finely the world is drawn, and a key for every action. It opens from the pause menu and from the title
// screen. It changes the player's settings (settings.ts), which are kept apart from the saved game, and nothing
// in the World. To change a key: pick it, confirm, then press the key wanted (Esc leaves it as it was). With
// touch controls on screen the keys are left out, as there is no keyboard to press.
import { assetImage } from '../../engine/assets';
import { H, view, type Ctx } from '../../engine/gfx';
import { touchActive } from '../../engine/input';
import type { UiInput } from '../controls';
import { applyVolumes } from '../sound';
import { ACTIONS, RESOLUTIONS, VOLUMES, hintFor, rebind, resetKeys, setResolution, setVolume, settings, type ActionId, type VolumeId } from '../settings';
import { dim } from '../menu';
import { highlight, inRect, kitSprite, label, panel, type Rect } from '../ui';
import type { Overlay } from './overlay';
import { must } from '../../must';

type Item =
  | { kind: 'volume'; id: VolumeId; name: string; rect: Rect }
  | { kind: 'resolution'; name: string; rect: Rect }
  | { kind: 'key'; id: ActionId; name: string; rect: Rect }
  | { kind: 'reset' | 'back'; rect: Rect };

const W = 440, ROW = 16, KEY_ROWS = Math.ceil(ACTIONS.length / 2);
/** The slider of a volume or resolution row, from the row's left edge. */
const SLIDER_X = 150, SLIDER_W = 180;

/** Where everything in the menu sits. `keys` is false on a touch screen. */
export function optionsLayout(keys: boolean): { box: Rect; items: Item[] } {
  // the sliders stand closer together where the keys need the room, and further apart for a finger
  const step = keys ? 18 : 20, sliders = (VOLUMES.length + 1) * step, h = (keys ? 103 + KEY_ROWS * ROW : 90) + sliders;
  const box = { x: Math.round(view.w / 2) - W / 2, y: Math.round((H - h) / 2), w: W, h };
  const row = (i: number): Rect => ({ x: box.x + 20, y: box.y + 44 + i * step, w: W - 40, h: step - 1 });
  const items: Item[] = VOLUMES.map((v, i) => ({ kind: 'volume', id: v.id, name: v.name, rect: row(i) }));
  items.push({ kind: 'resolution', name: 'Resolution', rect: row(VOLUMES.length) });
  let y = box.y + 44 + sliders + 8;
  if (keys) {
    // two columns, filled top to bottom
    ACTIONS.forEach((a, i) => items.push({
      kind: 'key', id: a.id, name: a.name,
      rect: { x: box.x + 20 + Math.floor(i / KEY_ROWS) * 204, y: y + (i % KEY_ROWS) * ROW, w: 196, h: ROW - 1 },
    }));
    y += KEY_ROWS * ROW + 8;
    items.push({ kind: 'reset', rect: { x: box.x + 20, y, w: 196, h: 26 } });
    items.push({ kind: 'back', rect: { x: box.x + 224, y, w: 196, h: 26 } });
  } else items.push({ kind: 'back', rect: { x: box.x + 122, y: y + 4, w: 196, h: 26 } });
  return { box, items };
}

/** The item reached from `from` by a step that way: the nearest one in that direction, or `from` if there is none. */
export function optionsMove(items: Item[], from: number, dx: number, dy: number): number {
  const a = must(items[from], 'the item moved from').rect, ax = a.x + a.w / 2, ay = a.y + a.h / 2;
  let best = from, score = Infinity;
  items.forEach((it, i) => {
    if (i === from) return;
    const r = it.rect;
    // up and down: only what overlaps this item's columns counts, so a column is walked straight
    if (dy !== 0 && (r.x >= a.x + a.w || r.x + r.w <= a.x)) return;
    if (dx !== 0 && (r.y >= a.y + a.h || r.y + r.h <= a.y)) return;
    const along = dx !== 0 ? (r.x + r.w / 2 - ax) * dx : (r.y + r.h / 2 - ay) * dy;
    if (along <= 0) return;
    const across = dx !== 0 ? Math.abs(r.y + r.h / 2 - ay) : Math.abs(r.x + r.w / 2 - ax);
    const s = along + across * 0.01;
    if (s < score) { score = s; best = i; }
  });
  return best;
}

/** How full a slider row's slider is, 0 to 1, or null for a row without one. */
const level = (it: Item): number | null => (it.kind === 'volume' ? settings().volume[it.id] : it.kind === 'resolution' ? settings().resolution : null);

export class OptionsOverlay implements Overlay {
  private index = 0;
  /** The action waiting for its new key, or null. */
  private waiting: ActionId | null = null;
  private keys = !touchActive();

  /** True while the menu waits for the player to press the key they want: that press belongs to the menu alone. */
  capturing(): boolean { return this.waiting !== null; }

  /** Turn a volume's slider a tenth, or the resolution's to the next choice that way. */
  private nudge(it: Item, way: 1 | -1): void {
    if (it.kind === 'volume') { setVolume(it.id, settings().volume[it.id] + way * 0.1); applyVolumes(); }
    else setResolution(RESOLUTIONS[RESOLUTIONS.indexOf(settings().resolution) + way] ?? settings().resolution);
  }

  update(ui: UiInput): 'close' | void {
    if (this.waiting) {
      const code = ui.keys?.[0];
      if (code === 'Escape' || ui.tap) this.waiting = null;
      else if (code && rebind(this.waiting, code)) this.waiting = null;
      return;
    }
    if (ui.cancel) return 'close';
    const { items } = optionsLayout(this.keys);
    this.index = Math.min(this.index, items.length - 1);
    let chosen = false;
    const tap = ui.tap;
    if (tap) {
      const i = items.findIndex(it => inRect(tap, it.rect));
      if (i < 0) return;
      this.index = i;
      const it = items[i];
      if (!it) return;
      // a tap on a slider sets it to where the tap landed
      const to = (tap.x - it.rect.x - SLIDER_X) / SLIDER_W;
      if (it.kind === 'volume') { setVolume(it.id, to); applyVolumes(); return; }
      if (it.kind === 'resolution') { setResolution(to); return; }
      chosen = true;
    }
    const here = items[this.index];
    if (!chosen) {
      if (here && level(here) !== null && (ui.left || ui.right)) { this.nudge(here, ui.right ? 1 : -1); return; }
      if (ui.up) this.index = optionsMove(items, this.index, 0, -1);
      else if (ui.down) this.index = optionsMove(items, this.index, 0, 1);
      else if (ui.left) this.index = optionsMove(items, this.index, -1, 0);
      else if (ui.right) this.index = optionsMove(items, this.index, 1, 0);
      if (!ui.confirm) return;
    }
    const it = items[this.index];
    if (!it) return;
    if (it.kind === 'key') this.waiting = it.id;
    else if (it.kind === 'reset') resetKeys();
    else if (it.kind === 'back') return 'close';
  }

  draw(c: Ctx): void {
    dim(c);
    const { box, items } = optionsLayout(this.keys);
    panel(c, 'panel_parchment', box);
    items.forEach((it, i) => {
      const r = it.rect, on = i === this.index, full = level(it);
      if (full !== null) {
        if (on) highlight(c, 'panel_parchment_flat', { ...r, y: r.y - 1, h: r.h + 2 });
        panel(c, 'bar_frame_10', { x: r.x + SLIDER_X, y: r.y + 4, w: SLIDER_W, h: 10 });
        const w = Math.round((SLIDER_W - 4) * full);
        const fill = assetImage(kitSprite('bar_fill_good_6'));
        if (fill && w > 0) c.drawImage(fill, 0, 0, 4, 6, r.x + SLIDER_X + 2, r.y + 6, w, 6);
      } else if (it.kind === 'key') {
        if (on) highlight(c, 'panel_parchment_flat', { ...r, y: r.y - 1, h: r.h + 2 });
        panel(c, 'keycap', { x: r.x + r.w - 50, y: r.y + 2, w: 44, h: 12 });
      } else panel(c, on ? 'button_primary' : 'button_secondary', r);
    });
  }

  drawText(c: Ctx): void {
    const { box, items } = optionsLayout(this.keys);
    label(c, 'Options', box.x + box.w / 2, box.y + 32, { size: 32, align: 'center' });
    items.forEach((it, i) => {
      const r = it.rect, on = i === this.index, base = r.y + Math.round(r.h / 2) + 4;
      if (it.kind === 'volume' || it.kind === 'resolution') {
        label(c, it.name, r.x + 6, base);
        label(c, `${Math.round((level(it) ?? 0) * 100)}%`, r.x + r.w - 6, base, { align: 'right' });
      } else if (it.kind === 'key') {
        label(c, it.name, r.x + 6, base);
        const wait = this.waiting === it.id;
        label(c, wait ? '...' : hintFor(it.id), r.x + r.w - 28, r.y + 11, { size: 12, align: 'center', color: wait ? 'hp' : 'text' });
      } else label(c, it.kind === 'reset' ? 'Default keys' : 'Back', r.x + r.w / 2, r.y + r.h / 2 + 5, { align: 'center', color: on ? 'cream' : 'text' });
    });
    if (this.waiting) label(c, 'Press a key (Esc leaves it)', box.x + box.w / 2, box.y + box.h + 14, { align: 'center', outline: true });
  }
}
