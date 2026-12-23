// The weather as the rest of the rules read it: today's sky, whether a place is under it, and what it does to sight,
// fire and the wind. Plain readers that change nothing, apart from weather.ts for the same reason here.ts is apart
// from world.ts: the monsters, the mage's aim and the effect pipeline read them without importing the weather's step.
import { FEATURE_UNDER } from '../features/content';
import { FLOORS } from './areas/floors';
import { SKIES, skyOf, WEATHER, type SkyId } from './data/skies';
import type { World } from './world';

/** An area with no roof (or mountain) over it. */
export const outdoors = (area: string): boolean => !FLOORS.includes(area) && !FEATURE_UNDER.includes(area);

/** Today's weather. */
export const weatherNow = (world: World): SkyId => world.weather.today;
/** Tomorrow's: what the stormglass holds, or else what is coming by itself. */
export const forecast = (world: World): SkyId => skyOf(world.weather.glass) ?? world.weather.coming;
/** The weather over the mage: always clear under a roof. */
export const skyHere = (world: World): SkyId => (outdoors(world.mage.area) ? world.weather.today : 'clear');
/** Is it raining on the mage's area (a thunderstorm rains too)? */
export const raining = (world: World): boolean => { const s = skyHere(world); return s === 'rain' || s === 'storm'; };

/** The day's wind over the mage's area, in tiles a second. */
export const windNow = (world: World): { x: number; y: number } => {
  const s = skyHere(world);
  return SKIES.find(r => r.id === s)?.wind ?? { x: 0, y: 0 };
};

/** How far anyone in the mage's area sees, as a share of the usual. */
export const sightShare = (world: World): number => (skyHere(world) === 'fog' ? WEATHER.fogSight : 1);
/** How fast raiders make for the town, as a share of their usual pace: they feel their way in fog. */
export const marchShare = (world: World): number => (skyHere(world) === 'fog' ? WEATHER.fogMarch : 1);

/** What fire does in the mage's area, as a share of its usual damage: less in the rain. */
export const fireShare = (world: World): number => (raining(world) ? WEATHER.dampFire : 1);
/** How readily fire runs through grass in the mage's area, as a share of the usual. */
export const fireRuns = (world: World): number => { const s = skyHere(world); return s === 'rain' ? WEATHER.rainSpread : s === 'storm' ? WEATHER.stormSpread : 1; };
