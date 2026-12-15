// Ground shadows: what makes the sprites stand on the ground instead of looking stuck onto it. Looks only; the
// rules know nothing about them and nothing here is saved.
//
// Nothing is drawn by hand. Every prop and character throws the shadow of its own sprite: the scene draws it a
// second time onto a layer of its own, laid over on the ground (squashed and flipped toward the viewer, pinned
// where its feet meet the ground). Characters get a small oval under their feet as well. When everything is on the
// layer, every pixel it covers is turned to one cool tone and the layer is multiplied onto the ground once: the ground
// under a shadow becomes a darker, cooler shade of its own colour, like the second tone in the art's shading.
// So shadows that overlap do not darken twice, and the shadow stays one flat tone like the rest of the art.
//
// The light is one direction for the whole screen. Outdoors it follows the World's clock, as the sun crosses from
// east to west behind the scene: long shadows leaning west in the morning, short ones straight toward the viewer
// at midday, long ones leaning east in the evening, a faint one by moonlight. Indoors it is a short fixed one.
import { H, view, type Ctx } from '../engine/gfx';

/** How a shadow lies on the ground, for everything on screen. */
export interface Light {
  /** How far the shadow leans to the east (west when negative), in pixels for each pixel of the sprite's height. */
  lean: number;
  /** How far it reaches down the screen (toward the viewer), in pixels for each pixel of height. */
  reach: number;
  /** How strong it is: 0 is no shadow at all, 1 is the full shadow tone. */
  alpha: number;
}

/** The sun is up between these (minutes since midnight), and the moon has taken over an hour after it sets. */
export const SUNRISE = 6 * 60, SUNSET = 20 * 60, MOON = 21 * 60;
/** The longest shadows (sunrise leaning west, sunset leaning east), the shortest (midday), moonlight and indoors. */
export const SUNRISE_LIGHT: Light = { lean: -0.42, reach: 0.19, alpha: 0.8 };
export const SUNSET_LIGHT: Light = { lean: 0.42, reach: 0.19, alpha: 0.8 };
export const HIGH_SUN: Light = { lean: 0, reach: 0.13, alpha: 0.8 };
export const MOONLIGHT: Light = { lean: 0, reach: 0.16, alpha: 0.45 };
export const INDOORS: Light = { lean: 0, reach: 0.1, alpha: 0.6 };
/**
 * The shadow's tone. The ground is multiplied by it, so grass in shadow is a deeper green and cobbles a deeper
 * lilac, not a grey film over both.
 */
export const SHADOW_COLOR = '#a7a3cf';

/** Areas with a roof over them. */
const ROOFED = new Set(['tower']);
export const isIndoors = (area: string): boolean => ROOFED.has(area);

const mix = (a: Light, b: Light, k: number): Light => ({
  lean: a.lean + (b.lean - a.lean) * k, reach: a.reach + (b.reach - a.reach) * k, alpha: a.alpha + (b.alpha - a.alpha) * k,
});

/**
 * The light at a time of day. `minutes` is the World's clock (minutes since midnight; it runs past 1440 after
 * midnight). The shadow always falls toward the viewer; through the day it swings from the west to the east and
 * is shortest at midday, when it points straight at the viewer.
 */
export function lightAt(minutes: number, indoors = false): Light {
  if (indoors) return INDOORS;
  const m = ((minutes % 1440) + 1440) % 1440;
  if (m >= SUNRISE && m <= SUNSET) {
    // how far through the day it is, and the sun's height: 0 at sunrise and sunset, 1 at midday
    const day = (m - SUNRISE) / (SUNSET - SUNRISE), height = Math.sin(Math.PI * day);
    const l = mix(SUNRISE_LIGHT, HIGH_SUN, height);
    // the sun crosses from east to west, so the shadow swings from west to east
    return { ...l, lean: SUNRISE_LIGHT.lean * Math.cos(Math.PI * day) };
  }
  // dusk: the hour after sunset fades the sun's shadow into the moon's; dawn does the same the other way
  if (m > SUNSET && m < MOON) return mix(SUNSET_LIGHT, MOONLIGHT, (m - SUNSET) / (MOON - SUNSET));
  if (m < SUNRISE && m > SUNRISE - 60) return mix(MOONLIGHT, SUNRISE_LIGHT, (m - (SUNRISE - 60)) / 60);
  return MOONLIGHT;
}

