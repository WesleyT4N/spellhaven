// Drawing helpers for the parchment UI, on top of the 9-slice code in engine/gfx.ts. Sizes, margins and colours
// come from assets/ui/kit.json. Sprites and text are drawn in two passes (see Scene), so the sprite helpers go in
// draw() and label() goes in drawText().
import { assetData, assetImage, loadFont } from '../engine/assets';
import { nineSlice, sprite, type Ctx, type Slice } from '../engine/gfx';
import { touchActive } from '../engine/input';
import { must } from '../must';
import { feelHighlight } from './menuFeel';
import { wrap } from './overlays/wrap';

/** assets/ui/kit.json: the UI kit's colours and 9-slice margins. */
export interface Kit {
  colors: Record<string, string>;
  sprites: Record<string, { w: number; h: number; slice?: Slice }>;
}
export const kit = (): Kit | undefined => assetData<Kit>('ui/kit.json');
export const kitSprite = (name: string): string => `ui/kit/${name}.png`;
/** A kit colour by name ('ink', 'cream', 'hp' ...), or a fallback when the kit is not loaded. */
export const kitColor = (name: string, fallback = '#000'): string => kit()?.colors[name] ?? fallback;

/** The UI's typeface, Jersey, in its four drawings (files under assets/ui/fonts/): `caps` is how many dots high its capitals are, `em` how many dots its font size is. */
const FACES = ([[10, 56 / 3], [15, 27], [20, 34], [25, 41]] as const).map(([caps, em]) => ({ caps, em, family: `Jersey ${caps}`, file: `ui/fonts/Jersey${caps}-Regular.ttf` }));
/** How high the capitals are at a size the layouts ask for, in game pixels: 7.5 at the body's 16, 12.5 at a title's 24. */
const capsAt = (size: number): number => size * (size >= 24 ? 25 / 48 : 15 / 32);
/** How far, up or down, a letter may be from the size asked for so that its dots fill whole pixels of the screen. */
const SMALLER = 0.88, BIGGER = 1.12;
/** Load the UI typeface. Call before the first screen. */
export const loadUiFonts = (): Promise<unknown> => Promise.all(FACES.map(f => loadFont(f.family, f.file)));

/** Pixels of the screen to a game pixel, and the fonts worked out for it so far, by size (below zero with touch controls). */
let dots = 1;
const fonts = new Map<number, string>();
/** Say how many of the screen's pixels a game pixel covers where text is drawn, so letters can be fitted to them. */
export function setTextPixels(scale: number): void {
  if (scale === dots) return;
  dots = scale;
  fonts.clear();
}
/** A place in game pixels moved to the nearest whole pixel of the screen. */
const onPixel = (v: number): number => Math.round(v * dots) / dots;

/**
 * How much bigger text is drawn while the touch controls are on screen. A phone held sideways shows the game's
 * 384 rows in about as many CSS pixels, so text at the size the layouts were made for reads too small there.
 */
export const TOUCH_TEXT = 1.25;
/** The text scale in use: TOUCH_TEXT with touch controls, else 1. */
export const textScale = (): number => (touchActive() ? TOUCH_TEXT : 1);
/** A gap between lines of text, in game pixels, grown with the text: `h` is the gap at the layouts' own size. */
export const lineH = (h: number): number => Math.round(h * textScale());
/**
 * A canvas font at a size in game pixels. With touch controls the letters are drawn TOUCH_TEXT bigger.
 * A letter's dots look uneven and soft when they do not fill whole pixels of the screen. So of the four drawings, each at
 * a whole number of pixels a dot, it takes the finest that comes near the size asked for. Where none does (a few window
 * sizes), it draws the letters at the size itself.
 */
