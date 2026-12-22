// The light that throws the ground shadows: one direction for the whole screen. Looks only; the rules know nothing
// about it and nothing here is saved. The HD stage (hdView.ts) lays each model's and sprite's shadow on the ground by it.
//
// Outdoors it follows the World's clock, as the sun crosses from east to west behind the scene: long shadows leaning
// west in the morning, short ones straight toward the viewer at midday, long ones leaning east in the evening, a
// faint one by moonlight. Indoors it is a short fixed one.

import { TOWER_TOP } from '../game/areas/towerTop';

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
/** Areas with a roof over them. */
const ROOFED = new Set(['tower', TOWER_TOP]);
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
