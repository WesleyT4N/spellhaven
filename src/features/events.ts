// What the features' steps report, for the game's list of events (game/events.ts takes FeatureEvent in), and what the mage
// may ask of them, for its list of acts (game/intent.ts takes FeatureAct in). A new feature adds its events to the union
// and its table to OWN, and its acts if it has any.
import type { GameEvent } from '../game/events';
import { DESCENT_EVENTS, type DescentEvent } from './descent/rules/events';
import { GROWING_EVENTS, type GrowingAct, type GrowingEvent } from './growing/rules/events';
import { MINE_EVENTS, type MineEvent } from './mine/rules/events';
import { PRIMER_EVENTS, type PrimerEvent } from './primer/rules/events';
import { QUEEN_EVENTS, type QueenEvent } from './queen/rules/events';
import { RAISING_EVENTS, type RaisingAct, type RaisingEvent } from './raising/rules/events';
import { SIEGE_EVENTS, type SiegeEvent } from './siege/rules/events';
import { SUPPER_EVENTS, type SupperEvent } from './supper/rules/events';
import { TIMBER_EVENTS, type TimberEvent } from './timber/rules/events';
import { TRAIL_EVENTS, type TrailEvent } from './trail/rules/events';

export type FeatureEvent = TimberEvent | MineEvent | TrailEvent | GrowingEvent | RaisingEvent | QueenEvent | DescentEvent | SiegeEvent | SupperEvent | PrimerEvent;
export type FeatureAct = GrowingAct | RaisingAct;

const OWN: Readonly<Record<FeatureEvent['type'], true>> = { ...TIMBER_EVENTS, ...MINE_EVENTS, ...TRAIL_EVENTS, ...GROWING_EVENTS, ...RAISING_EVENTS, ...QUEEN_EVENTS, ...DESCENT_EVENTS, ...SIEGE_EVENTS, ...SUPPER_EVENTS, ...PRIMER_EVENTS };

/** Is this event a feature's, for the scenes to hand to looks.ts? */
export const isFeatureEvent = (e: GameEvent): e is FeatureEvent => e.type in OWN;
