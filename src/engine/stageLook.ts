// What a scene tells the stage about a frame's light and finish (diorama.ts): the lights in it, and the look of the hour.
/**
 * A light at a point of the map, reaching `radius` pixels. With `shadow` it may throw shadows (the nearest such light
 * does): it names the thing that holds the light (a lamp post, a hearth), whatever stands within `r` pixels of its
 * foot (x, y) on the map, which throws no shadow in its own light.
 */
export interface DioramaLight { x: number; y: number; h: number; radius: number; r: number; g: number; b: number; shadow?: { x: number; y: number; r: number } }
/** How the stage is lit and finished this frame. Colours are 0 to 1. */
export interface DioramaLook {
  /** The light everything gets in the open (the sky's and the sun's or moon's together). */
  ambient: [number, number, number];
  /** The haze the far ground fades into, and the colour of nothing. */
  fog: [number, number, number];
  /** What the light in the sun's shadow is multiplied by, and how strong the shadows are (0 to 1): the sky gets what is left in the shadow, the sun the rest. */
  shadowTint: [number, number, number]; shadowAlpha: number;
  /** How far a shadow leans east and reaches toward the viewer, in pixels for each pixel of height: which way the sun shines. */
  lean: number; reach: number;
  /** Light shafts: colour and strength. */
  shaft: [number, number, number, number];
  bloom: number;
  /** Depth of field: how far from the focus stays sharp, and over how much more it goes fully soft (map pixels of depth). */
  dofRange: number; dofFall: number;
  vignette: number;
  /** How much of the sun the drifting clouds take, the haze's colour and strength, the sky as water shows it, how hard it rains (0 to 1), how hard the wind blows (0 on an ordinary day, 1 a storm from the west, -1 one from the east), and the grade (cool shadows, warm lights, contrast). */
  cloud: number; mist: [number, number, number, number]; sky: [number, number, number]; rain: number; wind: number; grade: [number, number, number];
  /** Off the map there is nothing (a room), not more ground. */
  void: boolean;
}