export function uiFont(size: number): string {
  const key = touchActive() ? -size : size, known = fonts.get(key);
  if (known) return known;
  const want = capsAt(size) * textScale() * dots;
  const near = FACES.map(f => ({ face: f, px: Math.max(1, Math.round(want / f.caps)) }))
    .filter(f => f.px * f.face.caps >= want * SMALLER && f.px * f.face.caps <= want * BIGGER).pop();
  const face = near?.face ?? must(FACES.filter(f => f.caps <= want).pop() ?? FACES[0], 'a drawing of the font'), px = near?.px ?? want / face.caps;
  const font = `${Math.round(face.em * px / dots * 1000) / 1000}px "${face.family}", monospace`;
  fonts.set(key, font);
  return font;
}

/**
 * Body text wrapped into a box made for `most` lines at `size` (the layout's own size). The bigger touch text needs
 * more lines, so it is drawn as big as it can be while it still fits, down to the layout's own size (what a keyboard
 * player sees); lines that do not fit even then are dropped. Given `gap`, the layout's gap between lines, the lines
 * must also fit the height `most` lines take there with the gap grown as the text grows, and the gap to draw them at
 * comes back with them; without it they keep the layout's gap. Draw the lines with label() at the size it returns.
 */
export function fitWrap(c: Ctx, text: string, width: number, size: number, most: number, gap = 0): { lines: string[]; size: number; gap: number } {
  const scale = textScale(), least = size / scale;
  for (let s = size; ; s = Math.max(least, s - 1)) {
    const g = gap * (s * scale) / size;
    const room = gap ? Math.floor(((most - 1) * gap + 0.01) / g) + 1 : most;
    c.font = uiFont(s);
    const lines = wrap(text, width, t => c.measureText(t).width);
    if (lines.length <= room || s <= least) return { lines: lines.slice(0, room), size: s, gap: g };
  }
}

/** The biggest size up to `size`, and no smaller than the layout's own, at which one line of text fits a width. */
export function fitSize(c: Ctx, text: string, width: number, size: number): number {
  const least = size / textScale();
  for (let s = size; ; s = Math.max(least, s - 1)) {
    c.font = uiFont(s);
    if (c.measureText(text).width <= width || s <= least) return s;
  }
}

export interface Rect { x: number; y: number; w: number; h: number }
export const inRect = (p: { x: number; y: number }, r: Rect): boolean => p.x >= r.x && p.y >= r.y && p.x < r.x + r.w && p.y < r.y + r.h;

/** A kit sprite at its own size. */
export const icon = (c: Ctx, name: string, x: number, y: number): void => sprite(c, kitSprite(name), x, y);
/** A kit sprite centred on a point at a whole-number scale: an item's icon in a slot, a list row or a recipe. Nothing if the file is missing. */
export function iconCentred(c: Ctx, name: string, cx: number, cy: number, scale = 1): void {
  const img = assetImage(kitSprite(name));
  if (img) c.drawImage(img, Math.round(cx - img.width * scale / 2), Math.round(cy - img.height * scale / 2), img.width * scale, img.height * scale);
}

const shapes = new Map<string, HTMLCanvasElement>();
/** A kit sprite's outline filled with one kit colour, centred on a point: something not his yet. */
export function shapeCentred(c: Ctx, name: string, cx: number, cy: number, color: string): void {
  const img = assetImage(kitSprite(name)), key = `${name}:${color}`;
  if (!img) return;
  let made = shapes.get(key);
  if (!made) {
    made = document.createElement('canvas');
    made.width = img.width; made.height = img.height;
    const d = made.getContext('2d');
    if (!d) return;
    d.drawImage(img, 0, 0);
    d.globalCompositeOperation = 'source-in';
    d.fillStyle = kitColor(color);
    d.fillRect(0, 0, made.width, made.height);
    shapes.set(key, made);
  }
  c.drawImage(made, Math.round(cx - made.width / 2), Math.round(cy - made.height / 2));
}

/** The kit pieces that mark the selected item. They move as menuFeel.ts says: a pop on landing, a dip when chosen. */
const HIGHLIGHTS = new Set(['select_ring_30', 'select_ring_cream', 'button_primary']);

