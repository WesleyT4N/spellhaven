// The weather's tables: the four skies, what the stormglass makes of the elements cast into it, how often each sky
// comes by itself, and the numbers weather.ts runs on. Every number here is a placeholder.
import { STEP_HZ } from '../clock';

export const SKY_IDS = ['clear', 'rain', 'fog', 'storm'] as const;
/** A day's weather. */
export type SkyId = typeof SKY_IDS[number];
export const isSkyId = (s: string): s is SkyId => SKY_IDS.some(id => id === s);

export interface SkyRow {
  id: SkyId;
  name: string;
  /** Its picture in the UI (assets/ui). */
  icon: string;
  /** How likely it is to come by itself, against the others. */
  weight: number;
  /** The wind that comes with it over open ground, in tiles a second. */
  wind: { x: number; y: number };
}

export const SKIES: readonly SkyRow[] = [
  { id: 'clear', name: 'Clear', icon: 'icon_sky_clear', weight: 60, wind: { x: 0, y: 0 } },
  { id: 'rain', name: 'Rain', icon: 'icon_sky_rain', weight: 20, wind: { x: 0, y: 0 } },
  { id: 'fog', name: 'Fog', icon: 'icon_sky_fog', weight: 11, wind: { x: 0, y: 0 } },
  { id: 'storm', name: 'Thunderstorm', icon: 'icon_sky_storm', weight: 9, wind: { x: -2.6, y: 0.7 } },
];

/** The elements the stormglass holds. Earth empties it. */
export const GLASS_ELEMENTS = ['fire', 'water', 'wind'] as const;
export type GlassElement = typeof GLASS_ELEMENTS[number];

/** The sky a glass of these elements makes, or null for an empty one: water is rain, wind whips it into a storm, fire boils it to fog, and without any water the sky clears. */
export function skyOf(glass: readonly GlassElement[]): SkyId | null {
  if (!glass.length) return null;
  if (!glass.includes('water')) return 'clear';
  return glass.includes('wind') ? 'storm' : glass.includes('fire') ? 'fog' : 'rain';
}

export const WEATHER = {
  /** The last day of the opening story's clear skies: weather comes by itself from the day after. */
  calmDays: 3,
  /** Rain soaks whoever is out in it, waters the plots and falls on burning things this often, in steps. */
  soak: 2 * STEP_HZ,
  /** What fire does out in the rain, as a share of its usual damage. */
  dampFire: 0.6,
  /** How far everyone sees in fog, as a share of the usual: monsters noticing, the mage's aim and lock. */
  fogSight: 0.5,
  /** How fast a raider feels its way to the town in fog, as a share of its usual walk. */
  fogMarch: 0.7,
  /** What the mage's spell does in fog to a monster that has not seen him. */
  ambush: 1.5,
  /** The chance in one step that the rain puts out a burning cell of grass (less in a storm, whose wind keeps it going), or brings flowers up on one of ash. */
  douse: 1 / 30, stormDouse: 1 / 240, bloom: 1 / 1800,
  /** How readily fire runs through grass in the rain and in a storm, as a share of the usual. */
  rainSpread: 0.2, stormSpread: 0.7,
  /** Steps between two bolts of lightning, least and most, and while a raid is on. */
  boltMin: 5 * STEP_HZ, boltMax: 9 * STEP_HZ, raidMin: 2.5 * STEP_HZ, raidMax: 5 * STEP_HZ,
  /** How long the ground is marked before a bolt lands, in steps, and how wide it strikes, in pixels. */
  warn: Math.round(1.4 * STEP_HZ), strike: 38,
  /** What a bolt does to a monster and to the mage. */
  boltMonster: 32, boltMage: 18,
  /** How near and far from the mage a bolt comes down, in pixels, and how often it is drawn to a monster instead. */
  boltNear: 40, boltFar: 190, drawn: 0.55,
  /** How much higher the sea stands at high water in a storm, in tiles, and what it leaves on the beach by morning. */
  surge: 1.8, washed: [
    { item: 'shell', count: 5 }, { item: 'wood', count: 3 }, { item: 'crystal', count: 1 }, { item: 'salt', count: 1 },
  ],
} as const;
