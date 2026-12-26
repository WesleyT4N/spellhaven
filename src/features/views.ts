// What every feature shows from frame to frame (see kinds.ts), for worldLooks.ts, which makes them, and the script editor's previews. A new feature adds its view to `newViews`.
import { DescentView } from './descent/look/view';
import { GrowingView } from './growing/look/view';
import type { FeatureView } from './kinds';
import type { MemoryScene } from '../scenes/overlays/cutscene';
import { PrimerView } from './primer/look/view';
import { QUEEN_VOICE, queenFace, QueenView } from './queen/look/view';
import { QUEEN_ROW } from './queen/rules/tables';
import { RaisingView } from './raising/look/view';
import { LAST_MAGE, LAST_MAGE_NAME, lastMageFace, TrailView } from './trail/look/view';
import { TimberView } from './timber/look/view';
import { SiegeView } from './siege/look/view';
import { SupperView } from './supper/look/view';

/** The features' views for a new game on screen. */
export const newViews = (): FeatureView[] => [new TimberView(), new TrailView(), new GrowingView(), new RaisingView(), new QueenView(), new DescentView(), new SiegeView(), new SupperView(), new PrimerView()];

/** The people the features bring who speak in a scene of their own, by the voice they speak in (`MemoryScene.speaker`): the name and the portrait in their talk box. */
export const FEATURE_SPEAKERS: Readonly<Record<string, Pick<MemoryScene, 'name' | 'face'>>> = { [LAST_MAGE]: { name: LAST_MAGE_NAME, face: lastMageFace }, [QUEEN_VOICE]: { name: QUEEN_ROW.name, face: queenFace } };
