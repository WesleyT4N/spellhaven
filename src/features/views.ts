// What every feature shows from frame to frame (see kinds.ts), for play.ts. A new feature adds its view to `newViews`.
import { GrowingView } from './growing/look/view';
import type { FeatureView } from './kinds';
import { RaisingView } from './raising/look/view';
import { TrailView } from './trail/look/view';

/** The features' views for a new game on screen. */
export const newViews = (): FeatureView[] => [new TrailView(), new GrowingView(), new RaisingView()];
