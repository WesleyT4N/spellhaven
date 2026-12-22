// What the features' steps report, for the game's list of events (game/events.ts takes FeatureEvent in). A new feature
// adds its events to the union and its table to OWN.
import type { GameEvent } from '../game/events';
import { MINE_EVENTS, type MineEvent } from './mine/rules/events';
import { TRAIL_EVENTS, type TrailEvent } from './trail/rules/events';

export type FeatureEvent = MineEvent | TrailEvent;

const OWN: Readonly<Record<FeatureEvent['type'], true>> = { ...MINE_EVENTS, ...TRAIL_EVENTS };

/** Is this event a feature's, for the scenes to hand to looks.ts? */
export const isFeatureEvent = (e: GameEvent): e is FeatureEvent => e.type in OWN;