/**
 * Where a point of a sprite lands in its shadow. `footY` is the line where the thing meets the ground: points on
 * it stay put, and a point h pixels above it moves h * lean east (west if the lean is negative) and ends h * reach below the line.
 */
export function shadowPoint(light: Light, footY: number, x: number, y: number): { x: number; y: number } {
  const h = footY - y;
  return { x: x + h * light.lean, y: footY + h * light.reach };
}

/** Props that lie flat on the ground, or are the ground (the tower's room), and throw nothing. */
const FLAT = new Set([
  'props/doormat.png', 'props/rug.png', 'props/upgrade-rug.png', 'props/upgrade-door-runes.png', 'props/upgrade-crystal-top.png', 'props/upgrade-chimney.png', 'plants/sown.png', 'props/plot-dry.png', 'props/plot-wet.png', 'props/tower-room.png',
  'props/cabbages.png', 'props/cabbages-beetles.png', 'props/cabbages-burnt.png',
]);
/** Does a prop sprite throw a shadow? */
export const throwsShadow = (sprite: string): boolean => sprite !== '' && !FLAT.has(sprite);

/** Half the width and height of the oval under a character whose feet are `halfW` wide. */
export const ovalOf = (halfW: number): { rx: number; ry: number } => ({ rx: Math.round(halfW + 4), ry: Math.max(2, Math.round((halfW + 4) * 0.38)) });

/** The layer one frame's shadows are gathered on. Drawing goes through `cast` and `oval`; `finish` puts it on the ground. */
export class ShadowLayer {
  private canvas: HTMLCanvasElement | null = null;
  private g: Ctx | null = null;
  private cam = { x: 0, y: 0 };
  private light: Light = INDOORS;

  /** Start a frame: an empty layer the size of the screen, seen from the camera's corner (map pixels). */
  begin(cam: { x: number; y: number }, light: Light): void {
    const canvas = this.canvas ??= document.createElement('canvas');
    if (canvas.width !== view.w || canvas.height !== H) { canvas.width = view.w; canvas.height = H; }
    const g = this.g ??= canvas.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.imageSmoothingEnabled = false;
    this.cam = cam;
    this.light = light;
  }

  /** Throw the shadow of whatever `draw` draws (in map pixels, as it would on the screen) from the ground line `footY`. */
  cast(footY: number, draw: (g: Ctx) => void): void {
    const g = this.g;
    if (!g) return;
    const { lean, reach } = this.light, fy = Math.round(footY);
    g.setTransform(1, 0, 0, 1, -this.cam.x, -this.cam.y);
    // the same mapping as shadowPoint: x' = x + (fy - y) * lean, y' = fy + (fy - y) * reach
    g.transform(1, 0, -lean, -reach, lean * fy, fy * (1 + reach));
    draw(g);
    g.globalAlpha = 1;
  }

  /** The oval under a character's feet, in whole pixels so its edge is as crisp as the art's. */
  oval(x: number, y: number, halfW: number): void {
    const g = this.g;
    if (!g) return;
    const { rx, ry } = ovalOf(halfW), cx = Math.round(x), cy = Math.round(y);
    g.setTransform(1, 0, 0, 1, -this.cam.x, -this.cam.y);
    g.fillStyle = SHADOW_COLOR;
    for (let dy = -ry; dy <= ry; dy++) {
      const w = Math.round(rx * Math.sqrt(1 - (dy / (ry + 0.5)) ** 2));
      g.fillRect(cx - w, cy + dy, w * 2, 1);
    }
  }

  /** Turn everything on the layer into the one shadow tone and lay it on `c`, which is drawing in map pixels. */
  finish(c: Ctx): void {
    const g = this.g, canvas = this.canvas;
    if (!g || !canvas) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = SHADOW_COLOR;
    g.fillRect(0, 0, canvas.width, canvas.height);
    c.save();
    c.globalCompositeOperation = 'multiply';
    c.globalAlpha = this.light.alpha;
    c.drawImage(canvas, this.cam.x, this.cam.y);
    c.restore();
  }
}
