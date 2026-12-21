// What the stage (diorama.ts) can add to its picture beyond the plain one, each a switch of its own, and the looks
// made of them. A switch is a line in the shaders (`#ifdef`), so what is off costs nothing: changing a look builds the
// shaders again, once.

/**
 * sun     a low sun with long shadows, faces that turn to it or away, a lit edge on every sprite, drifting clouds
 * relief  the ground's paint read as stone and earth that stand up, so light rakes over it
 * meadow  grass standing on the lawns, blown by the wind and parted by feet
 * water   water that shows what stands over it, with ripples and foam along the bank
 * air     haze toward the far side of the view and low mist
 * rain    rain, with wet ground that shows the lamps
 */
export const EFFECTS = ['sun', 'relief', 'meadow', 'water', 'air', 'rain'] as const;
export type Effect = typeof EFFECTS[number];
export type Effects = Readonly<Record<Effect, boolean>>;

/** Every effect off: the stage as it was before there were any. */
export const PLAIN: Effects = { sun: false, relief: false, meadow: false, water: false, air: false, rain: false };
/** All of them but the weather. */
export const LIVING: Effects = { sun: true, relief: true, meadow: true, water: true, air: true, rain: false };

const DEFINES: Record<Effect, string> = { sun: 'SUNNY', relief: 'RELIEF', meadow: 'MEADOW', water: 'WATER', air: 'AIR', rain: 'WET' };
/** What the shaders are told for a look: a name for each effect that is on, and RICH for any at all. */
export function definesOf(e: Effects): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of EFFECTS) if (e[k]) { out[DEFINES[k]] = 1; out.RICH = 1; }
  return out;
}
export const isPlain = (e: Effects): boolean => EFFECTS.every(k => !e[k]);
