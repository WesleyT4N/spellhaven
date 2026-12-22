// Every area in the game, by id. A stream that adds an area adds one line here.
import { FEATURE_AREAS } from '../../features/content';
import type { Area } from '../area';
import { beach } from './beach';
import { forest } from './forest';
import { hill } from './hill';
import { tower } from './tower';
import { towerTop } from './towerTop';
import { town } from './town';
import { workshop } from './workshop';

export const AREAS: Record<string, Area> = {
  town,
  forest,
  hill,
  tower,
  [workshop.id]: workshop,
  [towerTop.id]: towerTop,
  beach,
  ...FEATURE_AREAS, // the features' own (src/features/): the mountain and the mine
};

export function areaOf(id: string): Area {
  const a = AREAS[id];
  if (!a) throw new Error(`no area "${id}"`);
  return a;
}