/** A stretchy kit piece (panel_parchment, button_primary, slot_34 ...) drawn to fill a rectangle. */
export function panel(c: Ctx, name: string, r: Rect): void {
  if (HIGHLIGHTS.has(name)) { highlight(c, name, r); return; }
  const slice = kit()?.sprites[name]?.slice;
  if (slice) nineSlice(c, kitSprite(name), slice, r.x, r.y, r.w, r.h);
}

/** A kit piece drawn as the selected item's mark, whatever piece it is (the options menu's rows use a flat panel). */
export function highlight(c: Ctx, name: string, r: Rect): void {
  const slice = kit()?.sprites[name]?.slice;
  if (!slice) return;
  const { grow, flash } = feelHighlight(`${name}:${r.x},${r.y},${r.w},${r.h}`);
  const x = r.x - grow, y = r.y - grow, w = r.w + grow * 2, h = r.h + grow * 2;
  nineSlice(c, kitSprite(name), slice, x, y, w, h);
  if (flash <= 0) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = flash;
  nineSlice(c, kitSprite(name), slice, x, y, w, h);
  c.restore();
}

/** A framed bar 92 wide with its icon to the left (null: none, the caller writes something there). `fill` is 'hp', 'mana' or 'good'; `amount` is 0 to 1. */
export function bar(c: Ctx, iconName: string | null, fill: 'hp' | 'mana' | 'good', x: number, y: number, amount: number): void {
  if (iconName) icon(c, iconName, x, y + 1);
  panel(c, 'bar_frame_10', { x: x + 13, y, w: 92, h: 10 });
  const img = assetImage(kitSprite(`bar_fill_${fill}_6`));
  const w = Math.round(88 * Math.max(0, Math.min(1, amount)));
  if (img && w > 0) c.drawImage(img, 0, 0, 4, 6, x + 15, y + 2, w, 6);
}

/** A gold bar `w` wide and 10 high, `amount` (0 to 1) of it full: progress a screen shows at a size of its own. */
export function gauge(c: Ctx, x: number, y: number, w: number, amount: number): void {
  panel(c, 'bar_frame_10', { x, y, w, h: 10 });
  const img = assetImage(kitSprite('bar_fill_good_6')), full = Math.round((w - 4) * Math.max(0, Math.min(1, amount)));
  if (img && full > 0) c.drawImage(img, 0, 0, 4, 6, x + 2, y + 2, full, 6);
}

/** The XP bar: a thin gold line, so it does not read as a third thing to keep topped up like health and mana.
 *  It is as wide as those bars and sits where theirs do; the caller writes the level to its left. */
export function xpBar(c: Ctx, x: number, y: number, amount: number): void {
  panel(c, 'bar_frame_6', { x: x + 13, y, w: 92, h: 6 });
  const img = assetImage(kitSprite('bar_fill_xp_2'));
  const w = Math.round(88 * Math.max(0, Math.min(1, amount)));
  if (img && w > 0) c.drawImage(img, 0, 0, 4, 2, x + 15, y + 2, w, 2);
}

/** Text in the UI font. Outlined cream text reads over the world; plain ink text goes on parchment. */
export function label(c: Ctx, text: string, x: number, y: number, o: { size?: number; align?: CanvasTextAlign; color?: string; outline?: boolean } = {}): void {
  c.font = uiFont(o.size ?? 16);
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  if (o.align && o.align !== 'left') { const w = c.measureText(text).width; x -= o.align === 'center' ? w / 2 : w; }
  x = onPixel(x); y = onPixel(y);
  if (o.outline) {
    c.lineJoin = 'round';
    c.lineWidth = (o.size ?? 16) >= 24 ? 3 : 2; // thinner round small letters, or the outline fills them in
    c.strokeStyle = kitColor('ink');
    c.strokeText(text, x, y);
  }
  c.fillStyle = kitColor(o.color ?? (o.outline ? 'cream' : 'text'), o.outline ? '#fff' : '#000');
  c.fillText(text, x, y);
}
