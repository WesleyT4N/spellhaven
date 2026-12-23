// What every feature shows from frame to frame (see kinds.ts), for play.ts and the script editor's previews. A new feature adds its view to `newViews`.
import { DescentView } from './descent/look/view';
import { GrowingView } from './growing/look/view';
import type { FeatureView } from './kinds';
import type { MemoryScene } from '../scenes/overlays/cutscene';
import { QUEEN_VOICE, queenFace, QueenView } from './queen/look/view';
import { RaisingView } from './raising/look/view';
import { SiegeView } from './siege/look/view';
import { LAST_MAGE, lastMageFace, TrailView } from './trail/look/view';

/** The features' views for a new game on screen. */
export const newViews = (): FeatureView[] => [new TrailView(), new GrowingView(), new RaisingView(), new QueenView(), new DescentView(), new SiegeView()];

/** The portraits of the people the features bring who speak in a scene of their own, by the voice they speak in (`MemoryScene.speaker`). */
export const FEATURE_FACES: Readonly<Record<string, MemoryScene['face']>> = { [LAST_MAGE]: lastMageFace, [QUEEN_VOICE]: queenFace };
