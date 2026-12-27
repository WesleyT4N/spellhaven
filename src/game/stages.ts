// The stage a prop is in: which of its looks it shows (`Prop.stages`), kept in the World by the area and the prop's id.
// Requests set stages (requests.ts), and so do the shape lessons, the mage's mischief and a feature's own rules.
import { stateIn } from './here';
import type { World } from './world';

/** The key a prop's stage is kept under (stateIn(world, area).props[prop].stage). */
const STAGE = 'stage';

/** The stage a prop is in: 0 until something changes it. The scene picks the prop's sprite by it. */
export const propStage = (world: World, area: string, prop: string): number => world.areas[area]?.props[prop]?.[STAGE] ?? 0;

/** Put a prop in a stage. */
export function setPropStage(world: World, area: string, prop: string, stage: number): void {
  const props = stateIn(world, area).props;
  props[prop] = { ...props[prop], [STAGE]: stage };
}
